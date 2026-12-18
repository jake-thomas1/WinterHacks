# Clear Air Window: who does what

**Team:** Lead (you), Chris, Krishna, Siva. Everyone builds with their own AI tools (Claude Pro / ChatGPT Pro), and the Claude Code session in this repo handles the core and integration.
**Hard deadline:** Sun 20 Dec 2026, 23:59 IST. **Our target:** submit by **20 Dec, 20:00 IST**, which leaves 4 hours of slack.
**Submission:** GitHub repo + written writeup + demo video under 3 minutes. Judges only see the video.

---

## Where we are (18 Dec)

Done and pushed to branch `claude/awesome-hypatia-06kvc1`:
- **Phase 0:** project skeleton (web app, AWS Amplify backend skeleton, estimator package).
- **Phase 1:** the uncertainty-aware estimator, a real Delhi smog episode (13–19 Nov 2026, 64 stations), the demo loader, and parameters tuned on real data. 34 tests pass.

Still to build: the AWS backend, the whole UI, the Tier 2 extras and the docs. That's split across all five of us below, with **separate folders per person** so we don't overwrite each other.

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
1. **Tonight, the Lead merges** `claude/awesome-hypatia-06kvc1` into `main`, so everyone starts from the same code.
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

**Tonight (18 Dec), because this blocks the backend:**
- [ ] Merge `claude/awesome-hypatia-06kvc1` into `main`.
- [ ] Sign in to an AWS account in the **Mumbai region (`ap-south-1`)** and create a **$5/month AWS Budget alarm** with an email alert.
- [ ] **Amplify console → Create new app → GitHub** → `jake-thomas1/winterhacks`, branch `main`. Keep the build settings from `amplify.yml`.
- [ ] Amplify **Hosting → Secrets → add `OPENAQ_API_KEY`**.
- [ ] Optional: on your laptop, run `aws configure` with an IAM user that has the `AmplifyBackendDeployFullAccess` policy, then `npx ampx sandbox` for a personal test backend.
- [ ] Share the Amplify URL with the team and paste any failed build log to Claude.

