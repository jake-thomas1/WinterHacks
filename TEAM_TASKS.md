# Clear Air Window: who does what

**Team:** Lead (you), Chris, Krishna, Siva. Everyone builds with their own AI tools (Claude Pro / ChatGPT Pro), and the Claude Code session in this repo handles the core and integration.
**Hard deadline:** Sun 20 Dec 2026, 23:59 IST. **Our target:** submit by **20 Dec, 20:00 IST**, which leaves 4 hours of slack.
**Submission:** GitHub repo + written writeup + demo video under 3 minutes. Judges only see the video.

---

## Where we are (20 Dec, evening)

- **Live:** <https://main.d2xja52nvbwulp.amplifyapp.com> (Amplify Hosting, Mumbai; deployed by Chris). Demo by default; `?live=1` shows real Delhi data from the AWS pipeline.
- **On `main`:** everything in Tier 1, plus squad share, the smog-lid strip, the accuracy page and the How it works page.
- **Cut:** smog email alerts (not enough time to deploy and test them safely) and the Tier 3 extras.
- **Not done:** Chris's data checks, the usability test, the video, submitting.

Earlier:
- **Phase 0:** project skeleton (web app, AWS Amplify backend skeleton, estimator package).
- **Phase 1:** the uncertainty-aware estimator, a real Delhi smog episode (13–19 Nov 2026, 64 stations), the demo loader, and parameters tuned on real data. 34 tests pass.

### App shell landed (19 Dec, Claude)

The production shell and data layer are on `claude/awesome-hypatia-06kvc1` (PR it into `main`). **Build your screens against these now:**
- **Data:** `useDashboard()` in `apps/web/src/data/useDashboard.ts` returns the `Dashboard` plus actions: `setAsOf`, `resetAsOf`, `makeStale(stationId)`, `clearStale(id?)`, `setAqiStandard`. The episode loads lazily (`data/demoSource.ts`). Import estimator code as `@caw/estimator` (Vite alias), not with relative paths.
- **Shell:** `apps/web/src/App.tsx` (routes, video steps, onboarding), `app/AppShell.tsx` (header, Demo pill, India/US AQI toggle, nav), `app/ReplayBar.tsx` (replay clock), `app/Footer.tsx` (data credits, disclosed outage, health disclaimer), `app/router.ts` (hash routes `#/`, `#/ground/<id>`, `#/about`, `#/accuracy`), `app/format.ts` (IST time and number helpers; please reuse them).
- **Dashboard:** `features/dashboard/`: `HeroCard`, `GroundCard` (with evidence and the stale simulator), `TimelineChart` (Recharts, log scale, lazy-loaded), `StationList`, plus reusable `FreshnessChip`, `GradeBadge` and `AqiPill`. Chris: use `FreshnessChip` and `AqiPill` in the station table.
- **To plug in a screen:** export it from your folder and tell Claude, or add it yourself in a PR by adding a `NAV` entry and a route case in `App.tsx`. Share and alert buttons go in `DashboardScreen`'s `heroActions` slot (it receives the best `PracticeWindow`).
- **Verified in a browser** (phone size, no console errors): the hero shows "Today 1:30–3:00 pm, North Ground, 58%, confidence B". "Simulate: North Campus goes quiet" switches it to "No clearly safe window", and Restore brings it back.
- **Gotcha fixed:** Amplify's backend CLI pulls React 18 into the root `node_modules`; `vite.config.ts` now dedupes React. If you see "Cannot read properties of null (reading 'useContext')", pull this change.

### Krishna implementation update (19 Dec)

**Integration status (Claude, 19 Dec):** Krishna's `Explainer`, `OnboardingOverlay`, `InversionStrip`, `VideoMode` and `isVideoMode()` are wired into the new shell **unchanged**. The compact `App.tsx` integration was replaced by the production shell, as planned. The inversion strip now sits under the Recharts plot (insets `PLOT_INSET_LEFT`/`RIGHT` in `TimelineChart.tsx`). Video mode has **5 steps** defined in `apps/web/src/app/videoScript.ts`: best window, how sure, Outer Ground's distant/old evidence, North's next-door monitor goes quiet (the recommendation flips), restore.


