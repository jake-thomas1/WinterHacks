/**
 * Uncertainty-aware PM2.5 estimate for one ground at one time.
 *
 * Works in log-space y = ln(PM2.5 + 1). Sources:
 *   - the forecast model at the ground, bias-corrected against recent station readings;
 *   - each nearby station's latest reading, time-shifted to the target time using
 *     the model's trend at the station, with a variance that grows with distance,
 *     staleness, sensor grade and wind geometry.
 * Sources are fused by inverse-variance weighting, with an inflation for
 * correlated station errors and a floor, so the band never pretends to be
 * tighter than the evidence allows.
 */
import { epaLowCostCorrection } from './correction.js';
import { distanceKm, locKey, windRelation, type WindRelation } from './geo.js';
import { clamp, fromLog, normalCdf, toLog } from './math.js';
import { withParams, type EstimatorParams } from './params.js';
import type {
  AirSnapshot,
  Estimate,
  EvidenceItem,
  Grade,
  Ground,
  ModelHour,
  ModelSeries,
  Station,
  StationReading,
} from './types.js';

const HOUR = 3_600_000;
export const Z80 = 1.2815515655446004;

export interface EstimateOptions {
  /** The moment the data is "as of" (now, or the replay clock). Readings after this are invisible. */
  asOf: Date;
  /** PM2.5 threshold for "safe", µg/m³. */
  threshold: number;
  params?: Partial<EstimatorParams>;
  /**
   * Stale simulator: station id → hours before `asOf` at which the station
   * stopped reporting. Readings after that cut-off are hidden.
   */
  staleHours?: Record<string, number>;
  /** Precomputed context (bias etc.) to avoid recomputing across many slots. */
  context?: EstimateContext;
}

export interface VisibleStation {
  station: Station;
  reading: StationReading;
  /** Corrected PM2.5 (humidity correction for low-cost sensors). */
  pm25: number;
  tMs: number;
}

export interface EstimateContext {
  asOfMs: number;
  visible: VisibleStation[];
  /** Median log-residual (station − model) over the bias window. */
  bias: number;
  biasN: number;
}

// ---------- model helpers ----------

const modelIndexCache = new WeakMap<ModelSeries, { ts: number[]; hours: ModelHour[] }>();

function indexed(series: ModelSeries) {
  let idx = modelIndexCache.get(series);
  if (!idx) {
    const hours = [...series.hours].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
    idx = { ts: hours.map((h) => Date.parse(h.t)), hours };
    modelIndexCache.set(series, idx);
  }
  return idx;
}

/** Model at time t: log-linear interpolation of PM2.5, nearest hour for weather. */
export function modelAt(series: ModelSeries | undefined, tMs: number): (ModelHour & { y: number }) | undefined {
  if (!series || series.hours.length === 0) return undefined;
  const { ts, hours } = indexed(series);
  if (tMs < ts[0]! - HOUR || tMs > ts[ts.length - 1]! + HOUR) return undefined;
  let lo = 0;
  let hi = ts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid]! <= tMs) lo = mid;
    else hi = mid;
  }
  const a = hours[lo]!;
  const b = hours[hi]!;
  const ta = ts[lo]!;
  const tb = ts[hi]!;
  const f = tb === ta ? 0 : clamp((tMs - ta) / (tb - ta), 0, 1);
  const y = toLog(a.pm25) * (1 - f) + toLog(b.pm25) * f;
  const near = f < 0.5 ? a : b;
  return { ...near, pm25: fromLog(y), y };
}

const modelFor = (snap: AirSnapshot, lat: number, lon: number) => snap.models[locKey(lat, lon)];

// ---------- station helpers ----------

function correctedPm25(snap: AirSnapshot, s: Station, r: StationReading): number {
  if (s.grade !== 'lowcost') return r.pm25;
  const rh = r.rh ?? modelAt(modelFor(snap, s.lat, s.lon), Date.parse(r.t))?.rh ?? 70;
  return epaLowCostCorrection(r.pm25, rh);
}

/**
 * Per-station precomputation that does not depend on `asOf`: sorted reading
 * times, corrected values, and each reading's log-residual against the model
 * at the station. Cached per (models, station) so replaying many times, or
 * backtesting, does not redo it.
 */
interface StationIndex {
  ts: number[];
  readings: StationReading[];
  pm: number[];
  residual: (number | undefined)[];
}
const stationIndexCache = new WeakMap<AirSnapshot['models'], WeakMap<Station, StationIndex>>();

