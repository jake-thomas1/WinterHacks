# Demo video script (target 2:45, hard limit 3:00)

Record at **1920×1080**, browser zoom 125%, dark desktop, notifications off. Voice-over is about
380 words, roughly 2.4 words a second. Every number below is what the app really shows on the
recorded episode (15 Nov 2026, 1 pm IST); if a number on screen differs, say the on-screen one.

Two ways to drive the app:
- **Video mode** (`/?video=1`): large type, no onboarding, and **→** steps through the five scripted
  states of scene 3 (in `apps/web/src/app/videoScript.ts`).
- **Normal mode** (`/`): for onboarding, ground details, share, accuracy and "How it works".

---

### 1 · Who and why (0:00–0:20)
**Shot:** phone footage of a hazy ground or a smoggy Delhi skyline, then the app on a phone.
> "This is Aarav. He captains his college cricket team in Delhi. In December the smog can swing from
> 'okay' to 'very poor' in a few hours, and he has three grounds to choose from. Every afternoon the
> squad asks him the same thing: do we practise today, and where?"

### 2 · The answer in ten seconds (0:20–0:50)
**Shot:** open `/` in a fresh browser profile. Onboarding: click Next, Next, Done (about 6 s). Then the
recommendation card.
> "Clear Air Window gives him one answer: today, 1:30 to 3 pm, at North Ground. A 58% chance the air
> stays under the safe limit for the whole session, with confidence B. Below it, the next 48 hours for
> each ground, with a shaded band showing how sure we are."

**Cursor:** hover the 58%, then the "Confidence B" ⓘ to show the plain-English reason.

### 3 · The hard part (0:50–1:40)
**Shot:** switch to `/?video=1`. Press → for each step.
1. Press **→** twice ("How sure are we?", then "The hard part"): Outer Ground is now focused.
   > "The hard part: North Ground has a monitor 300 metres away. Outer Ground's nearest is almost 10 km
   > away, and it went quiet 3 hours ago. Most apps would just show that old number."
2. **Cut to normal mode:** `#/ground/outer`, scroll through "What this estimate is based on" and the map.
   > "We combine every nearby monitor with a forecast model. Each one counts by how close, how fresh,
   > how reliable and how upwind it is. Old readings aren't thrown away: they're shifted forward using
   > the model's trend. The result is a range, not a single number, and the range widens when the
   > evidence is weak."
3. **Back to video mode, →** "What if North's next-door monitor goes quiet?"
   > "Now watch. If North's next-door monitor stops reporting…" *(pause on the flip)* "…the band widens,
   > and we can no longer promise clean air: no clearly safe window, just a least-bad option at 49%."
4. **→** "Back to live evidence."
   > "When it reports again, the recommendation comes back. Freshness decides the answer, so every
   > reading shows when it was last reported."

### 4 · Share it with the squad, and can you trust it? (1:40–2:05)
**Shot:** normal mode. Tap **Send to squad on WhatsApp** (show the prefilled message), then
**Add to calendar**. Then open **Accuracy**.
> "One tap sends the plan to the team WhatsApp group, or adds it to the calendar with a reminder. And
> we tested it honestly: hide a real monitor, predict it from the rest, compare. Our 80% range caught
> the truth 80% of the time, and the typical error is 36, against 58 for the forecast model alone."

### 5 · Where AWS fits (2:05–2:40)
**Shot:** "How it works" page, scroll the four stages. Then quick console cuts (2–3 s each): EventBridge
rules list (`IngestStationsEvery15Min`, `IngestModelHourly`, `ComputeOnIngest`), DynamoDB "Explore
items" showing `STATION#…` and `GROUND#…`, a Lambda's CloudWatch log line, the Amplify Hosting
deployment. End on the live site with `?live=1` and the green **LIVE** pill.
> "It's serverless on AWS. EventBridge rules pull fresh monitor readings every 15 minutes and the
> forecast every hour, through Lambda, into DynamoDB, stored by the time each station reported. New
> data fires an event on a custom EventBridge bus, and a Lambda recomputes every ground and window.
> AppSync serves it, and Amplify deploys the whole thing, site and backend, from one GitHub repo. It
> runs on live Delhi data right now, for about a dollar a month."

### 6 · Close (2:40–2:50)
**Shot:** back to the recommendation card on a phone.
> "Clear Air Window: not just the nearest number, but how far to trust it. So Aarav's team can
> practise this winter without guessing."

---

## Shot checklist

- [ ] Fresh browser profile (so onboarding shows) at 1920×1080, zoom 125%
- [ ] `/`: onboarding → recommendation card (58%, confidence B, 1:30–3:00 pm, North Ground)
- [ ] `/?video=1`: steps 1–5 with →; the flip at step 4 shows "No clearly safe window"
- [ ] `#/ground/outer`: evidence list (time-shifted tags) and the monitor map
- [ ] WhatsApp prefilled message (desktop: wa.me page is fine) and the downloaded `.ics`
- [ ] `#/accuracy`: coverage bars
- [ ] `#/about`: four-stage AWS diagram
- [ ] AWS console (region ap-south-1): EventBridge → Rules; DynamoDB → Explore items; Lambda →
      Monitor → CloudWatch logs; Amplify → app → deployments
- [ ] Live site `?live=1` with the green LIVE pill and "Forecast updated X min ago"
- [ ] Phone shot for the opening and closing
- [ ] Final cut ≤ 2:50, captions on, music low under voice
