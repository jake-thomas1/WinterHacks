# Clear Air Window: who does what

**Team:** Lead (you), Chris, Krishna, Siva. Claude (AI pair programmer) writes the code.
**Hard deadline:** Sun 20 Dec 2026, 23:59 IST. **Our target:** submit by **20 Dec, 20:00 IST**, which leaves 4 hours of slack.
**Submission:** GitHub repo + written writeup + demo video under 3 minutes. Judges only see the video, so it gets the most care.

---

## Where we are (18 Dec)

Done and pushed to branch `claude/awesome-hypatia-06kvc1`:
- **Phase 0:** project skeleton (web app, AWS Amplify backend skeleton, estimator package).
- **Phase 1:** the uncertainty-aware estimator, a real Delhi smog episode (13–19 Nov 2026, 64 stations), the demo loader, and parameters tuned on real data. 34 tests pass.

Up next (Claude builds, people unblock):
- **Phase 2:** AWS backend: DynamoDB, EventBridge schedules, Lambdas, AppSync. **Blocked on the Lead's AWS setup.**
- **Phase 3:** the dashboard UI, demo mode, the stale simulator and onboarding, then deploy to Amplify Hosting. That completes Tier 1.
- **Phase 4:** Tier 2 extras (smog alerts by email, inversion strip, WhatsApp share, accuracy page).
- **Phase 6:** README, writeup and video script.

All the code so far was written by Claude. Each person's contribution is the work assigned below, and it's the human work the project can't ship without.

---

## Lead (you): AWS owner and final decisions

You own the AWS account, so Phase 2 can't start until this is done. **Do it tonight (18 Dec).**

- [ ] Sign in to an AWS account with the free tier available and pick the **Mumbai region (`ap-south-1`)**.
- [ ] Create an **AWS Budget alarm** at $5/month with an email alert, so nothing can surprise us.
- [ ] Open **AWS Amplify console → Create new app → GitHub**, choose `jake-thomas1/winterhacks`, branch `claude/awesome-hypatia-06kvc1` (or `main` once merged). Amplify reads `amplify.yml` from the repo; leave the build settings as they are.
- [ ] In Amplify: **Hosting → Secrets → add `OPENAQ_API_KEY`** with our OpenAQ key (never commit it to git).
- [ ] Send the team the **Amplify app URL** once the first build is green, and tell Claude if a build fails (paste the log).
- [ ] Optional, for faster backend iteration: install the AWS CLI on your laptop, run `aws configure` with an IAM user that has the `AmplifyBackendDeployFullAccess` policy, then `npm install && npx ampx sandbox` in the repo.
- [ ] Decide when to merge the branch into `main` (after Tier 1 is deployed).
- [ ] **20 Dec:** submit on the hackathon portal (repo link, writeup, video link). Double-check the portal's exact requirements yourself.

---

## Chris: data and accuracy checker

The app's credibility depends on the numbers being right. Claude couldn't open two official sources from its container. **Due 19 Dec, midday.**

- [ ] **Check the Indian AQI (CPCB NAQI) PM2.5 table** in `packages/estimator/src/aqi.ts` (`NAQI_PM25`) against https://cpcb.nic.in/National-Air-Quality-Index/ in your browser. The expected values are Good 0–30, Satisfactory 31–60, Moderate 61–90, Poor 91–120, Very Poor 121–250 and Severe 250+. Confirm or correct them, then report back.
- [ ] **Check the low-cost sensor correction for high readings** (≥ 30 µg/m³) in `packages/estimator/src/correction.ts` against Barkjohn et al. 2022, *Sensors* 22, 9669 (mdpi.com). Compare every coefficient.
- [ ] **Review the health wording** (`advice` fields in `aqi.ts`). It must stay general and cautious ("consider reducing prolonged or heavy exertion"), not medical advice.
- [ ] **Sanity-check the placeholder grounds** in `config/campus.json` (North, West and Outer Ground in Delhi). Are they believable places for a college team to practise? Suggest better names if they sound odd.
- [ ] Once Phase 4 ships, read the "How accurate are we?" page and make sure it's honest and understandable.