function stationIndex(snap: AirSnapshot, station: Station): StationIndex {
  let byStation = stationIndexCache.get(snap.models);
  if (!byStation) stationIndexCache.set(snap.models, (byStation = new WeakMap()));
  let idx = byStation.get(station);
  if (idx) return idx;
  const readings = station.readings
    .filter((r) => Number.isFinite(r.pm25) && r.pm25 >= 0)
    .sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const series = modelFor(snap, station.lat, station.lon);
  const ts = readings.map((r) => Date.parse(r.t));
  const pm = readings.map((r) => correctedPm25(snap, station, r));
  const residual = ts.map((t, i) => {
    const m = modelAt(series, t);
    return m ? toLog(pm[i]!) - m.y : undefined;
  });
  idx = { ts, readings, pm, residual };
  byStation.set(station, idx);
  return idx;
}

/** Index of the last element ≤ x in a sorted array, or −1. */
function lastAtOrBefore(ts: number[], x: number): number {
  let lo = 0;
  let hi = ts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ts[mid]! <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/**
 * Everything that depends only on the data and `asOf` (not on the ground or
 * the target time): which readings are visible, and the model bias.
 */
export function buildContext(
  snap: AirSnapshot,
  asOf: Date,
  params: EstimatorParams,
  staleHours: Record<string, number> = {},
): EstimateContext {
  const asOfMs = asOf.getTime();
  const visible: VisibleStation[] = [];
  const residuals: number[] = [];
  const windowStart = asOfMs - params.biasWindowHours * HOUR;
  for (const station of snap.stations) {
    const cutoff = asOfMs - ((staleHours[station.id] ?? 0) + (station.latencyHours ?? 0)) * HOUR;
    const idx = stationIndex(snap, station);
    const i = lastAtOrBefore(idx.ts, cutoff);
    if (i < 0) continue;
    const tMs = idx.ts[i]!;
    if (asOfMs - tMs > params.maxAgeHours * HOUR) continue;
    visible.push({ station, reading: idx.readings[i]!, pm25: idx.pm[i]!, tMs });

    // Bias residuals: every visible reading in the bias window vs the model at the station.
    for (let j = i; j >= 0 && idx.ts[j]! >= windowStart; j--) {
      const r = idx.residual[j];
      if (r !== undefined) residuals.push(r);
    }
  }
  return { asOfMs, visible, bias: clamp(median(residuals) ?? 0, -1.5, 1.5), biasN: residuals.length };
}

function median(xs: number[]): number | undefined {
  if (xs.length === 0) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1]! + s[m]!) / 2;
}

// ---------- human-readable bits ----------

export function formatAge(hours: number): string {
  const mins = Math.round(hours * 60);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = hours;
  return h < 10 ? `${h.toFixed(1).replace(/\.0$/, '')} h ago` : `${Math.round(h)} h ago`;
}

const formatKm = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);

const WIND_WORDS: Record<WindRelation, string> = {
  upwind: 'upwind (its air blows towards the ground)',
  crosswind: 'crosswind',
  downwind: 'downwind (its air blows away from the ground)',
  calm: 'calm winds',
};

// ---------- the estimator ----------

interface Source {
  y: number;
  variance: number;
  item: Omit<EvidenceItem, 'weight'>;
  distanceKm?: number;
  ageAsOfHours?: number;
}

