import express from 'express';
import Student from '../models/Student.js';
import Staff from '../models/Staff.js';
import Admin from '../models/Admin.js';
import { verifyFirebaseToken } from '../config/firebaseAdmin.js';

const router = express.Router();

const ROLE_CONFIG = {
  student: { model: Student, idField: 'rollNo' },
  staff: { model: Staff, idField: 'staffId' },
  admin: { model: Admin, idField: 'adminId' }
};

const mapUserResponse = (user, role) => {
  const idField = ROLE_CONFIG[role].idField;
  const idValue = user[idField] || '';
  return {
    id: user._id.toString(),
    role,
    name: user.name,
    email: user.email,
    blocked: Boolean(user.blocked),
    department: user.department || '',
    semester: user.semester || '',
    year: user.year || '',
    rollNo: role === 'student' ? idValue : '',
    staffId: role === 'staff' ? idValue : '',
    adminId: role === 'admin' ? idValue : '',
    username: idValue,
    photoURL: user.photoURL || ''
  };
};

const findByEmailAcrossRoles = async (email) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  for (const role of Object.keys(ROLE_CONFIG)) {
    const doc = await ROLE_CONFIG[role].model.findOne({ email: normalizedEmail });
    if (doc) return { role, doc };
  }
  return null;
};

router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role = 'student',
      rollNo,
      staffId,
      adminId,
      department,
      year,
      semester,
      firebaseUid
    } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!ROLE_CONFIG[role]) {
      return res.status(400).json({ message: 'Invalid role value' });
    }
    if (role === 'admin') {
      return res.status(403).json({ message: 'Admin registration is restricted' });
    }

    const existingEmail = await findByEmailAcrossRoles(email);
    if (existingEmail) {
      return res.status(409).json({ message: 'Email already exists. Please login.' });
    }

    const { model, idField } = ROLE_CONFIG[role];
    const idValue = String((role === 'student' ? rollNo : role === 'staff' ? staffId : adminId) || '').trim();
    if (!idValue) {
      return res.status(400).json({ message: `${idField} is required` });
    }

    if (role === 'staff' && !String(department || '').trim()) {
      return res.status(400).json({ message: 'Department is required for staff registration' });
    }

    if (role === 'student') {
      if (!String(year || '').trim()) {
        return res.status(400).json({ message: 'Year is required for student registration' });
      }
      if (!String(semester || '').trim()) {
        return res.status(400).json({ message: 'Semester is required for student registration' });
      }
    }

    const existingId = await model.findOne({ [idField]: idValue });
    if (existingId) {
      return res.status(409).json({ message: `${idField} already exists` });
    }

    const created = await model.create({
      name,
      email: normalizedEmail,
      password,
      [idField]: idValue,
      department: role === 'staff' ? String(department).trim() : undefined,
      year: role === 'student' ? String(year).trim() : undefined,
      semester: role === 'student' ? String(semester).trim() : undefined,
      firebaseUid: String(firebaseUid || '').trim()
    });

    return res.status(201).json({ user: mapUserResponse(created, role) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to register user', error: error.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { loginId, password } = req.body;
    if (!loginId || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(loginId || '').trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    for (const role of Object.keys(ROLE_CONFIG)) {
      const user = await ROLE_CONFIG[role].model
        .findOne({ email: normalizedEmail })
        .lean();
      if (!user) continue;
      if (user.password !== password) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }
      if (user.blocked) {
        return res.status(403).json({ message: 'Access denied.account blocked by admin.' });
      }
      return res.json({ user: mapUserResponse(user, role) });
    }

    return res.status(401).json({ message: 'Invalid credentials' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to login', error: error.message });
  }
});

router.post('/google-login', async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ message: 'Google idToken is required' });
    }

    const decoded = await verifyFirebaseToken(idToken);
    const firebaseUid = decoded.uid;
    const email = String(decoded.email || '').trim().toLowerCase();
    const name = decoded.name || 'Google User';

    if (!email) {
      return res.status(400).json({ message: 'Google account email is missing' });
    }

    let role = 'admin';
    let user = await Admin.findOne({ $or: [{ firebaseUid }, { email }] });
    if (!user) {
      role = 'staff';
      user = await Staff.findOne({ $or: [{ firebaseUid }, { email }] });
    }
    if (!user) {
      role = 'student';
      user = await Student.findOne({ $or: [{ firebaseUid }, { email }] });
    }

    if (!user) {
      return res.status(403).json({ message: 'Access denied account not found.' });
    }
    if (user.blocked) {
      return res.status(403).json({ message: 'Access denied.account blocked by admin.' });
    }

    user.firebaseUid = user.firebaseUid || firebaseUid;
    if (!user.name && name) {
      user.name = name;
    }
    await user.save();

    return res.json({ user: mapUserResponse(user, role) });
  } catch (error) {
    return res.status(401).json({ message: 'Google login failed', error: error.message });
  }
});

export default router;
