/**
 * Squad share: a WhatsApp-ready message and an .ics calendar event for one
 * practice window. Pure functions (tested in share.test.ts).
 */
import type { PracticeWindow } from '@caw/estimator';

const TZ = 'Asia/Kolkata';

export interface ShareContext {
  threshold: number;
  /** Link back to the app. */
  url: string;
  /** Demo replays get labelled so nobody mistakes them for today's air. */
  demo: boolean;
  /** Ground coordinates, for the calendar location. */
  lat?: number;
  lon?: number;
}

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
const time = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(iso))
    .replace(/\s?([ap])\.?m\.?/i, ' $1m')
    .toLowerCase();

/** "Sun, 15 Nov, 1:30 pm – 3:00 pm IST" */
export const whenLabel = (w: PracticeWindow) => `${day(w.start)}, ${time(w.start)} – ${time(w.end)} IST`;

export function shareText(w: PracticeWindow, ctx: ShareContext): string {
  const pct = Math.round(w.pSafe * 100);
  return [
    `🏏 Practice: ${whenLabel(w)} at ${w.groundName}`,
    `Air check: ${pct}% chance PM2.5 stays under ${ctx.threshold} µg/m³ the whole session (confidence ${w.grade}). Expect about ${Math.round(w.medianPm25)} µg/m³.`,
    `Bring water. Anyone with asthma or a heart or lung condition: keep your medication handy and ease off if you feel unwell.`,
    ctx.demo ? `(Demo: replayed data from a past smog episode, not today's air.)` : `Check again before you leave: ${ctx.url}`,
    ctx.demo ? `Clear Air Window: ${ctx.url}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export const whatsAppUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- .ics (RFC 5545)

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Fold lines longer than 75 octets (RFC 5545 §3.1), without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur);
      cur = ch;
      limit = 74; // continuation lines start with a space
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function icsEvent(w: PracticeWindow, ctx: ShareContext, now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clear Air Window//Winter Hacks 2026//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${w.groundId}-${icsDate(w.start)}@clear-air-window`,
    `DTSTAMP:${icsDate(now.toISOString())}`,
    `DTSTART:${icsDate(w.start)}`,
    `DTEND:${icsDate(w.end)}`,
    `SUMMARY:${icsEscape(`Cricket practice at ${w.groundName}${ctx.demo ? ' (demo)' : ''}`)}`,
    `LOCATION:${icsEscape(w.groundName)}`,
    ...(ctx.lat !== undefined && ctx.lon !== undefined ? [`GEO:${ctx.lat.toFixed(5)};${ctx.lon.toFixed(5)}`] : []),
    `DESCRIPTION:${icsEscape(shareText(w, ctx))}`,
    `URL:${ctx.url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT45M',
    `DESCRIPTION:${icsEscape('Practice in 45 minutes. Check the air before you leave.')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export const icsFileName = (w: PracticeWindow) =>
  `practice-${w.groundId}-${new Date(w.start).toISOString().slice(0, 16).replace(/[:T]/g, '')}.ics`;
