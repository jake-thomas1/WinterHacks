/**
 * Fetch a real Delhi smog episode once and save it as demo/episode.json.
 *
 *   OPENAQ_API_KEY=... npm run fetch-episode
 *
 * Sources (checked against the live APIs on 18 Dec 2026):
 *  - OpenAQ v3, https://docs.openaq.org : GET /v3/locations?coordinates=lat,lon&radius=m (radius ≤ 25 000 m)
 *    and GET /v3/sensors/{id}/hours (hourly averages; `period.datetimeTo` is when the hour's
 *    value became reportable, which we store as the station-reported time). Header: X-API-Key.
 *  - Open-Meteo Air Quality API (CAMS), https://open-meteo.com/en/docs/air-quality-api :
 *    hourly pm2_5, pm10.
 *  - Open-Meteo Historical Forecast API, https://open-meteo.com/en/docs/historical-forecast-api :
 *    hourly temperature_2m, relative_humidity_2m, wind_speed_10m, wind_direction_10m,
 *    visibility, boundary_layer_height, temperature_850hPa.
 * Both Open-Meteo APIs accept comma-separated coordinate lists and return an array.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { distanceKm } from '../packages/estimator/src/geo.js';
import type { EpisodeFile } from '../packages/estimator/src/episode.js';
import type { SensorGrade } from '../packages/estimator/src/types.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const campus = JSON.parse(readFileSync(resolve(root, 'config/campus.json'), 'utf8')) as {
  grounds: { id: string; name: string; lat: number; lon: number }[];
  searchRadiusKm: number;
};

// Episode: 13–20 Nov 2026 IST. A severe spell (13–14 Nov) breaks around midday on the
// 15th, then smoggy nights with real afternoon windows on the 16th and 17th.
const START = '2026-11-12T18:30:00Z'; // 13 Nov 00:00 IST
const END = '2026-11-19T18:30:00Z'; // 20 Nov 00:00 IST
// 15 Nov 13:00 IST: the smog has just broken at North Ground, and only the monitor next
// door can confirm it. Chosen by scanning the episode for the clearest "hard part" moment.
const DEFAULT_AS_OF = '2026-11-15T07:30:00Z';
const HOURS = (Date.parse(END) - Date.parse(START)) / 3_600_000;

/** Reproduce the "distant station went quiet 3 h ago" case at the default replay time. */
const OUTAGE = { stationName: /^Bawana/, hoursBeforeAsOf: 3, durationHours: 9 };

const KEY = process.env.OPENAQ_API_KEY;
if (!KEY) {
  console.error('Set OPENAQ_API_KEY (see .env.example).');
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string, headers: Record<string, string> = {}, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} ${await res.text()}`), { fatal: true });
      return (await res.json()) as T;
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal || i >= tries) throw e;
      await sleep(1000 * 2 ** i);
    }
  }
}

const openaq = <T>(path: string) => getJson<T>(`https://api.openaq.org${path}`, { 'X-API-Key': KEY! });

interface OaLocation {
  id: number;
  name: string;
  coordinates: { latitude: number; longitude: number };
  provider: { name: string };
  isMonitor: boolean;
  sensors: { id: number; parameter: { name: string } }[];
  datetimeFirst: { utc: string } | null;
  datetimeLast: { utc: string } | null;
}
interface OaHour {
  value: number;
  period: { datetimeTo: { utc: string } };
}

/** Reference-grade networks. OpenAQ's isMonitor is false for some newer CPCB sites, so go by provider. */
const REFERENCE_PROVIDERS = /^(CPCB|caaqm|AirNow|StateAir)/i;
const gradeOf = (l: OaLocation): SensorGrade =>
  REFERENCE_PROVIDERS.test(l.provider.name) || l.isMonitor ? 'reference' : 'lowcost';

