# Clear Air Window

> Open the app → see the best cricket-practice window and ground for the next 48 hours → understand how far to trust it, because every number shows how fresh and how close its source is.

Built for **AWS Winter Hacks 2026** (WeMakeDevs × AWS Builder Center). Work in progress: see [`PLAN.md`](PLAN.md).

## Repo layout

| Path | What |
| --- | --- |
| `apps/web` | React + Vite + Tailwind front end (Amplify Hosting) |
| `packages/estimator` | Pure TypeScript uncertainty-aware PM2.5 estimator + window finder (Vitest) |
| `amplify/` | AWS Amplify Gen 2 backend: Cognito, DynamoDB, EventBridge, Lambda, AppSync |
| `config/campus.json` | Campus and practice grounds |
| `demo/` | Recorded real Delhi smog episode for demo mode |
| `scripts/` | Tooling: episode fetch, parameter tuning, `live-dry-run` (the backend path offline) |

## Run locally

```bash
npm install
npm test          # estimator + backend unit tests
npm run dev       # web app at http://localhost:5173 (demo mode)
npx ampx sandbox  # personal cloud sandbox (needs AWS credentials)

# Data tooling (OpenAQ key in env; add NODE_USE_ENV_PROXY=1 behind an HTTPS proxy)
OPENAQ_API_KEY=... npm run fetch-episode   # re-record demo/episode.json
npm run tune                                # leave-one-out tuning → config/params.tuned.json
OPENAQ_API_KEY=... npm run live-dry-run    # run ingest → compute → API on live data, no AWS needed
```

## Backend (AWS)

```
EventBridge rule (every 15 min) ──► Lambda ingest-stations (OpenAQ) ──┐
EventBridge rule (hourly)       ──► Lambda ingest-model (Open-Meteo) ─┤ airdata.ingested
                                                                      ▼ custom EventBridge bus
                                     Lambda compute-windows ──► windows.updated (alerts, Tier 2)
                                              │ writes
                                              ▼
                                     DynamoDB (single table) ◄── Lambda get-dashboard ◄── AppSync ◄── web app (?live=1)
```

The browser runs the same estimator package as `compute-windows`, on the snapshot the API returns,
so live and demo can never disagree and the stale simulator works on live data too.

**Deploy:** connect the repo in the Amplify console (it runs `amplify.yml`) and add the secret
`OPENAQ_API_KEY` under Hosting → Secrets. Personal sandbox: `npx ampx sandbox secret set OPENAQ_API_KEY`,
then `npx ampx sandbox`. Data starts flowing within 15 minutes; open the site with `?live=1`.

**Cost (ap-south-1, estimate for this polling rate):** Lambda ≈ 60,000 GB-s and ~8,000 invocations a month
(free tier: 400,000 GB-s, 1M requests); EventBridge scheduled rules are free and ~7,000 custom events
cost about $0.01; AppSync and Amplify Hosting stay inside their free allowances at demo traffic. The one
real cost is DynamoDB on-demand: about 0.5M write units and 1M read units a month, roughly **$1/month**.
Raw readings expire after 14 days (TTL), so storage stays tiny. Set an AWS Budget alarm anyway.

## How well does it work? (leave-one-out on the recorded Delhi episode)

Hide each reference monitor in turn, predict it from everything else, compare with what it measured
(1,590 predictions per horizon; `config/params.tuned.json`):

| | median error, now | 80% band contains truth (now / +3 h / +6 h) |
| --- | --- | --- |
| Forecast model alone (bias-corrected CAMS) | 58 µg/m³ | 66% / 66% / 68% |
| First hand-set guess | 38 µg/m³ | 38% / 39% / 42% (overconfident) |
| **Tuned estimator** | **36 µg/m³** | **80% / 77% / 79%** |

Data: [OpenAQ](https://openaq.org) (CPCB, DPCC, IMD, state boards, AirGradient; CC BY 4.0) and
[Open-Meteo](https://open-meteo.com) (CAMS air quality and weather; CC BY 4.0).
