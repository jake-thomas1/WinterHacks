import { describe, expect, it } from 'vitest';
import { fromLog, normalCdf, toLog } from './math.js';

describe('log-space helpers', () => {
  it('round-trips PM2.5 through log-space', () => {
    for (const pm of [0, 1, 12.5, 60, 250, 999]) {
      expect(fromLog(toLog(pm))).toBeCloseTo(pm, 9);
    }
  });

  it('normal CDF is sane', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.2816)).toBeCloseTo(0.9, 3);
    expect(normalCdf(-1.2816)).toBeCloseTo(0.1, 3);
  });
});
