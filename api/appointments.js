import { Appointment, Service } from '../models.js';
import { getTodayDateKey } from './queueHelpers.js';

const DEFAULT_SLOTS = [
  '09:00', '09:15', '09:30', '09:45',
  '10:00', '10:15', '10:30', '10:45',
  '11:00', '11:15', '11:30', '11:45',
  '13:00', '13:15', '13:30', '13:45',
  '14:00', '14:15', '14:30', '14:45',
  '15:00', '15:15', '15:30', '15:45',
  '16:00', '16:15', '16:30',
];

export default async function appointmentsHandler(req, res) {
  // GET /api/appointments/slots?serviceId=...&dateKey=...
  if (req.method === 'GET' && req.path === '/slots') {
    const serviceId = req.query.serviceId;
    const dateKey = req.query.dateKey || getTodayDateKey();
    if (!serviceId) return res.status(400).json({ success: false, error: 'serviceId is required' });

    const service = await Service.findById(serviceId).lean();
    if (!service) return res.status(404).json({ success: false, error: 'Service not found' });

    const booked = await Appointment.find({ serviceId, dateKey, status: 'booked' }).select('slotTime').lean();
    const counts = new Map();
    for (const b of booked) counts.set(b.slotTime, (counts.get(b.slotTime) || 0) + 1);
    const capacity = Math.max(1, service.activeCounters || 1);

    return res.json({
      success: true,
      dateKey,
      slots: DEFAULT_SLOTS.map((time) => ({
        time,
        bookedCount: counts.get(time) || 0,
        capacity,
        available: (counts.get(time) || 0) < capacity,
      })),
    });
  }

  // GET /api/appointments/my
  if (req.method === 'GET' && req.path === '/my') {
    const items = await Appointment.find({ userId: req.user.id, status: 'booked' })
      .populate('serviceId', 'name code location')
      .sort({ dateKey: 1, slotTime: 1 })
      .lean();
    return res.json({
      success: true,
      appointments: items.map((a) => ({
        id: String(a._id),
        dateKey: a.dateKey,
        slotTime: a.slotTime,
        status: a.status,
        notes: a.notes,
        service: a.serviceId ? { id: String(a.serviceId._id), name: a.serviceId.name, code: a.serviceId.code, location: a.serviceId.location } : null,
      })),
    });
  }

  // POST /api/appointments — Book a 15-min slot
  if (req.method === 'POST' && req.path === '/') {
    const { serviceId, slotTime, dateKey, notes } = req.body || {};
    if (!serviceId || !slotTime) {
      return res.status(400).json({ success: false, error: 'serviceId and slotTime are required' });
    }
    const targetDate = dateKey || getTodayDateKey();
    const service = await Service.findById(serviceId).lean();
    if (!service || !service.isActive) {
      return res.status(404).json({ success: false, error: 'Service unavailable' });
    }
    const existing = await Appointment.findOne({ serviceId, userId: req.user.id, dateKey: targetDate, slotTime, status: 'booked' }).lean();
    if (existing) {
      return res.status(409).json({ success: false, error: 'You already booked this slot' });
    }
    const bookedCount = await Appointment.countDocuments({ serviceId, dateKey: targetDate, slotTime, status: 'booked' });
    if (bookedCount >= Math.max(1, service.activeCounters || 1)) {
      return res.status(409).json({ success: false, error: 'That slot is full — pick another time' });
    }
    const appt = await Appointment.create({
      serviceId,
      userId: req.user.id,
      dateKey: targetDate,
      slotTime,
      notes: notes ? String(notes).trim().slice(0, 140) : '',
    });
    return res.status(201).json({
      success: true,
      message: `Reserved ${service.name} slot at ${slotTime} (${targetDate}).`,
      appointment: { id: String(appt._id), dateKey: targetDate, slotTime, status: appt.status },
    });
  }

  // DELETE /api/appointments/:id
  const idMatch = req.path.match(/^\/([a-fA-F0-9]{24})$/);
  if (req.method === 'DELETE' && idMatch) {
    const appt = await Appointment.findOneAndUpdate(
      { _id: idMatch[1], userId: req.user.id },
      { status: 'cancelled' },
      { new: true }
    );
    if (!appt) return res.status(404).json({ success: false, error: 'Appointment not found' });
    return res.json({ success: true, message: 'Appointment cancelled.' });
  }

  return res.status(404).json({ success: false, error: 'Appointment endpoint not found' });
}
