# Krishna's implementation plan

## Purpose

This document breaks down Krishna's assigned UI work for Clear Air Window into implementable steps and acceptance criteria. The work covers onboarding, short explainers, an inversion strip, and a presentation mode for the demo video. It follows the ownership rules in `TEAM_TASKS.md`: implementation stays in Krishna's feature folders and the shared `apps/web/src/components/Explainer.tsx` file. App shell changes, data loading, routing, and the video-state hook belong to Claude's integration work.

## Existing project context

- The app is React 19, TypeScript 5.9, Vite, and Tailwind CSS v4.
- Shared chart and dashboard types are exported from `@caw/estimator`.
- `TimelinePoint` is defined in `packages/estimator/src/dashboard.ts`. It has an optional `blh?: number` field, in metres, plus timestamp, PM2.5 estimate and interval, probability of being safe, grade, score, and daylight.
- Grade types are `A | B | C | D`. An estimate includes a `gradeReason` string, but an individual `TimelinePoint` has only the grade. Explainer content therefore needs a stable shared grade glossary and can optionally accept contextual text from its caller.
- `apps/web/src/App.tsx` began as a temporary shell. At Krishna's request, it now builds the recorded demo dashboard and mounts the assigned features in a compact working view. Claude still owns the full production dashboard shell and may merge/replace this integration when that work lands.
- `VideoMode` receives the shell's `onStep` callback, and the current shell defines three demo stages: best window, uncertainty band, and the Bawana outage simulation. The formal `docs/demo-video-script.md` can be expanded to match the final recording once the team agrees on the voiceover and shots.
- The recorded `demo/episode.json` has `blh` in all 67 model series. A source-data check found 3,350 non-null samples and no nulls across those series from the earliest replay time through its first 48 hours. `scripts/fetch-episode.ts` fetches boundary-layer height, `episode.ts` recognizes it, and `buildDashboard()` copies slot values to `TimelinePoint.blh`. The project dependencies are not installed in this checkout, so runtime confirmation of the returned dashboard timeline remains an integration check. Later replay positions extend beyond the episode's model data end; show those trailing points intentionally as unavailable.

## Ownership and file scope

Planned files:

| File | Responsibility |
| --- | --- |
| `apps/web/src/features/onboarding/OnboardingOverlay.tsx` | Three-step first-visit guide and keyboard-accessible dialog behavior. |
| `apps/web/src/features/onboarding/onboarding.ts` (optional) | Step copy, storage key, and small pure helpers if separating content simplifies the component. |
| `apps/web/src/components/Explainer.tsx` | Reusable accessible information popover and glossary definitions. |
| `apps/web/src/features/inversion/InversionStrip.tsx` | Mixing-height strip and concise inversion explanation. |
| `apps/web/src/features/video/VideoMode.tsx` | Presentation-mode state/classes and scripted-step keyboard adapter, enabled by the shell. |
| `apps/web/src/features/video/videoMode.ts` | Shared `isVideoMode()` URL helper used by Claude's shell for both video mode and onboarding suppression. |

No new package or API key is required. Avoid edits to `apps/web/src/app/`, `apps/web/src/data/`, `apps/web/src/features/dashboard/`, `apps/web/src/index.css`, estimator code, and other owners' folders unless the relevant owner explicitly coordinates the integration.

## Delivery order and milestones

The order matters because other owners need the shared explainer early, and because the inversion strip is a Tier 2 feature that must not appear unfinished.

