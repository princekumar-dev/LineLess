import QRCode from 'qrcode';
import { Service, QueueCounter, QueueToken } from '../models.js';
import { addSseClient, broadcastEvent } from '../lib/sse.js';
import { predictWaitTime } from '../lib/predictionEngine.js';
import { getTodayDateKey, createAndPushNotification, notifyApproachingStudents } from './queueHelpers.js';

// SCRUM-4 & SCRUM-5: Virtual Queue System & Live Queue Tracking
export default async function queuesHandler(req, res) {
  // SCRUM-29: Real-time SSE Queue Stream
  if (req.method === 'GET' && req.path === '/stream') {
    const cleanup = addSseClient(res, req.user?.id);
    req.on('close', cleanup);
    return;
  }

  // SCRUM-28: Live Queue Board (currently serving + next waiting per active service)
  if (req.method === 'GET' && req.path === '/live') {
    try {
      const dateKey = getTodayDateKey();
      const services = await Service.find({ isActive: true }).sort({ name: 1 }).lean();
      const serviceIds = services.map((s) => s._id);

      const [activeTokens, history] = await Promise.all([
        QueueToken.find({ serviceId: { $in: serviceIds }, dateKey, status: { $in: ['waiting', 'serving'] } })
          .sort({ sequenceNumber: 1 })
          .select('serviceId tokenNumber status counterLabel sequenceNumber joinedAt calledAt')
          .lean(),
        QueueToken.find({ serviceId: { $in: serviceIds }, status: 'completed', serviceDurationSec: { $gt: 0 } })
          .sort({ completedAt: -1 })
          .limit(200)
          .select('serviceId serviceDurationSec completedAt')
          .lean(),
      ]);

      const board = services.map((service) => {
        const sid = String(service._id);
        const tokens = activeTokens.filter((t) => String(t.serviceId) === sid);
        const serving = tokens.filter((t) => t.status === 'serving');
        const waiting = tokens.filter((t) => t.status === 'waiting');
        const serviceHistory = history.filter((h) => String(h.serviceId) === sid);

        const prediction = predictWaitTime({
          peopleAhead: waiting.length,
          baseAvgMinutes: service.avgServiceMinutes,
          activeCounters: service.activeCounters,
          completedTokens: serviceHistory,
        });

        return {
          serviceId: sid,
          name: service.name,
          code: service.code,
          category: service.category,
          location: service.location,
          activeCounters: service.activeCounters,
          currentlyServing: serving[0]?.tokenNumber || null,
          servingTokens: serving.map((t) => ({
            id: String(t._id),
            tokenNumber: t.tokenNumber,
            counterLabel: t.counterLabel,
            calledAt: t.calledAt,
          })),
          waitingCount: waiting.length,
          nextTokens: waiting.slice(0, 5).map((t) => t.tokenNumber),
          prediction,
        };
      });

      return res.json({ success: true, dateKey, board, updatedAt: new Date().toISOString() });
    } catch (err) {
      console.error('Live board error:', err);
      return res.status(500).json({ success: false, error: 'Failed to load live queue board' });
    }
  }

  // SCRUM-23 & SCRUM-24: Join Virtual Queue & Generate Digital Token
  if (req.method === 'POST' && req.path === '/join') {
    try {
      const { serviceId, notes, groupSize } = req.body || {};
      const safeGroupSize = Math.max(1, Math.min(4, Number(groupSize) || 1));
      if (!serviceId) {
        return res.status(400).json({ success: false, error: 'serviceId is required' });
      }

      const service = await Service.findById(serviceId).lean();
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, error: 'Service is unavailable or disabled' });
      }

      const dateKey = getTodayDateKey();
      const existing = await QueueToken.findOne({
        serviceId: service._id,
        userId: req.user.id,
        dateKey,
        status: { $in: ['waiting', 'serving'] },
      }).lean();

      if (existing) {
        return res.status(409).json({
          success: false,
          error: `You already have an active token (${existing.tokenNumber}) for ${service.name}.`,
          tokenId: String(existing._id),
        });
      }

      // Atomic daily counter increment (SCRUM-14)
      const counter = await QueueCounter.findOneAndUpdate(
        { serviceId: service._id, dateKey },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
      );

      const sequenceNumber = counter.seq;
      const tokenNumber = `${service.code}-${String(sequenceNumber).padStart(3, '0')}`;
      const qrData = JSON.stringify({ tokenNumber, serviceCode: service.code, dateKey });
      const qrPayload = await QRCode.toDataURL(qrData, { margin: 1, width: 180 });

      const token = await QueueToken.create({
        serviceId: service._id,
        userId: req.user.id,
        dateKey,
        sequenceNumber,
        tokenNumber,
        status: 'waiting',
        notes: notes ? String(notes).trim().slice(0, 200) : '',
        groupSize: safeGroupSize,
        qrPayload,
      });

      const [peopleAhead, history] = await Promise.all([
        QueueToken.countDocuments({
          serviceId: service._id,
          dateKey,
          status: 'waiting',
          sequenceNumber: { $lt: sequenceNumber },
        }),
        QueueToken.find({ serviceId: service._id, status: 'completed', serviceDurationSec: { $gt: 0 } })
          .sort({ completedAt: -1 })
          .limit(30)
          .select('serviceDurationSec completedAt')
          .lean(),
      ]);

      const prediction = predictWaitTime({
        peopleAhead,
        baseAvgMinutes: service.avgServiceMinutes,
        activeCounters: service.activeCounters,
        completedTokens: history,
      });

      await createAndPushNotification({
        userId: req.user.id,
        tokenId: token._id,
        serviceId: service._id,
        type: 'token_joined',
        title: `Joined ${service.name}`,
        message: `Your digital token is ${tokenNumber}. Estimated wait: ~${prediction.estimatedMinutes} min.`,
      });

      broadcastEvent('token_joined', {
        serviceId: String(service._id),
        tokenNumber,
        dateKey,
      });

      return res.status(201).json({
        success: true,
        token: {
          ...token.toObject(),
          id: token._id.toString(),
          serviceName: service.name,
          serviceCode: service.code,
          location: service.location,
          peopleAhead,
          position: peopleAhead + 1,
          prediction,
        },
      });
    } catch (err) {
      console.error('Join queue error:', err);
      return res.status(500).json({ success: false, error: 'Failed to join virtual queue' });
    }
  }

  // SCRUM-26 & SCRUM-27: View Student's Queue Status, Live Position & Token History
  if (req.method === 'GET' && req.path === '/my') {
    try {
      const dateKey = getTodayDateKey();
      const tokens = await QueueToken.find({ userId: req.user.id })
        .populate('serviceId', 'name code category location avgServiceMinutes activeCounters requiredDocs isActive')
        .sort({ joinedAt: -1 })
        .limit(40)
        .lean();

      const activeTokens = [];
      const historyTokens = [];

      for (const t of tokens) {
        const svc = t.serviceId;
        if (!svc) continue;

        if (t.status === 'waiting' || t.status === 'serving') {
          const [peopleAhead, currentServing, history] = await Promise.all([
            t.status === 'waiting'
              ? QueueToken.countDocuments({
                  serviceId: svc._id,
                  dateKey: t.dateKey,
                  status: 'waiting',
                  sequenceNumber: { $lt: t.sequenceNumber },
                })
              : 0,
            QueueToken.findOne({ serviceId: svc._id, dateKey: t.dateKey, status: 'serving' })
              .sort({ calledAt: -1 })
              .select('tokenNumber counterLabel')
              .lean(),
            QueueToken.find({ serviceId: svc._id, status: 'completed', serviceDurationSec: { $gt: 0 } })
              .sort({ completedAt: -1 })
              .limit(30)
              .select('serviceDurationSec completedAt')
              .lean(),
          ]);

          const prediction =
            t.status === 'serving'
              ? { estimatedMinutes: 0, confidence: 'high', method: 'serving_now' }
              : predictWaitTime({
                  peopleAhead,
                  baseAvgMinutes: svc.avgServiceMinutes,
                  activeCounters: svc.activeCounters,
                  completedTokens: history,
                });

          activeTokens.push({
            id: String(t._id),
            tokenNumber: t.tokenNumber,
            status: t.status,
            dateKey: t.dateKey,
            counterLabel: t.counterLabel,
            notes: t.notes,
            qrPayload: t.qrPayload,
            joinedAt: t.joinedAt,
            calledAt: t.calledAt,
            graceExpiresAt: t.graceExpiresAt || null,
            snoozeCount: t.snoozeCount || 0,
            groupSize: t.groupSize || 1,
            peopleAhead,
            position: t.status === 'serving' ? 0 : peopleAhead + 1,
            currentlyServing: currentServing?.tokenNumber || null,
            prediction,
            service: {
              id: String(svc._id),
              name: svc.name,
              code: svc.code,
              category: svc.category,
              location: svc.location,
              requiredDocs: svc.requiredDocs || [],
            },
          });
        } else {
          historyTokens.push({
            id: String(t._id),
            tokenNumber: t.tokenNumber,
            status: t.status,
            dateKey: t.dateKey,
            joinedAt: t.joinedAt,
            calledAt: t.calledAt,
            completedAt: t.completedAt,
            cancelledAt: t.cancelledAt,
            waitDurationSec: t.waitDurationSec,
            serviceDurationSec: t.serviceDurationSec,
            rating: t.rating || null,
            service: {
              id: String(svc._id),
              name: svc.name,
              code: svc.code,
              category: svc.category,
              location: svc.location,
            },
          });
        }
      }

      return res.json({ success: true, dateKey, activeTokens, historyTokens });
    } catch (err) {
      console.error('Get my queue error:', err);
      return res.status(500).json({ success: false, error: 'Failed to load your queue status' });
    }
  }

  // SCRUM-25: Cancel Queue Entry
  const cancelMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/cancel$/);
  if (req.method === 'POST' && cancelMatch) {
    try {
      const token = await QueueToken.findById(cancelMatch[1]);
      if (!token) return res.status(404).json({ success: false, error: 'Token not found' });

      if (String(token.userId) !== req.user.id && !['admin', 'staff'].includes(req.user.role)) {
        return res.status(403).json({ success: false, error: 'You can only cancel your own queue entry' });
      }
      if (!['waiting', 'serving'].includes(token.status)) {
        return res.status(400).json({ success: false, error: `Token is already ${token.status}` });
      }

      token.status = 'cancelled';
      token.cancelledAt = new Date();
      await token.save();

      const service = await Service.findById(token.serviceId).lean();
      if (service) {
        await createAndPushNotification({
          userId: token.userId,
          tokenId: token._id,
          serviceId: service._id,
          type: 'token_cancelled',
          title: `Token ${token.tokenNumber} cancelled`,
          message: `You left the queue for ${service.name}.`,
        });
        await notifyApproachingStudents(service, token.dateKey);
      }

      broadcastEvent('token_cancelled', {
        serviceId: String(token.serviceId),
        tokenNumber: token.tokenNumber,
        dateKey: token.dateKey,
      });

      return res.json({ success: true, token: { ...token.toObject(), id: token._id.toString() } });
    } catch (err) {
      console.error('Cancel token error:', err);
      return res.status(500).json({ success: false, error: 'Failed to cancel queue entry' });
    }
  }

  // Snooze / Step Back 2 spots without losing your queue spot
  const snoozeMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/snooze$/);
  if (req.method === 'POST' && snoozeMatch) {
    try {
      const token = await QueueToken.findById(snoozeMatch[1]);
      if (!token) return res.status(404).json({ success: false, error: 'Token not found' });
      if (String(token.userId) !== req.user.id) {
        return res.status(403).json({ success: false, error: 'You can only snooze your own token' });
      }
      if (token.status !== 'waiting') {
        return res.status(400).json({ success: false, error: 'Only waiting tokens can be snoozed' });
      }
      if ((token.snoozeCount || 0) >= 2) {
        return res.status(400).json({ success: false, error: 'Maximum 2 snoozes reached for this token' });
      }

      const behind = await QueueToken.find({
        serviceId: token.serviceId,
        dateKey: token.dateKey,
        status: 'waiting',
        sequenceNumber: { $gt: token.sequenceNumber },
      })
        .sort({ sequenceNumber: 1 })
        .limit(2);

      if (behind.length === 0) {
        return res.status(400).json({ success: false, error: 'No one behind you to swap with yet' });
      }

      const originalSeq = token.sequenceNumber;
      const targetSeqs = behind.map((b) => b.sequenceNumber);
      token.sequenceNumber = targetSeqs[targetSeqs.length - 1];
      token.snoozeCount = (token.snoozeCount || 0) + 1;
      for (let i = 0; i < behind.length; i += 1) {
        behind[i].sequenceNumber = i === 0 ? originalSeq : targetSeqs[i - 1];
        await behind[i].save();
      }
      await token.save();

      const service = await Service.findById(token.serviceId).lean();
      if (service) await notifyApproachingStudents(service, token.dateKey);

      broadcastEvent('token_snoozed', {
        serviceId: String(token.serviceId),
        tokenNumber: token.tokenNumber,
        dateKey: token.dateKey,
      });

      return res.json({
        success: true,
        message: `${token.tokenNumber} stepped back ${behind.length} spot${behind.length > 1 ? 's' : ''}.`,
        snoozeCount: token.snoozeCount,
      });
    } catch (err) {
      console.error('Snooze error:', err);
      return res.status(500).json({ success: false, error: 'Failed to snooze token' });
    }
  }

  // 1-Tap Speed Feedback Rating after completion
  const feedbackMatch = req.path.match(/^\/([a-fA-F0-9]{24})\/feedback$/);
  if (req.method === 'POST' && feedbackMatch) {
    try {
      const { rating, comment } = req.body || {};
      if (!['fast', 'okay', 'slow'].includes(rating)) {
        return res.status(400).json({ success: false, error: 'Rating must be fast, okay, or slow' });
      }
      const token = await QueueToken.findById(feedbackMatch[1]);
      if (!token) return res.status(404).json({ success: false, error: 'Token not found' });
      if (String(token.userId) !== req.user.id) {
        return res.status(403).json({ success: false, error: 'You can only rate your own token' });
      }
      if (token.status !== 'completed') {
        return res.status(400).json({ success: false, error: 'Only completed tokens can be rated' });
      }
      token.rating = rating;
      token.ratingComment = typeof comment === 'string' ? comment.trim().slice(0, 200) : '';
      await token.save();
      return res.json({ success: true, message: 'Thanks for rating your queue experience!' });
    } catch (err) {
      console.error('Feedback error:', err);
      return res.status(500).json({ success: false, error: 'Failed to submit feedback' });
    }
  }

  return res.status(404).json({ success: false, error: 'Queue endpoint not found' });
}
