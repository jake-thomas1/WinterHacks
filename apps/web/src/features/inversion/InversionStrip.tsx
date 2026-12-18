import { useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { TimelinePoint } from '../../../../../packages/estimator/src/dashboard.js';

export interface InversionStripProps {
  timeline: TimelinePoint[];
  /** Keep the Tier 2 feature hidden until the chart alignment and data are reviewed. */
  enabled?: boolean;
  /** Pixel insets from the chart card to the Recharts plot area's left/right edges. */
  plotInsetLeft?: number;
  plotInsetRight?: number;
  /** Optional selected timestamp from the parent chart's cursor/tooltip. */
  selectedTime?: string;
  className?: string;
}

interface PointWithTime {
  point: TimelinePoint;
  time: number;
}

interface Segment extends PointWithTime {
  left: number;
  width: number;
  tone: string;
  description: string;
}

const MISSING_STYLE: CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(148,163,184,.32) 0 3px, rgba(15,23,42,.55) 3px 7px)',
};

function formatTime(isoTime: string) {
  const date = new Date(isoTime);
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

function describeMixing(blh: number | undefined) {
  if (blh === undefined || !Number.isFinite(blh)) {
    return { tone: 'missing', description: 'No recorded forecast' };
  }
  if (blh < 250) return { tone: 'very-low', description: 'Very low mixing' };
  if (blh < 700) return { tone: 'low', description: 'Low mixing' };
  if (blh < 1500) return { tone: 'higher', description: 'Higher mixing' };
  return { tone: 'strong', description: 'Strong mixing' };
}

function colorFor(tone: string) {
  switch (tone) {
    case 'very-low':
      return '#475569'; // slate: <250 m
    case 'low':
      return '#2563eb'; // blue: 250–699 m
    case 'higher':
      return '#0d9488'; // teal: 700–1,499 m
    case 'strong':
      return '#a5f3fc'; // pale cyan: >=1,500 m
    default:
      return 'transparent';
  }
}

function buildSegments(timeline: TimelinePoint[]): Segment[] {
  const points: PointWithTime[] = timeline
    .map((point) => ({ point, time: Date.parse(point.t) }))
    .filter(({ time }) => Number.isFinite(time))
    .sort((a, b) => a.time - b.time);
  if (!points.length) return [];

  const firstTime = points[0]!.time;
  const lastTime = points[points.length - 1]!.time;
  const domain = lastTime - firstTime;
  if (domain <= 0) {
    return points.map(({ point, time }) => {
      const mixing = describeMixing(point.blh);
      return { point, time, left: 0, width: 100 / points.length, ...mixing };
    });
  }

  const deltas = points.slice(1).map((point, index) => point.time - points[index]!.time).filter((delta) => delta > 0);
  const sortedDeltas = [...deltas].sort((a, b) => a - b);
  const nominalStep = sortedDeltas[Math.floor((sortedDeltas.length - 1) / 2)] ?? domain;
  const maxHalfWidth = nominalStep / 2;

  return points.map(({ point, time }, index) => {
    const previous = points[index - 1]?.time;
    const next = points[index + 1]?.time;
    const rawLeft = previous === undefined ? time : (previous + time) / 2;
    const rawRight = next === undefined ? time : (time + next) / 2;
    // Cap each sample to its normal cadence so a large timestamp gap stays visibly empty.
    const leftTime = Math.max(firstTime, rawLeft, time - maxHalfWidth);
    const rightTime = Math.min(lastTime, rawRight, time + maxHalfWidth);
    const mixing = describeMixing(point.blh);
    return {
      point,
      time,
      left: ((leftTime - firstTime) / domain) * 100,
      width: Math.max(0, ((rightTime - leftTime) / domain) * 100),
      ...mixing,
    };
  });
}

function pointReadout(segment: Segment | undefined) {
  if (!segment) return 'Mixing height unavailable.';
  const time = formatTime(segment.point.t);
  if (segment.point.blh === undefined || !Number.isFinite(segment.point.blh)) {
    return `${time}: no recorded forecast.`;
  }
  return `${time}: ${Math.round(segment.point.blh).toLocaleString('en-IN')} m, ${segment.description.toLowerCase()}.`;
}

export function InversionStrip({
  timeline,
  enabled = false,
  plotInsetLeft = 0,
  plotInsetRight = 0,
  selectedTime,
  className = '',
}: InversionStripProps) {
  const segments = useMemo(() => buildSegments(timeline), [timeline]);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [pointerReadout, setPointerReadout] = useState<Segment | undefined>();

  if (!enabled) return null;
  if (!segments.length) {
    return (
      <section className={`mt-3 ${className}`} aria-label="Mixing height">
        <h3 className="text-sm font-semibold text-frost">Mixing height</h3>
        <p className="mt-1 text-sm text-haze-400">No mixing-height timeline is available.</p>
      </section>
    );
  }

  const selectedSegment = selectedTime
    ? segments.reduce<Segment | undefined>((closest, segment) => {
        if (!closest) return segment;
        return Math.abs(Date.parse(selectedTime) - segment.time) < Math.abs(Date.parse(selectedTime) - closest.time)
          ? segment
          : closest;
      }, undefined)
    : hoverTime !== null
      ? pointerReadout
      : segments[0];

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (selectedTime) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const first = segments[0]!.time;
    const last = segments[segments.length - 1]!.time;
    const time = first + fraction * (last - first);
    const nearest = segments.reduce((best, segment) =>
      Math.abs(segment.time - time) < Math.abs(best.time - time) ? segment : best,
    );
    setHoverTime(time);
    setPointerReadout(nearest);
  };

  const insetStyle = {
    marginLeft: `${Math.max(0, plotInsetLeft)}px`,
    marginRight: `${Math.max(0, plotInsetRight)}px`,
  } satisfies CSSProperties;

  return (
    <section className={`mt-3 ${className}`} aria-label="Mixing height timeline">
      <div className="flex items-baseline justify-between gap-3" style={insetStyle}>
        <h3 className="text-sm font-semibold text-frost">Mixing height</h3>
        <p className="text-right text-xs text-haze-300" aria-live="polite" aria-atomic="true">
          {pointReadout(selectedSegment)}
        </p>
      </div>

      <div
        className="relative mt-2 h-3 overflow-hidden rounded-full bg-navy-700"
        style={insetStyle}
        role="img"
        aria-label="Boundary-layer mixing height over time. Slate means under 250 metres, blue 250 to 699 metres, teal 700 to 1,499 metres, pale cyan 1,500 metres or higher, and hatched means unavailable."
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          setHoverTime(null);
          setPointerReadout(undefined);
        }}
      >
        {segments.map((segment) => (
          <span
            key={`${segment.point.t}-${segment.point.blh ?? 'missing'}`}
            aria-hidden="true"
            className="absolute inset-y-0"
            style={{
              left: `${segment.left}%`,
              width: `${segment.width}%`,
              backgroundColor: colorFor(segment.tone),
              ...(segment.tone === 'missing' ? MISSING_STYLE : {}),
            }}
          />
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-haze-300" style={insetStyle}>
        <span>Slate: &lt;250 m</span>
        <span>Blue: 250–699 m</span>
        <span>Teal: 700–1,499 m</span>
        <span>Pale cyan: ≥1,500 m</span>
        <span>Hatched: unavailable</span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-haze-400" style={insetStyle}>
        Winter smog is trapped under a 'lid' of warm air; air usually clears when the lid lifts, often 1–4 pm.
      </p>
    </section>
  );
}

export default InversionStrip;
