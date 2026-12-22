import { Notification } from '../models.js';

// SCRUM-7: Notification System (SCRUM-17, SCRUM-36)
export default async function notificationsHandler(req, res) {
  if (req.method === 'GET' && req.path === '/') {
    const notifications = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
    return res.json({
      success: true,
      unreadCount,
      notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
    });
  }

  if (req.method === 'GET' && req.path === '/count') {
    const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
    return res.json({ success: true, unreadCount });
  }

  if (req.method === 'PATCH' && req.path === '/read-all') {
    await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
    return res.json({ success: true });
  }

  const readMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/read$/);
  if (req.method === 'PATCH' && readMatch) {
    await Notification.findOneAndUpdate({ _id: readMatch[1], userId: req.user.id }, { read: true });
    return res.json({ success: true });
  }

  return res.status(404).json({ success: false, error: 'Notification endpoint not found' });
}
