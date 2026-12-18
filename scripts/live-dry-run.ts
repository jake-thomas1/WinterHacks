/**
 * Run the whole live backend path offline: real OpenAQ + Open-Meteo, in-memory table.
 *
 *   OPENAQ_API_KEY=... npm run live-dry-run [-- --out <file for the getDashboard payload>]
 *
 * Exactly the code the Lambdas run (amplify/functions/shared/pipeline.ts), minus DynamoDB
 * and EventBridge. Prints what the API would return and the dashboard it produces.
 */
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildDashboard, loadEpisode, type EpisodeFile } from '../packages/estimator/src/index.js';
import { campus } from '../amplify/functions/shared/campus.js';
import { memoryDb } from '../amplify/functions/shared/db.js';
import { openAq } from '../amplify/functions/shared/openaq.js';
import { fetchModel } from '../amplify/functions/shared/openmeteo.js';
import { computeWindows, ingestModel, ingestStations, readLatest } from '../amplify/functions/shared/pipeline.js';

const key = process.env.OPENAQ_API_KEY;
if (!key) {
  console.error('Set OPENAQ_API_KEY (see .env.example).');
  process.exit(1);
}
const outIdx = process.argv.indexOf('--out');
const out = outIdx > 0 ? process.argv[outIdx + 1] : undefined;

const db = memoryDb();
const t0 = Date.now();
const s = await ingestStations({ db, openaq: openAq(key), campus });
console.log(`ingestStations: ${JSON.stringify(s)} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const m = await ingestModel({ db, campus, fetchModel: (p) => fetchModel(p) });
console.log(`ingestModel: ${JSON.stringify(m)}`);
const c = await computeWindows({ db, campus });
console.log(`computeWindows: snapshot ${(c.bytes / 1024).toFixed(0)} KB gzipped, ${db.items.size} items in table`);

const api = await readLatest(db, campus.id);
if (!api) throw new Error('no snapshot');
const file = JSON.parse(gunzipSync(Buffer.from(api.snapshotGz, 'base64')).toString()) as EpisodeFile;
const d = buildDashboard(loadEpisode(file), campus, { asOf: new Date(api.computedAt), params: api.params });
console.log(`API payload ${(JSON.stringify(api).length / 1024).toFixed(0)} KB; status ${JSON.stringify(api.status)}`);
console.log(`stations reporting ${d.status.stationsReporting}/${d.status.stationsNearby}, bias ${d.status.bias.toFixed(2)}, degraded ${d.status.degraded}`);
for (const g of d.grounds) {
  console.log(
    `  ${g.ground.name}: ${g.now.median.toFixed(0)} µg/m³ (${g.now.lo80.toFixed(0)}–${g.now.hi80.toFixed(0)}), grade ${g.now.grade}, P(safe) ${(g.now.pSafe * 100).toFixed(0)}%, nearest ${g.nearestStation?.name} ${g.nearestStation?.distanceKm.toFixed(1)} km, ${g.nearestStation?.ageHours?.toFixed(1)} h old`,
  );
}
const w = d.windows[0] ?? d.bestAvailable;
console.log(w ? `best${d.windows[0] ? '' : ' (least-bad)'}: ${w.groundId} ${w.start}–${w.end} P(safe) ${(w.pSafe * 100).toFixed(0)}% — ${w.why}` : 'no window');
if (out) {
  // The exact payload getDashboard would return (used to test the web app's live mode offline).
  writeFileSync(out, JSON.stringify(api));
  console.log(`wrote ${out}`);
}