Krishna's assigned UI components are implemented on branch `feat/krishna-onboarding-video-inversion`. A compact integration is also wired into the current `apps/web/src/App.tsx` scaffold so the components run against the recorded demo. This branch has not yet been opened as a PR or merged.

- The current shell calls `buildDashboard()` and loads the recorded demo episode directly. It has a practice-ground selector, PM2.5 median and 80% band chart, selected-time range control, grade/evidence explanations, freshness text, and the BLH strip. The full `useDashboard` hook and production shell remain Claude's work; coordinate before replacing or merging this compact integration.
- Video mode uses the shared `isVideoMode()` helper for both `VideoMode` and onboarding suppression. The shell has three Right Arrow stages: best window, uncertainty band, and the Bawana three-hour stale simulation.
- Runtime `buildDashboard()` check: all three grounds have 96/96 BLH points at the earliest replay time; the Bawana simulation marks the station stale and reports Bawana as Outer Ground's nearest station.
- Verification passed: `npm install`, `npm test` (34 tests), `npm run typecheck`, `npm run lint`, and `npm run build`. Vite reports a 880 kB minified JS chunk (about 230 kB gzip); consider code splitting if this is a load-time concern.

Still outstanding across the team: Phase 2 AWS backend and deployment, the full production dashboard and app shell, Chris's screens and data checks, Siva's share/about/docs, Lead's alerts, final submission docs, and human video/usability steps. Keep ownership boundaries below; the temporary `App.tsx` integration is an explicitly coordinated exception requested by Krishna and needs a merge handoff to Claude.

---

## How we build in parallel (read this first)

### 1. One shared data contract, already written
Every screen gets its data from one object: `Dashboard`, defined in `packages/estimator/src/dashboard.ts`. Its parts are `GroundView`, `PracticeWindow`, `TimelinePoint`, `StationStatus` and `Estimate` / `EvidenceItem` (in `types.ts`).
- **Feature components take these types as props. They never fetch data themselves.** Claude's data layer fetches it, and the app shell passes it in.
- To get a real `Dashboard` while developing (works offline):
  ```ts
  import { buildDashboard, loadEpisode, type Campus, type EpisodeFile } from '@caw/estimator';
  import episode from '../../../../demo/episode.json';
  import campus from '../../../../config/campus.json';

  const dashboard = buildDashboard(loadEpisode(episode as EpisodeFile), campus as Campus, {
    asOf: new Date(episode.meta.defaultAsOf),
  });
  ```
  Adjust the relative path to your file's depth. Claude will commit `apps/web/src/data/useDashboard.ts` and the app shell by **19 Dec, 10:00 IST**; after that, use the hook.

### 2. Folder ownership (only edit your own folders)

| Folder / files | Owner |
| --- | --- |
| `packages/estimator/**` (the maths, pinned by tests) | Claude. Ask before changing anything here |
| `amplify/**` (backend), `amplify.yml` | Claude + Lead (Lead owns `amplify/functions/schedule-alerts/` and `notify/`) |
| `apps/web/src/data/`, `apps/web/src/app/` (shell, routing, header, Demo pill, time scrubber), `apps/web/src/index.css` | Claude |
| `apps/web/src/features/dashboard/` (hero card, ground cards, timeline + band, freshness chip) | Claude |
| `apps/web/src/features/ground/`, `apps/web/src/features/accuracy/` | **Chris** |
| `apps/web/src/features/onboarding/`, `apps/web/src/features/video/`, `apps/web/src/features/inversion/`, `apps/web/src/components/Explainer.tsx` | **Krishna** |
| `apps/web/src/features/share/`, `apps/web/src/features/about/`, `docs/architecture.md`, `docs/WRITEUP.md` | **Siva** |
| `apps/web/src/features/alerts/` | **Lead** |

