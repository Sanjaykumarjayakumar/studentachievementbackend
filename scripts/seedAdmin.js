import 'dotenv/config';
import mongoose from 'mongoose';
import Admin from '../src/models/Admin.js';
import { hashPassword } from '../src/utils/password.js';

const [, , adminIdArg, passwordArg, nameArg] = process.argv;

if (!adminIdArg || !passwordArg) {
  console.error('Usage: node scripts/seedAdmin.js <adminId> <password> [name]');
  process.exit(1);
}

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student-achievement-dashboard';

const adminId = String(adminIdArg).trim().toLowerCase();
const password = String(passwordArg);
const name = String(nameArg || `Admin ${adminIdArg}`).trim() || `Admin ${adminIdArg}`;

const run = async () => {
  await mongoose.connect(MONGODB_URI);

  const existing = await Admin.findOne({ adminId }).lean();
  if (existing) {
    console.log(`Admin ${adminId} already exists. No changes made.`);
    await mongoose.disconnect();
    return;
  }

  await Admin.create({
    name,
    adminId,
    password: hashPassword(password),
    blocked: false
  });

  console.log(`Created admin ${adminId} (${name}).`);
  await mongoose.disconnect();
};

run().catch((error) => {
  console.error('Failed to seed admin:', error.message);
  process.exit(1);
});
