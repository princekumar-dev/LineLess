import { Service, QueueToken, CrowdReport } from '../models.js';
import { broadcastEvent } from '../lib/sse.js';
import { getTodayDateKey } from './queueHelpers.js';

const LEVEL_SCORE = { free: 15, moderate: 45, busy: 75, packed: 98 };
const LEVEL_DEFAULT_WAIT = { free: 2, moderate: 8, busy: 15, packed: 28 };
const HALF_LIFE_MINUTES = 20;

function scoreToLevel(score) {
  if (score >= 82) return 'packed';
  if (score >= 60) return 'busy';
  if (score >= 32) return 'moderate';
  return 'free';
}

export function computeDecayedCrowdScore(reports = [], nowMs = Date.now()) {
  if (reports.length === 0) {
    return { score: null, level: null, avgReportedWaitMin: null, reportCount: 0, freshnessMinutes: null };
  }

  let weightedScoreSum = 0;
  let weightedWaitSum = 0;
  let weightTotal = 0;
  let newestMs = 0;

  for (const r of reports) {
    const ts = new Date(r.createdAt).getTime();
    if (ts > newestMs) newestMs = ts;
    const ageMin = Math.max(0, (nowMs - ts) / 60000);
    // Exponential time decay: reports lose half their weight every ~20 minutes
    const w = Math.exp(-ageMin / HALF_LIFE_MINUTES);
    const s = LEVEL_SCORE[r.level] ?? 45;
    const wait = r.reportedWaitMin !== null && r.reportedWaitMin !== undefined ? r.reportedWaitMin : LEVEL_DEFAULT_WAIT[r.level] ?? 8;

    weightedScoreSum += s * w;
    weightedWaitSum += wait * w;
    weightTotal += w;
  }

  const score = Math.round(weightedScoreSum / weightTotal);
  const avgReportedWaitMin = Math.round(weightedWaitSum / weightTotal);
  const freshnessMinutes = Math.max(0, Math.round((nowMs - newestMs) / 60000));

  return {
    score,
    level: scoreToLevel(score),
    avgReportedWaitMin,
    reportCount: reports.length,
    freshnessMinutes,
  };
}

export default async function crowdHandler(req, res) {
  // GET /api/crowd/heatmap — live decayed crowd status blended with actual queue counts
  if (req.method === 'GET' && req.path === '/heatmap') {
    try {
      const dateKey = getTodayDateKey();
      const nowMs = Date.now();
      const cutoff = new Date(nowMs - 60 * 60 * 1000);

      const services = await Service.find({ isActive: true }).sort({ name: 1 }).lean();
      const serviceIds = services.map((s) => s._id);

      const [reports, waitingAgg] = await Promise.all([
        CrowdReport.find({ serviceId: { $in: serviceIds }, createdAt: { $gte: cutoff } })
          .sort({ createdAt: -1 })
          .select('serviceId level reportedWaitMin createdAt')
          .lean(),
        QueueToken.aggregate([
          { $match: { serviceId: { $in: serviceIds }, dateKey, status: 'waiting' } },
          { $group: { _id: '$serviceId', count: { $sum: 1 } } },
        ]),
      ]);

      const waitingMap = new Map(waitingAgg.map((w) => [String(w._id), w.count]));
      const heatmap = services.map((s) => {
        const sid = String(s._id);
        const svcReports = reports.filter((r) => String(r.serviceId) === sid);
        const crowd = computeDecayedCrowdScore(svcReports, nowMs);
        const waitingCount = waitingMap.get(sid) || 0;

        // Blend live queue count with crowd-sourced report score when reports exist
        const queueScore = Math.min(98, waitingCount * 14 + (waitingCount === 0 ? 12 : 18));
        const blendedScore =
          crowd.score !== null ? Math.round(crowd.score * 0.65 + queueScore * 0.35) : queueScore;

        return {
          serviceId: sid,
          name: s.name,
          code: s.code,
          category: s.category,
          location: s.location,
          waitingCount,
          score: blendedScore,
          level: scoreToLevel(blendedScore),
          crowdScore: crowd.score,
          crowdLevel: crowd.level,
          avgReportedWaitMin: crowd.avgReportedWaitMin,
          reportCount: crowd.reportCount,
          freshnessMinutes: crowd.freshnessMinutes,
          lastUpdated: new Date(nowMs).toISOString(),
        };
      });

      return res.json({ success: true, heatmap });
    } catch (err) {
      console.error('Crowd heatmap error:', err);
      return res.status(500).json({ success: false, error: 'Failed to load crowd heatmap' });
    }
  }

  // POST /api/crowd/report — one-tap report with 60s anti-spam cooldown per user per service
  if (req.method === 'POST' && req.path === '/report') {
    try {
      const { serviceId, level, reportedWaitMin } = req.body || {};
      if (!serviceId || !['free', 'moderate', 'busy', 'packed'].includes(level)) {
        return res.status(400).json({ success: false, error: 'Valid serviceId and level are required' });
      }

      const service = await Service.findById(serviceId).lean();
      if (!service || !service.isActive) {
        return res.status(404).json({ success: false, error: 'Service not found or inactive' });
      }

      const oneMinAgo = new Date(Date.now() - 60 * 1000);
      const recent = await CrowdReport.findOne({
        serviceId: service._id,
        userId: req.user.id,
        createdAt: { $gte: oneMinAgo },
      }).lean();

      if (recent) {
        return res.status(429).json({
          success: false,
          error: `You just reported ${service.name}. Try again in a minute.`,
        });
      }

      const report = await CrowdReport.create({
        serviceId: service._id,
        userId: req.user.id,
        level,
        reportedWaitMin:
          reportedWaitMin !== undefined && reportedWaitMin !== null
            ? Math.max(0, Math.min(120, Number(reportedWaitMin)))
            : LEVEL_DEFAULT_WAIT[level],
      });

      broadcastEvent('crowd_updated', {
        serviceId: String(service._id),
        level,
        reportedAt: report.createdAt,
      });

      return res.status(201).json({
        success: true,
        message: `Thanks! Reported ${service.name} as ${level}.`,
        report: {
          id: String(report._id),
          serviceId: String(report.serviceId),
          level: report.level,
          reportedWaitMin: report.reportedWaitMin,
          createdAt: report.createdAt,
        },
      });
    } catch (err) {
      console.error('Crowd report error:', err);
      return res.status(500).json({ success: false, error: 'Failed to submit crowd report' });
    }
  }

  return res.status(404).json({ success: false, error: 'Crowd endpoint not found' });
}