1. **Explainer first (18 Dec / as early as possible):** implement and share `Explainer.tsx` plus its topic/copy contract. Chris's ground detail station table and Claude's grade chips depend on it. Send both owners the export and usage examples immediately; submit this small PR first.
2. **Onboarding next (first PR target: 19 Dec, 18:00 IST):** implement, review, and submit the overlay separately so it can land alongside explainers.
3. **Video-mode contract early (before 20 Dec):** agree with Claude on the script states, callback/context, how developer chrome is identified, and shell styling before implementing the state-step connection. Keep the mode independent of the app shell until integration.
4. **Inversion strip (due 20 Dec, 12:00 IST):** implement only after confirming the app's demo timeline has populated `blh`; coordinate its plot-area dimensions with Claude's Recharts timeline. Keep it behind an integration flag until its data, alignment, and visual treatment are solid. Feature freeze is 20 Dec, 14:00 IST; cut or keep it hidden if it is still shaky.
5. **Video and submission (20 Dec):** complete the video-mode integration before recording. Record/edit to 2:50 or less and upload by 20 Dec, 18:00 IST.

For every PR, use a branch named `feat/krishna-<thing>` (for example, `feat/krishna-explainer`). Open a PR into `main`, include a phone-sized screenshot, and have the Lead review and merge it. Do not self-merge. Pull the latest `main` at least twice daily as required by `TEAM_TASKS.md`. The current shell wiring is a coordinated exception to the original folder ownership table, made after Krishna requested end-to-end integration; coordinate it with Claude before merging.

## 1. Onboarding overlay

### User experience

Show a short guide on the first visit with the following sequence:

1. **Best time and ground:** “This is the best time and ground to practise.”
2. **Uncertainty band:** “The shaded band shows how sure we are; wider means less sure.”
3. **Reading freshness and distance:** “Every reading shows how far away and how old it is.”

Each step has a clear heading, one short description, a step indicator (for example, “1 of 3”), a **Next** button, and a **Skip** action. On the last step, the primary action becomes **Done**. The overlay should remain readable on a phone-sized viewport and on the app's navy background.

### Behavior and accessibility

- Use a semantic modal dialog (`role="dialog"`, `aria-modal="true"`, and an accessible title/description association).
- Open only if the completion key is absent from `localStorage`. Use a versioned, app-specific key such as `caw:onboarding:v1:complete` so future copy/flow revisions can intentionally reset onboarding.
- Save completion when the user skips or finishes. Do not mark it complete just because the component mounted.
- Wrap both `localStorage.getItem()` and `setItem()` in `try/catch`; storage can throw even when `window` exists (for example, private browsing or blocked storage). If reading fails, show onboarding and track completion in memory for the current app session. If writing fails, close the overlay and retain completion state in memory so it does not reopen during that session.
- **Video mode suppression:** when `?video=1` is active, onboarding must not open, even for a first-time browser profile. Export one `isVideoMode()` URL helper from `features/video/videoMode.ts`; Claude's shell calls it once and passes `disabled={isVideoMode}` to onboarding and `enabled={isVideoMode}` to video mode. Do not parse the URL independently in both components. `forceOpen` is only for deliberate previews and must not override `disabled`. Tell Claude this requirement when handing over the integration contract. Video mode should not mark onboarding complete merely because it suppressed the overlay.
- While open, move focus into the dialog, keep Tab and Shift+Tab within it, and restore focus to the previously focused element when it closes.
- Escape closes the overlay and records completion, matching Skip.
- Keep focus visible, ensure controls have accessible names, and do not rely on color to convey progress.
- Guard browser-only APIs if rendering is ever moved to an environment without `window` or `localStorage`.

### Suggested component interface

```ts
interface OnboardingOverlayProps {
  disabled?: boolean; // true in video mode; suppresses automatic first-visit opening
  forceOpen?: boolean; // deliberate preview only; ignored when disabled
  onClose?: () => void;
}
```

Default behavior remains first-visit driven. `disabled` takes precedence over `forceOpen`; suppression must not write the completion key or otherwise change onboarding state.

### Acceptance criteria

- A fresh browser profile sees exactly three steps; returning after completion does not.
- With `?video=1`, onboarding remains closed even on a fresh profile; no focus trap or Escape listener is active, and suppression does not mark onboarding complete.
- Next advances one step at a time; Done and Skip close and persist completion.
- Escape closes; focus enters the dialog, stays inside while open, and returns to its prior location.
- Content and controls remain usable with keyboard and at narrow mobile widths.

