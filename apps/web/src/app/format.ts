/** Display helpers shared by every screen. All times are shown in the campus time zone (IST). */
import { formatAge } from '@caw/estimator';

export const TZ = 'Asia/Kolkata';

const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); // YYYY-MM-DD

/** "1:30 pm" */
export const clock = (iso: string | Date) =>
  new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ })
    .format(new Date(iso))
    .replace(/\s?([ap])\.?m\.?/i, ' $1m');

/** "Today" / "Tomorrow" / "Sun 15 Nov", relative to the data's as-of time. */
export function dayLabel(iso: string | Date, asOf: string | Date): string {
  const d = new Date(iso);
  const now = new Date(asOf);
  if (dayKey(d) === dayKey(now)) return 'Today';
  if (dayKey(d) === dayKey(new Date(now.getTime() + 86_400_000))) return 'Tomorrow';
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).format(d);
}

/** "Today 1:30–3:00 pm" */
export function windowLabel(start: string, end: string, asOf: string | Date): string {
  const a = clock(start);
  const b = clock(end);
  const sameHalf = a.slice(-2) === b.slice(-2);
  return `${dayLabel(start, asOf)} ${sameHalf ? a.slice(0, -3) : a}–${b}`;
}

/** "Sun 15 Nov, 1:00 pm" */
export const dateTime = (iso: string | Date) =>
  `${new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).format(new Date(iso))}, ${clock(iso)}`;

export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const pm = (v: number) => (Number.isFinite(v) ? `${Math.round(v)}` : '–');
export const km = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);
export const age = (hours: number | null | undefined) =>
  hours === null || hours === undefined ? 'no recent report' : formatAge(hours);

/** Text colour that stays readable on an AQI colour background. */
export function onColor(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  // Pick whichever gives the higher WCAG contrast (dark navy #070e22 has luminance ≈ 0.0045).
  const onWhite = 1.05 / (lum + 0.05);
  const onDark = (lum + 0.05) / (0.0045 + 0.05);
  return onDark >= onWhite ? '#070e22' : '#ffffff';
}

/** Freshness of a station report: CPCB data normally arrives ~2 h late, so "fresh" is ≤ 2.5 h. */
export type Freshness = 'fresh' | 'ageing' | 'stale';
export const freshness = (ageHours: number | null | undefined): Freshness =>
  ageHours === null || ageHours === undefined ? 'stale' : ageHours <= 2.5 ? 'fresh' : ageHours <= 6 ? 'ageing' : 'stale';
