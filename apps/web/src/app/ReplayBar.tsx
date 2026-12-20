import { History, RotateCcw } from 'lucide-react';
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
    <section aria-label="Demo replay clock" className="replay">
      <div className="replay-time">
        <p className="text-sm">
          <History size={17} /> <b>Demo replay</b> <span className="tabular-nums">{dateTime(asOf)}</span>
          <span className="text-haze-400"> IST</span>
        </p>
        {!compact && !atDefault && (
          <button type="button" onClick={onReset} className="min-h-11 rounded-lg px-3 text-sm text-sky-200 underline">
            <RotateCcw size={16} />
            <span className="sr-only">Back to demo start</span>
          </button>
        )}
      </div>
      {!compact && (
        <div className="scrubber">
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
            style={{
              backgroundImage: `linear-gradient(to right, var(--accent) ${(100 * value) / Math.max(1, steps)}%, var(--track) 0)`,
            }}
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
