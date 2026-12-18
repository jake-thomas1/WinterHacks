/**
 * Practice-window finder.
 *
 * Every 30-minute slot of every ground gets a score
 *   P(safe) × daylight × comfort(temp, wind) × visibility(fog) × (1 − eveningDew)
 * Consecutive good slots merge into windows of at least 60 minutes; the best
 * sub-window (up to the preferred practice length) of each run is a candidate,
 * and the top 3 candidates across all grounds are returned.
 *
 * For a window we report the LOWEST slot P(safe): if the slots' errors are
 * fully correlated that is exactly P(the air stays safe for the whole
 * session), and otherwise it is a cautious bound worth being honest about.
 */
import { buildContext, estimateGround, modelAt } from './estimate.js';
import { locKey } from './geo.js';
import { clamp } from './math.js';
import { withParams, type EstimatorParams } from './params.js';
import { solarElevationDeg } from './sun.js';
import type { AirSnapshot, Estimate, Ground } from './types.js';

const SLOT_MS = 30 * 60_000;

export interface WindowOptions {
  asOf: Date;
  threshold: number;
  horizonHours?: number;
  /** A slot counts as "good" at or above this score. */
  minSlotScore?: number;
  /** Preferred session length (minutes). Windows are trimmed to their best stretch of this length. */
  sessionMinutes?: number;
  minWindowMinutes?: number;
  params?: Partial<EstimatorParams>;
  staleHours?: Record<string, number>;
}

export interface SlotFactors {
  daylight: number;
  comfort: number;
  visibility: number;
  dew: number;
}

export interface Slot {
  t: string;
  estimate: Estimate;
  factors: SlotFactors;
  score: number;
  /** Inversion strength proxy: T(850 hPa) − T(2 m) in °C. Positive = strong lid. */
  inversion?: number;
  blh?: number;
}

export interface PracticeWindow {
  groundId: string;
  groundName: string;
  start: string;
  end: string;
  minutes: number;
  /** Lowest slot P(safe) in the window. */
  pSafe: number;
  score: number;
  /** Worst-case 80% upper bound and typical median over the window, µg/m³. */
  medianPm25: number;
  hi80Pm25: number;
  grade: Estimate['grade'];
  gradeReason: string;
  why: string;
}

export const daylightFactor = (elevDeg: number): number => clamp((elevDeg + 1) / 7, 0, 1);

export function comfortFactor(tempC?: number, windKmh?: number): number {
  let c = 1;
  if (tempC !== undefined) {
    if (tempC < 12) c *= clamp(1 - (12 - tempC) * 0.05, 0.5, 1);
    if (tempC > 32) c *= clamp(1 - (tempC - 32) * 0.06, 0.4, 1);
  }
  if (windKmh !== undefined && windKmh > 20) c *= clamp(1 - (windKmh - 20) * 0.02, 0.6, 1);
  return c;
}

/** Fog: full marks from 2 km visibility, 0.2 at 200 m or less. */
export function visibilityFactor(visM?: number): number {
  if (visM === undefined) return 1;
  if (visM >= 2000) return 1;
  if (visM <= 200) return 0.2;
  return 0.2 + (0.8 * (visM - 200)) / 1800;
}

/** Evening dew wets the ball and outfield: penalise humid slots once the sun is low after midday. */
export function dewPenalty(elevDeg: number, afterNoon: boolean, rh?: number): number {
  if (!afterNoon || rh === undefined || elevDeg > 12) return 0;
  return clamp((rh - 75) / 20, 0, 1) * 0.35;
}

export function slotTimes(asOf: Date, horizonHours: number): Date[] {
  const start = Math.ceil(asOf.getTime() / SLOT_MS) * SLOT_MS;
  const n = Math.floor((horizonHours * 3_600_000) / SLOT_MS);
  return Array.from({ length: n }, (_, i) => new Date(start + i * SLOT_MS));
}

export function groundTimeline(
  snap: AirSnapshot,
  ground: Ground,
  opts: WindowOptions & { context?: ReturnType<typeof buildContext> },
): Slot[] {
  const p = withParams(opts.params);
  const ctx = opts.context ?? buildContext(snap, opts.asOf, p, opts.staleHours);
  const series = snap.models[locKey(ground.lat, ground.lon)];
  return slotTimes(opts.asOf, opts.horizonHours ?? 48).map((t) => {
    const estimate = estimateGround(snap, ground, t, { ...opts, params: p, context: ctx });
    const m = modelAt(series, t.getTime());
    const elev = solarElevationDeg(t, ground.lat, ground.lon);
    const noonish = solarElevationDeg(new Date(t.getTime() - 3 * 3_600_000), ground.lat, ground.lon) > elev;
    const factors: SlotFactors = {
      daylight: daylightFactor(elev),
      comfort: comfortFactor(m?.temp, m?.windSpeed),
      visibility: visibilityFactor(m?.visibility),
      dew: dewPenalty(elev, noonish, m?.rh),
    };
    const pSafe = Number.isFinite(estimate.pSafe) ? estimate.pSafe : 0;
    const score = pSafe * factors.daylight * factors.comfort * factors.visibility * (1 - factors.dew);
    return {
      t: t.toISOString(),
      estimate,
      factors,
      score,
      inversion: m?.t850 !== undefined && m?.temp !== undefined ? m.t850 - m.temp : undefined,
      blh: m?.blh,
    };
  });
}

