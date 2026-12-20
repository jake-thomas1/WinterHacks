/**
 * Demo replay clock. Makes it obvious the app is replaying recorded data,
 * and lets anyone scrub through the real smog episode.
 */
import type { DemoData } from '../data/demoSource';
import { dateTime } from './format';

const HALF_HOUR = 30 * 60_000;

export function ReplayBar({
  demo,
  asOf,
  onChange,
  onReset,
  compact = false,
}: {
  demo: DemoData;
  asOf: Date;
  onChange(d: Date): void;
  onReset(): void;
  compact?: boolean;
}) {
  const min = demo.minAsOf.getTime();
  const max = demo.maxAsOf.getTime();
  const steps = Math.round((max - min) / HALF_HOUR);
  const value = Math.round((asOf.getTime() - min) / HALF_HOUR);
  const atDefault = asOf.getTime() === Date.parse(demo.meta.defaultAsOf);

  return (
    <section aria-label="Demo replay clock" className="rounded-2xl border border-haze-400/25 bg-navy-900/80 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className="font-semibold">Replaying recorded data:</span>{' '}
          <span className="tabular-nums">{dateTime(asOf)}</span>
          <span className="text-haze-400"> IST</span>
        </p>
        {!compact && !atDefault && (
          <button type="button" onClick={onReset} className="min-h-11 rounded-lg px-3 text-sm text-sky-200 underline">
            Back to demo start
          </button>
        )}
      </div>
      {!compact && (
        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(new Date(asOf.getTime() - 3 * 3_600_000))}
            className="min-h-11 min-w-11 rounded-lg bg-navy-800 px-2 text-sm"
            aria-label="−3h: back 3 hours"
          >
            −3h
          </button>
          <label htmlFor="replay" className="sr-only">
            Replay time
          </label>
          <input
            id="replay"
            type="range"
            min={0}
            max={steps}
            step={1}
            value={value}
            onChange={(e) => onChange(new Date(min + Number(e.target.value) * HALF_HOUR))}
            aria-valuetext={dateTime(asOf)}
            className="min-h-11 flex-1 accent-sky-300"
          />
          <button
            type="button"
            onClick={() => onChange(new Date(asOf.getTime() + 3 * 3_600_000))}
            className="min-h-11 min-w-11 rounded-lg bg-navy-800 px-2 text-sm"
            aria-label="+3h: forward 3 hours"
          >
            +3h
          </button>
        </div>
      )}
    </section>
  );
}

export default ReplayBar;
