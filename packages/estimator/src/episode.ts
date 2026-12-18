/**
 * Compact on-disk format for a recorded episode (demo/episode.json) and the
 * loader that expands it into an `AirSnapshot`. Column-oriented to keep the
 * committed file small: hourly arrays share one start time.
 */
import { locKey } from './geo.js';
import type { AirSnapshot, ModelHour, SensorGrade } from './types.js';

export interface EpisodeFile {
  meta: {
    title: string;
    description: string;
    start: string;
    end: string;
    /** Start of the hourly model arrays (UTC hour boundary). */
    modelStart: string;
    /** Replay clock default (ISO). */
    defaultAsOf: string;
    fetchedAt: string;
    sources: { name: string; url: string; licence: string }[];
    /** Reporting delay replayed per sensor grade (measured on the live feed). */
    reportingLatencyHours: Record<SensorGrade, number>;
    /** Readings removed on purpose to reproduce a reporting outage. Disclosed in the UI. */
    outages: { stationId: string; stationName: string; from: string; to: string; why: string }[];
  };
  stations: {
    id: string;
    name: string;
    lat: number;
    lon: number;
    grade: SensorGrade;
    provider?: string;
    /** [hours since meta.start (may be fractional), pm25, rh?]; time = the reading's reported (period-end) time. */
    r: [number, number, number?][];
  }[];
  models: {
    lat: number;
    lon: number;
    /** Hourly arrays from meta.modelStart; null = missing. */
    pm25: (number | null)[];
    pm10?: (number | null)[];
    temp?: (number | null)[];
    rh?: (number | null)[];
    windSpeed?: (number | null)[];
    windDir?: (number | null)[];
    visibility?: (number | null)[];
    blh?: (number | null)[];
    t850?: (number | null)[];
  }[];
}

const HOUR = 3_600_000;
const FIELDS = ['pm10', 'temp', 'rh', 'windSpeed', 'windDir', 'visibility', 'blh', 't850'] as const;

export function loadEpisode(ep: EpisodeFile): AirSnapshot {
  const t0 = Date.parse(ep.meta.start);
  const m0 = Date.parse(ep.meta.modelStart);
  const iso = (h: number) => new Date(t0 + Math.round(h * HOUR)).toISOString();
  const stations = ep.stations.map((s) => ({
    id: s.id,
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    grade: s.grade,
    provider: s.provider,
    latencyHours: ep.meta.reportingLatencyHours?.[s.grade] ?? 0,
    readings: s.r.map(([h, pm25, rh]) => ({ t: iso(h), pm25, ...(rh !== undefined && rh !== null ? { rh } : {}) })),
  }));
  const models: AirSnapshot['models'] = {};
  for (const m of ep.models) {
    const hours: ModelHour[] = [];
    m.pm25.forEach((pm, i) => {
      if (pm === null || pm === undefined) return;
      const h: ModelHour = { t: new Date(m0 + i * HOUR).toISOString(), pm25: pm };
      for (const f of FIELDS) {
        const v = m[f]?.[i];
        if (v !== null && v !== undefined) h[f] = v;
      }
      hours.push(h);
    });
    const key = locKey(m.lat, m.lon);
    models[key] = { key, lat: m.lat, lon: m.lon, hours };
  }
  return { stations, models };
}
