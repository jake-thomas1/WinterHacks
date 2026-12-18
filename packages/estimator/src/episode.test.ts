/**
 * Regression tests on the real recorded episode (demo/episode.json). They pin
 * the behaviour the demo video relies on, and that the tuned bands stay honest.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leaveOneOut } from './backtest.js';
import { buildDashboard, type Campus } from './dashboard.js';
import { loadEpisode, type EpisodeFile } from './episode.js';

const root = resolve(__dirname, '../../..');
const ep = JSON.parse(readFileSync(resolve(root, 'demo/episode.json'), 'utf8')) as EpisodeFile;
const campus = JSON.parse(readFileSync(resolve(root, 'config/campus.json'), 'utf8')) as Campus;
const snap = loadEpisode(ep);
const asOf = new Date(ep.meta.defaultAsOf);
const DU = 'oaq-5610'; // North Campus, DU, Delhi - IMD: 0.3 km from North Ground

describe('recorded Delhi episode', () => {
  it('loads real stations and model points', () => {
    expect(snap.stations.length).toBeGreaterThan(40);
    expect(snap.stations.find((s) => s.id === DU)).toBeDefined();
    expect(Object.keys(snap.models).length).toBeGreaterThan(snap.stations.length);
  });

  it('at the default replay time: each ground shows its own case of the hard part', () => {
    const d = buildDashboard(snap, campus, { asOf });
    const g = Object.fromEntries(d.grounds.map((x) => [x.ground.id, x]));
    expect(g.north!.now.evidence.find((e) => e.kind === 'station')!.distanceKm).toBeLessThan(0.5);
    expect(g.outer!.now.grade).toBe('C');
    const width = (id: string) => Math.log(g[id]!.now.hi80 / g[id]!.now.lo80);
    expect(width('north')).toBeLessThan(width('west'));
    expect(width('west')).toBeLessThan(width('outer'));
    // Every station in view carries a reported time and an age.
    for (const s of d.stations.filter((x) => x.lastReported)) expect(s.ageHours).toBeGreaterThanOrEqual(0);
  });

  it('recommends North Ground, and stops when its next-door station goes stale', () => {
    const d = buildDashboard(snap, campus, { asOf });
    expect(d.windows[0]?.groundId).toBe('north');
    const stale = buildDashboard(snap, campus, { asOf, staleHours: { [DU]: 6 } });
    expect(stale.windows.find((w) => w.groundId === 'north')).toBeUndefined();
    const north = (x: typeof d) => x.grounds.find((y) => y.ground.id === 'north')!.now;
    expect(Math.log(north(stale).hi80 / north(stale).lo80)).toBeGreaterThan(Math.log(north(d).hi80 / north(d).lo80));
  });

  it('discloses the engineered outage, and the station really is ~3 h stale', () => {
    expect(ep.meta.outages).toHaveLength(1);
    const d = buildDashboard(snap, campus, { asOf });
    const bawana = d.stations.find((s) => s.id === ep.meta.outages[0]!.stationId)!;
    expect(bawana.ageHours).toBeGreaterThanOrEqual(2.5);
    expect(bawana.ageHours).toBeLessThanOrEqual(3.5);
  });

  it('leave-one-out: tuned 80% bands are honest (70–90% coverage) and beat the model alone', () => {
    const asOfs = [26, 50, 74, 98, 122, 146].map((h) => new Date(Date.parse(ep.meta.start) + h * 3_600_000));
    const [tuned] = leaveOneOut(snap, { asOfs, horizons: [0] });
    const [modelOnly] = leaveOneOut(snap, { asOfs, horizons: [0], params: { maxStations: 0 } });
    expect(tuned!.coverage80).toBeGreaterThan(0.7);
    expect(tuned!.coverage80).toBeLessThan(0.9);
    expect(tuned!.rmseLog).toBeLessThan(modelOnly!.rmseLog);
  });
});