function bestStretch(run: Slot[], len: number): Slot[] {
  if (run.length <= len) return run;
  let best = 0;
  let bestVal = -Infinity;
  for (let i = 0; i + len <= run.length; i++) {
    const v = Math.min(...run.slice(i, i + len).map((s) => s.score));
    if (v > bestVal) {
      bestVal = v;
      best = i;
    }
  }
  return run.slice(best, best + len);
}

export function describeWindow(slots: Slot[], ground: Ground): Omit<PracticeWindow, 'why'> {
  const pSafe = Math.min(...slots.map((s) => s.estimate.pSafe));
  const score = Math.min(...slots.map((s) => s.score));
  const mid = slots[Math.floor(slots.length / 2)]!.estimate;
  return {
    groundId: ground.id,
    groundName: ground.name,
    start: slots[0]!.t,
    end: new Date(Date.parse(slots[slots.length - 1]!.t) + SLOT_MS).toISOString(),
    minutes: slots.length * 30,
    pSafe,
    score,
    medianPm25: mid.median,
    hi80Pm25: Math.max(...slots.map((s) => s.estimate.hi80)),
    grade: mid.grade,
    gradeReason: mid.gradeReason,
  };
}

function whyLine(w: Omit<PracticeWindow, 'why'>, slots: Slot[], threshold: number): string {
  const parts = [`${Math.round(w.pSafe * 100)}% chance PM2.5 stays under ${threshold} µg/m³ throughout`];
  // Mixing height: a low boundary layer is the "lid" that traps winter smog.
  const blh = slots.map((s) => s.blh).filter((x): x is number => x !== undefined);
  if (blh.length) {
    const minBlh = Math.min(...blh);
    if (minBlh >= 700) parts.push(`air is mixing well (smog lid at ${(minBlh / 1000).toFixed(1)} km)`);
    else if (minBlh < 250) parts.push(`smog lid still low (${Math.round(minBlh)} m)`);
  }
  const fog = Math.min(...slots.map((s) => s.factors.visibility));
  if (fog < 0.8) parts.push('some fog');
  parts.push(`confidence ${w.grade}`);
  return parts.join(' · ');
}

export interface WindowResult {
  windows: PracticeWindow[];
  /** When nothing qualifies: the least-bad session, so the app can still say something useful. */
  bestAvailable?: PracticeWindow;
  timelines: Record<string, Slot[]>;
}

export function findWindows(snap: AirSnapshot, grounds: Ground[], opts: WindowOptions): WindowResult {
  const p = withParams(opts.params);
  const context = buildContext(snap, opts.asOf, p, opts.staleHours);
  const minScore = opts.minSlotScore ?? 0.5;
  const sessionSlots = Math.max(2, Math.round((opts.sessionMinutes ?? 90) / 30));
  const minSlots = Math.max(2, Math.round((opts.minWindowMinutes ?? 60) / 30));

  const timelines: Record<string, Slot[]> = {};
  const candidates: PracticeWindow[] = [];
  let fallback: PracticeWindow | undefined;

  for (const g of grounds) {
    const tl = groundTimeline(snap, g, { ...opts, params: p, context });
    timelines[g.id] = tl;

    // Runs of good slots.
    let run: Slot[] = [];
    const flush = () => {
      if (run.length >= minSlots) {
        const stretch = bestStretch(run, sessionSlots);
        const w = describeWindow(stretch, g);
        candidates.push({ ...w, why: whyLine(w, stretch, opts.threshold) });
      }
      run = [];
    };
    for (const s of tl) {
      if (s.score >= minScore) run.push(s);
      else flush();
    }
    flush();

    // Least-bad daylight session for this ground.
    const lit = tl.filter((s) => s.factors.daylight > 0.5);
    for (let i = 0; i + minSlots <= lit.length; i++) {
      const stretch = lit.slice(i, i + minSlots);
      if (Date.parse(stretch[stretch.length - 1]!.t) - Date.parse(stretch[0]!.t) !== (minSlots - 1) * SLOT_MS) continue;
      const w = describeWindow(stretch, g);
      if (!fallback || w.score > fallback.score) fallback = { ...w, why: whyLine(w, stretch, opts.threshold) };
    }
  }

  candidates.sort((a, b) => b.score - a.score || Date.parse(a.start) - Date.parse(b.start));
  const windows = candidates.slice(0, 3);
  return { windows, bestAvailable: windows.length ? undefined : fallback, timelines };
}
