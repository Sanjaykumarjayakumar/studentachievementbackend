import mongoose from 'mongoose';

const certificateSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    studentName: { type: String, default: 'Student' },
    rollNo: { type: String, default: 'N/A' },
    name: { type: String, required: true, trim: true },
    issuingOrg: { type: String, required: true, trim: true },
    issueDate: { type: String, required: true },
    expiryDate: { type: String, default: '' },
    credentialField: { type: String, default: '' },
    certificatePdf: { type: String, required: true },
    certificatePdfName: { type: String, default: '' },
    mappedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
    mappedStaffName: { type: String, default: '' },
    verificationStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    remarks: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('Certificate', certificateSchema);