---

## Krishna: usability tester and video producer

The judges ask: *"Would someone who isn't on your team know what to do with it?"* The video is the only thing they watch.

**19 Dec, once the Phase 3 UI is deployed: usability**
- [ ] Run the **10-second test** with at least **3 people outside the team**. Open the app on their phone, say nothing, and ask "When and where should the cricket team practise?" Note where they hesitate or tap the wrong thing, and send the notes to Claude.
- [ ] Test on a **real phone outdoors** in daylight: is the text readable and are buttons easy to tap?
- [ ] Try it in both **Chrome and Safari** (or an iPhone, if anyone has one).

**20 Dec: the demo video**
- [ ] Use the script in `docs/demo-video-script.md` (Claude writes it in Phase 6). Hard limit **under 3:00**, target **2:50**.
- [ ] Record at **1080p** with OBS Studio (free). Open the app with `?video=1`, which hides dev chrome and enlarges text.
- [ ] Record the voiceover separately for clean audio, then edit (DaVinci Resolve or CapCut, both free).
- [ ] Capture **AWS console shots** with the Lead (EventBridge schedules, Lambda list, DynamoDB items, Amplify Hosting). The judges must clearly see where AWS fits.
- [ ] Upload (YouTube unlisted works) and send the link to the Lead by **20 Dec, 18:00 IST**.

---

## Siva: writeup and submission kit

**19–20 Dec**
- [ ] Read **`docs/WRITEUP.md`** once Claude drafts it (600–800 words, organised by the 5 judging criteria). Edit it so it sounds like our team, and check every claim against what the app actually does.
- [ ] Take **README screenshots** on a phone-sized screen (hero card, ground detail, stale simulator before and after), plus a short **GIF** of the stale flip (ScreenToGif or Kap). Put them in `docs/img/` and send them to Claude to wire into the README.
- [ ] Fill in the **Team section** of `README.md`: names and roles. Share GitHub usernames only if each person agrees.
- [ ] **Proofread everything public**: README, writeup, and in-app text (onboarding, tooltips, labels). Look for typos, jargon and anything that overclaims.
- [ ] Confirm the **attributions** are visible in the app and README: OpenAQ (CC BY 4.0), Open-Meteo (CC BY 4.0), CPCB/DPCC/IMD data.
- [ ] **Final click-through on 20 Dec afternoon:** open the deployed link in a private window. It should open in demo mode with sensible content. Check that `?live=1` also loads.

---

## Everyone

- **Don't commit secrets** (API keys, AWS credentials). Use `.env` locally; `.env.example` shows the format.
- **Report problems with a screenshot and the URL** you were on.
- **Scope rule:** one feature that works beats five that almost do. If something isn't solid by **20 Dec, 14:00 IST**, we cut it instead of showing it half-built.

## Timeline

| When (IST) | What | Who |
| --- | --- | --- |
| 18 Dec, tonight | AWS account, budget alarm, Amplify app, secret | Lead |
| 18–19 Dec | Phase 2 backend + Phase 3 UI, deployed | Claude (+ Lead for AWS issues) |
| 19 Dec, midday | NAQI + correction verified, health wording reviewed | Chris |
| 19 Dec, evening | 10-second usability test, fixes sent to Claude | Krishna |
| 19–20 Dec | Tier 2 features; README, writeup, video script drafts | Claude |
| 20 Dec, 14:00 | **Feature freeze.** Anything shaky gets cut | All |
| 20 Dec, 18:00 | Video uploaded; writeup and README final | Krishna, Siva |
| 20 Dec, 20:00 | **Submit** | Lead |
| 20 Dec, 23:59 | Official deadline (our slack) | |
