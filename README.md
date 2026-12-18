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
```
