import { describe, expect, it } from 'vitest';
import { estimateGround } from './estimate.js';
import { ASOF, GROUND, offset, snapshot, station } from './fixtures.test-util.js';
import { toLog } from './math.js';
import type { AirSnapshot } from './types.js';

const opts = { asOf: ASOF, threshold: 60 };
const weightOf = (e: ReturnType<typeof estimateGround>, id: string) =>
  e.evidence.find((x) => x.stationId === id)?.weight ?? 0;

describe('estimateGround', () => {
  it('a fresh nearby station outweighs a stale distant one', () => {
    const snap = snapshot([station('near', offset(0.3, 90), 40, 0.2), station('far', offset(10, 90), 150, 3)]);
    const e = estimateGround(snap, GROUND, ASOF, opts);
    expect(weightOf(e, 'near')).toBeGreaterThan(weightOf(e, 'far') * 5);
    expect(e.median).toBeLessThan(80);
    expect(e.evidence[0]!.stationId).toBe('near');
  });

  it('staleness widens the band monotonically', () => {
    let prev = 0;
    for (const age of [0, 1, 2, 4, 6, 9, 11.5]) {
      const snap = snapshot([station('s', offset(1, 90), 80, age)]);
      const e = estimateGround(snap, GROUND, ASOF, opts);
      expect(e.sigma).toBeGreaterThanOrEqual(prev);
      prev = e.sigma;
    }
  });

  it('distance widens the band monotonically', () => {
    let prev = 0;
    for (const d of [0.2, 1, 3, 6, 10, 20]) {
      const e = estimateGround(snapshot([station('s', offset(d, 90), 80, 0.5)]), GROUND, ASOF, opts);
      expect(e.sigma).toBeGreaterThanOrEqual(prev);
      prev = e.sigma;
    }
  });

  it('an upwind station outweighs an equally distant downwind one', () => {
    // Wind blows FROM the north (0°): a station to the north is upwind.
    const snap = snapshot([station('up', offset(4, 0), 90, 1), station('down', offset(4, 180), 90, 1)]);
    const e = estimateGround(snap, GROUND, ASOF, opts);
    expect(weightOf(e, 'up')).toBeGreaterThan(weightOf(e, 'down'));
    expect(e.evidence.find((x) => x.stationId === 'up')!.upwind).toBe('upwind');
  });

  it('model only gives grade D', () => {
    const e = estimateGround(snapshot([]), GROUND, ASOF, opts);
    expect(e.grade).toBe('D');
    expect(e.evidence).toHaveLength(1);
    expect(e.evidence[0]!.kind).toBe('model');
    expect(e.median).toBeCloseTo(100, 6);
  });

  it('a fresh station next door gives grade A, a 4 km one B', () => {
    const a = estimateGround(snapshot([station('s', offset(0.3, 90), 80, 0.3)]), GROUND, ASOF, opts);
    expect(a.grade).toBe('A');
    const b = estimateGround(snapshot([station('s', offset(4, 90), 80, 0.3)]), GROUND, ASOF, opts);
    expect(b.grade).toBe('B');
    expect(b.gradeReason).toMatch(/4\.0 km/);
  });

  it('P(safe) is monotonic in the threshold', () => {
    const snap = snapshot([station('s', offset(2, 90), 70, 1)]);
    let prev = -1;
    for (const thr of [10, 30, 60, 90, 120, 250]) {
      const e = estimateGround(snap, GROUND, ASOF, { asOf: ASOF, threshold: thr });
      expect(e.pSafe).toBeGreaterThanOrEqual(prev);
      prev = e.pSafe;
    }
    expect(prev).toBeGreaterThan(0.9);
  });

  it('80% interval brackets the median', () => {
    const e = estimateGround(snapshot([station('s', offset(2, 90), 70, 1)]), GROUND, ASOF, opts);
    expect(e.lo80).toBeLessThan(e.median);
    expect(e.hi80).toBeGreaterThan(e.median);
  });

  it('no stations and no model: graceful, no invented number', () => {
    const e = estimateGround({ stations: [], models: {} }, GROUND, ASOF, opts);
    expect(e.grade).toBe('D');
    expect(Number.isNaN(e.median)).toBe(true);
    expect(e.evidence).toEqual([]);
    expect(e.gradeReason).toMatch(/no data/i);
  });

  it('ignores readings from the future, beyond 25 km, or older than 12 h', () => {
    const snap = snapshot([
      station('future', offset(0.5, 90), 10, -1),
      station('far', offset(30, 90), 10, 0.5),
      station('old', offset(0.5, 90), 10, 13),
    ]);
    const e = estimateGround(snap, GROUND, ASOF, opts);
    expect(e.evidence.filter((x) => x.kind === 'station')).toHaveLength(0);
  });

  it('time-shifts a stale reading with the model trend, clamped to a factor of 2', () => {
    // Model rises 4x between the reading and now; the shift must clamp at ln 2.
    const s = station('s', offset(1, 90), 50, 3);
    const snap: AirSnapshot = snapshot([s]);
    for (const m of Object.values(snap.models)) {
      for (const h of m.hours) h.pm25 = Date.parse(h.t) < ASOF.getTime() - 2 * 3_600_000 ? 50 : 200;
    }
    const e = estimateGround(snap, GROUND, ASOF, opts);
    const item = e.evidence.find((x) => x.stationId === 's')!;
    expect(item.timeShifted).toBe(true);
    expect(toLog(item.pm25) - toLog(50)).toBeCloseTo(Math.LN2, 6);
    expect(item.reason).toMatch(/time-shifted \+100%/);
  });

  it('humidity-corrects low-cost sensors and trusts them less than reference monitors', () => {
    const snap = snapshot([
      station('lc', offset(2, 90), 120, 0.5, 'lowcost'),
      station('ref', offset(2, 270), 120, 0.5, 'reference'),
    ]);
    const e = estimateGround(snap, GROUND, ASOF, opts);
    const lc = e.evidence.find((x) => x.stationId === 'lc')!;
    expect(lc.pm25).toBeLessThan(120);
    expect(lc.weight).toBeLessThan(e.evidence.find((x) => x.stationId === 'ref')!.weight);
    expect(lc.reason).toMatch(/low-cost/);
  });

  it('bias-corrects the model against stations', () => {
    // Every station reads half of what the model says.
    const snap = snapshot([station('a', offset(15, 0), 50, 0.5), station('b', offset(15, 180), 50, 0.5)]);
    const e = estimateGround(snap, GROUND, ASOF, opts);
    const model = e.evidence.find((x) => x.kind === 'model')!;
    expect(model.pm25).toBeLessThan(60);
    expect(model.reason).toMatch(/adjusted -\d+%/);
  });

  it('many correlated neighbours do not shrink the band without limit', () => {
    const one = estimateGround(snapshot([station('s0', offset(1, 0), 80, 0.5)]), GROUND, ASOF, opts);
    const many = estimateGround(
      snapshot(Array.from({ length: 12 }, (_, i) => station(`s${i}`, offset(1, i * 30), 80, 0.5))),
      GROUND,
      ASOF,
      opts,
    );
    expect(many.sigma).toBeGreaterThan(one.sigma * 0.6);
  });

  it('the stale simulator hides a station\'s recent readings', () => {
    const s = station('s', offset(0.3, 90), 40, 0.2);
    const snap = snapshot([s]);
    const fresh = estimateGround(snap, GROUND, ASOF, opts);
    const stale = estimateGround(snap, GROUND, ASOF, { ...opts, staleHours: { s: 1 } });
    expect(fresh.grade).toBe('A');
    expect(stale.evidence.find((x) => x.stationId === 's')).toBeUndefined();
    expect(stale.sigma).toBeGreaterThan(fresh.sigma);
  });
});