**Build (19 Dec, after Claude's Phase 2 backend is merged): Tier 2 smog alerts**
- [ ] `amplify/functions/schedule-alerts/`: when a `windows.updated` event arrives on the custom EventBridge bus, create, update or delete an **EventBridge Scheduler one-time schedule** 45 min before each good window.
- [ ] `amplify/functions/notify/`: the schedule's target. It sends an **SNS email** ("North Ground looks good 13:30–15:00, 58% chance safe, grade B"), plus a "window closed" email if the window disappears.
- [ ] `apps/web/src/features/alerts/`: a simple "Email me when a window opens" form (Cognito sign-in via Amplify Auth).
- [ ] Test it end to end with your own email. This gets filmed for the video.
- **Starter prompt:** *"In an AWS Amplify Gen 2 TypeScript project (attached: amplify/backend.ts, PLAN.md, TEAM_TASKS.md), add two Lambdas with defineFunction: schedule-alerts, triggered by an EventBridge rule on our custom bus for detail-type `windows.updated`, which creates or deletes EventBridge Scheduler one-time schedules (at() expressions, Asia/Kolkata) targeting the notify Lambda 45 minutes before each window; and notify, which publishes to an SNS topic with email subscriptions. Use least-privilege IAM via CDK in backend.ts. Subscriptions are stored in our DynamoDB table as SUB#<email> items."*

**20 Dec:** do the final review and merges, and **submit on the portal** (check its exact requirements yourself).

---

## Chris: ground detail screen, accuracy page, data checks

**Build**
- [ ] **Ground detail screen** (`features/ground/GroundDetail.tsx`, props: `ground: GroundView`, `stations: StationStatus[]`):
  - Plain-language **evidence breakdown** from `ground.now.evidence`, for example "25% from North Campus, DU, 324 m, reported 2 h ago, crosswind". Show each item's `weight` as a bar, plus its `reason` text.
  - A **station table**: name, distance to this ground, latest PM2.5 with AQI colour, a **"last reported X ago" chip** (`ageLabel`), and a sensor type badge (reference or low-cost). Rows with `simulatedStale` show a clear "simulated stale" tag.
  - A **"Make this station stale" button** on each row that calls an `onMakeStale(stationId)` prop (Claude wires the logic).
  - A small **MapLibre map** of the ground and its stations. Use a free tile style that needs no key (for example OpenFreeMap), and check its usage terms.
- [ ] **"How accurate are we?" page** (`features/accuracy/`): read `config/params.tuned.json` and show the leave-one-out results as a small table or chart. "Our first guess said 80% but was right only 38% of the time; after tuning on real Delhi data it's right 80% of the time."
- **Starter prompt:** *"Build a mobile-first React + TypeScript + Tailwind v4 component GroundDetail with props { ground: GroundView; stations: StationStatus[]; onMakeStale(id: string): void } (types attached from dashboard.ts and types.ts). Show an evidence breakdown with weight bars and the reason text, a station table with an AQI-coloured PM2.5, a 'last reported' age chip and a sensor-type badge, and a MapLibre GL map of the ground and stations using a key-less tile style. Every number needs a unit and an age. Accessible: real table markup, labels, and colour never the only signal."*

**Check (by 19 Dec, midday)**
- [ ] Compare the **CPCB NAQI PM2.5 table** in `packages/estimator/src/aqi.ts` with https://cpcb.nic.in/National-Air-Quality-Index/ in a browser (Claude couldn't open that site). Report anything that differs; don't edit the file yourself.
- [ ] Compare the **low-cost sensor correction for high readings** (`correction.ts`) with Barkjohn et al. 2022, *Sensors* 22, 9669.
- [ ] Review the **health advice wording** in `aqi.ts`.

---

## Krishna: onboarding, explainers, inversion strip, video mode, then the video

**Build**
- [ ] **Onboarding overlay** (`features/onboarding/`): 3 short steps shown on first visit (remembered in `localStorage`). (1) "This is the best time and ground to practise." (2) "The shaded band shows how sure we are; wider means less sure." (3) "Every reading shows how far away and how old it is." Include Skip and Next buttons, and make it keyboard-accessible.
- [ ] **Explainer tooltip** (`components/Explainer.tsx`): a small "i" button that opens a one-sentence explanation, used on every grade, band and percentage. Write the glossary text for grades A–D (from `gradeReason`), the 80% band, "chance safe" and "last reported".
- [ ] **Inversion strip** (`features/inversion/InversionStrip.tsx`, props: `timeline: TimelinePoint[]`): a thin strip under the timeline coloured by `blh` (mixing height), with a one-line explainer: "Winter smog is trapped under a 'lid' of warm air; air usually clears when the lid lifts, often 1–4 pm."
- [ ] **Video mode** (`features/video/`): when the URL has `?video=1`, hide dev chrome, enlarge text, and make the **→ key** step through the scripted states in `docs/demo-video-script.md` (Claude provides the list of states and the hook to trigger them).
- **Starter prompt:** *"Build an accessible React + TypeScript + Tailwind v4 onboarding overlay: 3 steps, first visit only (localStorage), Skip and Next buttons, focus trapped while open, Esc closes it. Also build an Explainer component: a small 'i' button that toggles a one-sentence popover, keyboard- and screen-reader-friendly. Mobile-first and high contrast on a navy background."*

**Test (19 Dec evening) and film (20 Dec)**
- [ ] Run the **10-second test** with 3 people outside the team: give them the phone, say nothing, and ask "When and where should the team practise?" Send the notes to the chat.
- [ ] Record the **demo video** at 1080p with OBS (`?video=1`), recording the voiceover separately. Edit to **2:50 or less** in DaVinci Resolve or CapCut. Get AWS console shots with the Lead. Upload by **20 Dec, 18:00 IST**.

---

## Siva: squad share, "Built on AWS" page, architecture doc, writeup

**Build**
- [ ] **Squad share** (`features/share/`), props: `window: PracticeWindow`:
  - Write `buildWhatsAppText(window)` and `buildIcs(window)` as **pure functions with Vitest tests**. The text should read like: "🏏 Practice: Sun 15 Nov, 13:30–15:00 at North Ground. 58% chance the air stays Satisfactory (PM2.5 under 60). Confidence B. Data: CPCB/OpenAQ."
  - The `.ics` file must follow RFC 5545, with correct CRLF line endings and IST times.
  - A **Share button**: opens `https://wa.me/?text=...`, offers the `.ics` download, and uses the Web Share API when the phone supports it.
- [ ] **"How it works / Built on AWS" page** (`features/about/`): a plain-English explanation of the hard part ("closest number" vs "estimate + band + grade + evidence") and the **architecture diagram**. That diagram shows EventBridge schedules → ingest Lambdas → DynamoDB → custom bus → compute Lambda → AppSync → Amplify Hosting, plus the Scheduler → Lambda → SNS alert path. List each AWS service with one line on *why* we use it. This page gets filmed for the video.
- [ ] **`docs/architecture.md`** with the same diagram in Mermaid.
- **Starter prompt:** *"Write two pure TypeScript functions with Vitest tests: buildWhatsAppText(window: PracticeWindow) and buildIcs(window: PracticeWindow), types attached. Times are in Asia/Kolkata. The .ics must be valid RFC 5545 (CRLF line endings, UID, DTSTAMP, DTSTART/DTEND in UTC with Z, escaped text). Then build a React + Tailwind v4 ShareButton that uses navigator.share when available, otherwise a wa.me link and a .ics download."*

**Write (19–20 Dec)**
- [ ] **`docs/WRITEUP.md`**: 600–800 words structured by the 5 judging criteria, in the team's voice. Claude will supply the numbers (backtest results, data sources). Every claim must match what the app actually does.
- [ ] **README:** screenshots and a GIF of the stale flip (in `docs/img/`), plus the **Team section** (names and roles; GitHub usernames only if each person agrees).
- [ ] **Proofread** all in-app text, and check the attributions: OpenAQ and Open-Meteo (CC BY 4.0), CPCB/DPCC/IMD.

---

## Claude (the Claude Code session in this repo): core and integration
- **Phase 2:** DynamoDB writes, EventBridge schedules plus the custom bus, `ingestStations`, `ingestModel` and `computeWindows` Lambdas, and AppSync queries (`getDashboard`, `getGround`, `simulateStale`). Needs the Lead's AWS setup.
- **Phase 3 core:** the data layer (`useDashboard`, demo replay clock, `?live=1`), app shell and routing, Demo pill and time scrubber, hero card, ground cards, timeline with band, freshness chips, and the stale simulator logic.
- **Integration:** wire everyone's components in, keep `main` green, fix integration bugs.
- **Phase 6:** video script and shot list, README core, and the numbers for the writeup.

---

## Timeline

| When (IST) | What | Who |
| --- | --- | --- |
| 18 Dec, tonight | Merge to `main`; AWS account, budget, Amplify app, secret | Lead |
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
