/**
 * LineLess Lightweight Online Learning Prediction Engine (SCRUM-6)
 * Zero-dependency real-time statistical model running in <1ms:
 *  - Exponentially Weighted Moving Average (EWMA) for live service duration adaptation
 *  - Hour-of-Day (0-23) & Day-of-Week (0-6) pattern buckets learned from real completed tokens
 *  - Automatic Peak Hour / Quietest Hour detection
 *  - Live Speed Trend detection (faster / steady / slower)
 */

export function calculateBasicWaitMinutes({ peopleAhead = 0, avgServiceMinutes = 5, activeCounters = 1 }) {
  const safeAhead = Math.max(0, Number(peopleAhead) || 0);
  const safeAvg = Math.max(1, Number(avgServiceMinutes) || 5);
  const safeCounters = Math.max(1, Number(activeCounters) || 1);
  return Math.round(((safeAhead + 1) * safeAvg) / safeCounters);
}

export function formatHourRange(hour) {
  if (hour === null || hour === undefined || Number.isNaN(hour)) return null;
  const h = ((hour % 24) + 24) % 24;
  const next = (h + 1) % 24;
  const fmt = (val) => `${val % 12 === 0 ? 12 : val % 12}:00 ${val >= 12 ? 'PM' : 'AM'}`;
  return `${fmt(h)} – ${fmt(next)}`;
}

/**
 * Computes EWMA over chronological durations (oldest -> newest)
 * alpha = 0.28 gives strong weight to recent speed shifts while staying smooth.
 */
export function computeEwma(durationsMin = [], alpha = 0.28) {
  if (durationsMin.length === 0) return null;
  let ewma = durationsMin[0];
  for (let i = 1; i < durationsMin.length; i += 1) {
    ewma = alpha * durationsMin[i] + (1 - alpha) * ewma;
  }
  return Number(ewma.toFixed(2));
}

export function analyzeHistoricalDurations(
  completedTokens = [],
  targetHour = new Date().getHours(),
  targetDay = new Date().getDay()
) {
  const valid = completedTokens
    .map((t) => {
      const dt = t.completedAt ? new Date(t.completedAt) : null;
      return {
        durationMin: (Number(t.serviceDurationSec) || 0) / 60,
        hour: dt && !Number.isNaN(dt.getTime()) ? dt.getHours() : null,
        day: dt && !Number.isNaN(dt.getTime()) ? dt.getDay() : null,
        ts: dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : 0,
      };
    })
    .filter((d) => d.durationMin >= 0.5 && d.durationMin <= 60)
    .sort((a, b) => a.ts - b.ts); // oldest -> newest for EWMA

  if (valid.length === 0) {
    return {
      sampleCount: 0,
      rollingAvgMin: null,
      ewmaAvgMin: null,
      hourlyAvgMin: null,
      dayHourAvgMin: null,
      hourlySampleCount: 0,
      peakHour: null,
      quietestHour: null,
      trend: 'steady',
      minDurationMin: null,
      maxDurationMin: null,
    };
  }

  const allDurations = valid.map((v) => v.durationMin);
  const ewmaAvgMin = computeEwma(allDurations);
  const recent = valid.slice(-20);
  const rollingAvgMin = Number(
    (recent.reduce((acc, r) => acc + r.durationMin, 0) / recent.length).toFixed(2)
  );

  // Hour-of-day & Day-of-week buckets
  const hourCounts = new Map();
  const hourDurations = new Map();
  const dayHourDurations = [];

  for (const r of valid) {
    if (r.hour !== null) {
      hourCounts.set(r.hour, (hourCounts.get(r.hour) || 0) + 1);
      if (!hourDurations.has(r.hour)) hourDurations.set(r.hour, []);
      hourDurations.get(r.hour).push(r.durationMin);
      if (r.day === targetDay && r.hour === targetHour) {
        dayHourDurations.push(r.durationMin);
      }
    }
  }

  const sameHourList = hourDurations.get(targetHour) || [];
  const hourlyAvgMin =
    sameHourList.length > 0
      ? Number((sameHourList.reduce((a, b) => a + b, 0) / sameHourList.length).toFixed(2))
      : null;

  const dayHourAvgMin =
    dayHourDurations.length > 0
      ? Number((dayHourDurations.reduce((a, b) => a + b, 0) / dayHourDurations.length).toFixed(2))
      : null;

  // Detect Peak Hour & Quietest Hour from observed tokens
  let peakHour = null;
  let peakCount = -1;
  let quietestHour = null;
  let quietCount = Infinity;
  for (const [h, cnt] of hourCounts.entries()) {
    if (cnt > peakCount) {
      peakCount = cnt;
      peakHour = h;
    }
    if (cnt < quietCount) {
      quietCount = cnt;
      quietestHour = h;
    }
  }

  // Detect live speed trend (last 5 tokens vs overall EWMA)
  let trend = 'steady';
  if (valid.length >= 6 && ewmaAvgMin !== null) {
    const last5 = valid.slice(-5).map((v) => v.durationMin);
    const last5Avg = last5.reduce((a, b) => a + b, 0) / last5.length;
    if (last5Avg <= ewmaAvgMin * 0.88) trend = 'faster';
    else if (last5Avg >= ewmaAvgMin * 1.12) trend = 'slower';
  }

  return {
    sampleCount: valid.length,
    rollingAvgMin,
    ewmaAvgMin,
    hourlyAvgMin,
    dayHourAvgMin,
    hourlySampleCount: sameHourList.length,
    peakHour,
    quietestHour,
    trend,
    minDurationMin: Number(Math.min(...allDurations).toFixed(2)),
    maxDurationMin: Number(Math.max(...allDurations).toFixed(2)),
  };
}

