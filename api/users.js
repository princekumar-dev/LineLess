import { User } from '../models.js';
import { authorize, invalidateAuthCache } from '../lib/auth.js';

// SCRUM-11: User Management
export default async function usersHandler(req, res) {
  if (req.method === 'GET' && req.path === '/me') {
    const user = await User.findById(req.user.id).select('-password -resetTokenHash -resetTokenExpiresAt').lean();
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    return res.json({ success: true, user: { ...user, id: user._id.toString() } });
  }

  if (req.method === 'PATCH' && req.path === '/me') {
    const { name, studentId, department, phoneNumber, classSchedule } = req.body || {};
    const update = {};
    if (typeof name === 'string' && name.trim()) update.name = name.trim();
    if (typeof studentId === 'string') update.studentId = studentId.trim();
    if (typeof department === 'string') update.department = department.trim();
    if (typeof phoneNumber === 'string') update.phoneNumber = phoneNumber.trim();
    if (Array.isArray(classSchedule)) {
      update.classSchedule = classSchedule
        .filter((c) => c && c.label && c.startTime && c.endTime)
        .slice(0, 12)
        .map((c) => ({
          label: String(c.label).trim().slice(0, 40),
          startTime: String(c.startTime).trim(),
          endTime: String(c.endTime).trim(),
        }));
    }
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true })
      .select('-password -resetTokenHash -resetTokenExpiresAt')
      .lean();
    invalidateAuthCache(req.user.id);
    return res.json({ success: true, user: { ...user, id: user._id.toString() } });
  }

  // Admin-only user management
  return authorize('admin')(req, res, async () => {
    if (req.method === 'GET' && req.path === '/') {
      const users = await User.find()
        .select('-password -resetTokenHash -resetTokenExpiresAt')
        .sort({ createdAt: -1 })
        .lean();
      return res.json({
        success: true,
        users: users.map((u) => ({ ...u, id: u._id.toString() })),
      });
    }

    const roleMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/role$/);
    if (req.method === 'PATCH' && roleMatch) {
      const { role } = req.body || {};
      if (!['student', 'staff', 'admin'].includes(role)) {
        return res.status(400).json({ success: false, error: 'Invalid role' });
      }
      const user = await User.findByIdAndUpdate(roleMatch[1], { role }, { new: true })
        .select('-password -resetTokenHash -resetTokenExpiresAt')
        .lean();
      if (!user) return res.status(404).json({ success: false, error: 'User not found' });
      invalidateAuthCache(roleMatch[1]);
      return res.json({ success: true, user: { ...user, id: user._id.toString() } });
    }

    const statusMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/status$/);
    if (req.method === 'PATCH' && statusMatch) {
      const { isActive } = req.body || {};
      const user = await User.findByIdAndUpdate(statusMatch[1], { isActive: Boolean(isActive) }, { new: true })
        .select('-password -resetTokenHash -resetTokenExpiresAt')
        .lean();
      if (!user) return res.status(404).json({ success: false, error: 'User not found' });
      invalidateAuthCache(statusMatch[1]);
      return res.json({ success: true, user: { ...user, id: user._id.toString() } });
    }

    return res.status(404).json({ success: false, error: 'User endpoint not found' });
  });
}
