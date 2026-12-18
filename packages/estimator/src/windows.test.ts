import { describe, expect, it } from 'vitest';
import { ASOF, GROUND, offset, snapshot, station } from './fixtures.test-util.js';
import { solarElevationDeg } from './sun.js';
import { findWindows, visibilityFactor } from './windows.js';
import { buildDashboard } from './dashboard.js';
import { toLog, fromLog } from './math.js';

/** Delhi-like day: smoggy nights (250), cleaner afternoons (30 at 15:00 IST). */
const diurnal = (t: number) => {
  const istHour = (new Date(t).getUTCHours() + 5.5) % 24;
  const clean = Math.exp(-((istHour - 15) ** 2) / 8);
  return fromLog(toLog(250) * (1 - clean) + toLog(30) * clean);
};

describe('sun', () => {
  it('Delhi in mid-November: ~42° at solar noon, below the horizon at midnight IST', () => {
    const noonIst = new Date('2026-11-17T06:50:00Z');
    expect(solarElevationDeg(noonIst, 28.65, 77.2)).toBeGreaterThan(38);
    expect(solarElevationDeg(noonIst, 28.65, 77.2)).toBeLessThan(46);
    expect(solarElevationDeg(new Date('2026-11-16T18:30:00Z'), 28.65, 77.2)).toBeLessThan(-30);
  });
});

describe('findWindows', () => {
  const snap = snapshot([station('s', offset(0.3, 90), 120, 0.5)], 100);
  for (const m of Object.values(snap.models)) for (const h of m.hours) h.pm25 = diurnal(Date.parse(h.t));

  it('finds afternoon windows of at least 60 minutes, in daylight', () => {
    const { windows } = findWindows(snap, [GROUND], { asOf: ASOF, threshold: 60 });
    expect(windows.length).toBeGreaterThan(0);
    expect(windows.length).toBeLessThanOrEqual(3);
    for (const w of windows) {
      expect(w.minutes).toBeGreaterThanOrEqual(60);
      const startIst = (new Date(w.start).getUTCHours() + 5.5) % 24;
      expect(startIst).toBeGreaterThan(11);
      expect(startIst).toBeLessThan(17.5);
      expect(w.why).toMatch(/% chance PM2\.5 stays under 60/);
    }
  });

  it('ranks windows by score', () => {
    const { windows } = findWindows(snap, [GROUND], { asOf: ASOF, threshold: 60 });
    for (let i = 1; i < windows.length; i++) expect(windows[i - 1]!.score).toBeGreaterThanOrEqual(windows[i]!.score);
  });

  it('offers a least-bad fallback when nothing qualifies', () => {
    const smog = snapshot([], 300);
    const r = findWindows(smog, [GROUND], { asOf: ASOF, threshold: 60 });
    expect(r.windows).toHaveLength(0);
    expect(r.bestAvailable).toBeDefined();
    expect(r.bestAvailable!.pSafe).toBeLessThan(0.5);
  });

  it('fog lowers the score', () => {
    expect(visibilityFactor(150)).toBeLessThan(visibilityFactor(1000));
    expect(visibilityFactor(1000)).toBeLessThan(visibilityFactor(5000));
  });
});

describe('buildDashboard', () => {
  it('produces a complete view and marks the degraded case', () => {
    const campus = {
      id: 'c',
      name: 'C',
      timezone: 'Asia/Kolkata',
      searchRadiusKm: 25,
      aqiStandard: 'NAQI' as const,
      safeThresholdPm25: 60,
      grounds: [GROUND],
    };
    const d = buildDashboard(snapshot([station('s', offset(0.3, 90), 50, 0.5)]), campus, { asOf: ASOF });
    expect(d.grounds[0]!.timeline).toHaveLength(96);
    expect(d.stations[0]!.ageLabel).toBe('30 min ago');
    expect(d.status.degraded).toBe(false);
    const empty = buildDashboard(snapshot([]), campus, { asOf: ASOF });
    expect(empty.status.degraded).toBe(true);
    expect(empty.grounds[0]!.now.grade).toBe('D');
  });
});
