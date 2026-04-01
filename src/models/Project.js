import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    studentName: { type: String, default: 'Student' },
    rollNo: { type: String, default: 'N/A' },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    projectUrl: { type: String, required: true, trim: true },
    githubUrl: { type: String, required: true, trim: true },
    image: { type: String, default: '' },
    mappedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
    mappedStaffName: { type: String, default: '' },
    verificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    remarks: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Project', projectSchema);
