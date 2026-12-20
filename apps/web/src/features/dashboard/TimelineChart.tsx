/**
 * 48-hour forecast for one ground: median PM2.5, the 80% band, the safe
 * limit, night shading and the recommended windows. Krishna's InversionStrip
 * sits underneath and aligns with the plot area via PLOT_INSET_*.
 */
import type { PracticeWindow, TimelinePoint } from '@caw/estimator';
import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { clock, dayLabel, pct, pm } from '../../app/format';
import InversionStrip from '../inversion/InversionStrip';

/** Y-axis width + left margin, and right margin, in px: the plot area's insets. */
export const PLOT_INSET_LEFT = 40;
export const PLOT_INSET_RIGHT = 12;
// Log scale: uncertainty here is multiplicative ("half or double"), so a log axis
// shows a 40–400 band at honest proportions instead of as a wall.
const Y_MIN = 10;
const Y_MAX = 800;
const Y_TICKS = [10, 25, 50, 100, 200, 400, 800];

interface Row {
  t: number;
  median: number | null;
  band: [number, number] | null;
  pSafe: number;
  grade: string;
}

export interface TimelineChartProps {
  groundName: string;
  timeline: TimelinePoint[];
  windows: PracticeWindow[];
  threshold: number;
  asOf: string;
}

function TooltipBody({ active, payload, asOf }: TooltipContentProps<number, string> & { asOf: string }) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-xl border border-white/15 bg-navy-950/95 px-3 py-2 text-xs text-frost shadow-lg">
      <p className="font-semibold">
        {dayLabel(new Date(row.t), asOf)} {clock(new Date(row.t))}
      </p>
      {row.median === null ? (
        <p className="text-haze-300">No data</p>
      ) : (
        <>
          <p>~{pm(row.median)} µg/m³ PM2.5</p>
          <p className="text-haze-300">
            likely {pm(row.band![0])}–{pm(row.band![1])}
          </p>
          <p className="text-haze-300">
            {pct(row.pSafe)} chance safe · confidence {row.grade}
          </p>
        </>
      )}
    </div>
  );
}

