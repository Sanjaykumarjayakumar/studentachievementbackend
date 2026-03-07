import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    adminId: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    firebaseUid: { type: String, default: '' },
    photoURL: { type: String, default: '' },
    blocked: { type: Boolean, default: false },
    department: { type: String, default: 'Administration' }
  },
  { timestamps: true, collection: 'admins' }
);

export default mongoose.model('Admin', adminSchema);
