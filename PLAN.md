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
- [ ] 1. Live ingest (EventBridge rules: stations every 15 min, model hourly) into DynamoDB
- [x] 2. Uncertainty-aware estimator per ground (§4 spec) with unit tests
- [x] 3. Window finder: top 3 windows in next 48 h ranked by P(safe) × daylight × comfort (logic done; UI in Phase 3)
- [x] 4. Dashboard: hero card, per-ground timeline with band, ground cards with grade, freshness chip on every station (verified in browser, phone size)
- [~] 5. Ground detail: evidence breakdown on each ground card + monitor list done; full detail screen is Chris's
- [x] 6. Demo mode (recorded real Delhi smog episode, replay clock, scrubber, "Demo" pill) + "make this station stale" simulator (flip verified in browser)
- [x] 7. First-run onboarding (3 steps), plain-language labels, tooltip on every grade (Krishna's components, wired)
- [ ] 8. Deployed on Amplify Hosting, demo mode by default, `?live=1` for live data

## Tier 2: standout (only after Tier 1 is deployed and committed)
- [ ] 9. Smog alerts: EventBridge Scheduler one-time schedule 45 min before window → Lambda → SNS email; "window closed" on cancel
- [ ] 10. Inversion strip (BLH / 2 m vs 850 hPa) with one-line explainer
- [ ] 11. Squad share: WhatsApp text + `.ics`
- [ ] 12. "How accurate are we?" leave-one-out backtest page (daily Lambda), tunes estimator params

## Tier 3: only if everything above is solid
- [ ] 13. Cricket session planner (drill intensity, inhaled-dose estimate, sensitive-player mode)
- [ ] 14. "Ask the pitch" Strands agent on Bedrock, calling the estimator as tools

## Phase 6: submission kit
- [ ] `README.md` (problem, persona, live link, screenshots, hard-part diagram, architecture, AWS services and why, run locally, Free Tier cost, limitations, team)
- [ ] `docs/architecture.md` with Mermaid diagram (+ in-app "Built on AWS" page)
- [ ] `docs/WRITEUP.md` (600–800 words, by judging criteria)
- [ ] `docs/demo-video-script.md` (≤ 2:50) + shot checklist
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

## Blockers / time-box log
- Amplify backend CLI hoists React 18 into root `node_modules`; Recharts picked it up and crashed. Fixed with `resolve.dedupe` in `apps/web/vite.config.ts`.
- ~~Dev container network blocked the data APIs~~: resolved (WinterHacks environment).
- Official-docs check (18 Dec): **US EPA 2024 PM2.5 breakpoints verified** (EPA fact sheet); **low-cost correction base equation verified** (Barkjohn 2021 Eq. 10). Still unverified: CPCB NAQI breakpoints (cpcb.nic.in has a broken TLS chain; not bypassed) and the ≥ 30 µg/m³ extension (mdpi.com not reachable). **Team: please eyeball the NAQI table in `aqi.ts` against the CPCB page in a browser.**
- Node's built-in `fetch` ignores `HTTPS_PROXY`: run scripts with `NODE_USE_ENV_PROXY=1` in the dev container.
- `kTimePerHour` tuned to the edge of its grid (0.15); objective is flat there. Revisit in the daily backtest.
