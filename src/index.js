import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import resourceRoutes from './routes/resources.js';
import userRoutes from './routes/users.js';
import Student from './models/Student.js';
import Staff from './models/Staff.js';
import Admin from './models/Admin.js';
import { hashPassword, isHashedPassword } from './utils/password.js';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student-achievement-dashboard';
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

const migrateLegacyPasswords = async () => {
  const collections = [
    { model: Student, label: 'students' },
    { model: Staff, label: 'staff' },
    { model: Admin, label: 'admins' }
  ];

  for (const { model, label } of collections) {
    const docs = await model.find({}).select('_id password');
    let updatedCount = 0;

    for (const doc of docs) {
      if (isHashedPassword(doc.password)) {
        continue;
      }
      doc.password = hashPassword(doc.password);
      await doc.save();
      updatedCount += 1;
    }

    if (updatedCount > 0) {
      console.log(`Migrated ${updatedCount} legacy password(s) in ${label}`);
    }
  }
};

const removeLegacyAdminEmails = async () => {
  const result = await Admin.updateMany(
    { email: { $exists: true, $ne: '' } },
    { $unset: { email: '' } }
  );
  if (result.modifiedCount > 0) {
    console.log(`Removed legacy email field from ${result.modifiedCount} admin record(s)`);
  }

  try {
    await Admin.collection.dropIndex('email_1');
    console.log('Dropped legacy admin email index');
  } catch (_error) {
    // Ignore if the index does not exist.
  }
};

const normalizeAdminIds = async () => {
  const docs = await Admin.find({ adminId: { $exists: true, $ne: '' } }).select('_id adminId');
  let updatedCount = 0;

  for (const doc of docs) {
    const normalizedAdminId = String(doc.adminId || '').trim().toLowerCase();
    if (!normalizedAdminId || normalizedAdminId === doc.adminId) {
      continue;
    }
    doc.adminId = normalizedAdminId;
    await doc.save();
    updatedCount += 1;
  }

  if (updatedCount > 0) {
    console.log(`Normalized ${updatedCount} admin ID(s) to lowercase`);
  }
};

const removeLegacyAdminDepartments = async () => {
  const result = await Admin.updateMany(
    { department: { $exists: true } },
    { $unset: { department: '' } }
  );
  if (result.modifiedCount > 0) {
    console.log(`Removed legacy department field from ${result.modifiedCount} admin record(s)`);
  }
};

const ensureDefaultAdmin = async () => {
  const adminId = 'a101';
  const existing = await Admin.findOne({ adminId }).select('_id').lean();
  if (existing) {
    return;
  }

  await Admin.create({
    name: 'Admin',
    adminId,
    password: hashPassword('a101@1234'),
    firebaseUid: '',
    blocked: false
  });
  console.log(`Created default admin account: ${adminId.toUpperCase()}`);
};

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '20mb' }));

app.use('/api/auth', authRoutes);
app.use('/api', resourceRoutes);
app.use('/api/users', userRoutes);

app.get('/', (_req, res) => {
  res.send('Student Achievement Dashboard API is running');
});

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    const collections = await mongoose.connection.db.listCollections({ name: 'users' }).toArray();
    if (collections.length) {
      await mongoose.connection.db.dropCollection('users');
      console.log('Dropped legacy users collection');
    }
    await migrateLegacyPasswords();
    await removeLegacyAdminEmails();
    await removeLegacyAdminDepartments();
    await normalizeAdminIds();
    await ensureDefaultAdmin();
    app.listen(PORT, () => {
      console.log(`API server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to connect to MongoDB:', error.message);
    process.exit(1);
  });
