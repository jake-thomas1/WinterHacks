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
- [ ] **Waiting on team:** OpenAQ API key, AWS account/region (suggest `ap-south-1`), network access to the data APIs from the dev container

## Tier 1: MUST ship
- [ ] 1. Live ingest (EventBridge rules: stations every 15 min, model hourly) into DynamoDB
- [ ] 2. Uncertainty-aware estimator per ground (§4 spec) with unit tests
- [ ] 3. Window finder: top 3 windows in next 48 h ranked by P(safe) × daylight × comfort
- [ ] 4. Dashboard: hero card, per-ground timeline with band, ground cards with grade, freshness chip on every station
- [ ] 5. Ground detail: evidence breakdown + station table
- [ ] 6. Demo mode (recorded real Delhi smog episode, replay clock, scrubber, "Demo" pill) + "make this station stale" simulator
- [ ] 7. First-run onboarding (3 steps), plain-language labels, tooltip on every grade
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

## Blockers / time-box log
- Dev container network blocks `api.openaq.org` and `air-quality-api.open-meteo.com`; access requested. Until granted, the episode fetch script can be run on a teammate's laptop.
