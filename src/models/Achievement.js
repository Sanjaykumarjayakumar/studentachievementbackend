import mongoose from 'mongoose';

const achievementSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    studentName: { type: String, default: 'Student' },
    rollNo: { type: String, default: 'N/A' },
    title: { type: String, required: true, trim: true },
    organizingBody: { type: String, required: true, trim: true },
    date: { type: String, required: true },
    endDate: { type: String, default: '' },
    description: { type: String, required: true },
    category: { type: String, default: 'student achievement dashboard project' },
    achievementPdfName: { type: String, default: '' },
    achievementPdfData: { type: String, required: true },
    mappedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
    mappedStaffName: { type: String, default: '' },
    verificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    remarks: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Achievement', achievementSchema);
