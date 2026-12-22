import { describe, it, expect } from 'vitest';
import {
  calculateBasicWaitMinutes,
  analyzeHistoricalDurations,
  predictWaitTime,
  computeEwma,
  formatHourRange,
} from './predictionEngine.js';

describe('Lightweight Online Prediction Engine (SCRUM-6)', () => {
  it('calculates basic wait time with active counters (SCRUM-31)', () => {
    expect(calculateBasicWaitMinutes({ peopleAhead: 3, avgServiceMinutes: 5, activeCounters: 1 })).toBe(20);
    expect(calculateBasicWaitMinutes({ peopleAhead: 3, avgServiceMinutes: 5, activeCounters: 2 })).toBe(10);
  });

  it('computes EWMA prioritizing recent service durations', () => {
    const ewma = computeEwma([10, 10, 4, 4, 4]);
    expect(ewma).toBeLessThan(7);
    expect(ewma).toBeGreaterThan(4);
  });

  it('analyzes historical queue durations and detects peak & quietest hours (SCRUM-32)', () => {
    const tokens = [
      { serviceDurationSec: 300, completedAt: '2026-12-22T10:00:00' },
      { serviceDurationSec: 420, completedAt: '2026-12-22T10:15:00' },
      { serviceDurationSec: 180, completedAt: '2026-12-22T14:00:00' },
    ];
    const stats = analyzeHistoricalDurations(tokens, 10, 2);
    expect(stats.sampleCount).toBe(3);
    expect(stats.rollingAvgMin).toBe(5);
    expect(stats.hourlySampleCount).toBe(2);
    expect(stats.peakHour).toBe(10);
    expect(stats.quietestHour).toBe(14);
    expect(formatHourRange(10)).toBe('10:00 AM – 11:00 AM');
  });

  it('auto-learns service time from real data with trained status (SCRUM-33)', () => {
    const baseDate = new Date(2026, 11, 22, 11, 0);
    const completedTokens = Array.from({ length: 12 }, (_, i) => ({
      serviceDurationSec: 240, // 4 min actual vs 8 min manual baseline
      completedAt: new Date(baseDate.getTime() + i * 4 * 60000).toISOString(),
    }));
    const result = predictWaitTime({
      peopleAhead: 4,
      baseAvgMinutes: 8,
      activeCounters: 1,
      completedTokens,
      targetHour: 11,
      targetDay: baseDate.getDay(),
    });
    expect(result.autoLearned).toBe(true);
    expect(result.confidence).toBe('high');
    expect(result.modelStatus).toBe('trained');
    expect(result.estimatedMinutes).toBeLessThan(result.basicMinutes);
  });

  it('falls back cleanly to baseline with learning status when no history exists', () => {
    const result = predictWaitTime({ peopleAhead: 2, baseAvgMinutes: 5, activeCounters: 1, completedTokens: [] });
    expect(result.autoLearned).toBe(false);
    expect(result.modelStatus).toBe('learning');
    expect(result.method).toBe('baseline');
    expect(result.estimatedMinutes).toBe(15);
  });
});
