import { useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { TimelinePoint } from '@caw/estimator';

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
  backgroundImage: 'repeating-linear-gradient(135deg, rgba(148,163,184,.32) 0 3px, rgba(15,23,42,.55) 3px 7px)',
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

const mixingKey = [
  ['very-low', '<250 m'],
  ['low', '250–699 m'],
  ['higher', '700–1,499 m'],
  ['strong', '≥1,500 m'],
  ['missing', 'Unavailable'],
] as const;

function segmentStyle(tone: string) {
  return tone === 'missing' ? MISSING_STYLE : { backgroundColor: colorFor(tone) };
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

  const deltas = points
    .slice(1)
    .map((point, index) => point.time - points[index]!.time)
    .filter((delta) => delta > 0);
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

  if (!enabled) return null;
  if (!segments.length) {
    return (
      <section className={`mixing ${className}`} aria-label="Mixing height">
        <h3 className="text-sm font-semibold text-frost">Mixing height</h3>
        <p className="mt-1 text-sm text-haze-400">No mixing-height timeline is available.</p>
      </section>
    );
  }

  const cursor = selectedTime ? Date.parse(selectedTime) : hoverTime;
  const selectedSegment =
    cursor === null
      ? segments[0]
      : segments.reduce((closest, segment) => (Math.abs(cursor - segment.time) < Math.abs(cursor - closest.time) ? segment : closest));

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (selectedTime) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    const first = segments[0]!.time;
    const last = segments[segments.length - 1]!.time;
    const time = first + fraction * (last - first);
    setHoverTime(time);
  };

  const insets = {
    '--plot-left': `${Math.max(0, plotInsetLeft)}px`,
    '--plot-right': `${Math.max(0, plotInsetRight)}px`,
  } as CSSProperties;

  return (
    <section className={`mixing ${className}`} aria-label="Mixing height timeline" style={insets}>
      <div className="mixing-heading">
        <h3 className="text-sm font-semibold text-frost">Mixing height</h3>
        <p className="text-xs text-haze-300" aria-live="polite" aria-atomic="true">
          {pointReadout(selectedSegment)}
        </p>
      </div>

      <div
        className="relative mt-2 h-3 overflow-hidden rounded-full bg-navy-700"
        style={{ marginInline: 'var(--plot-left) var(--plot-right)' }}
        role="img"
        aria-label="Boundary-layer mixing height over time. Slate means under 250 metres, blue 250 to 699 metres, teal 700 to 1,499 metres, pale cyan 1,500 metres or higher, and hatched means unavailable."
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHoverTime(null)}
      >
        {segments.map((segment) => (
          <span
            key={`${segment.point.t}-${segment.point.blh ?? 'missing'}`}
            aria-hidden="true"
            className="absolute inset-y-0"
            style={{
              left: `${segment.left}%`,
              width: `${segment.width}%`,
              ...segmentStyle(segment.tone),
            }}
          />
        ))}
      </div>

      <div className="mixing-key">
        {mixingKey.map(([tone, label]) => (
          <span key={tone}>
            <i aria-hidden="true" style={segmentStyle(tone)} />
            {label}
          </span>
        ))}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-haze-400">
        A layer of warm air can trap winter smog. Air usually clears as this layer rises, often between 1 and 4 pm.
      </p>
    </section>
  );
}

export default InversionStrip;
