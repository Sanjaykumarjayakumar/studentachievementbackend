import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    rollNo: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    firebaseUid: { type: String, default: '' },
    photoURL: { type: String, default: '' },
    blocked: { type: Boolean, default: false },
    department: { type: String, default: 'Computer Science' },
    semester: { type: String, default: '1' },
    year: { type: String, default: '3rd Year' },
    mappedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null }
  },
  { timestamps: true, collection: 'students' }
);

export default mongoose.model('Student', studentSchema);
