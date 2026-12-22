import { Announcement } from '../models.js';
import { authorize } from '../lib/auth.js';
import { broadcastEvent } from '../lib/sse.js';

export default async function announcementsHandler(req, res) {
  if (req.method === 'GET' && req.path === '/') {
    const items = await Announcement.find().sort({ createdAt: -1 }).limit(5).lean();
    return res.json({
      success: true,
      announcements: items.map((a) => ({ ...a, id: String(a._id) })),
    });
  }

  return authorize('admin', 'staff')(req, res, async () => {
    if (req.method === 'POST' && req.path === '/') {
      const { message, tone } = req.body || {};
      if (!message || !String(message).trim()) {
        return res.status(400).json({ success: false, error: 'Announcement message is required' });
      }
      const item = await Announcement.create({
        message: String(message).trim().slice(0, 220),
        tone: ['info', 'warning', 'urgent'].includes(tone) ? tone : 'info',
        createdBy: req.user.id,
      });
      broadcastEvent('announcement_updated', { id: String(item._id) });
      return res.status(201).json({ success: true, announcement: { ...item.toObject(), id: String(item._id) } });
    }

    const delMatch = req.path.match(/^\/([a-fA-F0-9]{24})$/);
    if (req.method === 'DELETE' && delMatch) {
      await Announcement.findByIdAndDelete(delMatch[1]);
      broadcastEvent('announcement_updated', { deleted: delMatch[1] });
      return res.json({ success: true });
    }

    return res.status(404).json({ success: false, error: 'Announcement endpoint not found' });
  });
}
