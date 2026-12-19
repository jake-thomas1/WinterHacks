import { describe, expect, it } from 'vitest';
import type { PracticeWindow } from '../../../../../packages/estimator/src/index.js';
import { foldLine, icsEvent, shareText, whatsAppUrl, whenLabel } from './share';

const W: PracticeWindow = {
  groundId: 'north',
  groundName: 'North Ground',
  start: '2026-11-15T08:00:00.000Z', // 13:30 IST
  end: '2026-11-15T09:30:00.000Z', // 15:00 IST
  minutes: 90,
  pSafe: 0.584,
  score: 0.5,
  medianPm25: 44.6,
  hi80Pm25: 70,
  grade: 'B',
  gradeReason: 'B: based mostly on a station 324 m away',
  why: '',
};
const CTX = { threshold: 60, url: 'https://example.test/', demo: false, lat: 28.66, lon: 77.16 };

describe('share text', () => {
  it('says when, where, the chance and the confidence, in IST', () => {
    const t = shareText(W, CTX);
    expect(whenLabel(W)).toBe('Sun, 15 Nov, 1:30 pm – 3:00 pm IST');
    expect(t).toContain('North Ground');
    expect(t).toContain('58% chance PM2.5 stays under 60 µg/m³');
    expect(t).toContain('confidence B');
    expect(t).toContain('https://example.test/');
  });

  it('labels demo data so nobody mistakes it for today', () => {
    expect(shareText(W, { ...CTX, demo: true })).toMatch(/Demo: replayed data/);
  });

  it('builds a wa.me link with the text encoded', () => {
    const u = whatsAppUrl('a b&c\n🏏');
    expect(u.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(u.split('=')[1]!)).toBe('a b&c\n🏏');
  });
});

describe('calendar file', () => {
  const ics = icsEvent(W, CTX, new Date('2026-11-15T07:00:00Z'));

  it('is a valid single VEVENT in UTC with a 45-minute reminder', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261115T080000Z');
    expect(ics).toContain('DTEND:20261115T093000Z');
    expect(ics).toContain('TRIGGER:-PT45M');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).not.toMatch(/[^\r]\n/); // CRLF line endings only
  });

  it('folds long lines at 75 octets without breaking characters', () => {
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const long = 'DESCRIPTION:' + 'µ'.repeat(100);
    const unfolded = foldLine(long).replace(/\r\n /g, '');
    expect(unfolded).toBe(long);
  });

  it('escapes commas, semicolons and newlines in text', () => {
    const unfolded = ics.replace(/\r\n /g, '');
    const desc = unfolded.split('\r\n').find((l) => l.startsWith('DESCRIPTION:🏏'))!;
    expect(desc).toContain('\\n');
    expect(desc).toContain('\\,');
    expect(desc).not.toMatch(/[^\\],(?! )/);
  });
});
