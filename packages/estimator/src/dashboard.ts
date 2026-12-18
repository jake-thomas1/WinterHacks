/**
 * One call that turns raw data into everything the UI shows. Used by the
 * `computeWindows` Lambda (live) and directly in the browser (demo mode), so
 * live and demo can never disagree about the maths.
 */
import { pm25ToAqi, type AqiStandard } from './aqi.js';
import { buildContext, estimateGround, formatAge } from './estimate.js';
import { distanceKm } from './geo.js';
import { withParams, type EstimatorParams } from './params.js';
import type { AirSnapshot, Estimate, Ground, SensorGrade } from './types.js';
import { findWindows, type PracticeWindow, type Slot } from './windows.js';

export interface Campus {
  id: string;
  name: string;
  timezone: string;
  searchRadiusKm: number;
  aqiStandard: AqiStandard;
  safeThresholdPm25: number;
  grounds: Ground[];
}

export interface DashboardOptions {
  asOf: Date;
  threshold?: number;
  aqiStandard?: AqiStandard;
  horizonHours?: number;
  staleHours?: Record<string, number>;
  params?: Partial<EstimatorParams>;
}

export interface TimelinePoint {
  t: string;
  median: number;
  lo80: number;
  hi80: number;
  pSafe: number;
  grade: Estimate['grade'];
  score: number;
  daylight: number;
  inversion?: number;
  blh?: number;
}

export interface StationStatus {
  id: string;
  name: string;
  lat: number;
  lon: number;
  grade: SensorGrade;
  provider?: string;
  /** Latest reading visible at asOf (null when none in the last 12 h). */
  lastReported: string | null;
  ageHours: number | null;
  ageLabel: string;
  pm25: number | null;
  /** Distance to each ground, km. */
  distances: Record<string, number>;
  simulatedStale: boolean;
}

export interface GroundView {
  ground: Ground;
  now: Estimate;
  aqi: { value: number; category: string; color: string; advice: string; beyondIndex: boolean } | null;
  timeline: TimelinePoint[];
  /** Best window at this ground, if any made the cut. */
  bestWindow?: PracticeWindow;
  nearestStation?: { id: string; name: string; distanceKm: number; ageHours: number | null };
}

export interface Dashboard {
  asOf: string;
  campus: { id: string; name: string; timezone: string };
  threshold: number;
  aqiStandard: AqiStandard;
  windows: PracticeWindow[];
  bestAvailable?: PracticeWindow;
  grounds: GroundView[];
  stations: StationStatus[];
  status: {
    stationsReporting: number;
    stationsNearby: number;
    modelAvailable: boolean;
    /** Live data degraded to model-only (e.g. OpenAQ down). */
    degraded: boolean;
    bias: number;
  };
}

const toPoint = (s: Slot): TimelinePoint => ({
  t: s.t,
  median: s.estimate.median,
  lo80: s.estimate.lo80,
  hi80: s.estimate.hi80,
  pSafe: s.estimate.pSafe,
  grade: s.estimate.grade,
  score: s.score,
  daylight: s.factors.daylight,
  inversion: s.inversion,
  blh: s.blh,
});

export function buildDashboard(snap: AirSnapshot, campus: Campus, opts: DashboardOptions): Dashboard {
  const p = withParams(opts.params);
  const threshold = opts.threshold ?? campus.safeThresholdPm25;
  const aqiStandard = opts.aqiStandard ?? campus.aqiStandard;
  const staleHours = opts.staleHours ?? {};
  const ctx = buildContext(snap, opts.asOf, p, staleHours);

  const { windows, bestAvailable, timelines } = findWindows(snap, campus.grounds, {
    asOf: opts.asOf,
    threshold,
    horizonHours: opts.horizonHours ?? 48,
    params: p,
    staleHours,
  });

  const visibleById = new Map(ctx.visible.map((v) => [v.station.id, v]));
  const stations: StationStatus[] = snap.stations
    .map((s) => {
      const v = visibleById.get(s.id);
      const ageHours = v ? (opts.asOf.getTime() - v.tMs) / 3_600_000 : null;
      return {
        id: s.id,
        name: s.name,
        lat: s.lat,
        lon: s.lon,
        grade: s.grade,
        provider: s.provider,
        lastReported: v ? v.reading.t : null,
        ageHours,
        ageLabel: ageHours === null ? `no report in ${p.maxAgeHours} h` : formatAge(ageHours),
        pm25: v ? v.pm25 : null,
        distances: Object.fromEntries(campus.grounds.map((g) => [g.id, distanceKm(g.lat, g.lon, s.lat, s.lon)])),
        simulatedStale: (staleHours[s.id] ?? 0) > 0,
      };
    })
    .filter((s) => Math.min(...Object.values(s.distances)) <= campus.searchRadiusKm);

  const grounds: GroundView[] = campus.grounds.map((g) => {
    const now = estimateGround(snap, g, opts.asOf, { asOf: opts.asOf, threshold, params: p, context: ctx });
    const aqi = Number.isFinite(now.median) ? pm25ToAqi(now.median, aqiStandard) : null;
    const nearest = [...stations].sort((a, b) => a.distances[g.id]! - b.distances[g.id]!)[0];
    return {
      ground: g,
      now,
      aqi: aqi && {
        value: aqi.aqi,
        category: aqi.band.name,
        color: aqi.band.color,
        advice: aqi.band.advice,
        beyondIndex: aqi.beyondIndex,
      },
      timeline: (timelines[g.id] ?? []).map(toPoint),
      bestWindow: windows.find((w) => w.groundId === g.id),
      nearestStation: nearest && {
        id: nearest.id,
        name: nearest.name,
        distanceKm: nearest.distances[g.id]!,
        ageHours: nearest.ageHours,
      },
    };
  });

  const modelAvailable = campus.grounds.some((g) => Number.isFinite(grounds.find((x) => x.ground.id === g.id)?.now.median));
  return {
    asOf: opts.asOf.toISOString(),
    campus: { id: campus.id, name: campus.name, timezone: campus.timezone },
    threshold,
    aqiStandard,
    windows,
    bestAvailable,
    grounds,
    stations,
    status: {
      stationsReporting: stations.filter((s) => s.ageHours !== null).length,
      stationsNearby: stations.length,
      modelAvailable,
      degraded: stations.every((s) => s.ageHours === null),
      bias: ctx.bias,
    },
  };
}