Need a change in someone else's folder? Ask them in the group chat; don't edit it yourself. To get your screen on a route or into a layout, export the component and tell Claude, who wires it into `app/`.

### 3. Git workflow
1. **Done:** `main` has the app shell (PR #4). Start every branch from the latest `main`.
2. Everyone else: `git checkout main && git pull && git checkout -b feat/<yourname>-<thing>` (for example `feat/chris-ground-detail`).
3. Before every PR, all of these must pass: `npm install && npm test && npm run typecheck && npm run lint && npm run build`.
4. Open a PR into `main` with a phone-sized screenshot. The Lead reviews and merges, and no one merges their own PR.
5. Small PRs, often. Pull `main` at least twice a day.

### 4. Rules for AI-written code (Claude Pro / ChatGPT Pro)
- **Give your AI the context.** Paste in `PLAN.md`, this file, `packages/estimator/src/dashboard.ts`, `packages/estimator/src/types.ts` and the starter prompt in your section below.
- **You own what you merge.** Read every line and run it in the browser before opening a PR. If you can't explain it, don't merge it.
- **No new libraries** without asking in the chat. We already have React 19, Tailwind v4, Recharts, MapLibre GL and aws-amplify.
- **UX rules (judged!):** every number shows its unit, an AQI colour and a "last reported X ago" age. Labels use plain English, tap targets are large, and the layout is mobile-first. Colour is never the only signal, and everything works with the keyboard.
- **Nothing half-built is visible.** Unfinished work stays on your branch or behind a flag.
- **Health wording** stays general and cautious ("consider reducing prolonged or heavy exertion"), never medical advice.
- Never commit API keys or AWS credentials.

---

## Lead (you): AWS owner, alerts feature, final decisions

- [x] Merge the app shell (PR #4) and the AWS backend (PR #5) into `main`.
- [x] Merge PR #6 (ground details, share, accuracy, How it works, docs) so Amplify deploys it.

**19 Dec, as soon as you have the AWS account (blocks going live). The backend code is already written and tested; this is just deploying it:**
- [x] Create the AWS account (done 19 Dec).
- [ ] Switch the region to **Mumbai (`ap-south-1`)** and create a **$5/month AWS Budget alarm** with an email alert.
- [x] (Chris, 20 Dec) **Amplify console → Create new app → GitHub** → `jake-thomas1/winterhacks`, branch `main`. Keep the build settings from `amplify.yml`. Let the service role be created.
- [x] (Chris, 20 Dec) Amplify app → **Hosting → Secrets → Manage secrets → add `OPENAQ_API_KEY`** (the same OpenAQ key), then **Redeploy** the branch.
- [x] When the build is green, wait 15 minutes and open the site with **`?live=1`**. (Checked 20 Dec: LIVE pill, forecast updated minutes earlier.) You should see a green **LIVE** pill and "Forecast updated X min ago".
- [ ] Check it for the video: **DynamoDB → Tables → `AirTable…` → Explore items** shows `STATION#…`, `MODEL#…`, `GROUND#…` and `WINDOWS#…` items; **EventBridge → Rules** shows the three rules; **CloudWatch → Log groups** shows the Lambda logs.
- [ ] If the build fails, paste the build log to Claude.

**Cut on 20 Dec (not enough time to deploy and test safely). Tier 2 smog alerts:**
- [ ] `amplify/functions/schedule-alerts/`: when a `windows.updated` event arrives on the custom EventBridge bus, create, update or delete an **EventBridge Scheduler one-time schedule** 45 min before each good window.
- [ ] `amplify/functions/notify/`: the schedule's target. It sends an **SNS email** ("North Ground looks good 13:30–15:00, 58% chance safe, grade B"), plus a "window closed" email if the window disappears.
- [ ] `apps/web/src/features/alerts/`: a simple "Email me when a window opens" form (Cognito sign-in via Amplify Auth).
- [ ] Test it end to end with your own email. This gets filmed for the video.
- **Starter prompt:** *"In an AWS Amplify Gen 2 TypeScript project (attached: amplify/backend.ts, PLAN.md, TEAM_TASKS.md), add two Lambdas with defineFunction: schedule-alerts, triggered by an EventBridge rule on our custom bus for detail-type `windows.updated`, which creates or deletes EventBridge Scheduler one-time schedules (at() expressions, Asia/Kolkata) targeting the notify Lambda 45 minutes before each window; and notify, which publishes to an SNS topic with email subscriptions. Use least-privilege IAM via CDK in backend.ts. Subscriptions are stored in our DynamoDB table as SUB#<email> items."*

**20 Dec:** do the final review and merges, and **submit on the portal** (check its exact requirements yourself).

---

## Chris: ground detail screen, accuracy page, data checks

**Build**
- [x] **Done 19 Dec (PR #6):** built as `features/ground/GroundScreen.tsx` with an SVG map instead of MapLibre (no tile server to fail on camera). Original brief: **Ground detail screen** (`features/ground/GroundDetail.tsx`, props: `ground: GroundView`, `stations: StationStatus[]`):
  - Plain-language **evidence breakdown** from `ground.now.evidence`, for example "25% from North Campus, DU, 324 m, reported 2 h ago, crosswind". Show each item's `weight` as a bar, plus its `reason` text.
  - A **station table**: name, distance to this ground, latest PM2.5 with AQI colour, a **"last reported X ago" chip** (`ageLabel`), and a sensor type badge (reference or low-cost). Rows with `simulatedStale` show a clear "simulated stale" tag.
  - A **"Make this station stale" button** on each row that calls an `onMakeStale(stationId)` prop (Claude wires the logic).
  - A small **MapLibre map** of the ground and its stations. Use a free tile style that needs no key (for example OpenFreeMap), and check its usage terms.
- [x] **Done 19 Dec (PR #6), with an in-browser re-run button.** **"How accurate are we?" page** (`features/accuracy/`): read `config/params.tuned.json` and show the leave-one-out results as a small table or chart. "Our first guess said 80% but was right only 38% of the time; after tuning on real Delhi data it's right 80% of the time."
- **Starter prompt:** *"Build a mobile-first React + TypeScript + Tailwind v4 component GroundDetail with props { ground: GroundView; stations: StationStatus[]; onMakeStale(id: string): void } (types attached from dashboard.ts and types.ts). Show an evidence breakdown with weight bars and the reason text, a station table with an AQI-coloured PM2.5, a 'last reported' age chip and a sensor-type badge, and a MapLibre GL map of the ground and stations using a key-less tile style. Every number needs a unit and an age. Accessible: real table markup, labels, and colour never the only signal."*

**Check (by 19 Dec, midday)**
- [ ] Compare the **CPCB NAQI PM2.5 table** in `packages/estimator/src/aqi.ts` with https://cpcb.nic.in/National-Air-Quality-Index/ in a browser (Claude couldn't open that site). Report anything that differs; don't edit the file yourself.
- [ ] Compare the **low-cost sensor correction for high readings** (`correction.ts`) with Barkjohn et al. 2022, *Sensors* 22, 9669.
- [ ] Review the **health advice wording** in `aqi.ts`.

---

## Krishna: onboarding, explainers, inversion strip, video mode, then the video

### Completed implementation (19 Dec)

Implemented on branch `feat/krishna-onboarding-video-inversion`:

- [x] **Onboarding overlay** (`apps/web/src/features/onboarding/OnboardingOverlay.tsx`): three first-visit steps, Skip/Next/Done, focus trap and restore, Escape close, and `localStorage` try/catch with an in-memory fallback. `disabled` suppresses it in video mode without recording completion.
- [x] **Explainer** (`apps/web/src/components/Explainer.tsx`): accessible information button and popover for A-D grades, 80% band, chance safe, and last reported. Props enforce a topic or custom text. Popover is portalled to avoid chart-card clipping; Escape closes the popover before a containing dialog.
- [x] **BLH strip** (`apps/web/src/features/inversion/InversionStrip.tsx`): non-interactive timestamp-positioned samples, metre thresholds and a cool palette distinct from AQI, missing-data hatch, one synchronized readout, and the assigned lid explanation. The component has an `enabled` flag and plot inset props. The compact `App.tsx` integration currently enables it under the SVG forecast plot; check alignment again when Claude's Recharts timeline replaces the temporary chart.
- [x] **Video mode** (`apps/web/src/features/video/VideoMode.tsx`, `videoMode.ts`): shared `isVideoMode()` helper, presentation wrapper, larger type, and Right Arrow callback. The listener ignores text-entry controls and advances only when a state changes. The shell uses three stages: best window, uncertainty band, and Bawana stale simulation.
- [x] **Current shell integration:** `apps/web/src/App.tsx` loads the real recorded episode, calls `buildDashboard()`, displays the selected ground forecast and BLH strip, syncs the strip readout with a forecast-time range control, and mounts onboarding/explainers/video mode. This is a compact integration on Krishna's request; Claude still owns the full `useDashboard` production shell and should coordinate the merge or replacement.
- [x] **Verification:** `npm install`, `npm test` (34 passing), `npm run typecheck`, `npm run lint`, and `npm run build` pass. Runtime check: 96/96 BLH points for all three grounds over the earliest replay's 48-hour horizon; the Bawana simulation reports the station as stale.

### Remaining flow

1. **Coordinate integration with Claude:** port the demo data setup to `apps/web/src/data/useDashboard.ts` when it lands, preserve the `isVideoMode()` single-parser contract, wire the final video-state callback, and recheck the strip against the production Recharts plot area. Keep the strip behind its flag if any of those pieces are not ready.
2. **Browser review before PR:** use a phone-sized viewport; verify first-visit and return-visit onboarding, keyboard focus/Escape behavior, all explainer placements, the video stages, and strip alignment/data. Capture a phone-sized screenshot for the PR.
3. **PR flow:** keep the branch name `feat/krishna-<thing>`, rerun `npm install && npm test && npm run typecheck && npm run lint && npm run build` after integration changes, open a PR into `main`, and wait for the Lead to review and merge. Do not self-merge. Current branch has not yet been PR'd or merged.
4. **Usability test (19 Dec evening):** with three people outside the team, hand them the phone, say nothing, ask “When and where should the team practise?”, and send their observations to the team chat. Do not claim this test is complete until it is actually run.
5. **Video script and filming (20 Dec):** coordinate the formal `docs/demo-video-script.md` and shot list with Claude so they match the three implemented stages and the final app. Record at 1080p with OBS using `?video=1`, record voiceover separately, keep the edit at 2:50 or less, get AWS console shots with the Lead, and upload by 20 Dec, 18:00 IST.

## Siva: squad share, "Built on AWS" page, architecture doc, writeup

**Build**
- [x] **Done 19 Dec (PR #6):** `features/share/` (pure functions + 6 tests, WhatsApp link, `.ics`, copy button; no Web Share API). **Squad share** (`features/share/`), props: `window: PracticeWindow`:
  - Write `buildWhatsAppText(window)` and `buildIcs(window)` as **pure functions with Vitest tests**. The text should read like: "🏏 Practice: Sun 15 Nov, 13:30–15:00 at North Ground. 58% chance the air stays Satisfactory (PM2.5 under 60). Confidence B. Data: CPCB/OpenAQ."
  - The `.ics` file must follow RFC 5545, with correct CRLF line endings and IST times.
  - A **Share button**: opens `https://wa.me/?text=...`, offers the `.ics` download, and uses the Web Share API when the phone supports it.
- [x] **Done 19 Dec (PR #6); the alert path is left out of the diagram until alerts exist.** **"How it works / Built on AWS" page** (`features/about/`): a plain-English explanation of the hard part ("closest number" vs "estimate + band + grade + evidence") and the **architecture diagram**. That diagram shows EventBridge schedules → ingest Lambdas → DynamoDB → custom bus → compute Lambda → AppSync → Amplify Hosting, plus the Scheduler → Lambda → SNS alert path. List each AWS service with one line on *why* we use it. This page gets filmed for the video.
- [x] **`docs/architecture.md`** with the same diagram in Mermaid (done 19 Dec, PR #6).
- **Starter prompt:** *"Write two pure TypeScript functions with Vitest tests: buildWhatsAppText(window: PracticeWindow) and buildIcs(window: PracticeWindow), types attached. Times are in Asia/Kolkata. The .ics must be valid RFC 5545 (CRLF line endings, UID, DTSTAMP, DTSTART/DTEND in UTC with Z, escaped text). Then build a React + Tailwind v4 ShareButton that uses navigator.share when available, otherwise a wa.me link and a .ics download."*

**Write (19–20 Dec)**
- [x] **Drafted 19 Dec (PR #6), ~830 words: Siva to edit into the team's voice and trim.** **`docs/WRITEUP.md`**: 600–800 words structured by the 5 judging criteria, in the team's voice. Claude will supply the numbers (backtest results, data sources). Every claim must match what the app actually does.
- [~] **README:** screenshots and the Team section are in (PR #6). **Still missing:** a GIF of the stale flip, team roles, and the live Amplify URL. Original brief: screenshots and a GIF of the stale flip (in `docs/img/`), plus the **Team section** (names and roles; GitHub usernames only if each person agrees).
- [ ] **Proofread** all in-app text, and check the attributions: OpenAQ and Open-Meteo (CC BY 4.0), CPCB/DPCC/IMD.

---

## Claude (the Claude Code session in this repo): core and integration
- **Phase 2 (code done 19 Dec):** DynamoDB writes, EventBridge rules plus the custom bus, `ingestStations`, `ingestModel`, `computeWindows` and `getDashboard` Lambdas, the AppSync `getDashboard` query and `?live=1` in the web app. Deploys as soon as the Lead's AWS account exists.
- **Phase 3 core:** the data layer (`useDashboard`, demo replay clock, `?live=1`), app shell and routing, Demo pill and time scrubber, hero card, ground cards, timeline with band, freshness chips, and the stale simulator logic.
- **Integration:** wire everyone's components in, keep `main` green, fix integration bugs.
- **Phase 6:** video script and shot list, README core, and the numbers for the writeup.

---

## Timeline

| When (IST) | What | Who |
| --- | --- | --- |
| 19 Dec, as soon as possible | AWS account, budget, Amplify app, secret → backend live | Lead |
| 18 Dec, tonight | Start your feature on your branch (use the `buildDashboard` snippet) | Chris, Krishna, Siva |
| 19 Dec, 10:00 | `useDashboard` hook + app shell on `main` | Claude |
| 19 Dec, midday | NAQI + correction checked; Phase 2 backend deployed | Chris; Claude + Lead |
| 19 Dec, 18:00 | **First PRs merged:** ground detail, onboarding + explainers, share + about page | Chris, Krishna, Siva |
| 19 Dec, evening | 10-second usability test; alerts feature working | Krishna; Lead |
| 20 Dec, 12:00 | Inversion strip, accuracy page, video mode merged; writeup draft | Krishna, Chris, Siva |
| 20 Dec, 14:00 | **Feature freeze.** Anything shaky gets cut | All |
| 20 Dec, 18:00 | Video uploaded; writeup + README final | Krishna, Siva |
| 20 Dec, 20:00 | **Submit** | Lead |
| 20 Dec, 23:59 | Official deadline (our slack) | |