export function estimateGround(snap: AirSnapshot, ground: Ground, target: Date, opts: EstimateOptions): Estimate {
  const p = withParams(opts.params);
  const ctx = opts.context ?? buildContext(snap, opts.asOf, p, opts.staleHours);
  const tMs = target.getTime();
  const sources: Source[] = [];

  // 1. Model prior at the ground, bias-corrected.
  const gm = modelAt(modelFor(snap, ground.lat, ground.lon), tMs);
  if (gm) {
    const y = gm.y + ctx.bias;
    const biasPct = Math.round((Math.exp(ctx.bias) - 1) * 100);
    sources.push({
      y,
      variance: p.sigmaModel ** 2,
      item: {
        kind: 'model',
        label: 'Forecast model',
        pm25: fromLog(y),
        reason:
          ctx.biasN > 0
            ? `Forecast model (CAMS via Open-Meteo), adjusted ${biasPct >= 0 ? '+' : ''}${biasPct}% to match recent station readings`
            : 'Forecast model (CAMS via Open-Meteo), not adjusted: no recent station readings',
      },
    });
  }

  // 2. Stations.
  const candidates: Source[] = [];
  for (const v of ctx.visible) {
    const { station } = v;
    const d = distanceKm(ground.lat, ground.lon, station.lat, station.lon);
    if (d > p.maxDistanceKm) continue;
    const ageTarget = Math.abs(tMs - v.tMs) / HOUR;
    const ageAsOf = (ctx.asOfMs - v.tMs) / HOUR;

    // Time-shift with the model trend at the station's own location.
    const sm = modelFor(snap, station.lat, station.lon) ?? modelFor(snap, ground.lat, ground.lon);
    const mThen = modelAt(sm, v.tMs);
    const mNow = modelAt(sm, tMs);
    let shift = 0;
    if (mThen && mNow) shift = clamp(mNow.y - mThen.y, -p.maxShift, p.maxShift);
    const timeShifted = ageTarget >= 0.5 && Math.abs(shift) > 1e-6;
    const y = toLog(v.pm25) + shift;

    const wind = windRelation(ground, station, gm?.windDir, gm?.windSpeed, p.calmWindKmh);
    const variance =
      p.sigma0 ** 2 +
      (p.kDistPerKm * d) ** 2 +
      (p.kTimePerHour * ageTarget) ** 2 +
      p.sigmaGrade[station.grade] ** 2 +
      p.sigmaWind[wind] ** 2;

    const parts = [station.name, formatKm(d), `reported ${formatAge(ageAsOf)}`, WIND_WORDS[wind]];
    if (station.grade === 'lowcost') parts.push('low-cost sensor, humidity-corrected');
    if (timeShifted) {
      const pct = Math.round((Math.exp(shift) - 1) * 100);
      parts.push(`time-shifted ${pct >= 0 ? '+' : ''}${pct}% using the model trend`);
    }
    candidates.push({
      y,
      variance,
      distanceKm: d,
      ageAsOfHours: ageAsOf,
      item: {
        kind: 'station',
        stationId: station.id,
        label: station.name,
        pm25: fromLog(y),
        distanceKm: d,
        ageHours: ageAsOf,
        upwind: wind,
        timeShifted,
        reason: parts.join(', '),
      },
    });
  }
  candidates.sort((a, b) => a.variance - b.variance);
  const stations = candidates.slice(0, p.maxStations);
  sources.push(...stations);

  const threshold = opts.threshold;
  if (sources.length === 0) {
    // No model and no stations: say so instead of inventing a number.
    return {
      groundId: ground.id,
      t: target.toISOString(),
      median: NaN,
      lo80: NaN,
      hi80: NaN,
      mu: NaN,
      sigma: NaN,
      pSafe: NaN,
      threshold,
      grade: 'D',
      gradeReason: 'D: no data available for this ground and time.',
      evidence: [],
    };
  }

  // 3. Fuse.
  let sw = 0;
  let swy = 0;
  for (const s of sources) {
    const w = 1 / s.variance;
    sw += w;
    swy += w * s.y;
  }
  const mu = swy / sw;
  const n = stations.length;
  const inflation = n > 1 ? 1 + p.rho * (n - 1) : 1;
  const sigma = Math.max(Math.sqrt(inflation / sw), p.sigmaFloor);

  const evidence: EvidenceItem[] = sources
    .map((s) => ({ ...s.item, weight: 1 / s.variance / sw }))
    .sort((a, b) => b.weight - a.weight);

  // 4. Outputs.
  const pSafe = normalCdf((toLog(threshold) - mu) / sigma);
  const { grade, reason } = gradeFor(evidence, p);
  return {
    groundId: ground.id,
    t: target.toISOString(),
    median: fromLog(mu),
    lo80: fromLog(mu - Z80 * sigma),
    hi80: fromLog(mu + Z80 * sigma),
    mu,
    sigma,
    pSafe,
    threshold,
    grade,
    gradeReason: reason,
    evidence,
  };
}

/**
 * Confidence grade from what the estimate is actually built on.
 *   A: one fresh station (≤ 3 h) within 2 km carries at least half the weight.
 *   B: stations carry at least 40%, the best within 6 km and reported in the last 5 h.
 *   C: stations still contribute at least 15%.
 * Thresholds live in params so they can be tuned.
 *   D: essentially the forecast model alone.
 */
export function gradeFor(evidence: EvidenceItem[], params?: Partial<EstimatorParams>): { grade: Grade; reason: string } {
  const p = withParams(params);
  const st = evidence.filter((e) => e.kind === 'station');
  const share = st.reduce((a, e) => a + e.weight, 0);
  const top = st[0];
  const desc = top
    ? `a station ${formatKm(top.distanceKm ?? 0)} away that reported ${formatAge(top.ageHours ?? 0)}`
    : '';
  const km = top?.distanceKm ?? Infinity;
  const age = top?.ageHours ?? Infinity;
  if (top && top.weight >= p.gradeA.minWeight && km <= p.gradeA.maxKm && age <= p.gradeA.maxAgeHours)
    return { grade: 'A', reason: `A: based mostly on ${desc}.` };
  if (top && share >= p.gradeB.minStationShare && km <= p.gradeB.maxKm && age <= p.gradeB.maxAgeHours)
    return { grade: 'B', reason: `B: based mostly on ${desc}.` };
  if (top && share >= p.gradeC.minStationShare)
    return {
      grade: 'C',
      reason: `C: mostly the forecast model, checked against ${desc}.`,
    };
  return {
    grade: 'D',
    reason: 'D: forecast model only. No nearby station has reported recently enough to check it.',
  };
}
