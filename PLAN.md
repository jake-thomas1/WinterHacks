# Clear Air Window: build plan

**Deadline:** Sun 20 Dec 2026, 23:59 IST. Internal target: deployed Tier 1 MVP on 18 Dec.
**Prime directive:** depth over breadth. Nothing half-built is visible in the UI; unfinished features stay behind a flag or get deleted.

Legend: `[x]` done and seen working · `[~]` in progress · `[ ]` not started

## Phase 0: scaffold
- [x] npm-workspaces monorepo: `apps/web`, `packages/estimator`, `amplify/`
- [x] Web: React 19 + Vite + TypeScript 5.9 + Tailwind v4 (wintry palette + NAQI colours), Recharts, MapLibre GL, aws-amplify
- [x] Estimator package with Vitest (log-space helpers + first tests green)
- [x] Amplify Gen 2 backend skeleton: Cognito auth, DynamoDB single table (TTL + Streams), custom EventBridge bus
- [x] `amplify.yml` for Amplify Hosting (backend pipeline-deploy then web build)
- [x] `config/campus.json` with placeholder Delhi grounds
- [x] `.env.example`, `.gitignore` (no secrets, no `amplify_outputs.json`)
- [x] OpenAQ key + data-API network access for the dev container (OpenAQ key saved as a network secret, never in git)
- [ ] **Waiting on team:** AWS account/region (suggest `ap-south-1`), Amplify console connected to the repo, real campus + ground coordinates

## Phase 1: estimator + real data
- [x] `packages/estimator`: log-space fusion of bias-corrected CAMS model + time-shifted stations; variance from distance, staleness, sensor grade, wind geometry; correlation inflation; grades A–D with plain-English reasons; evidence breakdown
- [x] NAQI + US EPA (2024) PM2.5 AQI, EPA low-cost-sensor humidity correction (EPA breakpoints + base correction verified against official sources; NAQI pending, see Blockers)
- [x] Window finder: 30-min slots × P(safe) × daylight × comfort × fog × evening dew; top 3 windows ≥ 60 min, least-bad fallback
- [x] `buildDashboard()`: one function used by both the Lambda (live) and the browser (demo), so they can't disagree
- [x] `scripts/fetch-episode.ts` → `demo/episode.json`: real 13–19 Nov 2026 Delhi episode, 64 stations (58 reference, 6 low-cost), CAMS + weather at 67 points
- [x] Demo loader `loadEpisode()` with replayed reporting delay (CPCB ~2 h, measured on the live feed)
- [x] Leave-one-out backtest + `scripts/tune-params.ts`: tuned bands cover 80/77/79% at +0/+3/+6 h (hand-set guess: 38–42%); nowcast median error 36 µg/m³ vs 58 for model alone
- [x] 34 Vitest tests incl. regression tests on the real episode that pin the demo story

