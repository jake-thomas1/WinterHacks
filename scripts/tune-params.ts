/**
 * Tune estimator parameters by leave-one-out on the recorded episode.
 *
 *   npm run tune
 *
 * Objective: mean log-RMSE across horizons, plus a penalty for 80%-band
 * coverage drifting from 80% (so the bands are honest, not just the centre).
 * Writes the winning parameters and the scores to config/params.tuned.json.
 * In-sample on one week of data: a starting point, re-tuned daily by the
 * backtest Lambda on live data (Tier 2).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leaveOneOut, loadEpisode, DEFAULT_PARAMS, type EpisodeFile, type EstimatorParams } from '../packages/estimator/src/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ep = JSON.parse(readFileSync(resolve(root, 'demo/episode.json'), 'utf8')) as EpisodeFile;
const snap = loadEpisode(ep);

// Every 5 h from day 2 (so the bias window has history), staggered across the day.
const asOfs: Date[] = [];
for (let t = Date.parse(ep.meta.start) + 26 * 3_600_000; t < Date.parse(ep.meta.end) - 6 * 3_600_000; t += 5 * 3_600_000) asOfs.push(new Date(t));
const horizons = [0, 3, 6];

const score = (p: Partial<EstimatorParams>) => {
  const rows = leaveOneOut(snap, { asOfs, horizons, params: p });
  const rmse = rows.reduce((a, r) => a + r.rmseLog, 0) / rows.length;
  const cov = rows.reduce((a, r) => a + Math.abs(r.coverage80 - 0.8), 0) / rows.length;
  return { obj: rmse + 0.5 * cov, rows };
};

const grid = {
  kDistPerKm: [0.06, 0.1, 0.15, 0.25, 0.35, 0.5],
  sigma0: [0.12, 0.25, 0.4, 0.55],
  sigmaModel: [0.55, 0.75, 0.95],
  kTimePerHour: [0.03, 0.06, 0.1, 0.15],
};
const results: { p: Partial<EstimatorParams>; obj: number }[] = [];
const t0 = Date.now();
for (const kDistPerKm of grid.kDistPerKm)
  for (const sigma0 of grid.sigma0)
    for (const sigmaModel of grid.sigmaModel)
      for (const kTimePerHour of grid.kTimePerHour) {
        const p = { kDistPerKm, sigma0, sigmaModel, kTimePerHour };
        results.push({ p, obj: score(p).obj });
      }
results.sort((a, b) => a.obj - b.obj);
console.log(`${results.length} combos in ${((Date.now() - t0) / 1000).toFixed(0)} s; best 5:`);
for (const r of results.slice(0, 5)) console.log(r.obj.toFixed(4), JSON.stringify(r.p));

// Second pass: calibrate the band width (rho, floor) for the winner.
const best = results[0]!.p;
let bestCal = { p: best, ...score(best) };
for (const rho of [0, 0.15, 0.3, 0.5, 0.8]) for (const sigmaFloor of [0.08, 0.2, 0.35, 0.5]) {
  const p = { ...best, rho, sigmaFloor };
  const s = score(p);
  if (s.obj < bestCal.obj) bestCal = { p, ...s };
}
const baseline = score({});
const modelOnly = score({ maxStations: 0 });
const fmt = (rows: ReturnType<typeof leaveOneOut>) =>
  rows.map((r) => `+${r.horizon}h n=${r.n} rmseLog=${r.rmseLog.toFixed(3)} medAbsErr=${r.medianAbsErr.toFixed(1)} cov80=${(r.coverage80 * 100).toFixed(0)}% bias=${r.biasLog.toFixed(3)}`).join('\n  ');
console.log('\nmodel only (bias-corrected):\n  ' + fmt(modelOnly.rows));
console.log('\nhand-set defaults:\n  ' + fmt(baseline.rows));
console.log('\ntuned ' + JSON.stringify(bestCal.p) + ':\n  ' + fmt(bestCal.rows));

writeFileSync(
  resolve(root, 'config/params.tuned.json'),
  JSON.stringify(
    {
      _comment: 'Written by scripts/tune-params.ts: leave-one-out on demo/episode.json (reference stations only). In-sample on one week; re-tuned daily on live data by the backtest Lambda.',
      tunedAt: new Date().toISOString(),
      episode: ep.meta.title,
      asOfs: asOfs.length,
      params: bestCal.p,
      scores: { tuned: bestCal.rows, handSet: baseline.rows, modelOnly: modelOnly.rows },
      defaultsAtTuning: { kDistPerKm: DEFAULT_PARAMS.kDistPerKm, sigma0: DEFAULT_PARAMS.sigma0, sigmaModel: DEFAULT_PARAMS.sigmaModel, kTimePerHour: DEFAULT_PARAMS.kTimePerHour, rho: DEFAULT_PARAMS.rho, sigmaFloor: DEFAULT_PARAMS.sigmaFloor },
    },
    null,
    2,
  ) + '\n',
);
