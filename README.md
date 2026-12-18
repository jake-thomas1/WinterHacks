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
| `scripts/` | One-off tooling (episode fetch) |

## Run locally

```bash
npm install
npm test          # estimator unit tests
npm run dev       # web app at http://localhost:5173 (demo mode)
npx ampx sandbox  # personal cloud sandbox (needs AWS credentials)

# Data tooling (OpenAQ key in env; add NODE_USE_ENV_PROXY=1 behind an HTTPS proxy)
OPENAQ_API_KEY=... npm run fetch-episode   # re-record demo/episode.json
npm run tune                                # leave-one-out tuning → config/params.tuned.json
```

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
