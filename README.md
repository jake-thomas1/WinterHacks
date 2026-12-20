# Clear Air Window

> Open the app → see the best cricket-practice window and ground for the next 48 hours → understand how
> far to trust it, because every number shows how fresh and how close its source is.

Built for **AWS Winter Hacks 2026** (WeMakeDevs × AWS Builder Center), theme *winter*.

**Live app: <https://main.d2xja52nvbwulp.amplifyapp.com>** · opens on a recorded real Delhi smog episode;
[`?live=1`](https://main.d2xja52nvbwulp.amplifyapp.com/?live=1) for live data · [Writeup](docs/WRITEUP.md) · [Architecture](docs/architecture.md) ·
[Video script](docs/demo-video-script.md)

| Best window | A monitor goes quiet | Evidence behind a ground | Where the monitors are |
| --- | --- | --- | --- |
| ![Recommendation card](docs/img/home.png) | ![Recommendation flips](docs/img/home-stale.png) | ![Evidence breakdown](docs/img/ground-evidence.png) | ![Monitor map](docs/img/ground-map.png) |

## The problem

Aarav captains his college cricket team in Delhi. In December the air swings from "satisfactory" to
"very poor" within hours, and he has three grounds to choose from. One has a monitor next door, one has
a monitor 4 km away, and one has only a station 10 km away that went quiet three hours ago. Air-quality
apps show him the nearest number, which hides exactly what he needs to know: **how much to trust it.**

## Our answer to the hard part

For every ground, every 30 minutes over the next 48 hours, `packages/estimator`:

1. **Starts from a forecast** (CAMS via Open-Meteo), bias-corrected against the last day of real readings.
2. **Adds every monitor within 25 km**, each weighted by distance, age, sensor quality (reference vs
   low-cost, with the US EPA humidity correction) and whether the wind blows from it towards the ground.
3. **Shifts stale readings forward** by the model's trend at that monitor, instead of discarding them.
4. **Fuses them in log space** into a median, an **80% range** that widens when evidence is weak, a
   **chance of staying under the safe limit**, and a **confidence grade A–D** with a plain-English reason.
5. **Ranks practice windows** by the chance the air stays safe for the whole session × daylight × comfort ×
   fog, and says why.

```
 monitor 0.3 km, 2 h old ─┐ weight 25%
 monitor 1.6 km, upwind  ─┤ weight 21%        ┌─ 57 µg/m³ (likely 35–92)
 monitor 2.6 km          ─┼─► inverse-variance ┼─ 56% chance under 60
 …                       ─┤   fusion, log space └─ confidence B: "a station 324 m away, 2 h ago"
 forecast model          ─┘ weight 11%
```

### Does it work?

Leave-one-out on the recorded week: hide each reference monitor in turn, predict it from everything else,
compare with what it measured (about 1,590 predictions per horizon; `config/params.tuned.json`). The app's
**Accuracy** page shows this and re-runs it in your browser.

| | typical error, now | 80% range contains the truth (now / +3 h / +6 h) |
| --- | --- | --- |
| Forecast model alone (bias-corrected CAMS) | 58 µg/m³ | 66% / 66% / 68% |
| First hand-set guess | 38 µg/m³ | 38% / 39% / 42% (overconfident) |
| **Clear Air Window (tuned)** | **36 µg/m³** | **80% / 77% / 79%** |

## What's in the app

- **Today:** the best window and ground, alternatives (or a least-bad option with lighter-session advice),
  a 48-hour forecast per ground with the uncertainty band, night shading and the winter "mixing height"
  strip, ground cards, and every monitor with a **last reported** chip.
- **Ground details:** the full evidence breakdown, a map of monitors by distance and freshness, and the
  "make this monitor quiet" simulator.
- **Squad share:** WhatsApp-ready message, calendar file with a 45-minute reminder.
- **Accuracy** and **How it works / Built on AWS** pages.
- **Demo mode** (default): replays real data from 13–19 Nov 2026 with a time scrubber and a visible Demo
  pill. **Live mode:** `?live=1`. **Video mode:** `?video=1` (bigger type, → steps through the story).
- A three-step first-run guide and an ⓘ explainer on every grade and range.

## Architecture: where AWS fits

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


| AWS service | Why |
| --- | --- |
| AWS Amplify Gen 2 + Hosting | One TypeScript repo defines the site and every resource; a push deploys both |
| Amazon EventBridge (rules + custom bus) | Serverless schedules, and an event bus that decouples "new data" from "recompute" and future alerts |
| AWS Lambda | Each job runs for seconds a few times an hour, so pay-per-run costs almost nothing |
| Amazon DynamoDB | Time-series items per station/ground make "everything since X" one query; TTL expires old data |
| AWS AppSync + Amazon Cognito | Typed API with guest read access: no API keys in the browser |

## Run locally

```bash
npm install
npm run dev       # web app at http://localhost:5173 (demo mode)
npm test          # estimator, backend pipeline and web unit tests (47)
npm run typecheck && npm run lint && npm run build
```

Data tooling (OpenAQ key in the environment; add `NODE_USE_ENV_PROXY=1` behind an HTTPS proxy):

```bash
OPENAQ_API_KEY=... npm run fetch-episode   # re-record demo/episode.json
npm run tune                                # leave-one-out tuning → config/params.tuned.json
OPENAQ_API_KEY=... npm run live-dry-run    # ingest → compute → API on live data, no AWS needed
```

| Path | What |
| --- | --- |
| `apps/web` | React + Vite + Tailwind web app |
| `packages/estimator` | The estimator and window finder, pure TypeScript, used by Lambda and browser |
| `amplify/` | Amplify Gen 2 backend: auth, data, functions, EventBridge, DynamoDB |
| `config/campus.json` | Campus and grounds (placeholders in Delhi) |
| `demo/episode.json` | Recorded real episode for demo mode |
| `docs/` | Writeup, architecture, video script |

## Limitations

- The three grounds are realistic **placeholders** in Delhi, positioned against the real monitor network.
- Parameters were tuned on one week of data; scores are in-sample.
- Beyond ~6 hours, estimates lean on the forecast model, so tomorrow's grades are usually C or D.
- One reporting outage in the demo is engineered and disclosed in the app (Bawana, 15 Nov).
- India AQI (CPCB) breakpoints in `packages/estimator/src/aqi.ts` should be checked against the official page.
- General information, not medical advice.

## Data and credits

[OpenAQ](https://openaq.org) (CPCB, DPCC, IMD, state boards, AirGradient; CC BY 4.0) and
[Open-Meteo](https://open-meteo.com) (CAMS air quality and weather; CC BY 4.0). AQI scales: CPCB NAQI and
US EPA (2024 PM2.5 breakpoints). Low-cost sensor correction: US EPA (Barkjohn et al., 2021).

## Team

Jake Thomas Mathew (lead), Chris, Krishna, Siva. See [`TEAM_TASKS.md`](TEAM_TASKS.md) and [`PLAN.md`](PLAN.md).
