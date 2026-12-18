import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildDashboard, loadEpisode, type Campus, type EpisodeFile, type StationReading } from '../../../packages/estimator/src/index.js';
import { memoryDb } from './db.js';
import { getJson, HttpError } from './http.js';
import type { OpenAqClient, StationMeta } from './openaq.js';
import { fetchModel, type ModelPoint, type ModelRun } from './openmeteo.js';
import { computeWindows, getStatus, ingestModel, ingestStations, readLatest } from './pipeline.js';

const HOUR = 3_600_000;
const NOW = new Date('2026-12-18T06:45:00Z'); // 12:15 IST

const campus: Campus = {
  id: 'test',
  name: 'Test Campus',
  timezone: 'Asia/Kolkata',
  searchRadiusKm: 25,
  aqiStandard: 'NAQI',
  safeThresholdPm25: 60,
  grounds: [
    { id: 'near', name: 'Near Ground', lat: 28.66, lon: 77.16 },
    { id: 'far', name: 'Far Ground', lat: 28.785, lon: 76.95 },
  ],
};

const META: StationMeta[] = [
  { id: 'oaq-1', name: 'Next door', lat: 28.662, lon: 77.161, grade: 'reference', provider: 'CPCB', pmSensorId: 11, datetimeLast: '' },
  { id: 'oaq-2', name: 'Low-cost', lat: 28.7, lon: 77.1, grade: 'lowcost', provider: 'AirGradient', pmSensorId: 21, rhSensorId: 22, datetimeLast: '' },
];

/** Fake OpenAQ: hourly readings up to `latestH` hours before NOW; records every call. */
function fakeOpenAq(opts: { latestHoursAgo?: number; failLocations?: boolean; failStation?: string } = {}) {
  const calls: string[] = [];
  const lag = opts.latestHoursAgo ?? 1;
  const latest = new Date(Math.floor((NOW.getTime() - lag * HOUR) / HOUR) * HOUR + HOUR / 2);
  const client: OpenAqClient = {
    async locations() {
      calls.push('locations');
      if (opts.failLocations) throw new HttpError('HTTP 503 from api.openaq.org', 503, true);
      return META.map((m) => ({ ...m, datetimeLast: latest.toISOString() }));
    },
    async readings(meta, fromIso, toIso) {
      calls.push(`readings:${meta.id}`);
      if (meta.id === opts.failStation) throw new Error('boom');
      const out: StationReading[] = [];
      for (let t = latest.getTime(); t >= Date.parse(fromIso); t -= HOUR) {
        if (t <= Date.parse(toIso)) out.push({ t: new Date(t).toISOString(), pm25: 40, ...(meta.rhSensorId ? { rh: 85 } : {}) });
      }
      return out.reverse();
    },
  };
  return { client, calls };
}

/** Fake model: flat PM2.5 at every point from 00:00 UTC yesterday for 4 days. */
const fakeModel = (pm25 = 80) => async (points: ModelPoint[]) => {
  const start = new Date(Math.floor(NOW.getTime() / (24 * HOUR)) * 24 * HOUR - 24 * HOUR).toISOString();
  const runs: ModelRun[] = points.map((p) => ({
    ...p,
    start,
    pm25: Array(96).fill(pm25),
    temp: Array(96).fill(18),
    rh: Array(96).fill(60),
    windSpeed: Array(96).fill(8),
    windDir: Array(96).fill(300),
    visibility: Array(96).fill(4000),
  }));
  return { runs, weatherOk: true };
};

describe('ingestStations', () => {
  it('stores readings under the station-reported time and skips stations with nothing new', async () => {
    const db = memoryDb();
    const { client, calls } = fakeOpenAq();
    const r1 = await ingestStations({ db, openaq: client, campus, now: NOW });
    expect(r1).toMatchObject({ ok: true, stations: 2, checked: 2, failures: 0 });
    expect(r1.newReadings).toBeGreaterThan(40);
    const items = await db.query('STATION#oaq-1');
    expect(items.length).toBeGreaterThan(20);
    for (const it of items) {
      expect(it.sk).toBe(`TS#${it.t as string}`);
      expect(Date.parse(it.t as string)).toBeLessThanOrEqual(NOW.getTime());
      expect(it.ttl).toBeGreaterThan(NOW.getTime() / 1000);
    }
    // Low-cost readings carry the humidity correction (foggy RH makes them over-read).
    const lc = (await db.query('STATION#oaq-2'))[0]!;
    expect(lc.pm25Corrected as number).toBeLessThan(lc.pm25 as number);

    calls.length = 0;
    const r2 = await ingestStations({ db, openaq: client, campus, now: new Date(NOW.getTime() + 15 * 60_000) });
    expect(r2.checked).toBe(0);
    expect(calls).toEqual(['locations']);
  });

  it('keeps going when one station fails, and reports a feed outage without wiping the registry', async () => {
    const db = memoryDb();
    const partial = await ingestStations({ db, openaq: fakeOpenAq({ failStation: 'oaq-2' }).client, campus, now: NOW });
    expect(partial).toMatchObject({ ok: true, failures: 1 });
    expect((await db.query('STATION#oaq-1')).length).toBeGreaterThan(0);

    const down = await ingestStations({ db, openaq: fakeOpenAq({ failLocations: true }).client, campus, now: NOW });
    expect(down.ok).toBe(false);
    const status = await getStatus(db);
    expect(status.stations).toMatchObject({ ok: false, error: expect.stringContaining('503') });
    expect(status.stations?.lastOk).toBeDefined();
    expect(((await db.get('CONFIG', 'STATIONS'))?.stations as unknown[]).length).toBe(2);
  });
});

