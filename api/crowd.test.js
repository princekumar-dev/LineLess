import { describe, it, expect } from 'vitest';
import { computeDecayedCrowdScore } from './crowd.js';

describe('Crowd Heatmap exponential time decay', () => {
  it('returns null score when there are no reports', () => {
    const res = computeDecayedCrowdScore([], Date.now());
    expect(res.score).toBeNull();
    expect(res.reportCount).toBe(0);
  });

  it('weights fresh reports much higher than older reports', () => {
    const now = Date.now();
    const reports = [
      { level: 'free', reportedWaitMin: 2, createdAt: new Date(now - 1 * 60000).toISOString() },
      { level: 'packed', reportedWaitMin: 30, createdAt: new Date(now - 50 * 60000).toISOString() },
    ];
    const res = computeDecayedCrowdScore(reports, now);
    expect(res.level).toBe('free');
    expect(res.score).toBeLessThan(35);
    expect(res.reportCount).toBe(2);
  });
});