async function hourly(sensorId: number): Promise<OaHour[]> {
  const out: OaHour[] = [];
  for (let page = 1; page < 10; page++) {
    const r = await openaq<{ results: OaHour[] }>(
      `/v3/sensors/${sensorId}/hours?datetime_from=${START}&datetime_to=${END}&limit=1000&page=${page}`,
    );
    out.push(...r.results);
    await sleep(1100); // OpenAQ: 60 requests/minute
    if (r.results.length < 1000) break;
  }
  return out;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
/** Exact hours since START (2 dp): CPCB periods end at :30 UTC, low-cost sensors at :00 UTC. */
const hourIndex = (iso: string) => Math.round(((Date.parse(iso) - Date.parse(START)) / 3_600_000) * 100) / 100;

async function main() {
  // 1. Locations near any ground.
  const locs = new Map<number, OaLocation>();
  for (const g of campus.grounds) {
    const r = await openaq<{ results: OaLocation[] }>(
      `/v3/locations?coordinates=${g.lat},${g.lon}&radius=${campus.searchRadiusKm * 1000}&limit=1000&parameters_id=2`,
    );
    for (const l of r.results) locs.set(l.id, l);
    await sleep(1100);
  }
  const candidates = [...locs.values()].filter(
    (l) =>
      l.datetimeFirst &&
      l.datetimeLast &&
      l.datetimeFirst.utc < START &&
      l.datetimeLast.utc > END &&
      l.sensors.some((s) => s.parameter.name === 'pm25'),
  );
  console.log(`${locs.size} locations, ${candidates.length} covering the episode`);

  // 2. Hourly PM2.5 (+ RH for low-cost sensors).
  const stations: EpisodeFile['stations'] = [];
  for (const l of candidates) {
    const pm = l.sensors.find((s) => s.parameter.name === 'pm25')!;
    const hours = (await hourly(pm.id)).filter((h) => Number.isFinite(h.value) && h.value >= 0 && h.value < 2000);
    if (hours.length < HOURS * 0.5) {
      console.log(`  skip ${l.name}: ${hours.length}/${HOURS} h`);
      continue;
    }
    const grade = gradeOf(l);
    const rhBy = new Map<number, number>();
    const rhSensor = l.sensors.find((s) => s.parameter.name === 'relativehumidity');
    if (grade === 'lowcost' && rhSensor) {
      for (const h of await hourly(rhSensor.id)) rhBy.set(hourIndex(h.period.datetimeTo.utc), r1(h.value));
    }
    const byHour = new Map<number, [number, number, number?]>();
    for (const h of hours) {
      const i = hourIndex(h.period.datetimeTo.utc);
      if (i <= 0 || i > HOURS) continue;
      const rh = rhBy.get(i);
      byHour.set(i, rh === undefined ? [i, r1(h.value)] : [i, r1(h.value), rh]);
    }
    stations.push({
      id: `oaq-${l.id}`,
      name: l.name,
      lat: l.coordinates.latitude,
      lon: l.coordinates.longitude,
      grade,
      provider: l.provider.name,
      r: [...byHour.values()].sort((a, b) => a[0] - b[0]),
    });
    console.log(`  ${l.name} (${grade}): ${byHour.size} h`);
  }

  // 3. Engineered outage, disclosed in the file and the UI.
  const outages: EpisodeFile['meta']['outages'] = [];
  const outer = campus.grounds.find((g) => g.id === 'outer');
  const target = stations
    .filter((s) => OUTAGE.stationName.test(s.name))
    .sort((a, b) => (outer ? distanceKm(outer.lat, outer.lon, a.lat, a.lon) - distanceKm(outer.lat, outer.lon, b.lat, b.lon) : 0))[0];
  if (target) {
    const from = Date.parse(DEFAULT_AS_OF) - OUTAGE.hoursBeforeAsOf * 3_600_000;
    const to = from + OUTAGE.durationHours * 3_600_000;
    target.r = target.r.filter(([h]) => {
      const t = Date.parse(START) + h * 3_600_000;
      return t <= from || t > to;
    });
    outages.push({
      stationId: target.id,
      stationName: target.name,
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      why: 'Readings hidden to reproduce a reporting outage at the station nearest Outer Ground (CPCB feeds often go quiet for hours).',
    });
  }

  // 4. Model at every ground and station location.
  const points = [
    ...campus.grounds.map((g) => ({ lat: g.lat, lon: g.lon })),
    ...stations.map((s) => ({ lat: s.lat, lon: s.lon })),
  ];
  const startDate = new Date(Date.parse(START)).toISOString().slice(0, 10);
  const endDate = new Date(Date.parse(END)).toISOString().slice(0, 10);
  const models: EpisodeFile['models'] = [];
  const modelStart = `${startDate}T00:00:00Z`;
  let modelHours = 0;
  const pick = (arr: (number | null)[] | undefined, times: string[]) => {
    if (times[0] && `${times[0]}:00Z` !== modelStart) throw new Error(`unexpected model start ${times[0]}`);
    modelHours = Math.max(modelHours, times.length);
    return times.map((_, k) => (arr?.[k] === null || arr?.[k] === undefined ? null : r1(arr[k]!)));
  };
  type OmResp = { hourly: Record<string, (number | null)[]> & { time: string[] } };
  for (let i = 0; i < points.length; i += 40) {
    const batch = points.slice(i, i + 40);
    const lat = batch.map((p) => p.lat).join(',');
    const lon = batch.map((p) => p.lon).join(',');
    const common = `latitude=${lat}&longitude=${lon}&start_date=${startDate}&end_date=${endDate}&timezone=GMT`;
    const aq = await getJson<OmResp | OmResp[]>(
      `https://air-quality-api.open-meteo.com/v1/air-quality?${common}&hourly=pm2_5,pm10`,
    );
    const wx = await getJson<OmResp | OmResp[]>(
      `https://historical-forecast-api.open-meteo.com/v1/forecast?${common}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,visibility,boundary_layer_height,temperature_850hPa`,
    );
    const aqs = Array.isArray(aq) ? aq : [aq];
    const wxs = Array.isArray(wx) ? wx : [wx];
    batch.forEach((p, k) => {
      const a = aqs[k]!.hourly;
      const w = wxs[k]!.hourly;
      models.push({
        lat: p.lat,
        lon: p.lon,
        pm25: pick(a.pm2_5, a.time),
        pm10: pick(a.pm10, a.time),
        temp: pick(w.temperature_2m, w.time),
        rh: pick(w.relative_humidity_2m, w.time),
        windSpeed: pick(w.wind_speed_10m, w.time),
        windDir: pick(w.wind_direction_10m, w.time),
        visibility: pick(w.visibility, w.time),
        blh: pick(w.boundary_layer_height, w.time),
        t850: pick(w.temperature_850hPa, w.time),
      });
    });
    await sleep(500);
  }

  const episode: EpisodeFile = {
    meta: {
      title: 'Delhi smog episode, 13–19 November 2026',
      description:
        'Real hourly PM2.5 from CPCB/DPCC/IMD reference monitors and low-cost sensors (via OpenAQ), with the CAMS air-quality model and weather (via Open-Meteo) at every ground and station.',
      start: START,
      end: END,
      defaultAsOf: DEFAULT_AS_OF,
      modelStart,
      // Measured on the live OpenAQ feed on 18 Dec 2026: CPCB hourly values appear ~2 h after
      // the hour ends; AirGradient low-cost sensors within ~30 min.
      reportingLatencyHours: { reference: 2, lowcost: 0.5 },
      fetchedAt: new Date().toISOString(),
      sources: [
        { name: 'OpenAQ (CPCB, DPCC, IMD, UPPCB, HSPCB, AirGradient and others)', url: 'https://openaq.org', licence: 'CC BY 4.0 (per-provider terms apply)' },
        { name: 'Open-Meteo Air Quality API (CAMS)', url: 'https://open-meteo.com/en/docs/air-quality-api', licence: 'CC BY 4.0' },
        { name: 'Open-Meteo Historical Forecast API', url: 'https://open-meteo.com/en/docs/historical-forecast-api', licence: 'CC BY 4.0' },
      ],
      outages,
    },
    stations,
    models,
  };
  const out = resolve(root, 'demo/episode.json');
  writeFileSync(out, JSON.stringify(episode));
  console.log(`wrote ${out}: ${stations.length} stations, ${models.length} model points`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
