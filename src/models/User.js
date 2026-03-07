import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    firebaseUid: { type: String, default: '' },
    authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
    photoURL: { type: String, default: '' },
    role: { type: String, enum: ['student', 'staff', 'admin', 'teacher'], default: 'student' },
    department: { type: String, default: 'Computer Science' },
    year: { type: String, default: '3rd Year' },
    rollNo: { type: String, default: 'N/A' }
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
