import express from 'express';
import Student from '../models/Student.js';
import Staff from '../models/Staff.js';
import Admin from '../models/Admin.js';

const router = express.Router();

const ROLE_CONFIG = {
  student: { model: Student, idField: 'rollNo' },
  staff: { model: Staff, idField: 'staffId' },
  admin: { model: Admin, idField: 'adminId' }
};

const mapUser = (doc, role) => ({
  id: doc._id.toString(),
  role,
  name: doc.name,
  email: doc.email,
  blocked: Boolean(doc.blocked),
  department: doc.department || '',
  semester: doc.semester || '',
  year: doc.year || '',
  rollNo: role === 'student' ? doc.rollNo : '',
  staffId: role === 'staff' ? doc.staffId : '',
  adminId: role === 'admin' ? doc.adminId : '',
  photoURL: doc.photoURL || '',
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
          { email: { $regex: search, $options: 'i' } }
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
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!role || !ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }
    if (!name || !normalizedEmail) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const identifierValue = String(role === 'student' ? rollNo : role === 'staff' ? staffId : adminId || '').trim();
    if (!identifierValue) {
      return res.status(400).json({
        message: `${ROLE_CONFIG[role].idField} is required`
      });
    }

    const emailExists = await Promise.all([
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
    if (role === 'admin' && !password) {
      return res.status(400).json({ message: 'Admin password is required' });
    }

    const resolvedPassword =
      role === 'admin'
        ? password
        : role === 'student'
        ? rollNo
        : role === 'staff'
        ? staffId
        : '';

    if (!resolvedPassword) {
      return res.status(400).json({ message: 'Password could not be determined for this role' });
    }

    const created = await model.create({
      name,
      email: normalizedEmail,
      password: resolvedPassword,
      [idField]: identifierValue,
      blocked: false,
      department: department || (role === 'student' ? 'Computer Science' : 'Administration'),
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
    const { name, password, photoURL } = req.body;
    const hasPhotoURL = Object.prototype.hasOwnProperty.call(req.body, 'photoURL');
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
    const nextPhotoURL = String(photoURL || '').trim();

    if (!nextName && !nextPassword && !hasPhotoURL) {
      return res.status(400).json({ message: 'No profile updates provided' });
    }

    if (nextName) {
      doc.name = nextName;
    }
    if (nextPassword) {
      if (nextPassword.length < 4) {
        return res.status(400).json({ message: 'Password must be at least 4 characters' });
      }
      doc.password = nextPassword;
    }
    if (hasPhotoURL) {
      doc.photoURL = nextPhotoURL;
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
    if (role === 'admin' && doc.adminId === 'admin') {
      return res.status(400).json({ message: 'Default admin cannot be blocked' });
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
    if (role === 'admin' && doc.adminId === 'admin') {
      return res.status(400).json({ message: 'Default admin cannot be deleted' });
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
