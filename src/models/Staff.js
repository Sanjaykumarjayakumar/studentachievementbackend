import mongoose from 'mongoose';

const staffSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    staffId: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    blocked: { type: Boolean, default: false },
    department: { type: String, default: 'Administration' },
    firebaseUid: { type: String, default: '' },
    photoURL: { type: String, default: '' },
    mappedStudentIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }], default: [] }
  },
  { timestamps: true, collection: 'staff' }
);

export default mongoose.model('Staff', staffSchema);
