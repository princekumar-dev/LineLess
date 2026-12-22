import { Service, QueueToken } from '../models.js';
import { authorize } from '../lib/auth.js';
import { broadcastEvent } from '../lib/sse.js';
import { predictWaitTime } from '../lib/predictionEngine.js';
import { getTodayDateKey } from './queueHelpers.js';

export async function enrichServicesWithQueueData(services) {
  const dateKey = getTodayDateKey();
  const serviceIds = services.map((s) => s._id);

  const [waitingAgg, servingTokens, completedHistory] = await Promise.all([
    QueueToken.aggregate([
      { $match: { serviceId: { $in: serviceIds }, dateKey, status: 'waiting' } },
      { $group: { _id: '$serviceId', count: { $sum: 1 } } },
    ]),
    QueueToken.find({ serviceId: { $in: serviceIds }, dateKey, status: 'serving' })
      .sort({ calledAt: -1 })
      .select('serviceId tokenNumber counterLabel calledAt')
      .lean(),
    QueueToken.find({ serviceId: { $in: serviceIds }, status: 'completed', serviceDurationSec: { $gt: 0 } })
      .sort({ completedAt: -1 })
      .limit(200)
      .select('serviceId serviceDurationSec completedAt')
      .lean(),
  ]);

  const waitingMap = new Map(waitingAgg.map((w) => [String(w._id), w.count]));
  const servingMap = new Map();
  for (const t of servingTokens) {
    const key = String(t.serviceId);
    if (!servingMap.has(key)) servingMap.set(key, t);
  }
  const historyMap = new Map();
  for (const h of completedHistory) {
    const key = String(h.serviceId);
    if (!historyMap.has(key)) historyMap.set(key, []);
    historyMap.get(key).push(h);
  }

  return services.map((s) => {
    const id = String(s._id);
    const waitingCount = waitingMap.get(id) || 0;
    const serving = servingMap.get(id) || null;
    const prediction = predictWaitTime({
      peopleAhead: waitingCount,
      baseAvgMinutes: s.avgServiceMinutes,
      activeCounters: s.activeCounters,
      completedTokens: historyMap.get(id) || [],
    });

    return {
      ...s,
      id,
      waitingCount,
      currentlyServing: serving ? serving.tokenNumber : null,
      servingCounter: serving ? serving.counterLabel : null,
      prediction,
    };
  });
}

// SCRUM-3: Service Management (SCRUM-15, SCRUM-19, SCRUM-21, SCRUM-22)
export default async function servicesHandler(req, res) {
  // SCRUM-15: View Available Campus Services (public or authenticated)
  if (req.method === 'GET' && req.path === '/') {
    try {
      const includeDisabled = req.query.includeDisabled === 'true';
      const filter = includeDisabled ? {} : { isActive: true };
      const services = await Service.find(filter).sort({ name: 1 }).lean();
      const enriched = await enrichServicesWithQueueData(services);
      return res.json({ success: true, services: enriched });
    } catch (err) {
      console.error('Get services error:', err);
      return res.status(500).json({ success: false, error: 'Failed to fetch campus services' });
    }
  }

  // Admin/Staff mutations
  return authorize('admin', 'staff')(req, res, async () => {
    // SCRUM-19: Add Campus Service
    if (req.method === 'POST' && req.path === '/') {
      try {
        const { name, code, category, description, location, avgServiceMinutes, activeCounters, openingHours } =
          req.body || {};
        if (!name || !code) {
          return res.status(400).json({ success: false, error: 'Service name and token code are required' });
        }
        const normalizedCode = String(code).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        const existing = await Service.findOne({ code: normalizedCode }).lean();
        if (existing) {
          return res.status(409).json({ success: false, error: `Service code "${normalizedCode}" already exists` });
        }

        const service = await Service.create({
          name: String(name).trim(),
          code: normalizedCode,
          category: category || 'Administration',
          description: description ? String(description).trim() : '',
          location: location ? String(location).trim() : '',
          avgServiceMinutes: Math.max(1, Number(avgServiceMinutes) || 5),
          activeCounters: Math.max(1, Number(activeCounters) || 1),
          openingHours: openingHours ? String(openingHours).trim() : '09:00 AM - 05:00 PM',
          createdBy: req.user.id,
        });

        broadcastEvent('service_updated', { action: 'created', serviceId: service._id.toString() });
        return res.status(201).json({ success: true, service: { ...service.toObject(), id: service._id.toString() } });
      } catch (err) {
        console.error('Create service error:', err);
        return res.status(500).json({ success: false, error: 'Failed to add campus service' });
      }
    }

    // SCRUM-21: Update Campus Service
    const idMatch = req.path.match(/^\/([a-fA-F0-9]{24})$/);
    if (req.method === 'PUT' && idMatch) {
      try {
        const { name, category, description, location, avgServiceMinutes, activeCounters, openingHours } =
          req.body || {};
        const update = {};
        if (typeof name === 'string' && name.trim()) update.name = name.trim();
        if (typeof category === 'string') update.category = category;
        if (typeof description === 'string') update.description = description.trim();
        if (typeof location === 'string') update.location = location.trim();
        if (avgServiceMinutes !== undefined) update.avgServiceMinutes = Math.max(1, Number(avgServiceMinutes) || 5);
        if (activeCounters !== undefined) update.activeCounters = Math.max(1, Number(activeCounters) || 1);
        if (typeof openingHours === 'string') update.openingHours = openingHours.trim();

        const service = await Service.findByIdAndUpdate(idMatch[1], update, { new: true }).lean();
        if (!service) return res.status(404).json({ success: false, error: 'Service not found' });

        broadcastEvent('service_updated', { action: 'updated', serviceId: idMatch[1] });
        return res.json({ success: true, service: { ...service, id: String(service._id) } });
      } catch (err) {
        console.error('Update service error:', err);
        return res.status(500).json({ success: false, error: 'Failed to update campus service' });
      }
    }

    // SCRUM-22: Disable / Enable Campus Service
    const toggleMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/toggle$/);
    if (req.method === 'PATCH' && toggleMatch) {
      try {
        const service = await Service.findById(toggleMatch[1]);
        if (!service) return res.status(404).json({ success: false, error: 'Service not found' });
        service.isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !service.isActive;
        await service.save();

        broadcastEvent('service_updated', { action: 'toggled', serviceId: toggleMatch[1], isActive: service.isActive });
        return res.json({ success: true, service: { ...service.toObject(), id: service._id.toString() } });
      } catch (err) {
        console.error('Toggle service error:', err);
        return res.status(500).json({ success: false, error: 'Failed to toggle campus service' });
      }
    }

    return res.status(404).json({ success: false, error: 'Service endpoint not found' });
  });
}
