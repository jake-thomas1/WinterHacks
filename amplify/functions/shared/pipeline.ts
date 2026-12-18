/**
 * The backend's three jobs, written against `Db` so they run the same in Lambda (DynamoDB)
 * and offline (in-memory, scripts/live-dry-run.ts):
 *
 *   ingestStations  every 15 min  OpenAQ → STATION#<id>/TS#<iso>
 *   ingestModel     hourly        Open-Meteo → MODEL#<lat,lon>/RUN#<iso>
 *   computeWindows  on airdata.ingested → GROUND#/EST#, WINDOWS#/RUN#, SNAPSHOT#/LATEST
 *
 * Item layout (single table, pk/sk):
 *   CONFIG / STATIONS         station registry (OpenAQ ids, sensor ids, last stored reading)
 *   CONFIG / STATUS           per-source health: last success, last error
 *   CONFIG / PARAMS           estimator parameter overrides (tuned by the backtest)
 *   STATION#<id> / TS#<iso>   one reading, keyed by the STATION-REPORTED time (never ingest time)
 *   MODEL#<lat,lon> / RUN#<iso>  one model run at one location (hourly arrays)
 *   GROUND#<id> / EST#<iso>   the fused estimate at compute time, with its evidence
 *   WINDOWS#<campus> / RUN#<iso>  ranked practice windows
 *   SNAPSHOT#<campus> / LATEST  gzipped compact snapshot the API serves to the web app
 */
import { gzipSync } from 'node:zlib';
import {
  buildDashboard,
  epaLowCostCorrection,
  loadEpisode,
  locKey,
  type Campus,
  type Dashboard,
  type EpisodeFile,
  type EstimatorParams,
  type StationReading,
} from '../../../packages/estimator/src/index.js';
import type { Db, Item } from './db.js';
import { errMsg, log } from './log.js';
import type { OpenAqClient, StationMeta } from './openaq.js';
import type { ModelFetchResult, ModelPoint, ModelRun } from './openmeteo.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ttl = (now: Date, days: number) => Math.floor((now.getTime() + days * DAY) / 1000);

export const TTL_DAYS = { reading: 14, model: 3, computed: 14 } as const;
/** History the estimator needs: 24 h bias window + reporting delay. */
export const HISTORY_HOURS = 27;

export interface RegisteredStation extends StationMeta {
  /** Station-reported time of the newest reading we have stored. */
  lastReading?: string;
}

export interface SourceStatus {
  ok: boolean;
  /** Last attempt. */
  at: string;
  /** Last success. */
  lastOk?: string;
  error?: string;
  detail?: Record<string, unknown>;
}
export interface Status {
  stations?: SourceStatus;
  model?: SourceStatus;
}

// ---------------------------------------------------------------- small repo helpers

async function getRegistry(db: Db): Promise<RegisteredStation[]> {
  const it = await db.get('CONFIG', 'STATIONS');
  return (it?.stations as RegisteredStation[] | undefined) ?? [];
}

export async function getStatus(db: Db): Promise<Status> {
  const it = await db.get('CONFIG', 'STATUS');
  return { stations: it?.stations as SourceStatus | undefined, model: it?.model as SourceStatus | undefined };
}

async function putStatus(db: Db, part: keyof Status, s: Omit<SourceStatus, 'lastOk'>): Promise<void> {
  const cur = await getStatus(db);
  const prev = cur[part];
  const next: SourceStatus = { ...s, lastOk: s.ok ? s.at : prev?.lastOk };
  await db.put({ pk: 'CONFIG', sk: 'STATUS', ...cur, [part]: next });
}

export async function getParams(db: Db): Promise<Partial<EstimatorParams> | undefined> {
  const it = await db.get('CONFIG', 'PARAMS');
  return it?.params as Partial<EstimatorParams> | undefined;
}

