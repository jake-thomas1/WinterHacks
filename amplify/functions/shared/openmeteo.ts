/**
 * Open-Meteo clients (no key; free for non-commercial use, CC BY 4.0), checked 18 Dec 2026:
 *  - Air Quality API (CAMS): https://open-meteo.com/en/docs/air-quality-api  hourly pm2_5, pm10
 *  - Forecast API: https://open-meteo.com/en/docs  hourly temperature_2m, relative_humidity_2m,
 *    wind_speed_10m, wind_direction_10m, visibility, boundary_layer_height, temperature_850hPa
 * Both take comma-separated coordinate lists and return an array. `past_days=1` gives the last
 * day of model values at the stations, which the estimator needs for bias correction.
 *
 * Air quality and weather are fetched independently: the free weather API has a daily
 * per-IP limit (we hit it from a shared IP while building), and the estimator works without
 * weather (comfort/visibility/inversion factors just drop out).
 */
import { getJson, type HttpOptions } from './http.js';
import { errMsg, log } from './log.js';

export interface ModelPoint {
  lat: number;
  lon: number;
}

/** One location's hourly model run, column-oriented (same field names as the demo episode). */
export interface ModelRun {
  lat: number;
  lon: number;
  /** ISO time of the first hour (UTC hour boundary). */
  start: string;
  pm25: (number | null)[];
  pm10?: (number | null)[];
  temp?: (number | null)[];
  rh?: (number | null)[];
  windSpeed?: (number | null)[];
  windDir?: (number | null)[];
  visibility?: (number | null)[];
  blh?: (number | null)[];
  t850?: (number | null)[];
}

type OmResp = { hourly: Record<string, (number | null)[]> & { time: string[] } };

const AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const WX = 'https://api.open-meteo.com/v1/forecast';
const WX_VARS: Record<string, keyof ModelRun> = {
  temperature_2m: 'temp',
  relative_humidity_2m: 'rh',
  wind_speed_10m: 'windSpeed',
  wind_direction_10m: 'windDir',
  visibility: 'visibility',
  boundary_layer_height: 'blh',
  temperature_850hPa: 't850',
};

const r1 = (x: number | null | undefined) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);

export interface ModelFetchResult {
  runs: ModelRun[];
  weatherOk: boolean;
}

export async function fetchModel(
  points: ModelPoint[],
  opts: { http?: HttpOptions; pastDays?: number; forecastDays?: number; batch?: number } = {},
): Promise<ModelFetchResult> {
  const { http = {}, pastDays = 1, forecastDays = 3, batch = 40 } = opts;
  const runs: ModelRun[] = [];
  let weatherOk = true;
  for (let i = 0; i < points.length; i += batch) {
    const chunk = points.slice(i, i + batch);
    const common =
      `latitude=${chunk.map((p) => p.lat).join(',')}&longitude=${chunk.map((p) => p.lon).join(',')}` +
      `&past_days=${pastDays}&forecast_days=${forecastDays}&timezone=GMT`;
    const aq = await getJson<OmResp | OmResp[]>(`${AQ}?${common}&hourly=pm2_5,pm10`, http);
    let wx: OmResp[] | undefined;
    if (weatherOk) {
      try {
        const r = await getJson<OmResp | OmResp[]>(`${WX}?${common}&hourly=${Object.keys(WX_VARS).join(',')}`, http);
        wx = Array.isArray(r) ? r : [r];
      } catch (e) {
        weatherOk = false;
        log('warn', 'weather fetch failed; continuing with air quality only', { error: errMsg(e) });
      }
    }
    const aqs = Array.isArray(aq) ? aq : [aq];
    chunk.forEach((p, k) => {
      const a = aqs[k]?.hourly;
      if (!a?.time?.length) return;
      const start = `${a.time[0]}:00Z`;
      const run: ModelRun = { lat: p.lat, lon: p.lon, start, pm25: a.pm2_5!.map(r1), pm10: a.pm10?.map(r1) };
      const w = wx?.[k]?.hourly;
      if (w?.time?.length) {
        // Align by timestamp: both APIs start at 00:00 GMT of the first past day, but don't rely on it.
        const offset = (Date.parse(`${w.time[0]}:00Z`) - Date.parse(start)) / 3_600_000;
        for (const [src, dst] of Object.entries(WX_VARS)) {
          const col = w[src];
          if (!col) continue;
          (run as unknown as Record<string, (number | null)[]>)[dst] = run.pm25.map((_, h) => r1(col[h - offset]));
        }
      }
      runs.push(run);
    });
  }
  return { runs, weatherOk };
}