## Tier 1: MUST ship
- [x] 1. Live ingest (EventBridge rules: stations every 15 min, model hourly) into DynamoDB. **Running in `ap-south-1` (20 Dec)**: the deployed `?live=1` loads through Cognito guest access and AppSync, showing a forecast computed minutes earlier from real station readings. Before deploying it was tested offline: real OpenAQ + Open-Meteo through the exact Lambda code into an in-memory table (`npm run live-dry-run`), offline CDK synth of every stack, bundled Lambdas load, `?live=1` verified in the browser against a mocked AppSync with the real Amplify client.
- [x] 2. Uncertainty-aware estimator per ground (§4 spec) with unit tests
- [x] 3. Window finder: top 3 windows in next 48 h ranked by P(safe) × daylight × comfort (logic done; UI in Phase 3)
- [x] 4. Dashboard: hero card, per-ground timeline with band, ground cards with grade, freshness chip on every station (verified in browser, phone size)
- [x] 5. Ground detail screen (`#/ground/<id>`): full evidence breakdown, SVG monitor map (distance rings, freshness colours, weight-sized dots), 48 h forecast, nearby monitors with freshness chips and the stale simulator (verified in browser at phone size)
- [x] 6. Demo mode (recorded real Delhi smog episode, replay clock, scrubber, "Demo" pill) + "make this station stale" simulator (flip verified in browser)
- [x] 7. First-run onboarding (3 steps), plain-language labels, tooltip on every grade (Krishna's components, wired)
- [x] 8. Deployed on Amplify Hosting (Mumbai): <https://main.d2xja52nvbwulp.amplifyapp.com>, demo mode by default, `?live=1` for live data (both checked in a browser on 20 Dec, no console errors)

## Tier 2: standout (only after Tier 1 is deployed and committed)
- [ ] 9. **Cut (20 Dec):** not enough time to deploy and test it safely before the deadline. Smog alerts: EventBridge Scheduler one-time schedule 45 min before window → Lambda → SNS email; "window closed" on cancel
- [x] 10. Inversion strip ("Mixing height" under every forecast chart, from boundary-layer height) with the one-line explainer (Krishna)
- [x] 11. Squad share: WhatsApp message, `.ics` with a 45-min reminder, copy button; demo shares are labelled as demo (6 tests; verified in browser)
- [~] 12. "How accurate are we?" page (`#/accuracy`): leave-one-out results in plain words, coverage bars vs 80% target, error table, honest limits, and an in-browser re-run that reproduces the stored numbers (verified). Not built: a daily backtest Lambda on live data (params are tuned offline by `npm run tune`).

## Tier 3: only if everything above is solid
- [ ] 13. Cricket session planner (drill intensity, inhaled-dose estimate, sensitive-player mode)
- [ ] 14. "Ask the pitch" Strands agent on Bedrock, calling the estimator as tools

## Phase 2: backend (code done 19 Dec, deployed 20 Dec)
- [x] `amplify/functions/shared/pipeline.ts`: ingestStations, ingestModel, computeWindows, readLatest against a `Db` interface (DynamoDB in Lambda, in-memory offline)
- [x] Lambdas (Node 24): `ingest-stations` (15 min), `ingest-model` (hourly), `compute-windows` (on `airdata.ingested`, emits `windows.updated`), `get-dashboard` (AppSync resolver)
- [x] CDK in `backend.ts`: table, custom bus, 3 EventBridge rules, least-privilege grants; OPENAQ_API_KEY as Amplify `secret()`
- [x] AppSync `getDashboard` (guest access via Cognito identity pool); web `?live=1` fetches it, falls back to the demo with the reason
- [x] 7 backend tests (stored by reported time, dedupe, partial failure, feed outage → grade D, browser recompute = Lambda result, retries, weather fallback)
- [x] Deployed via Amplify Hosting (Chris, 20 Dec; the account caps Lambda memory at 512 MiB, so the CDK bucket-deployment Lambda is capped too). Real station and forecast data reach the browser through DynamoDB and AppSync

## Phase 6: submission kit
- [~] `README.md`: problem, persona, screenshots, hard-part diagram, architecture, AWS services and why, run locally, cost, limitations, team. Live URL added 20 Dec.
- [x] `docs/architecture.md` with Mermaid diagram + in-app "How it works / Built on AWS" page (`#/about`, verified at 390 px and 1080p)
- [x] `docs/WRITEUP.md` (by judging criteria; ~830 words of body, trim if the portal has a limit)
- [x] `docs/demo-video-script.md` (≤ 2:50, real on-screen numbers) + shot checklist
- [ ] Final pass: build, lint, typecheck, tests, mobile Lighthouse, first-time-user click-through

## Decisions log
- **TypeScript pinned to 5.9.3** across the repo. Vite's template now ships TS 7; Amplify's `ampx` type-checks the backend with the TS compiler API and 5.x is the boring, known-good choice.
- **Amplify Hosting builds the backend** (`ampx pipeline-deploy` in `amplify.yml`), so production deploys need no local AWS credentials: connect the GitHub repo in the Amplify console.
- **Event bus name is CDK-generated** (not hard-coded `clear-air-bus`) so a sandbox and the production branch can live in one account without a name clash; the name is published in `amplify_outputs.json` under `custom`.
- **NAQI safe threshold defaults to PM2.5 ≤ 60 µg/m³** (upper bound of "Satisfactory"), configurable per campus.
- **Placeholder grounds placed against the real monitor network**: North (monitor 0.3 km), West (4.0 km), Outer (9.9 km, next 13 km). No "South Ground": south Delhi/Gurugram/Faridabad/Noida is too densely monitored for a 10 km gap, and curating stations to fake one would misrepresent the data.
- **Sensor grade by provider, not OpenAQ `isMonitor`**: that flag is false for several newer CPCB sites (JNU, IIT Delhi, ...).
- **Correlation inflation + top-5 stations**: neighbouring monitors share errors; without this, 40 Delhi monitors would fake near-certainty.
- **Parameters tuned on real data, not guessed**: first guess was badly overconfident (38% coverage of 80% bands). Delhi PM2.5 differs up to 2× between monitors 1–2 km apart.
- **Demo starts 15 Nov 13:00 IST** (smog just broke): chosen by scanning the episode for the moment where the next-door monitor decides the recommendation. Making that one monitor stale removes the North window, which is a real effect, not staged. Making a single station stale elsewhere barely matters (Delhi's dense network backs it up): worth saying in the writeup.
- **Disclosed, engineered outage**: Bawana's readings are hidden from 10:00 to 19:00 IST on 15 Nov to reproduce "nearest station went quiet 3 h ago"; recorded in `episode.json` meta and to be shown in the demo UI.
- **Forecasts > ~5 h ahead lean on the model** (tuned staleness term): station readings in Delhi stop predicting the air within hours across the diurnal cycle. Grades for tomorrow will honestly read C/D.

- **Log-scale forecast chart**: uncertainty is multiplicative, and on a linear axis the honest overnight band (40–400+) was a solid wall.
- **Recharts lazy-loaded**: first-paint JS 267 KB (85 KB gzip); chart and episode load after.
- **"Fresh" = reported ≤ 2.5 h ago**: CPCB data normally arrives ~2 h late, so 3 h is visibly "ageing".

- **Browser recomputes from the snapshot**: the API returns the compact snapshot (gzipped, ~45 KB) rather than a finished dashboard, so the stale simulator works on live data with the same estimator. `simulateStale`/`getGround` server queries were dropped as redundant.
- **Lambdas on Node 24**: Node 20 on Lambda was deprecated on 30 Apr 2026 (CDK validation warned).
- **Table, bus and rules live in the functions' stack**: avoids the Amplify cross-stack cycle (rules → functions → table).
- **Model items are one run per location** (`MODEL#<lat,lon>/RUN#<iso>`, hourly arrays) instead of one item per hour: 66 writes an hour instead of ~6,000, which keeps DynamoDB cost near zero.

## Blockers / time-box log
- Open-Meteo's free weather API returned "daily request limit exceeded" from the dev container's shared IP (19 Dec, recovered within the hour). Lambda IPs are shared too, so air quality and weather are fetched independently and the app works without weather.
- OpenAQ's `datetimeLast` runs 1–2 h ahead of the `/hours` aggregates; ingest treats it only as "maybe new" and dedupes on stored readings.
- Amplify backend CLI hoists React 18 into root `node_modules`; Recharts picked it up and crashed. Fixed with `resolve.dedupe` in `apps/web/vite.config.ts`.
- ~~Dev container network blocked the data APIs~~: resolved (WinterHacks environment).
- Official-docs check (18 Dec): **US EPA 2024 PM2.5 breakpoints verified** (EPA fact sheet); **low-cost correction base equation verified** (Barkjohn 2021 Eq. 10). Still unverified: CPCB NAQI breakpoints (cpcb.nic.in has a broken TLS chain; not bypassed) and the ≥ 30 µg/m³ extension (mdpi.com not reachable). **Team: please eyeball the NAQI table in `aqi.ts` against the CPCB page in a browser.**
- Node's built-in `fetch` ignores `HTTPS_PROXY`: run scripts with `NODE_USE_ENV_PROXY=1` in the dev container.
- `kTimePerHour` tuned to the edge of its grid (0.15); objective is flat there. Revisit in the daily backtest.
