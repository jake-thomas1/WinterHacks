/**
 * Scripted states for the demo video (`?video=1`, → key advances). Each step
 * only sets state the app can show anyway; nothing here fakes data.
 * Keep in sync with docs/demo-video-script.md.
 */
import type { DashboardActions } from '../data/useDashboard';

/** North Campus, DU (CPCB/IMD), 0.3 km from North Ground. */
export const DU_STATION = 'oaq-5610';

export interface VideoStep {
  title: string;
  detail: string;
  /** Ground the timeline should focus on. */
  focus: string;
  apply(a: DashboardActions): void;
}

export const VIDEO_STEPS: VideoStep[] = [
  {
    title: 'The best window, at a glance',
    detail: 'Recorded real data: Delhi, 15 Nov, 1 pm, just as the smog breaks.',
    focus: 'north',
    apply: (a) => {
      a.resetAsOf();
      a.clearStale();
    },
  },
  {
    title: 'How sure are we?',
    detail: 'The shaded band is where the true PM2.5 falls 8 times in 10.',
    focus: 'north',
    apply: () => {},
  },
  {
    title: 'The hard part: only distant, old readings',
    detail: "Outer Ground's nearest monitor is 9.9 km away and went quiet 3 hours ago.",
    focus: 'outer',
    apply: () => {},
  },
  {
    title: "What if North's next-door monitor goes quiet?",
    detail: 'Without fresh nearby evidence, the band widens and the recommendation changes.',
    focus: 'north',
    apply: (a) => a.makeStale(DU_STATION),
  },
  {
    title: 'Back to live evidence',
    detail: 'The monitor reports again and the recommendation returns.',
    focus: 'north',
    apply: (a) => a.clearStale(),
  },
];
