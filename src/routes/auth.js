import express from 'express';
import Student from '../models/Student.js';
import Staff from '../models/Staff.js';
import Admin from '../models/Admin.js';
import { verifyFirebaseToken } from '../config/firebaseAdmin.js';
import { hashPassword, verifyPassword, isHashedPassword } from '../utils/password.js';

const router = express.Router();

const ROLE_CONFIG = {
  student: { model: Student, idField: 'rollNo' },
  staff: { model: Staff, idField: 'staffId' },
  admin: { model: Admin, idField: 'adminId' }
};

const passwordMeetsPolicy = (value) => /^(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(String(value || ''));

const mapUserResponse = (user, role) => {
  const idField = ROLE_CONFIG[role].idField;
  const idValue = user[idField] || '';
  const base = {
    id: user._id.toString(),
    role,
    name: user.name,
    blocked: Boolean(user.blocked),
    department: role === 'admin' ? '' : user.department || '',
    semester: role === 'student' ? user.semester || '' : '',
    year: role === 'student' ? user.year || '' : '',
    rollNo: role === 'student' ? idValue : '',
    staffId: role === 'staff' ? idValue : '',
    adminId: role === 'admin' ? idValue : '',
    username: idValue,
    firebaseUid: user.firebaseUid || ''
  };

  if (role !== 'admin') {
    base.email = user.email || '';
  }

  return base;
};

const findByEmailAcrossRoles = async (email) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  for (const role of Object.keys(ROLE_CONFIG)) {
    const doc = await ROLE_CONFIG[role].model.findOne({ email: normalizedEmail });
    if (doc) return { role, doc };
  }
  return null;
};

router.post('/register', async (_req, res) => {
  return res.status(403).json({ message: 'Registration is disabled. Please contact an admin.' });
});

router.post('/login', async (req, res) => {
  try {
    const { loginId, password } = req.body;
    if (!loginId || !password) {
      return res.status(400).json({ message: 'Login ID and password are required' });
    }

    const normalizedLoginId = String(loginId || '').trim();
    if (!normalizedLoginId) {
      return res.status(400).json({ message: 'Login ID and password are required' });
    }
    const normalizedEmail = normalizedLoginId.toLowerCase();
    const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exactIdRegex = {
      $regex: `^${escapeRegex(normalizedLoginId.toLowerCase())}$`,
      $options: 'i'
    };

    const looksLikeEmail = normalizedEmail.includes('@');
    const rolesToCheck = looksLikeEmail ? ['student', 'staff'] : ['admin'];

    for (const role of rolesToCheck) {
      const query = role === 'admin' ? { adminId: exactIdRegex } : { email: normalizedEmail };
      const user = await ROLE_CONFIG[role].model.findOne(query);
      if (!user) continue;
      if (!verifyPassword(password, user.password)) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }
      if (user.blocked) {
        return res.status(403).json({ message: 'Access denied.account blocked by admin.' });
      }
      if (!isHashedPassword(user.password)) {
        user.password = hashPassword(password);
        await user.save();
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

    let decoded;
    try {
      decoded = await verifyFirebaseToken(idToken);
    } catch (tokenError) {
      return res.status(401).json({ 
        message: 'Invalid or expired Firebase token. Please try again.',
        error: tokenError.message 
      });
    }

    const firebaseUid = decoded.uid;
    const email = String(decoded.email || '').trim().toLowerCase();
    const name = decoded.name || 'Google User';

    if (!email) {
      return res.status(400).json({ message: 'Google account email is missing' });
    }

    let role = 'staff';
    let user = await Staff.findOne({ $or: [{ firebaseUid }, { email }] });
    if (!user) {
      role = 'student';
      user = await Student.findOne({ $or: [{ firebaseUid }, { email }] });
    }

    if (!user) {
      return res.status(403).json({ message: 'Account not found' });
    }
    if (user.blocked) {
      return res.status(403).json({ message: 'Access denied. Account blocked by admin.' });
    }

    user.firebaseUid = user.firebaseUid || firebaseUid;
    if (!user.name && name) {
      user.name = name;
    }
    await user.save();

    return res.json({ user: mapUserResponse(user, role) });
  } catch (error) {
    return res.status(500).json({ 
      message: 'Google login failed', 
      error: error.message 
    });
  }
});

export default router;