## 2. Explainer component and glossary

### User experience

Create a compact “i” control that reveals one plain-language sentence. It should work as a toggle by keyboard, touch, and pointer, and should be reusable beside grades, uncertainty bands, probabilities, and freshness labels.

### Proposed interface

```ts
type ExplainerTopic = 'grade-A' | 'grade-B' | 'grade-C' | 'grade-D' | 'band-80' | 'chance-safe' | 'last-reported';

type ExplainerContentProps =
  | { topic: ExplainerTopic; text?: string } // optional contextual override
  | { text: string; topic?: never }; // custom explanation without a glossary topic

interface ExplainerProps extends ExplainerContentProps {
  label?: string; // accessible name for the information button
  className?: string;
}
```

The union makes at least one of `topic` or `text` required at compile time. When both are supplied, `text` overrides the topic's default sentence. If the implementation chooses a different prop shape, keep the same guarantee and document it for Claude's integration.

### Glossary copy draft, tied to estimator reasons

- The current `gradeFor()` implementation in `packages/estimator/src/estimate.ts` generates these reasons:
  - **A:** `A: based mostly on a station {distance} away that reported {age}.`
  - **B:** `B: based mostly on a station {distance} away that reported {age}.`
  - **C:** `C: mostly the forecast model, checked against a station {distance} away that reported {age}.`
  - **D:** `D: forecast model only. No nearby station has reported recently enough to check it.`
  - A separate no-data branch returns `D: no data available for this ground and time.`
- The A and B reason text is intentionally the same sentence shape, but `gradeFor()` uses different thresholds. With current defaults in `params.ts`, A requires the leading station to contribute at least 50% weight, be within 2 km, and report within 3 hours. B requires stations together to contribute at least 40%, with the leading station within 6 km and reporting within 5 hours. C requires at least 15% station share and describes a model-led estimate checked against a station. D is model-only when recent station evidence is below that level; no-data has its own reason. These defaults are the source of the two distinct A/B explanations below.
- Literal glossary sentences (one sentence each):
  - **Grade A:** "A means one nearby station, within 2 km and reported within 3 hours, provides at least half of this estimate's evidence."
  - **Grade B:** "B means stations provide at least 40% of the evidence, with the leading station within 6 km and reported within 5 hours."
  - **Grade C:** "C means the forecast model provides most of the estimate, with at least some recent station evidence to check it."
  - **Grade D:** "D means recent station evidence is too limited to check the forecast model; sometimes no data is available at all."
- **80% band:** “The shaded band is the range where the estimate expects the true PM2.5 level to fall about 8 times out of 10.”
- **Chance safe:** "This is the estimated chance that PM2.5 stays below the safe limit (60 µg/m³ by default) during this period." The value is campus-configurable, not user-selected; callers must pass a custom sentence through `text` when the campus limit differs from 60 µg/m³.
- **Last reported:** “How long ago this station's latest reading was measured.”

Grade copy is a general explanation of confidence/evidence, not a substitute for the estimator's per-estimate `gradeReason`. When helpful, callers may provide that contextual reason as `text`.

### Accessibility and behavior

- Render a real `<button type="button">` with an accessible name such as “What does grade B mean?”.
- Communicate expanded/collapsed state with `aria-expanded`; connect the button and popover using IDs and `aria-controls` where applicable.
- Open on click/Enter/Space, close on Escape, and avoid hover-only disclosure.
- Ensure the popover is not clipped at screen edges and its sentence remains visible at phone widths. Chart cards may use `overflow: hidden`, which can clip an inline popover; treat that as an integration risk and coordinate with Claude/Chris. Prefer a portal or a positioned layer outside the clipping ancestor if needed, while keeping the implementation dependency-free.
- Keep focus on the button when toggling; do not move focus into a non-interactive sentence.
- If an Explainer is open inside the onboarding dialog, the first Escape closes only the Explainer and leaves onboarding open. The popover handles Escape and stops propagation; a subsequent Escape closes onboarding. The innermost disclosure takes precedence.