function readingItem(st: StationMeta, r: StationReading, now: Date): Item {
  const corrected = st.grade === 'lowcost' && r.rh !== undefined ? epaLowCostCorrection(r.pm25, r.rh) : undefined;
  return {
    pk: `STATION#${st.id}`,
    sk: `TS#${r.t}`,
    t: r.t,
    pm25: r.pm25,
    ...(r.rh !== undefined ? { rh: r.rh } : {}),
    ...(corrected !== undefined ? { pm25Corrected: Math.round(corrected * 10) / 10 } : {}),
    grade: st.grade,
    ingestedAt: now.toISOString(),
    ttl: ttl(now, TTL_DAYS.reading),
  };
}

// ---------------------------------------------------------------- ingestStations

export interface IngestStationsResult {
  ok: boolean;
  stations: number;
  checked: number;
  newReadings: number;
  failures: number;
  error?: string;
}

export async function ingestStations(deps: {
  db: Db;
  openaq: OpenAqClient;
  campus: Campus;
  now?: Date;
  /** Stop starting new station fetches after this time (Lambda time budget). */
  deadline?: number;
}): Promise<IngestStationsResult> {
  const { db, openaq, campus } = deps;
  const now = deps.now ?? new Date();
  const prev = new Map((await getRegistry(db)).map((s) => [s.id, s]));

  let discovered: StationMeta[];
  try {
    discovered = await openaq.locations(campus.grounds, campus.searchRadiusKm);
  } catch (e) {
    const error = errMsg(e);
    log('error', 'openaq locations failed', { error });
    await putStatus(db, 'stations', { ok: false, at: now.toISOString(), error });
    return { ok: false, stations: prev.size, checked: 0, newReadings: 0, failures: 1, error };
  }

  const registry: RegisteredStation[] = discovered.map((s) => ({ ...s, lastReading: prev.get(s.id)?.lastReading }));
  const historyFrom = now.getTime() - HISTORY_HOURS * HOUR;
  let checked = 0;
  let newReadings = 0;
  let failures = 0;
  // Freshest first, so a time-out skips the stations that matter least.
  const order = [...registry].sort((a, b) => Date.parse(b.datetimeLast ?? '0') - Date.parse(a.datetimeLast ?? '0'));
  for (const st of order) {
    if (deps.deadline && Date.now() > deps.deadline) {
      log('warn', 'time budget reached; remaining stations wait for the next run', { remaining: order.length - checked });
      break;
    }
    const last = st.lastReading ? Date.parse(st.lastReading) : 0;
    // OpenAQ's datetimeLast runs ahead of the hourly aggregates, so it only says "maybe new".
    if (!st.datetimeLast || Date.parse(st.datetimeLast) <= last) continue;
    const from = Math.max(last + 1000, historyFrom);
    if (from >= now.getTime()) continue;
    checked++;
    try {
      const rs = (await openaq.readings(st, new Date(from).toISOString(), now.toISOString())).filter(
        (r) => Date.parse(r.t) > last && Date.parse(r.t) <= now.getTime(),
      );
      if (!rs.length) continue;
      await db.putMany(rs.map((r) => readingItem(st, r, now)));
      newReadings += rs.length;
      st.lastReading = rs.reduce((m, r) => (r.t > m ? r.t : m), st.lastReading ?? '');
    } catch (e) {
      failures++;
      log('warn', 'station fetch failed', { station: st.id, name: st.name, error: errMsg(e) });
    }
  }

  await db.put({ pk: 'CONFIG', sk: 'STATIONS', stations: registry, updatedAt: now.toISOString() });
  const ok = failures < Math.max(3, checked / 2);
  await putStatus(db, 'stations', {
    ok,
    at: now.toISOString(),
    ...(ok ? {} : { error: `${failures} of ${checked} station fetches failed` }),
    detail: { stations: registry.length, checked, newReadings, failures },
  });
  log('info', 'ingestStations done', { stations: registry.length, checked, newReadings, failures });
  return { ok, stations: registry.length, checked, newReadings, failures };
}

// ---------------------------------------------------------------- ingestModel

export function modelPoints(campus: Campus, stations: StationMeta[]): ModelPoint[] {
  const seen = new Set<string>();
  const out: ModelPoint[] = [];
  for (const p of [...campus.grounds, ...stations]) {
    const k = locKey(p.lat, p.lon);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ lat: p.lat, lon: p.lon });
  }
  return out;
}

