import { locKey } from './geo.js';
import type { AirSnapshot, Ground, ModelHour, Station } from './types.js';

export const GROUND: Ground = { id: 'g', name: 'Test Ground', lat: 28.65, lon: 77.2 };
export const ASOF = new Date('2026-11-17T06:30:00Z'); // 12:00 IST

const HOUR = 3_600_000;

/** Point `km` kilometres from the ground on a bearing (approximate, fine for tests). */
export function offset(km: number, bearingDeg: number) {
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (km * Math.cos(b)) / 111.32;
  const dLon = (km * Math.sin(b)) / (111.32 * Math.cos((GROUND.lat * Math.PI) / 180));
  return { lat: GROUND.lat + dLat, lon: GROUND.lon + dLon };
}

export function flatModel(lat: number, lon: number, pm25: number | ((t: number) => number), extra: Partial<ModelHour> = {}) {
  const start = ASOF.getTime() - 36 * HOUR;
  const hours: ModelHour[] = Array.from({ length: 36 + 60 }, (_, i) => {
    const t = start + i * HOUR;
    return {
      t: new Date(t).toISOString(),
      pm25: typeof pm25 === 'function' ? pm25(t) : pm25,
      temp: 20,
      rh: 60,
      windSpeed: 10,
      windDir: 0, // wind FROM the north
      visibility: 5000,
      ...extra,
    };
  });
  return { key: locKey(lat, lon), lat, lon, hours };
}

export function station(id: string, at: { lat: number; lon: number }, pm25: number, ageHours: number, grade: Station['grade'] = 'reference'): Station {
  return {
    id,
    name: `Station ${id}`,
    ...at,
    grade,
    readings: [{ t: new Date(ASOF.getTime() - ageHours * HOUR).toISOString(), pm25 }],
  };
}

export function snapshot(stations: Station[], modelPm = 100, extra: Partial<ModelHour> = {}): AirSnapshot {
  const models: AirSnapshot['models'] = {};
  const g = flatModel(GROUND.lat, GROUND.lon, modelPm, extra);
  models[g.key] = g;
  for (const s of stations) {
    const m = flatModel(s.lat, s.lon, modelPm, extra);
    models[m.key] = m;
  }
  return { stations, models };
}