describe('computeWindows', () => {
  it('writes estimates, windows and a snapshot the API serves, and the browser recomputes the same answer', async () => {
    const db = memoryDb();
    await ingestStations({ db, openaq: fakeOpenAq().client, campus, now: NOW });
    const m = await ingestModel({ db, campus, fetchModel: fakeModel(), now: NOW });
    expect(m).toMatchObject({ ok: true, points: 4, weatherOk: true });

    const c = await computeWindows({ db, campus, now: NOW });
    expect(await db.query('GROUND#near')).toHaveLength(1);
    expect(await db.query(`WINDOWS#${campus.id}`)).toHaveLength(1);
    const near = c.dashboard.grounds.find((g) => g.ground.id === 'near')!;
    expect(near.now.grade).toBe('A');
    // Stations read 40 where the model says 80: the bias correction pulls the model down.
    expect(near.now.median).toBeLessThan(60);

    const api = await readLatest(db, campus.id);
    expect(api?.computedAt).toBe(NOW.toISOString());
    const file = JSON.parse(gunzipSync(Buffer.from(api!.snapshotGz, 'base64')).toString()) as EpisodeFile;
    const again = buildDashboard(loadEpisode(file), campus, { asOf: new Date(api!.computedAt), params: api!.params });
    expect(again.windows).toEqual(c.dashboard.windows);
    expect(again.grounds.map((g) => g.now.median)).toEqual(c.dashboard.grounds.map((g) => g.now.median));
  });

  it('degrades to model-only (grade D, flagged) when no station data has arrived', async () => {
    const db = memoryDb();
    await ingestStations({ db, openaq: fakeOpenAq({ failLocations: true }).client, campus, now: NOW });
    await ingestModel({ db, campus, fetchModel: fakeModel(), now: NOW });
    const c = await computeWindows({ db, campus, now: NOW });
    expect(c.dashboard.grounds.every((g) => g.now.grade === 'D')).toBe(true);
    expect(c.dashboard.status.degraded).toBe(true);
  });

  it('returns null from the API before the first compute', async () => {
    expect(await readLatest(memoryDb(), 'test')).toBeNull();
  });
});

describe('external calls', () => {
  const res = (status: number, body: unknown = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('retries 5xx and 429, but not other 4xx', async () => {
    let n = 0;
    const flaky = (async () => (++n < 3 ? res(503) : res(200, { ok: 1 }))) as typeof fetch;
    expect(await getJson('https://x.test/a', { fetchImpl: flaky, tries: 3 })).toEqual({ ok: 1 });
    expect(n).toBe(3);

    let m = 0;
    const bad = (async () => (m++, res(401))) as typeof fetch;
    await expect(getJson('https://x.test/a', { fetchImpl: bad, tries: 3 })).rejects.toThrow('401');
    expect(m).toBe(1);
  }, 10_000);

  it('aligns weather to air quality by timestamp and carries on without weather', async () => {
    const aqTime = ['2026-12-17T00:00', '2026-12-17T01:00', '2026-12-17T02:00'];
    const wxTime = aqTime.slice(1);
    const aq = { hourly: { time: aqTime, pm2_5: [100, 110, 120], pm10: [1, 2, 3] } };
    const wx = { hourly: { time: wxTime, temperature_2m: [10, 11], boundary_layer_height: [200, 300] } };
    const ok = (async (u: string | URL) => res(200, String(u).includes('air-quality') ? aq : wx)) as typeof fetch;
    const r = await fetchModel([{ lat: 1, lon: 2 }], { http: { fetchImpl: ok } });
    expect(r.weatherOk).toBe(true);
    expect(r.runs[0]).toMatchObject({ start: '2026-12-17T00:00:00Z', pm25: [100, 110, 120], temp: [null, 10, 11], blh: [null, 200, 300] });

    const limited = (async (u: string | URL) => (String(u).includes('air-quality') ? res(200, aq) : res(429))) as typeof fetch;
    const r2 = await fetchModel([{ lat: 1, lon: 2 }], { http: { fetchImpl: limited, tries: 1 } });
    expect(r2.weatherOk).toBe(false);
    expect(r2.runs[0]!.pm25).toEqual([100, 110, 120]);
    expect(r2.runs[0]!.temp).toBeUndefined();
  });
});