export async function ingestModel(deps: {
  db: Db;
  campus: Campus;
  fetchModel: (points: ModelPoint[]) => Promise<ModelFetchResult>;
  now?: Date;
}): Promise<{ ok: boolean; points: number; weatherOk: boolean; error?: string }> {
  const { db, campus } = deps;
  const now = deps.now ?? new Date();
  const points = modelPoints(campus, await getRegistry(db));
  try {
    const { runs, weatherOk } = await deps.fetchModel(points);
    const runIso = new Date(Math.floor(now.getTime() / HOUR) * HOUR).toISOString();
    await db.putMany(
      runs.map((r) => ({
        pk: `MODEL#${locKey(r.lat, r.lon)}`,
        sk: `RUN#${runIso}`,
        run: r,
        weather: weatherOk,
        ttl: ttl(now, TTL_DAYS.model),
      })),
    );
    await putStatus(db, 'model', {
      ok: runs.length > 0,
      at: now.toISOString(),
      ...(weatherOk ? {} : { error: 'weather unavailable; air-quality model only' }),
      detail: { points: points.length, runs: runs.length, weatherOk },
    });
    log('info', 'ingestModel done', { points: points.length, runs: runs.length, weatherOk });
    return { ok: runs.length > 0, points: points.length, weatherOk };
  } catch (e) {
    const error = errMsg(e);
    log('error', 'model fetch failed', { error });
    await putStatus(db, 'model', { ok: false, at: now.toISOString(), error });
    return { ok: false, points: points.length, weatherOk: false, error };
  }
}

// ---------------------------------------------------------------- computeWindows

const MODEL_FIELDS = ['pm25', 'pm10', 'temp', 'rh', 'windSpeed', 'windDir', 'visibility', 'blh', 't850'] as const;

/** Read the latest data back out of the table as an `EpisodeFile`, the same compact format as the demo. */
export async function assembleLiveFile(db: Db, campus: Campus, now: Date): Promise<EpisodeFile> {
  const registry = await getRegistry(db);
  const start = new Date(Math.floor((now.getTime() - HISTORY_HOURS * HOUR) / HOUR) * HOUR);
  const startMs = start.getTime();

  const stations: EpisodeFile['stations'] = [];
  for (const st of registry) {
    const items = await db.query(`STATION#${st.id}`, { skFrom: `TS#${start.toISOString()}`, skTo: `TS#${now.toISOString()}` });
    stations.push({
      id: st.id,
      name: st.name,
      lat: st.lat,
      lon: st.lon,
      grade: st.grade,
      provider: st.provider,
      r: items.map((it) => {
        const h = Math.round(((Date.parse(it.t as string) - startMs) / HOUR) * 100) / 100;
        return it.rh === undefined ? [h, it.pm25 as number] : [h, it.pm25 as number, it.rh as number];
      }),
    });
  }

  const runs: ModelRun[] = [];
  for (const p of modelPoints(campus, registry)) {
    const [latest] = await db.query(`MODEL#${locKey(p.lat, p.lon)}`, { latestFirst: true, limit: 1 });
    if (latest) runs.push(latest.run as ModelRun);
  }
  // Runs from different ingests can start on different days: re-grid onto one common start.
  const modelStartMs = runs.length ? Math.min(...runs.map((r) => Date.parse(r.start))) : startMs;
  const models: EpisodeFile['models'] = runs.map((r) => {
    const off = (Date.parse(r.start) - modelStartMs) / HOUR;
    const out: Record<string, unknown> = { lat: r.lat, lon: r.lon };
    for (const f of MODEL_FIELDS) {
      const col = r[f];
      if (col) out[f] = [...Array<null>(off).fill(null), ...col];
    }
    return out as unknown as EpisodeFile['models'][number];
  });

  return {
    meta: {
      title: `Live data for ${campus.name}`,
      description: 'Latest PM2.5 from nearby monitors (via OpenAQ) and the CAMS model with weather (via Open-Meteo).',
      start: start.toISOString(),
      end: now.toISOString(),
      modelStart: new Date(modelStartMs).toISOString(),
      defaultAsOf: now.toISOString(),
      fetchedAt: now.toISOString(),
      sources: [
        { name: 'OpenAQ (CPCB, DPCC, IMD, AirGradient and others)', url: 'https://openaq.org', licence: 'CC BY 4.0 (per-provider terms apply)' },
        { name: 'Open-Meteo Air Quality API (CAMS)', url: 'https://open-meteo.com/en/docs/air-quality-api', licence: 'CC BY 4.0' },
        { name: 'Open-Meteo Forecast API', url: 'https://open-meteo.com/en/docs', licence: 'CC BY 4.0' },
      ],
      // Live data needs no replayed delay: readings simply arrive late.
      reportingLatencyHours: { reference: 0, lowcost: 0 },
      outages: [],
    },
    stations,
    models,
  };
}