export function predictWaitTime({
  peopleAhead = 0,
  baseAvgMinutes = 5,
  activeCounters = 1,
  completedTokens = [],
  targetHour = new Date().getHours(),
  targetDay = new Date().getDay(),
}) {
  const safeAhead = Math.max(0, Number(peopleAhead) || 0);
  const safeBase = Math.max(1, Number(baseAvgMinutes) || 5);
  const safeCounters = Math.max(1, Number(activeCounters) || 1);

  const basicMinutes = calculateBasicWaitMinutes({
    peopleAhead: safeAhead,
    avgServiceMinutes: safeBase,
    activeCounters: safeCounters,
  });

  const stats = analyzeHistoricalDurations(completedTokens, targetHour, targetDay);

  let effectiveServiceMinutes = safeBase;
  let method = 'baseline';
  let confidence = 'low';
  let modelStatus = 'learning';

  if (stats.sampleCount >= 10 && stats.dayHourAvgMin !== null && stats.dayHourAvgMin > 0) {
    effectiveServiceMinutes =
      stats.dayHourAvgMin * 0.4 + stats.ewmaAvgMin * 0.45 + (stats.hourlyAvgMin ?? stats.ewmaAvgMin) * 0.15;
    method = 'online_ewma_day_hour';
    confidence = 'high';
    modelStatus = 'trained';
  } else if (stats.sampleCount >= 10 && stats.hourlySampleCount >= 3 && stats.hourlyAvgMin !== null) {
    effectiveServiceMinutes = stats.hourlyAvgMin * 0.45 + stats.ewmaAvgMin * 0.45 + safeBase * 0.1;
    method = 'online_ewma_hourly';
    confidence = 'high';
    modelStatus = 'trained';
  } else if (stats.sampleCount >= 5 && stats.ewmaAvgMin !== null) {
    // Fully auto-learned from real data (only 10% prior anchor)
    effectiveServiceMinutes = stats.ewmaAvgMin * 0.9 + safeBase * 0.1;
    method = 'online_ewma';
    confidence = 'medium';
    modelStatus = 'warming';
  } else if (stats.sampleCount > 0 && stats.ewmaAvgMin !== null) {
    effectiveServiceMinutes = stats.ewmaAvgMin * 0.55 + safeBase * 0.45;
    method = 'hybrid_warmup';
    confidence = 'low';
    modelStatus = 'learning';
  }

  const estimatedMinutes = Math.max(
    1,
    Math.round(((safeAhead + 1) * effectiveServiceMinutes) / safeCounters)
  );

  return {
    estimatedMinutes,
    basicMinutes,
    effectiveServiceMinutes: Number(effectiveServiceMinutes.toFixed(1)),
    autoLearned: stats.sampleCount >= 3,
    activeCounters: safeCounters,
    confidence,
    modelStatus,
    method,
    trend: stats.trend,
    peakHour: stats.peakHour,
    peakHourLabel: formatHourRange(stats.peakHour),
    quietestHour: stats.quietestHour,
    quietestHourLabel: formatHourRange(stats.quietestHour),
    sampleCount: stats.sampleCount,
    hourlySampleCount: stats.hourlySampleCount,
  };
}
