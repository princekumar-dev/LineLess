/**
 * Smart Prediction Engine (SCRUM-6: SCRUM-30, SCRUM-31, SCRUM-32, SCRUM-33)
 * Combines:
 *  - Basic wait time: (peopleAhead + 1) * avgServiceMinutes / activeCounters
 *  - Historical analysis: rolling recent completed durations & same-hour averages
 *  - Improved adaptive wait-time prediction with weighted blending & confidence score
 */

export function calculateBasicWaitMinutes({ peopleAhead = 0, avgServiceMinutes = 5, activeCounters = 1 }) {
  const safeAhead = Math.max(0, Number(peopleAhead) || 0);
  const safeAvg = Math.max(1, Number(avgServiceMinutes) || 5);
  const safeCounters = Math.max(1, Number(activeCounters) || 1);
  return Math.round(((safeAhead + 1) * safeAvg) / safeCounters);
}

export function analyzeHistoricalDurations(completedTokens = [], targetHour = new Date().getHours()) {
  const valid = completedTokens
    .map((t) => ({
      durationMin: (Number(t.serviceDurationSec) || 0) / 60,
      hour: t.completedAt ? new Date(t.completedAt).getHours() : null,
    }))
    .filter((d) => d.durationMin >= 0.5 && d.durationMin <= 60);

  if (valid.length === 0) {
    return {
      sampleCount: 0,
      rollingAvgMin: null,
      hourlyAvgMin: null,
      hourlySampleCount: 0,
      minDurationMin: null,
      maxDurationMin: null,
    };
  }

  const recent = valid.slice(0, 20);
  const rollingAvgMin = recent.reduce((acc, r) => acc + r.durationMin, 0) / recent.length;

  const sameHour = valid.filter((r) => r.hour === targetHour);
  const hourlyAvgMin =
    sameHour.length > 0 ? sameHour.reduce((acc, r) => acc + r.durationMin, 0) / sameHour.length : null;

  const durations = valid.map((v) => v.durationMin);
  return {
    sampleCount: valid.length,
    rollingAvgMin: Number(rollingAvgMin.toFixed(2)),
    hourlyAvgMin: hourlyAvgMin !== null ? Number(hourlyAvgMin.toFixed(2)) : null,
    hourlySampleCount: sameHour.length,
    minDurationMin: Number(Math.min(...durations).toFixed(2)),
    maxDurationMin: Number(Math.max(...durations).toFixed(2)),
  };
}

export function predictWaitTime({
  peopleAhead = 0,
  baseAvgMinutes = 5,
  activeCounters = 1,
  completedTokens = [],
  targetHour = new Date().getHours(),
}) {
  const safeAhead = Math.max(0, Number(peopleAhead) || 0);
  const safeBase = Math.max(1, Number(baseAvgMinutes) || 5);
  const safeCounters = Math.max(1, Number(activeCounters) || 1);

  const basicMinutes = calculateBasicWaitMinutes({
    peopleAhead: safeAhead,
    avgServiceMinutes: safeBase,
    activeCounters: safeCounters,
  });

  const stats = analyzeHistoricalDurations(completedTokens, targetHour);

  // Adaptive weighted estimate (SCRUM-33)
  let effectiveServiceMinutes = safeBase;
  let method = 'baseline';
  let confidence = 'low';

  if (stats.sampleCount >= 10 && stats.hourlySampleCount >= 3 && stats.hourlyAvgMin !== null) {
    effectiveServiceMinutes =
      stats.hourlyAvgMin * 0.45 + stats.rollingAvgMin * 0.4 + safeBase * 0.15;
    method = 'adaptive_hourly_and_rolling';
    confidence = 'high';
  } else if (stats.sampleCount >= 5 && stats.rollingAvgMin !== null) {
    effectiveServiceMinutes = stats.rollingAvgMin * 0.65 + safeBase * 0.35;
    method = 'adaptive_rolling';
    confidence = 'medium';
  } else if (stats.sampleCount > 0 && stats.rollingAvgMin !== null) {
    effectiveServiceMinutes = stats.rollingAvgMin * 0.35 + safeBase * 0.65;
    method = 'hybrid_warmup';
    confidence = 'low';
  }

  const estimatedMinutes = Math.max(
    1,
    Math.round(((safeAhead + 1) * effectiveServiceMinutes) / safeCounters)
  );

  return {
    estimatedMinutes,
    basicMinutes,
    effectiveServiceMinutes: Number(effectiveServiceMinutes.toFixed(1)),
    activeCounters: safeCounters,
    confidence,
    method,
    sampleCount: stats.sampleCount,
    hourlySampleCount: stats.hourlySampleCount,
  };
}
