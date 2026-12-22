import { describe, it, expect } from 'vitest';
import {
  calculateBasicWaitMinutes,
  analyzeHistoricalDurations,
  predictWaitTime,
} from './predictionEngine.js';

describe('Smart Prediction Engine (SCRUM-6)', () => {
  it('calculates basic wait time with active counters (SCRUM-31)', () => {
    expect(calculateBasicWaitMinutes({ peopleAhead: 3, avgServiceMinutes: 5, activeCounters: 1 })).toBe(20);
    expect(calculateBasicWaitMinutes({ peopleAhead: 3, avgServiceMinutes: 5, activeCounters: 2 })).toBe(10);
    expect(calculateBasicWaitMinutes({ peopleAhead: 0, avgServiceMinutes: 4, activeCounters: 1 })).toBe(4);
  });

  it('analyzes historical queue durations accurately (SCRUM-32)', () => {
    const tokens = [
      { serviceDurationSec: 300, completedAt: '2026-12-22T10:00:00' },
      { serviceDurationSec: 420, completedAt: '2026-12-22T10:15:00' },
      { serviceDurationSec: 180, completedAt: '2026-12-22T14:00:00' },
    ];
    const stats = analyzeHistoricalDurations(tokens, 10);
    expect(stats.sampleCount).toBe(3);
    expect(stats.rollingAvgMin).toBe(5);
    expect(stats.hourlySampleCount).toBe(2);
    expect(stats.hourlyAvgMin).toBe(6);
  });

  it('improves wait-time prediction with high confidence when enough history exists (SCRUM-33)', () => {
    const completedTokens = Array.from({ length: 12 }, (_, i) => ({
      serviceDurationSec: 240, // 4 min
      completedAt: new Date(2026, 11, 22, 11, i * 4).toISOString(),
    }));
    const result = predictWaitTime({
      peopleAhead: 4,
      baseAvgMinutes: 8,
      activeCounters: 1,
      completedTokens,
      targetHour: 11,
    });
    expect(result.confidence).toBe('high');
    expect(result.method).toBe('adaptive_hourly_and_rolling');
    expect(result.estimatedMinutes).toBeLessThan(result.basicMinutes);
  });

  it('falls back cleanly to baseline with low confidence when no history exists', () => {
    const result = predictWaitTime({ peopleAhead: 2, baseAvgMinutes: 5, activeCounters: 1, completedTokens: [] });
    expect(result.confidence).toBe('low');
    expect(result.method).toBe('baseline');
    expect(result.estimatedMinutes).toBe(15);
  });
});
