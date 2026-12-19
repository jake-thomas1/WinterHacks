# Architecture

Clear Air Window is serverless end to end on AWS, defined in one TypeScript repo with
**AWS Amplify Gen 2** (`amplify/backend.ts`). A `git push` to `main` makes Amplify Hosting deploy
the backend (`ampx pipeline-deploy`) and then build the web app (`amplify.yml`).

```mermaid
flowchart TD
  subgraph Collect
    R15["EventBridge rule<br/>every 15 min"] --> IS["Lambda<br/>ingest-stations"]
    R60["EventBridge rule<br/>hourly"] --> IM["Lambda<br/>ingest-model"]
    IS -- "OpenAQ v3:<br/>~60 monitors within 25 km" --> IS
    IM -- "Open-Meteo:<br/>CAMS air quality + weather" --> IM
  end

  IS -- "STATION#id / TS#reported-time" --> DB[("DynamoDB<br/>single table, TTL")]
  IM -- "MODEL#lat,lon / RUN#hour" --> DB
  IS -- "airdata.ingested" --> BUS{{"EventBridge<br/>custom bus"}}
  IM -- "airdata.ingested" --> BUS

  subgraph Decide
    BUS --> CW["Lambda<br/>compute-windows<br/>(estimator package)"]
  end
  CW -- "GROUND#id / EST#t<br/>WINDOWS#campus / RUN#t<br/>SNAPSHOT#campus / LATEST" --> DB
  CW -- "windows.updated" --> BUS

  subgraph Serve
    WEB["Web app<br/>Amplify Hosting"] -- "GraphQL getDashboard<br/>(Cognito guest identity)" --> API["AppSync"]
    API --> GD["Lambda<br/>get-dashboard"]
    GD --> DB
  end
```

## Data flow

1. **Collect.** Two EventBridge rules invoke the ingest Lambdas. `ingest-stations` lists OpenAQ
   locations near each ground and fetches new hourly PM2.5 (plus humidity for low-cost sensors). Each
   reading is stored under the time **the station reported it**, never the ingest time, so the app can
   always say how old a number is. `ingest-model` fetches the CAMS air-quality forecast and weather
   (boundary-layer height, 850 hPa temperature, visibility, wind) at every ground and monitor.
2. **Decide.** Both publish `airdata.ingested` on the custom bus. `compute-windows` reads the last 27
   hours of readings and the latest model runs, runs the estimator (`packages/estimator`), writes the
   estimate per ground and the ranked windows, and publishes `windows.updated` for downstream features
   such as alerts.
3. **Serve.** The web app calls the AppSync query `getDashboard` as a Cognito guest. It returns the
   compact gzipped snapshot (~45 KB), and the browser runs the **same estimator package** on it. Demo
   and live can't disagree, and the "make quiet" simulator recomputes instantly.

## Table layout (single table, `pk` / `sk`)

| pk | sk | What | Expires |
| --- | --- | --- | --- |
| `CONFIG` | `STATIONS` | Station registry (OpenAQ ids, sensor ids, last stored reading) | never |
| `CONFIG` | `STATUS` | Health of each feed: last attempt, last success, error | never |
| `CONFIG` | `PARAMS` | Estimator parameter overrides (from the backtest) | never |
| `STATION#<id>` | `TS#<reported iso>` | One reading: raw PM2.5, RH, humidity-corrected value, sensor grade | 14 days |
| `MODEL#<lat,lon>` | `RUN#<hour iso>` | One model run at one location (hourly arrays) | 3 days |
| `GROUND#<id>` | `EST#<iso>` | Fused estimate, 80% band, P(safe), grade, evidence | 14 days |
| `WINDOWS#<campus>` | `RUN#<iso>` | Ranked practice windows | 14 days |
| `SNAPSHOT#<campus>` | `LATEST` | Gzipped snapshot served to the web app | overwritten |

## Resilience

- Every external call has a timeout and retries on 429/5xx (`shared/http.ts`).
- One failing station doesn't stop the run; if OpenAQ is down, the feed status says so, old readings
  age out, and estimates fall back to the model with confidence D and a visible banner.
- Weather is optional: if the weather API is rate-limited, air quality still updates.
- The web app falls back to the recorded demo, with the reason, if live data can't load.
- Least-privilege IAM: ingest/compute Lambdas get read-write on the table and put-events on the bus;
  `get-dashboard` gets read-only on the table.

## Verified without an AWS account

- `npm run live-dry-run`: the exact Lambda pipeline on live OpenAQ/Open-Meteo data with an in-memory table.
- Offline CDK synth of every stack; each bundled Lambda loads in Node.
- `?live=1` in a real browser against mocked Cognito/AppSync, using the real Amplify client (SigV4-signed).