export function TimelineChart({ groundName, timeline, windows, threshold, asOf }: TimelineChartProps) {
  const [cursor, setCursor] = useState<number>();
  const rows: Row[] = useMemo(
    () =>
      timeline.map((p) => {
        const ok = Number.isFinite(p.median);
        return {
          t: Date.parse(p.t),
          median: ok ? p.median : null,
          band: ok ? [Math.max(p.lo80, Y_MIN), Math.min(p.hi80, Y_MAX)] : null,
          pSafe: p.pSafe,
          grade: p.grade,
        };
      }),
    [timeline],
  );

  const nights = useMemo(() => {
    const out: { x1: number; x2: number }[] = [];
    let start: number | undefined;
    timeline.forEach((p, i) => {
      const t = Date.parse(p.t);
      if (p.daylight < 0.5 && start === undefined) start = t;
      if ((p.daylight >= 0.5 || i === timeline.length - 1) && start !== undefined) {
        out.push({ x1: start, x2: t });
        start = undefined;
      }
    });
    return out;
  }, [timeline]);

  const ticks = useMemo(() => {
    if (!rows.length) return [];
    const first = rows[0]!.t;
    const last = rows[rows.length - 1]!.t;
    const step = 12 * 3_600_000;
    // Ticks at IST midnight and noon (IST = UTC+5:30).
    const offset = 5.5 * 3_600_000;
    const out: number[] = [];
    for (let t = Math.ceil((first + offset) / step) * step - offset; t <= last; t += step) out.push(t);
    return out;
  }, [rows]);

  const hiMax = Math.max(threshold * 2, ...rows.map((r) => r.band?.[1] ?? 0));
  const yMax = Y_TICKS.find((t) => t >= hiMax) ?? Y_MAX;
  const yTicks = Y_TICKS.filter((t) => t <= yMax);
  const summary = useMemo(() => {
    const valid = rows.filter((r) => r.median !== null);
    if (!valid.length) return `No forecast data for ${groundName}.`;
    const lo = valid.reduce((a, r) => (r.median! < a.median! ? r : a));
    return `PM2.5 forecast for ${groundName} over 48 hours. Lowest around ${clock(new Date(lo.t))} ${dayLabel(new Date(lo.t), asOf)} at about ${pm(lo.median!)} µg/m³. ${windows.length} recommended window${windows.length === 1 ? '' : 's'} shaded green. Safe limit ${threshold} µg/m³.`;
  }, [rows, groundName, windows.length, threshold, asOf]);

  if (!rows.length) return <p className="text-sm text-haze-300">No forecast for this ground.</p>;

  return (
    <>
      <figure className="timeline">
        <div role="img" aria-label={summary} className="h-56 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={rows}
              onMouseMove={({ activeLabel }) => setCursor(typeof activeLabel === 'number' ? activeLabel : undefined)}
              onMouseLeave={() => setCursor(undefined)}
              margin={{ top: 8, right: PLOT_INSET_RIGHT, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--track)" strokeDasharray="3 5" />
              {windows.map((w) => (
                <ReferenceArea
                  key={w.start}
                  x1={Date.parse(w.start)}
                  x2={Date.parse(w.end)}
                  fill="#00b050"
                  fillOpacity={0.35}
                  stroke="var(--window)"
                  strokeWidth={2}
                  ifOverflow="hidden"
                />
              ))}
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                ticks={ticks}
                interval={0}
                tickFormatter={(t: number) => {
                  const d = new Date(t);
                  return clock(d).startsWith('12:00 am') ? dayLabel(d, asOf).split(' ')[0]!.replace(',', '') : 'noon';
                }}
                tick={{ fill: 'var(--color-haze-400)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={PLOT_INSET_LEFT}
                scale="log"
                domain={[Y_MIN, yMax]}
                ticks={yTicks}
                allowDataOverflow
                tick={{ fill: 'var(--color-haze-400)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                label={{
                  value: 'µg/m³',
                  angle: -90,
                  position: 'insideLeft',
                  fill: 'var(--color-haze-400)',
                  fontSize: 11,
                  dy: 20,
                }}
              />
              <Area
                dataKey="band"
                type="monotone"
                fill="#8d9fff"
                fillOpacity={0.29}
                stroke="none"
                isAnimationActive={false}
                connectNulls={false}
              />
              {nights.map((n) => (
                <ReferenceArea
                  key={n.x1}
                  x1={n.x1}
                  x2={n.x2}
                  fill="var(--night-fill)"
                  fillOpacity={0.45}
                  strokeOpacity={0}
                  ifOverflow="hidden"
                />
              ))}
              <ReferenceLine
                y={threshold}
                stroke="var(--limit)"
                strokeDasharray="5 4"
                label={{ value: `limit ${threshold}`, position: 'insideTopRight', fill: 'var(--limit)', fontSize: 11 }}
              />
              <Line
                dataKey="median"
                type="monotone"
                stroke="var(--line)"
                strokeWidth={3}
                activeDot={{ r: 5, fill: 'var(--line)', stroke: '#152049' }}
                dot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
              <Tooltip content={(props) => <TooltipBody {...(props as TooltipContentProps<number, string>)} asOf={asOf} />} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-haze-300">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-[var(--line)]" /> best estimate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-5 rounded-sm bg-[#8d9fff]/30" /> 80% range
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-5 rounded-sm border border-[#00b050] bg-[#00b050]/25" />{' '}
            recommended window
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-5 rounded-sm bg-[var(--night-fill)]" /> night
          </span>
        </figcaption>
      </figure>
      <InversionStrip
        selectedTime={cursor ? new Date(cursor).toISOString() : undefined}
        timeline={timeline}
        enabled
        plotInsetLeft={PLOT_INSET_LEFT}
        plotInsetRight={PLOT_INSET_RIGHT}
      />
    </>
  );
}

export default TimelineChart;