export interface ComputeResult {
  computedAt: string;
  dashboard: Dashboard;
  file: EpisodeFile;
  bytes: number;
}

export async function computeWindows(deps: { db: Db; campus: Campus; now?: Date }): Promise<ComputeResult> {
  const { db, campus } = deps;
  const now = deps.now ?? new Date();
  const iso = now.toISOString();
  const file = await assembleLiveFile(db, campus, now);
  const params = await getParams(db);
  const dashboard = buildDashboard(loadEpisode(file), campus, { asOf: now, params });
  const status = await getStatus(db);
  const gz = gzipSync(JSON.stringify(file));
  const expires = ttl(now, TTL_DAYS.computed);

  const items: Item[] = dashboard.grounds.map((g) => ({
    pk: `GROUND#${g.ground.id}`,
    sk: `EST#${iso}`,
    median: g.now.median,
    lo80: g.now.lo80,
    hi80: g.now.hi80,
    pSafe: g.now.pSafe,
    grade: g.now.grade,
    gradeReason: g.now.gradeReason,
    evidence: JSON.stringify(g.now.evidence),
    ttl: expires,
  }));
  items.push({
    pk: `WINDOWS#${campus.id}`,
    sk: `RUN#${iso}`,
    windows: JSON.stringify(dashboard.windows),
    bestAvailable: dashboard.bestAvailable ? JSON.stringify(dashboard.bestAvailable) : undefined,
    stationsReporting: dashboard.status.stationsReporting,
    degraded: dashboard.status.degraded,
    ttl: expires,
  });
  await db.putMany(items);
  // Overwritten every run; ~60-100 KB, well under DynamoDB's 400 KB item limit.
  await db.put({
    pk: `SNAPSHOT#${campus.id}`,
    sk: 'LATEST',
    computedAt: iso,
    gz: new Uint8Array(gz),
    status: JSON.stringify(status),
    params: params ? JSON.stringify(params) : undefined,
  });
  log('info', 'computeWindows done', {
    windows: dashboard.windows.length,
    best: dashboard.windows[0] && { ground: dashboard.windows[0].groundId, start: dashboard.windows[0].start, pSafe: dashboard.windows[0].pSafe },
    stationsReporting: dashboard.status.stationsReporting,
    degraded: dashboard.status.degraded,
    snapshotBytes: gz.length,
  });
  return { computedAt: iso, dashboard, file, bytes: gz.length };
}

// ---------------------------------------------------------------- API

/** What `getDashboard` returns to the web app (as AWSJSON). */
export interface LivePayload {
  campusId: string;
  computedAt: string;
  /** base64 of the gzipped `EpisodeFile`; the browser runs the same estimator on it. */
  snapshotGz: string;
  status: Status;
  params?: Partial<EstimatorParams>;
}

export async function readLatest(db: Db, campusId: string): Promise<LivePayload | null> {
  const it = await db.get(`SNAPSHOT#${campusId}`, 'LATEST');
  if (!it) return null;
  return {
    campusId,
    computedAt: it.computedAt as string,
    snapshotGz: Buffer.from(it.gz as Uint8Array).toString('base64'),
    status: JSON.parse((it.status as string | undefined) ?? '{}') as Status,
    ...(it.params ? { params: JSON.parse(it.params as string) as Partial<EstimatorParams> } : {}),
  };
}
