/**
 * Leave-one-out backtest. Hide each station in turn, treat its location as a
 * ground, predict it from everything else, and compare with what it actually
 * measured. Reports log-space error and how often the truth fell inside the
 * 80% band (should be ~80%: lower means overconfident, higher underconfident).
 *
 * Used by scripts/tune-params.ts now and by the daily `backtest` Lambda (Tier 2).
 */
import { buildContext, estimateGround } from './estimate.js';
import { toLog } from './math.js';
import { withParams, type EstimatorParams } from './params.js';
import type { AirSnapshot, Station } from './types.js';

const HOUR = 3_600_000;

export interface BacktestOptions {
  asOfs: Date[];
  /** Forecast horizons to evaluate, hours after asOf. */
  horizons?: number[];
  params?: Partial<EstimatorParams>;
  /** Only test these stations (default: reference-grade ones). */
  stationFilter?: (s: Station) => boolean;
}

export interface BacktestRow {
  horizon: number;
  n: number;
  /** Root-mean-square error of ln(PM2.5 + 1). */
  rmseLog: number;
  /** Median absolute error, µg/m³. */
  medianAbsErr: number;
  coverage80: number;
  /** Mean of (predicted − actual) in log space. */
  biasLog: number;
}

export function leaveOneOut(snap: AirSnapshot, opts: BacktestOptions): BacktestRow[] {
  const horizons = opts.horizons ?? [0, 3, 6];
  const params = withParams(opts.params);
  const filter = opts.stationFilter ?? ((s: Station) => s.grade === 'reference');
  const acc = new Map<number, { e2: number; abs: number[]; inside: number; bias: number; n: number }>();
  for (const h of horizons) acc.set(h, { e2: 0, abs: [], inside: 0, bias: 0, n: 0 });

  for (const held of snap.stations.filter(filter)) {
    const rest: AirSnapshot = { stations: snap.stations.filter((s) => s !== held), models: snap.models };
    const truthAt = new Map(held.readings.map((r) => [Math.round(Date.parse(r.t) / HOUR), r.pm25]));
    const ground = { id: held.id, name: held.name, lat: held.lat, lon: held.lon };
    for (const asOf of opts.asOfs) {
      const context = buildContext(rest, asOf, params);
      for (const h of horizons) {
        const target = new Date(asOf.getTime() + h * HOUR);
        const truth = truthAt.get(Math.round(target.getTime() / HOUR));
        if (truth === undefined) continue;
        const e = estimateGround(rest, ground, target, { asOf, threshold: 60, params, context });
        if (!Number.isFinite(e.mu)) continue;
        const err = e.mu - toLog(truth);
        const a = acc.get(h)!;
        a.e2 += err * err;
        a.bias += err;
        a.abs.push(Math.abs(e.median - truth));
        if (truth >= e.lo80 && truth <= e.hi80) a.inside++;
        a.n++;
      }
    }
  }
  return horizons.map((h) => {
    const a = acc.get(h)!;
    const sorted = a.abs.sort((x, y) => x - y);
    return {
      horizon: h,
      n: a.n,
      rmseLog: Math.sqrt(a.e2 / Math.max(1, a.n)),
      medianAbsErr: sorted[Math.floor(sorted.length / 2)] ?? NaN,
      coverage80: a.inside / Math.max(1, a.n),
      biasLog: a.bias / Math.max(1, a.n),
    };
  });
}
