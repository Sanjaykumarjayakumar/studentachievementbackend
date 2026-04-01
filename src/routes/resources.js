import express from 'express';
import Achievement from '../models/Achievement.js';
import Internship from '../models/Internship.js';
import Certificate from '../models/Certificate.js';
import Project from '../models/Project.js';
import Student from '../models/Student.js';
import Staff from '../models/Staff.js';

const router = express.Router();

const resources = {
  achievements: Achievement,
  internships: Internship,
  certificates: Certificate,
  projects: Project
};

const isValidStatus = (status) => ['pending', 'verified', 'rejected'].includes(status);

for (const [path, Model] of Object.entries(resources)) {
  router.get(`/${path}`, async (req, res) => {
    try {
      const { studentId, mappedStaffId, page = 1, limit = 10 } = req.query;
      const query = {};
      if (studentId) query.studentId = studentId;
      if (mappedStaffId) query.mappedStaffId = mappedStaffId;
      const pageNum = parseInt(page, 10);
      const limitNum = parseInt(limit, 10);
      const skip = (pageNum - 1) * limitNum;
      const total = await Model.countDocuments(query);
      const items = await Model.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean();
      res.json({
        items: items.map((item) => ({ ...item, id: item._id.toString() })),
        totalPages: Math.ceil(total / limitNum),
        total
      });
    } catch (error) {
      res.status(500).json({ message: `Unable to fetch ${path}`, error: error.message });
    }
  });

  router.get(`/${path}/:id`, async (req, res) => {
    try {
      const item = await Model.findById(req.params.id).lean();
      if (!item) {
        return res.status(404).json({ message: 'Item not found' });
      }
      return res.json({ ...item, id: item._id.toString() });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to fetch item', error: error.message });
    }
  });

  router.post(`/${path}`, async (req, res) => {
    try {
      const studentId = String(req.body.studentId || '').trim();
      const incomingRollNo = String(req.body.rollNo || '').trim();
      if (!studentId) {
        return res.status(400).json({ message: 'studentId is required' });
      }

      const student = await Student.findById(studentId).lean();
      if (!student) {
        return res.status(400).json({ message: 'Invalid studentId' });
      }
      if (!student.mappedStaffId) {
        return res.status(400).json({ message: 'Please map a staff in profile before creating request' });
      }
      const mappedStaff = await Staff.findById(student.mappedStaffId).lean();
      if (!mappedStaff) {
        return res.status(400).json({ message: 'Mapped staff not found. Please remap in profile.' });
      }

      if (path === 'projects') {
        const projectUrl = String(req.body.projectUrl || '').trim();
        const githubUrl = String(req.body.githubUrl || '').trim();
        if (!projectUrl || !githubUrl) {
          return res.status(400).json({ message: 'Project URL and GitHub URL are required' });
        }
      }

      if (path === 'internships') {
        const startDate = String(req.body.startDate || '').trim();
        const endDate = String(req.body.endDate || '').trim();
        if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
          return res.status(400).json({ message: 'End date must be after the start date' });
        }
      }

      if (incomingRollNo && student.rollNo !== incomingRollNo) {
        return res.status(403).json({ message: 'Roll No does not match student account' });
      }

      const created = await Model.create({
        ...req.body,
        studentId: student._id,
        studentName: student.name,
        rollNo: student.rollNo,
        mappedStaffId: mappedStaff._id,
        mappedStaffName: mappedStaff.name
      });
      return res.status(201).json({ ...created.toObject(), id: created._id.toString() });
    } catch (error) {
      return res.status(400).json({ message: `Unable to create ${path.slice(0, -1)}`, error: error.message });
    }
  });

  router.patch(`/${path}/:id/status`, async (req, res) => {
    try {
      const { status, remarks = '' } = req.body;
      if (!isValidStatus(status)) {
        return res.status(400).json({ message: 'Invalid status value' });
      }
      const updated = await Model.findByIdAndUpdate(
        req.params.id,
        { verificationStatus: status, remarks },
        { new: true }
      ).lean();

      if (!updated) {
        return res.status(404).json({ message: 'Item not found' });
      }

      return res.json({ ...updated, id: updated._id.toString() });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to update status', error: error.message });
    }
  });

  router.delete(`/${path}/:id`, async (req, res) => {
    try {
      const actorStudentId = String(req.query.studentId || '').trim();
      if (!actorStudentId) {
        return res.status(400).json({ message: 'studentId is required to delete request' });
      }

      const item = await Model.findById(req.params.id).lean();
      if (!item) {
        return res.status(404).json({ message: 'Item not found' });
      }

      if (String(item.studentId) !== actorStudentId) {
        return res.status(403).json({ message: 'You can only delete your own request' });
      }

      await Model.findByIdAndDelete(req.params.id);
      return res.json({ message: 'Request deleted' });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to delete item', error: error.message });
    }
  });
}

router.get('/health', (_req, res) => {
  res.json({ ok: true });
});

export default router;
