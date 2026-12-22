import { Service, QueueToken } from '../models.js';
import { authorize } from '../lib/auth.js';
import { broadcastEvent } from '../lib/sse.js';
import { getTodayDateKey, createAndPushNotification, notifyApproachingStudents } from './queueHelpers.js';
import { predictWaitTime } from '../lib/predictionEngine.js';

// SCRUM-8: Admin Dashboard & Reports (SCRUM-18, SCRUM-20, SCRUM-37, SCRUM-38, SCRUM-39, SCRUM-40)
export default async function adminHandler(req, res) {
  return authorize('admin', 'staff')(req, res, async () => {
    // SCRUM-37: View Active Queues
    if (req.method === 'GET' && req.path === '/queues') {
      try {
        const dateKey = getTodayDateKey();
        const services = await Service.find().sort({ name: 1 }).lean();
        const activeTokens = await QueueToken.find({
          dateKey,
          status: { $in: ['waiting', 'serving'] },
        })
          .populate('userId', 'name email studentId department')
          .sort({ sequenceNumber: 1 })
          .lean();

        const queues = services.map((s) => {
          const sid = String(s._id);
          const tokens = activeTokens.filter((t) => String(t.serviceId) === sid);
          return {
            service: { ...s, id: sid },
            serving: tokens
              .filter((t) => t.status === 'serving')
              .map((t) => ({
                id: String(t._id),
                tokenNumber: t.tokenNumber,
                counterLabel: t.counterLabel,
                calledAt: t.calledAt,
                notes: t.notes,
                student: t.userId,
              })),
            waiting: tokens
              .filter((t) => t.status === 'waiting')
              .map((t) => ({
                id: String(t._id),
                tokenNumber: t.tokenNumber,
                joinedAt: t.joinedAt,
                notes: t.notes,
                student: t.userId,
              })),
          };
        });

        return res.json({ success: true, dateKey, queues });
      } catch (err) {
        console.error('Admin queues error:', err);
        return res.status(500).json({ success: false, error: 'Failed to load active queues' });
      }
    }

    // Multi-Counter Load Balancing: open/close counters live
    const countersMatch = req.path.match(/^\/services\/([a-fA-F0-9]{24})\/counters$/);
    if (req.method === 'PATCH' && countersMatch) {
      try {
        const list = Array.isArray(req.body?.openCounters)
          ? req.body.openCounters.map((c) => String(c).trim()).filter(Boolean)
          : [];
        if (list.length === 0) {
          return res.status(400).json({ success: false, error: 'At least 1 counter must remain open' });
        }
        const service = await Service.findByIdAndUpdate(
          countersMatch[1],
          { openCounters: list, activeCounters: list.length },
          { new: true }
        ).lean();
        if (!service) return res.status(404).json({ success: false, error: 'Service not found' });
        broadcastEvent('service_updated', { action: 'counters', serviceId: countersMatch[1], openCounters: list });
        return res.json({ success: true, service: { ...service, id: String(service._id) } });
      } catch (err) {
        console.error('Update counters error:', err);
        return res.status(500).json({ success: false, error: 'Failed to update open counters' });
      }
    }

    // SCRUM-38: Call Next Token
    const callNextMatch = req.path.match(/^\/services\/([a-fA-F0-9]{24})\/call-next$/);
    if (req.method === 'POST' && callNextMatch) {
      try {
        const service = await Service.findById(callNextMatch[1]).lean();
        if (!service) return res.status(404).json({ success: false, error: 'Service not found' });

        const dateKey = getTodayDateKey();
        const counterLabel = String(req.body?.counterLabel || 'Counter 1').trim();

        const nextToken = await QueueToken.findOne({
          serviceId: service._id,
          dateKey,
          status: 'waiting',
        }).sort({ sequenceNumber: 1 });

        if (!nextToken) {
          return res.status(404).json({ success: false, error: 'No waiting tokens in this queue' });
        }

        const now = new Date();
        nextToken.status = 'serving';
        nextToken.counterLabel = counterLabel;
        nextToken.calledAt = now;
        nextToken.graceExpiresAt = new Date(now.getTime() + 90 * 1000); // 90s no-show grace timer
        nextToken.waitDurationSec = Math.max(0, Math.round((now - nextToken.joinedAt) / 1000));
        nextToken.calledNotified = true;
        await nextToken.save();

        // SCRUM-35: Notify When Token Is Called
        await createAndPushNotification({
          userId: nextToken.userId,
          tokenId: nextToken._id,
          serviceId: service._id,
          type: 'token_called',
          title: `Now serving ${nextToken.tokenNumber}!`,
          message: `Please proceed to ${counterLabel} at ${service.name}${service.location ? ` (${service.location})` : ''}.`,
        });

        // SCRUM-34: Notify upcoming students
        await notifyApproachingStudents(service, dateKey);

        broadcastEvent('token_called', {
          serviceId: String(service._id),
          tokenNumber: nextToken.tokenNumber,
          counterLabel,
          dateKey,
        });

        return res.json({ success: true, token: { ...nextToken.toObject(), id: nextToken._id.toString() } });
      } catch (err) {
        console.error('Call next error:', err);
        return res.status(500).json({ success: false, error: 'Failed to call next token' });
      }
    }

    // SCRUM-39: Mark Token as Completed
    const completeMatch = req.path.match(/^\/tokens\/([a-fA-F0-9]{24})\/complete$/);
    if (req.method === 'POST' && completeMatch) {
      try {
        const token = await QueueToken.findById(completeMatch[1]);
        if (!token) return res.status(404).json({ success: false, error: 'Token not found' });
        if (!['serving', 'waiting'].includes(token.status)) {
          return res.status(400).json({ success: false, error: `Token is already ${token.status}` });
        }

        const now = new Date();
        token.status = 'completed';
        token.completedAt = now;
        if (token.calledAt) {
          token.serviceDurationSec = Math.max(15, Math.round((now - token.calledAt) / 1000));
        } else {
          token.waitDurationSec = Math.max(0, Math.round((now - token.joinedAt) / 1000));
          token.serviceDurationSec = 180;
        }
        await token.save();

        const service = await Service.findById(token.serviceId).lean();
        if (service) {
          await createAndPushNotification({
            userId: token.userId,
            tokenId: token._id,
            serviceId: service._id,
            type: 'token_completed',
            title: `Token ${token.tokenNumber} completed`,
            message: `Thank you for using LineLess at ${service.name}.`,
          });
        }

        broadcastEvent('token_completed', {
          serviceId: String(token.serviceId),
          tokenNumber: token.tokenNumber,
          dateKey: token.dateKey,
        });

        // Automatic Queue Progression: advance next waiting token seamlessly if requested (default true)
        let autoCalledToken = null;
        if (req.body?.autoAdvance !== false && service) {
          const nextWaiting = await QueueToken.findOne({
            serviceId: service._id,
            dateKey: token.dateKey,
            status: 'waiting',
          }).sort({ sequenceNumber: 1 });

          if (nextWaiting) {
            const callTime = new Date();
            const assignedCounter = token.counterLabel || service.openCounters?.[0] || 'Counter 1';
            nextWaiting.status = 'serving';
            nextWaiting.counterLabel = assignedCounter;
            nextWaiting.calledAt = callTime;
            nextWaiting.graceExpiresAt = new Date(callTime.getTime() + 90 * 1000);
            nextWaiting.waitDurationSec = Math.max(0, Math.round((callTime - nextWaiting.joinedAt) / 1000));
            nextWaiting.calledNotified = true;
            await nextWaiting.save();

            await createAndPushNotification({
              userId: nextWaiting.userId,
              tokenId: nextWaiting._id,
              serviceId: service._id,
              type: 'token_called',
              title: `Now serving ${nextWaiting.tokenNumber}!`,
              message: `Please proceed to ${assignedCounter} at ${service.name}.`,
            });
            await notifyApproachingStudents(service, token.dateKey);

            broadcastEvent('token_called', {
              serviceId: String(service._id),
              tokenNumber: nextWaiting.tokenNumber,
              counterLabel: assignedCounter,
              dateKey: token.dateKey,
            });
            autoCalledToken = { id: nextWaiting._id.toString(), tokenNumber: nextWaiting.tokenNumber, counterLabel: assignedCounter };
          }
        }

        return res.json({
          success: true,
          token: { ...token.toObject(), id: token._id.toString() },
          autoCalledToken,
        });
      } catch (err) {
        console.error('Complete token error:', err);
        return res.status(500).json({ success: false, error: 'Failed to complete token' });
      }
    }

    // SCRUM-40: Skip Queue Token
    const skipMatch = req.path.match(/^\/tokens\/([a-fA-F0-9]{24})\/skip$/);
    if (req.method === 'POST' && skipMatch) {
      try {
        const token = await QueueToken.findById(skipMatch[1]);
        if (!token) return res.status(404).json({ success: false, error: 'Token not found' });
        if (!['serving', 'waiting'].includes(token.status)) {
          return res.status(400).json({ success: false, error: `Token is already ${token.status}` });
        }

        token.status = 'skipped';
        await token.save();

        const service = await Service.findById(token.serviceId).lean();
        if (service) {
          await createAndPushNotification({
            userId: token.userId,
            tokenId: token._id,
            serviceId: service._id,
            type: 'token_skipped',
            title: `Token ${token.tokenNumber} was skipped`,
            message: `You were skipped at ${service.name}. Re-join the queue if you still need assistance.`,
          });
          await notifyApproachingStudents(service, token.dateKey);
        }

        broadcastEvent('token_skipped', {
          serviceId: String(token.serviceId),
          tokenNumber: token.tokenNumber,
          dateKey: token.dateKey,
        });

        return res.json({ success: true, token: { ...token.toObject(), id: token._id.toString() } });
      } catch (err) {
        console.error('Skip token error:', err);
        return res.status(500).json({ success: false, error: 'Failed to skip token' });
      }
    }

    // QR / Manual Token Check-In by tokenNumber (e.g. FEE-001)
    if (req.method === 'POST' && req.path === '/tokens/checkin') {
      try {
        const rawCode = String(req.body?.tokenNumber || '').trim().toUpperCase();
        if (!rawCode) {
          return res.status(400).json({ success: false, error: 'Token number is required' });
        }
        const dateKey = getTodayDateKey();
        const token = await QueueToken.findOne({
          tokenNumber: rawCode,
          dateKey,
          status: { $in: ['waiting', 'serving'] },
        });
        if (!token) {
          return res.status(404).json({ success: false, error: `No active token found for ${rawCode}` });
        }
        const now = new Date();
        if (token.status === 'waiting') {
          token.status = 'serving';
          token.calledAt = now;
          token.graceExpiresAt = new Date(now.getTime() + 90 * 1000);
          token.counterLabel = String(req.body?.counterLabel || 'Counter 1').trim();
          token.waitDurationSec = Math.max(0, Math.round((now - token.joinedAt) / 1000));
          await token.save();
          broadcastEvent('token_called', { serviceId: String(token.serviceId), tokenNumber: token.tokenNumber, counterLabel: token.counterLabel, dateKey });
          return res.json({ success: true, action: 'serving', message: `${token.tokenNumber} checked in and now serving!`, token });
        }
        token.status = 'completed';
        token.completedAt = now;
        token.serviceDurationSec = token.calledAt ? Math.max(15, Math.round((now - token.calledAt) / 1000)) : 180;
        await token.save();
        broadcastEvent('token_completed', { serviceId: String(token.serviceId), tokenNumber: token.tokenNumber, dateKey });
        return res.json({ success: true, action: 'completed', message: `${token.tokenNumber} verified & completed!`, token });
      } catch (err) {
        console.error('QR check-in error:', err);
        return res.status(500).json({ success: false, error: 'Check-in failed' });
      }
    }

    // CSV Analytics Export
    if (req.method === 'GET' && req.path === '/analytics/export.csv') {
      try {
        const tokens = await QueueToken.find()
          .populate('serviceId', 'name code')
          .sort({ joinedAt: -1 })
          .limit(2000)
          .lean();
        const header = 'Token,Service,Code,Status,GroupSize,Snoozes,Rating,WaitSec,ServiceSec,JoinedAt\n';
        const rows = tokens.map((t) =>
          [
            t.tokenNumber,
            `"${(t.serviceId?.name || '').replace(/"/g, '""')}"`,
            t.serviceId?.code || '',
            t.status,
            t.groupSize || 1,
            t.snoozeCount || 0,
            t.rating || '',
            t.waitDurationSec ?? '',
            t.serviceDurationSec ?? '',
            t.joinedAt ? new Date(t.joinedAt).toISOString() : '',
          ].join(',')
        );
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="lineless-analytics.csv"');
        return res.send(header + rows.join('\n'));
      } catch (err) {
        console.error('CSV export error:', err);
        return res.status(500).json({ success: false, error: 'Failed to export CSV' });
      }
    }

    // SCRUM-20: Reports & Analytics
    if (req.method === 'GET' && req.path === '/analytics') {
      try {
        const [services, allTokens] = await Promise.all([
          Service.find().select('name code avgServiceMinutes isActive').lean(),
          QueueToken.find().select('serviceId status joinedAt calledAt completedAt waitDurationSec serviceDurationSec').lean(),
        ]);

        const totalTokens = allTokens.length;
        const completed = allTokens.filter((t) => t.status === 'completed');
        const skipped = allTokens.filter((t) => t.status === 'skipped');
        const cancelled = allTokens.filter((t) => t.status === 'cancelled');
        const active = allTokens.filter((t) => t.status === 'waiting' || t.status === 'serving');

        const avgWaitMin =
          completed.filter((t) => t.waitDurationSec > 0).length > 0
            ? Number(
                (
                  completed
                    .filter((t) => t.waitDurationSec > 0)
                    .reduce((acc, t) => acc + t.waitDurationSec / 60, 0) /
                  completed.filter((t) => t.waitDurationSec > 0).length
                ).toFixed(1)
              )
            : 0;

        const avgServiceMin =
          completed.filter((t) => t.serviceDurationSec > 0).length > 0
            ? Number(
                (
                  completed
                    .filter((t) => t.serviceDurationSec > 0)
                    .reduce((acc, t) => acc + t.serviceDurationSec / 60, 0) /
                  completed.filter((t) => t.serviceDurationSec > 0).length
                ).toFixed(1)
              )
            : 0;

        const byService = services.map((s) => {
          const sid = String(s._id);
          const svcTokens = allTokens.filter((t) => String(t.serviceId) === sid);
          const svcCompleted = svcTokens.filter((t) => t.status === 'completed');
          const svcAvgWait =
            svcCompleted.filter((t) => t.waitDurationSec > 0).length > 0
              ? Number(
                  (
                    svcCompleted
                      .filter((t) => t.waitDurationSec > 0)
                      .reduce((a, t) => a + t.waitDurationSec / 60, 0) /
                    svcCompleted.filter((t) => t.waitDurationSec > 0).length
                  ).toFixed(1)
                )
              : s.avgServiceMinutes;

          const model = predictWaitTime({
            peopleAhead: svcTokens.filter((t) => t.status === 'waiting').length,
            baseAvgMinutes: s.avgServiceMinutes,
            activeCounters: s.activeCounters || 1,
            completedTokens: svcCompleted,
          });

          return {
            name: s.name,
            code: s.code,
            total: svcTokens.length,
            completed: svcCompleted.length,
            skipped: svcTokens.filter((t) => t.status === 'skipped').length,
            cancelled: svcTokens.filter((t) => t.status === 'cancelled').length,
            active: svcTokens.filter((t) => t.status === 'waiting' || t.status === 'serving').length,
            avgWaitMin: svcAvgWait,
            manualAvgMin: s.avgServiceMinutes,
            model,
          };
        });

        const hourlyMap = Array.from({ length: 12 }, (_, idx) => {
          const hour = idx + 8; // 8 AM - 7 PM
          return { hour: `${hour > 12 ? hour - 12 : hour}${hour >= 12 ? ' PM' : ' AM'}`, count: 0 };
        });
        for (const t of allTokens) {
          const h = new Date(t.joinedAt).getHours();
          if (h >= 8 && h <= 19) hourlyMap[h - 8].count += 1;
        }

        return res.json({
          success: true,
          summary: {
            totalTokens,
            activeTokens: active.length,
            completedTokens: completed.length,
            skippedTokens: skipped.length,
            cancelledTokens: cancelled.length,
            completionRate: totalTokens > 0 ? Math.round((completed.length / totalTokens) * 100) : 0,
            avgWaitMin,
            avgServiceMin,
          },
          byService,
          peakHours: hourlyMap,
        });
      } catch (err) {
        console.error('Analytics error:', err);
        return res.status(500).json({ success: false, error: 'Failed to generate analytics' });
      }
    }

    return res.status(404).json({ success: false, error: 'Admin endpoint not found' });
  });
}
