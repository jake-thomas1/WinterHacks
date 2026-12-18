/**
 * "Last reported X ago" chip. Required next to every reading: a number
 * without its age is never shown. Tone is backed by text and an icon, so
 * colour is never the only signal. "Fresh" is ≤ 2.5 h because CPCB data
 * normally arrives ~2 h after the hour it describes.
 */
import Explainer from '../../components/Explainer';
import { age } from '../../app/format';

export interface FreshnessChipProps {
  ageHours: number | null | undefined;
  /** Shown before the age, e.g. a station name. */
  prefix?: string;
  simulatedStale?: boolean;
  explain?: boolean;
  className?: string;
}

function freshnessTone(ageHours: number | null | undefined) {
  if (ageHours === null || ageHours === undefined) return { tone: 'none', icon: '○', cls: 'border-haze-500/50 text-haze-400' };
  if (ageHours <= 2.5) return { tone: 'fresh', icon: '●', cls: 'border-emerald-300/50 text-emerald-200' };
  if (ageHours <= 6) return { tone: 'ageing', icon: '◐', cls: 'border-amber-300/60 text-amber-200' };
  return { tone: 'stale', icon: '○', cls: 'border-orange-300/60 text-orange-200' };
}

export function FreshnessChip({ ageHours, prefix, simulatedStale, explain = false, className = '' }: FreshnessChipProps) {
  const t = freshnessTone(ageHours);
  const text = ageHours === null || ageHours === undefined ? 'no recent report' : `last reported ${age(ageHours)}`;
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${t.cls}`}>
        <span aria-hidden="true">{t.icon}</span>
        {prefix && <span className="text-frost">{prefix}:</span>}
        <span>{text}</span>
        {simulatedStale && <span className="rounded bg-orange-300/20 px-1 text-orange-100">simulated</span>}
      </span>
      {explain && <Explainer topic="last-reported" />}
    </span>
  );
}

export default FreshnessChip;
