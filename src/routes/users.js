import express from 'express';
import Student from '../models/Student.js';
import Staff from '../models/Staff.js';
import Admin from '../models/Admin.js';
import { hashPassword } from '../utils/password.js';

const router = express.Router();

const ROLE_CONFIG = {
  student: { model: Student, idField: 'rollNo' },
  staff: { model: Staff, idField: 'staffId' },
  admin: { model: Admin, idField: 'adminId' }
};

const passwordMeetsPolicy = (value, role) => {
  const candidate = String(value || '');
  if (role === 'admin') {
    return /^(?=.*[^A-Za-z0-9]).{8,}$/.test(candidate);
  }
  return /^(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(candidate);
};

const passwordPolicyMessage = (role) =>
  role === 'admin'
    ? 'Password must be at least 8 characters and include 1 special character'
    : 'Password must be at least 8 characters, include 1 uppercase letter and 1 special character';

const mapUser = (doc, role) => ({
  id: doc._id.toString(),
  role,
  name: doc.name,
  email: role === 'admin' ? '' : doc.email || '',
  blocked: Boolean(doc.blocked),
  department: role === 'admin' ? '' : doc.department || '',
  semester: role === 'student' ? doc.semester || '' : '',
  year: role === 'student' ? doc.year || '' : '',
  rollNo: role === 'student' ? doc.rollNo : '',
  staffId: role === 'staff' ? doc.staffId : '',
  adminId: role === 'admin' ? doc.adminId : '',
  firebaseUid: doc.firebaseUid || '',
  mappedStudents:
    role === 'staff' && Array.isArray(doc.mappedStudentIds)
      ? doc.mappedStudentIds
          .map((student) => {
            if (!student || typeof student !== 'object') return null;
            return {
              id: student._id?.toString() || '',
              name: student.name || '',
              rollNo: student.rollNo || ''
            };
          })
          .filter(Boolean)
      : [],
  mappedStaff:
    role === 'student' && doc.mappedStaffId && typeof doc.mappedStaffId === 'object'
      ? {
          id: doc.mappedStaffId._id?.toString() || '',
          name: doc.mappedStaffId.name || '',
          staffId: doc.mappedStaffId.staffId || ''
        }
      : null
});

const getPagedRoleUsers = async ({ role, search = '', page = 1, limit = 10 }) => {
  const { model } = ROLE_CONFIG[role];
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(50, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const query = search
    ? {
        $or: [
          { name: { $regex: search, $options: 'i' } },
          ...(role === 'admin'
            ? [{ adminId: { $regex: search, $options: 'i' } }]
            : [{ email: { $regex: search, $options: 'i' } }])
        ]
      }
    : {};

  const [docs, total] = await Promise.all([
    model.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
    model.countDocuments(query)
  ]);

  return {
    items: docs.map((d) => mapUser(d, role)),
    total,
    page: pageNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
    limit: limitNum
  };
};

router.get('/stats', async (_req, res) => {
  try {
    const [students, staff, admins] = await Promise.all([
      Student.countDocuments({}),
      Staff.countDocuments({}),
      Admin.countDocuments({})
    ]);
    return res.json({
      students,
      staff,
      admins,
      total: students + staff + admins
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch user stats', error: error.message });
  }
});

router.get('/students', async (req, res) => {
  try {
    return res.json(await getPagedRoleUsers({ role: 'student', ...req.query }));
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch students', error: error.message });
  }
});

router.get('/staff', async (req, res) => {
  try {
    return res.json(await getPagedRoleUsers({ role: 'staff', ...req.query }));
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch staff', error: error.message });
  }
});

router.get('/staff-search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ items: [] });
    }
    const docs = await Staff.find({
      $or: [{ name: { $regex: q, $options: 'i' } }, { staffId: { $regex: q, $options: 'i' } }]
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return res.json({
      items: docs.map((doc) => ({
        id: doc._id.toString(),
        name: doc.name,
        staffId: doc.staffId,
        email: doc.email
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to search staff', error: error.message });
  }
});

router.get('/staff/:id/students', async (req, res) => {
  try {
    const { id } = req.params;
    const staff = await Staff.findById(id).populate('mappedStudentIds').lean();
    if (!staff) {
      return res.status(404).json({ message: 'Staff not found' });
    }
    let docs = (staff.mappedStudentIds || []).sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    if (!docs.length) {
      docs = await Student.find({ mappedStaffId: id }).sort({ createdAt: -1 }).lean();
      if (docs.length) {
        await Staff.findByIdAndUpdate(id, {
          $addToSet: { mappedStudentIds: { $each: docs.map((doc) => doc._id) } }
        });
      }
    }
    return res.json({
      items: docs.map((doc) => ({
        id: doc._id.toString(),
        name: doc.name,
        rollNo: doc.rollNo,
        department: doc.department || '',
        semester: doc.semester || '',
        year: doc.year || '',
        email: doc.email
      }))
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch mapped students', error: error.message });
  }
});

router.get('/admins', async (req, res) => {
  try {
    return res.json(await getPagedRoleUsers({ role: 'admin', ...req.query }));
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch admins', error: error.message });
  }
});

router.get('/:role/:id', async (req, res) => {
  try {
    const { role, id } = req.params;
    if (!ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }

    const { model } = ROLE_CONFIG[role];
    const docQuery = model.findById(id);
    if (role === 'student') {
      docQuery.populate('mappedStaffId', 'name staffId');
    }
    const doc = await docQuery.lean();
    if (!doc) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({ user: mapUser(doc, role) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch user', error: error.message });
  }
});

router.patch('/student/:id/mapped-staff', async (req, res) => {
  try {
    const { id } = req.params;
    const { staffMongoId } = req.body;
    const student = await Student.findById(id);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }
    const previousStaffId = student.mappedStaffId ? student.mappedStaffId.toString() : '';

    if (!staffMongoId) {
      if (previousStaffId) {
        await Staff.findByIdAndUpdate(previousStaffId, { $pull: { mappedStudentIds: student._id } });
      }
      student.mappedStaffId = null;
    } else {
      const staff = await Staff.findById(staffMongoId).lean();
      if (!staff) {
        return res.status(404).json({ message: 'Staff not found' });
      }
      if (previousStaffId && previousStaffId !== staffMongoId) {
        await Staff.findByIdAndUpdate(previousStaffId, { $pull: { mappedStudentIds: student._id } });
      }
      await Staff.findByIdAndUpdate(staffMongoId, { $addToSet: { mappedStudentIds: student._id } });
      student.mappedStaffId = staff._id;
    }
    await student.save();
    await student.populate('mappedStaffId', 'name staffId');
    return res.json({ user: mapUser(student.toObject(), 'student') });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to map staff', error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { role, name, email, password, rollNo, staffId, adminId, department, semester, year } = req.body;
    if (!role || !ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }
    if (!name) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const identifierValue = String(
      role === 'student'
        ? rollNo
        : role === 'staff'
        ? staffId
        : adminId || ''
    )
      .trim()
      .toLowerCase();
    if (!identifierValue) {
      return res.status(400).json({
        message: `${ROLE_CONFIG[role].idField} is required`
      });
    }

    const normalizedEmail = role === 'admin' ? '' : String(email || '').trim().toLowerCase();
    if (role !== 'admin' && !normalizedEmail) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const emailExists = role === 'admin'
      ? []
      : await Promise.all([
          Student.findOne({ email: normalizedEmail }),
          Staff.findOne({ email: normalizedEmail }),
          Admin.findOne({ email: normalizedEmail })
        ]);
    if (emailExists.some(Boolean)) {
      return res.status(409).json({ message: 'Email already exists' });
    }

    const { model, idField } = ROLE_CONFIG[role];
    const idExists = await model.findOne({ [idField]: identifierValue });
    if (idExists) {
      return res.status(409).json({ message: `${idField} already exists` });
    }

    if (role === 'student' && (!department || !semester || !year)) {
      return res.status(400).json({ message: 'Student requires department, semester and year' });
    }
    if (role === 'staff' && !department) {
      return res.status(400).json({ message: 'Staff requires department' });
    }
    if (!password) {
      return res.status(400).json({ message: `${role === 'admin' ? 'Admin' : role === 'staff' ? 'Staff' : 'Student'} password is required` });
    }
    if (!passwordMeetsPolicy(password, role)) {
      return res.status(400).json({
        message: passwordPolicyMessage(role)
      });
    }
    const resolvedPassword =
      role === 'admin' || role === 'student' || role === 'staff'
        ? password
        : '';

    if (!resolvedPassword) {
      return res.status(400).json({ message: 'Password could not be determined for this role' });
    }

    const created = await model.create({
      name,
      ...(role === 'admin' ? {} : { email: normalizedEmail }),
      password: hashPassword(resolvedPassword),
      [idField]: identifierValue,
      blocked: false,
      ...(role === 'admin' ? {} : { department: department || (role === 'student' ? 'Computer Science' : 'Administration') }),
      semester: role === 'student' ? semester : undefined,
      year: role === 'student' ? year : undefined
    });

    return res.status(201).json({ user: mapUser(created, role) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to create user', error: error.message });
  }
});

router.patch('/:role/:id/profile', async (req, res) => {
  try {
    const { role, id } = req.params;
    const { name, password, email, rollNo, staffId, department, semester, year } = req.body;
    const hasEmail = Object.prototype.hasOwnProperty.call(req.body, 'email');
    const hasRollNo = Object.prototype.hasOwnProperty.call(req.body, 'rollNo');
    const hasStaffId = Object.prototype.hasOwnProperty.call(req.body, 'staffId');
    const hasDepartment = Object.prototype.hasOwnProperty.call(req.body, 'department');
    const hasSemester = Object.prototype.hasOwnProperty.call(req.body, 'semester');
    const hasYear = Object.prototype.hasOwnProperty.call(req.body, 'year');
    if (!ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }

    const { model } = ROLE_CONFIG[role];
    const doc = await model.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'User not found' });
    }

    const nextName = String(name || '').trim();
    const nextPassword = String(password || '').trim();
    const nextEmail = String(email || '').trim().toLowerCase();
    const nextRollNo = String(rollNo || '').trim().toLowerCase();
    const nextStaffId = String(staffId || '').trim().toLowerCase();
    const nextDepartment = String(department || '').trim();
    const nextSemester = String(semester || '').trim();
    const nextYear = String(year || '').trim();
    const allowNameUpdate = Boolean(req.body.allowNameUpdate);

    if (role === 'student' && nextName && !allowNameUpdate) {
      return res.status(403).json({ message: 'Students cannot edit their name' });
    }

    if (
      !nextName &&
      !nextPassword &&
      !hasEmail &&
      !hasRollNo &&
      !hasStaffId &&
      !hasDepartment &&
      !hasSemester &&
      !hasYear
    ) {
      return res.status(400).json({ message: 'No profile updates provided' });
    }

    if (hasEmail) {
      if (role === 'admin') {
        return res.status(400).json({ message: 'Admins do not have email' });
      }
      if (!nextEmail) {
        return res.status(400).json({ message: 'Email is required' });
      }
      const [studentMatch, staffMatch, adminMatch] = await Promise.all([
        Student.findOne({ email: nextEmail }).lean(),
        Staff.findOne({ email: nextEmail }).lean(),
        Admin.findOne({ email: nextEmail }).lean()
      ]);
      const conflict = [studentMatch, staffMatch, adminMatch].find(
        (match) => match && match._id.toString() !== id
      );
      if (conflict) {
        return res.status(409).json({ message: 'Email already exists' });
      }
      doc.email = nextEmail;
    }

    if (role === 'admin' && hasDepartment) {
      return res.status(400).json({ message: 'Admins do not have department' });
    }

    if (role === 'student' && hasRollNo) {
      if (!nextRollNo) {
        return res.status(400).json({ message: 'rollNo is required' });
      }
      const existing = await Student.findOne({ rollNo: nextRollNo }).lean();
      if (existing && existing._id.toString() !== id) {
        return res.status(409).json({ message: 'rollNo already exists' });
      }
      doc.rollNo = nextRollNo;
    }

    if (role === 'staff' && hasStaffId) {
      if (!nextStaffId) {
        return res.status(400).json({ message: 'staffId is required' });
      }
      const existing = await Staff.findOne({ staffId: nextStaffId }).lean();
      if (existing && existing._id.toString() !== id) {
        return res.status(409).json({ message: 'staffId already exists' });
      }
      doc.staffId = nextStaffId;
    }

    if (role === 'student' && hasDepartment) {
      if (!nextDepartment) {
        return res.status(400).json({ message: 'department is required' });
      }
      doc.department = nextDepartment;
    }

    if (role === 'staff' && hasDepartment) {
      if (!nextDepartment) {
        return res.status(400).json({ message: 'department is required' });
      }
      doc.department = nextDepartment;
    }

    if (role === 'student' && hasSemester) {
      if (!nextSemester) {
        return res.status(400).json({ message: 'semester is required' });
      }
      doc.semester = nextSemester;
    }

    if (role === 'student' && hasYear) {
      if (!nextYear) {
        return res.status(400).json({ message: 'year is required' });
      }
      doc.year = nextYear;
    }

    if (nextName) {
      doc.name = nextName;
    }
    if (nextPassword) {
      if (!passwordMeetsPolicy(nextPassword, role)) {
        return res.status(400).json({
          message: passwordPolicyMessage(role)
        });
      }
      doc.password = hashPassword(nextPassword);
    }
    await doc.save();
    return res.json({ user: mapUser(doc, role) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to update profile', error: error.message });
  }
});

router.patch('/:role/:id/block', async (req, res) => {
  try {
    const { role, id } = req.params;
    const { blocked } = req.body;
    if (!ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }
    const { model } = ROLE_CONFIG[role];
    const doc = await model.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'User not found' });
    }
    doc.blocked = Boolean(blocked);
    await doc.save();
    return res.json({ user: mapUser(doc, role) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to update blocked status', error: error.message });
  }
});

router.delete('/:role/:id', async (req, res) => {
  try {
    const { role, id } = req.params;
    if (!ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }
    const { model } = ROLE_CONFIG[role];
    const doc = await model.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (role === 'student') {
      if (doc.mappedStaffId) {
        await Staff.findByIdAndUpdate(doc.mappedStaffId, { $pull: { mappedStudentIds: doc._id } });
      }
    }

    if (role === 'staff') {
      await Student.updateMany({ mappedStaffId: doc._id }, { $set: { mappedStaffId: null } });
    }

    await model.findByIdAndDelete(id);
    return res.json({ message: 'User deleted' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to delete user', error: error.message });
  }
});

export default router;
