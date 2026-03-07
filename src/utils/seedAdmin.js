import Admin from '../models/Admin.js';

export const ensureAdminUser = async () => {
  const adminId = 'admin';
  const adminPassword = '12345678';

  let admin = await Admin.findOne({ adminId });

  if (!admin) {
    admin = await Admin.create({
      name: 'System Admin',
      email: 'admin@studentdashboard.local',
      adminId,
      password: adminPassword,
      department: 'Administration',
      blocked: false
    });
    return admin;
  }

  let changed = false;
  if (admin.password !== adminPassword) {
    admin.password = adminPassword;
    changed = true;
  }
  if (changed) {
    await admin.save();
  }

  return admin;
};
