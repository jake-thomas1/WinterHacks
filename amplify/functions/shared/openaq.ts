/**
 * OpenAQ v3 client (https://docs.openaq.org, checked 18 Dec 2026):
 *  - GET /v3/locations?coordinates=lat,lon&radius=metres(≤25 000)&parameters_id=2  (2 = PM2.5)
 *    returns each location's sensors and `datetimeLast` (when it last reported).
 *  - GET /v3/sensors/{id}/hours?datetime_from&datetime_to  hourly averages; `period.datetimeTo`
 *    is when the hour's value became reportable. We store that as the station-reported time.
 *  - Header `X-API-Key`. Rate limit 60 requests/minute, so calls are spaced ~1 s apart.
 */
import type { Ground, SensorGrade, StationReading } from '../../../packages/estimator/src/index.js';
import { getJson, type HttpOptions } from './http.js';

const BASE = 'https://api.openaq.org';

export interface StationMeta {
  id: string;
  name: string;
  lat: number;
  lon: number;
  grade: SensorGrade;
  provider: string;
  pmSensorId: number;
  rhSensorId?: number;
  /** OpenAQ's own `datetimeLast` at discovery. */
  datetimeLast?: string;
}

interface OaLocation {
  id: number;
  name: string;
  coordinates: { latitude: number; longitude: number };
  provider: { name: string };
  isMonitor: boolean;
  sensors: { id: number; parameter: { name: string } }[];
  datetimeLast: { utc: string } | null;
}
interface OaHour {
  value: number;
  period: { datetimeTo: { utc: string } };
}

/** Reference-grade networks. OpenAQ's isMonitor is false for some newer CPCB sites, so go by provider. */
const REFERENCE_PROVIDERS = /^(CPCB|caaqm|AirNow|StateAir)/i;
export const gradeOf = (provider: string, isMonitor: boolean): SensorGrade =>
  REFERENCE_PROVIDERS.test(provider) || isMonitor ? 'reference' : 'lowcost';

export interface OpenAqClient {
  locations(grounds: Ground[], radiusKm: number, maxQuietDays?: number): Promise<StationMeta[]>;
  readings(meta: StationMeta, fromIso: string, toIso: string): Promise<StationReading[]>;
}

export function openAq(apiKey: string, http: HttpOptions = {}, spacingMs = 1050): OpenAqClient {
  let last = 0;
  const call = async <T>(path: string): Promise<T> => {
    const wait = last + spacingMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return getJson<T>(`${BASE}${path}`, { ...http, headers: { 'X-API-Key': apiKey, ...http.headers } });
  };

  const hours = async (sensorId: number, fromIso: string, toIso: string) => {
    const r = await call<{ results: OaHour[] }>(
      `/v3/sensors/${sensorId}/hours?datetime_from=${fromIso}&datetime_to=${toIso}&limit=1000`,
    );
    return r.results.filter((h) => Number.isFinite(h.value));
  };

  return {
    async locations(grounds, radiusKm, maxQuietDays = 7) {
      const byId = new Map<number, OaLocation>();
      for (const g of grounds) {
        const r = await call<{ results: OaLocation[] }>(
          `/v3/locations?coordinates=${g.lat},${g.lon}&radius=${Math.min(25_000, radiusKm * 1000)}&parameters_id=2&limit=1000`,
        );
        for (const l of r.results) byId.set(l.id, l);
      }
      const cutoff = Date.now() - maxQuietDays * 86_400_000;
      const out: StationMeta[] = [];
      for (const l of byId.values()) {
        const pm = l.sensors.find((s) => s.parameter.name === 'pm25');
        if (!pm || !l.datetimeLast || Date.parse(l.datetimeLast.utc) < cutoff) continue;
        const grade = gradeOf(l.provider.name, l.isMonitor);
        const rh = l.sensors.find((s) => s.parameter.name === 'relativehumidity');
        out.push({
          id: `oaq-${l.id}`,
          name: l.name,
          lat: l.coordinates.latitude,
          lon: l.coordinates.longitude,
          grade,
          provider: l.provider.name,
          pmSensorId: pm.id,
          ...(grade === 'lowcost' && rh ? { rhSensorId: rh.id } : {}),
          datetimeLast: l.datetimeLast.utc,
        });
      }
      return out;
    },

    async readings(meta, fromIso, toIso) {
      const pm = (await hours(meta.pmSensorId, fromIso, toIso)).filter((h) => h.value >= 0 && h.value < 2000);
      const rhBy = new Map<string, number>();
      if (meta.rhSensorId && pm.length) {
        for (const h of await hours(meta.rhSensorId, fromIso, toIso)) rhBy.set(h.period.datetimeTo.utc, h.value);
      }
      return pm.map((h) => {
        const t = new Date(h.period.datetimeTo.utc).toISOString();
        const rh = rhBy.get(h.period.datetimeTo.utc);
        return { t, pm25: Math.round(h.value * 10) / 10, ...(rh !== undefined ? { rh: Math.round(rh) } : {}) };
      });
    },
  };
}