### Acceptance criteria

- All seven glossary topics render the intended one-sentence copy.
- Grade glossary copy has been checked against the exact A/B/C/D and no-data `gradeReason` forms in `estimate.ts`; actual per-estimate reasons can be passed through from the calling screen.
- The caller can supply contextual text without changing the shared glossary.
- Toggle, Escape, keyboard focus, screen-reader naming, and mobile layout behave as described.

## 3. Inversion strip

### Data and rendering

Implement `InversionStrip` with `timeline: TimelinePoint[]` as its data input. Import the type from `@caw/estimator` (or the package's existing export path); do not redefine the shape locally.

The estimator's available `blh` field is boundary-layer height in metres. A low boundary layer means less vertical mixing and often more trapped pollution; a higher value generally allows more mixing. The assigned strip is labelled **Mixing height**. Runtime verification confirms all 67 model series contain `blh`, and `buildDashboard()` returns 96/96 populated points for North, West, and Outer grounds across the earliest replay's first 48-hour horizon. The 3-hour Bawana stale simulation resolves to Bawana for Outer Ground and sets `simulatedStale=true`. When the scrubber moves near the episode end, trailing points past the recorded data are shown as unavailable.

- Keep the strip strictly about `blh`; do not imply a comparison with 2 m temperature or 850 hPa temperature because the component contract only supplies `TimelinePoint.blh`.
- Render one non-interactive segment per timeline sample, placed by its timestamp on the same time scale as the Recharts timeline. Do not assume equal widths: calculate each segment's bounds from neighboring timestamps (using midpoint boundaries) so gaps or irregular sampling remain visible. A regular 48-hour view sampled every 30 minutes is about 96 segments; avoid per-segment buttons and tooltips.
- Align the strip's left/right inset to the chart's actual plot area (including the chart's Y-axis and right-side margins), not to the outer card or merely the first/last item. Ask Claude for the chart's plot-area padding or have the timeline and strip share a layout token/prop. Verify alignment at phone width and desktop width.
- Use a fixed, documented **mixing-height palette distinct from the NAQI/AQI palette**. Do not use AQI category colors or imply an air-quality grade. Anchor visual bands to existing estimator thresholds in `windows.ts`: **very low: <250 m**, **low: 250–699 m**, **higher mixing: 700–1,499 m**, and **strong mixing: ≥1,500 m**. Use a sequential cool/neutral scale (for example, slate → blue → teal → pale cyan), not green/yellow/orange/red NAQI colors; add text labels so color is not the only signal. These describe `blh`, not AQI categories.
- Since dozens of segments are non-interactive, provide one accessible readout for the currently selected/nearest timeline time. Coordinate with Claude's timeline cursor/hover state if available; otherwise show a concise range legend and text describing low/high mixing. The readout includes the time and value in metres, or “Mixing height unavailable.”
- Missing `blh` must have a visible neutral/hatched treatment and an accessible “Mixing height unavailable” label; do not treat missing data as zero. For trailing points beyond the recorded episode, show a clear hatch/break and a short “No recorded forecast” label at the boundary/readout, so it looks intentional on camera rather than like a rendering failure.
- Include the assigned explainer copy: “Winter smog is trapped under a 'lid' of warm air; air usually clears when the lid lifts, often 1–4 pm.” Keep the wording as general context rather than a promise that a specific day will clear.
- Keep model-time points distinct from station readings: label the selected readout with its timestamp and value in metres, and do not invent a “last reported” station age for a forecast/model field. The surrounding dashboard remains responsible for source freshness/age. Do not apply AQI color to `blh`; AQI color belongs to PM2.5/AQI values.
- On a narrow screen, preserve alignment with the plot and keep segments legible; use the parent chart's horizontal scrolling behavior if it has one.

### Proposed component interface

```ts
interface InversionStripProps {
  timeline: TimelinePoint[];
  enabled?: boolean; // false until Tier 2 integration is approved
  plotInsetLeft?: number;
  plotInsetRight?: number;
  selectedTime?: string; // synchronized with the Recharts cursor when available
  className?: string;
}
```

### Acceptance criteria

- Values are rendered from `blh` in the correct order and described in metres.
- Runtime `buildDashboard()` verification confirms all three grounds have 96/96 populated `blh` points in the earliest replay's 48-hour horizon. Later replay horizons show intentionally marked unavailable trailing data.
- Segment positions follow timestamps, including gaps; strip endpoints align with the current SVG plot area. Recheck in phone and desktop layouts when Claude replaces it with Recharts.
- Low, high, and missing values are distinguishable without relying solely on color; the palette is not the NAQI/AQI palette.
- A 96-point strip has no per-segment interactive targets; its single readout is accessible and coordinated with the chart when possible.
- Empty timelines render a sensible empty state without errors.
- Explanatory text is visible and legible at mobile widths.

## 4. Video mode

### Goal

When the page URL includes `?video=1`, provide a presentation-friendly view for recording: hide development-only chrome, enlarge text, and allow the right-arrow key to advance through the scripted demo states. Regular app behavior should remain unchanged when the parameter is absent.

### Current integration dependency

The reusable video controller now has a state callback and the current shell supplies three stages. Claude still owns the full production shell and final recording script. Export one URL parser from `videoMode.ts` and use it for both video mode and onboarding suppression:

```ts
export function isVideoMode(search = typeof window === 'undefined' ? '' : window.location.search): boolean {
  return new URLSearchParams(search).get('video') === '1';
}
```

The shell calls this helper once and shares the boolean with `<VideoMode enabled={...}>` and `<OnboardingOverlay disabled={...}>`. `VideoMode` must not independently re-read the URL. Before wiring state advancement, agree with Claude on a small typed interface, for example:

```ts
interface VideoModeProps {
  enabled: boolean; // supplied by the shell using isVideoMode()
  onStep: () => boolean; // true only when one scripted state advanced
  children: React.ReactNode;
}
```

Alternatively, Claude can expose a `stepVideoState()` callback/context and the component can listen for the key and invoke it. Choose one contract during integration and avoid adding global state inside this feature.

### Implementation details

- Use the `enabled` prop set by the shell through the shared `isVideoMode()` helper; do not parse the URL a second time.
- Expose a boolean or wrapper class (`data-video-mode="true"`) so Claude can hide dev chrome and scale typography in the shell without this feature editing shell-owned files.
- Add a capture-phase `keydown` listener only while video mode is active and remove it on cleanup. The shell's neutral video-stage container is the keyboard context; do not require the presenter to click it again after every control interaction.
- Right Arrow advances exactly one state even if a button or link retains focus after a click. Ignore the key only while focus is in an input, textarea, select, or contenteditable region, or when a modifier key is held. Prevent default only when a state actually advances. Onboarding is disabled in video mode, so its Escape handler and focus trap cannot conflict with stepping.
- Prevent the browser's default horizontal-scroll action only when the component handles the step.
- Clamp or wrap the next index according to the video script's agreed end behavior; prefer clamp unless the script explicitly calls for looping.
- Provide an unobtrusive visible state indicator for recording/debugging only if the script or integration needs it; keep it out of the audience view if developer chrome is hidden.
- Ensure no keyboard listener or presentation styling affects standard mode.

### Acceptance criteria

- `?video=1` activates presentation mode; without it, no presentation changes or key handling occur.
- In active mode, Right Arrow advances the scripted state once and does not interfere with text entry or focused controls.
- The listener cleans up when disabled/unmounted.
- Shell styling and demo state transitions work through an agreed integration contract supplied by Claude.

## Integration sequence

1. Confirm branch is based on the team's shared `main`; create a task branch such as `feat/krishna-explainer`; preserve folder ownership.
2. Implement and submit `Explainer.tsx` first with the topic list, literal grade glossary, and usage examples. Notify Chris and Claude so they can use it immediately; call out chart-card `overflow: hidden` as a clipping risk.
3. Implement the onboarding overlay, including its `disabled` behavior, and tell Claude that `?video=1` must pass `disabled` to suppress it without persisting completion.
4. Source data confirms complete `blh` coverage across the earliest replay's first 48-hour window. Once dependencies and Claude's dashboard hook are present, check every returned `TimelinePoint` in that window; also inspect later scrubber positions and confirm trailing out-of-episode points render with the planned hatch/label. Coordinate timestamp mapping and plot-area insets with the Recharts owner; implement the strip behind a feature flag until reviewed.
5. Agree with Claude on the shared `isVideoMode()` helper, video-mode prop/callback contract, script states, chrome selector/class, and onboarding suppression before wiring key handling.
6. Send Claude the component exports, prop types, and shell integration points: onboarding mount, explainer placements, strip under the timeline, feature flag, and video wrapper/state stepping.
7. Before each PR, run the required project checks: `npm install`, `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`. Fix failures attributable to the branch and report unrelated baseline failures clearly.
8. Open a PR into `main` with a phone-sized screenshot. The Lead reviews and merges; do not self-merge. Keep PRs small and pull `main` at least twice daily.
9. After integration, manually review at phone size and keyboard-only, then finalize video mode before recording. Inversion strip must be solid by 20 Dec, 12:00 IST; hide/cut it at 14:00 feature freeze if not solid. Upload the final video by 20 Dec, 18:00 IST.

## Verification checklist

Run the team's required checks before every PR: `npm install && npm test && npm run typecheck && npm run lint && npm run build`.

### Run on 19 Dec 2026

- `npm install`, `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` completed successfully. The estimator suite reports 34 passing tests.
- A runtime `buildDashboard()` check reports 96/96 populated BLH timeline points for North, West, and Outer grounds at the earliest replay time. The Bawana simulator marks `oaq-8472` stale and Outer Ground resolves Bawana as its nearest station.
- The production build still reports a 880 kB minified JavaScript chunk (about 230 kB gzip), mostly because the recorded demo episode ships with the demo view. Consider code splitting if this becomes a hosting or load-time concern.
- The three-person 10-second usability test, phone-sized screenshot, browser visual/keyboard walkthrough, lead review/merge, and video recording/upload remain human release steps.

- [ ] Onboarding first-visit, return-visit, Skip, Next, Done, Escape, focus trap, focus restoration, and storage read/write failures with in-memory fallback.
- [ ] In `?video=1`, onboarding is suppressed without setting its completion key; no dialog focus trap or Escape handler competes with video controls.
- [ ] Explainer topics, custom text union type, accessible labels, keyboard toggle, nested Escape precedence, and no clipping in chart-card overflow contexts.
- [x] Runtime `buildDashboard()` check confirms 96/96 BLH points on all three grounds in the earliest replay's 48-hour horizon and confirms the Bawana simulation marks that station stale.
- [ ] The shell uses the shared `isVideoMode()` helper for both features; video key filtering (including focused buttons/links), boundary behavior, and listener cleanup work after Claude supplies the state hook/script.
- [ ] Manual phone-width and keyboard-only click-through; include a phone-sized screenshot in each PR.
- [ ] Branch name is `feat/krishna-<thing>`; PR targets `main`; Lead review/merge is complete, with no self-merge.
- [ ] Review changed files to confirm they stay within Krishna's ownership scope.

## Out of scope

- Building the dashboard shell, routing, data hook, demo replay clock, or stale-station simulator.
- Editing estimator formulas or the `TimelinePoint` type.
- Producing the recorded video itself, conducting the three-person usability test, or writing notes from tests not yet run. These remain Krishna's follow-up tasks after the app integration is available.
- Adding dependencies, API keys, or AWS resources.
