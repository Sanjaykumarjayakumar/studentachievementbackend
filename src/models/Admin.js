import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    adminId: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true },
    firebaseUid: { type: String, default: '' },
    blocked: { type: Boolean, default: false }
  },
  { timestamps: true, collection: 'admins' }
);

export default mongoose.model('Admin', adminSchema);
