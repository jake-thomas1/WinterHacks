import { age, freshness } from '../../app/format';

export interface FreshnessChipProps {
  ageHours: number | null | undefined;
  prefix?: string;
  compact?: boolean;
  simulatedStale?: boolean;
  className?: string;
}

export function FreshnessChip({ ageHours, prefix, compact, simulatedStale, className = '' }: FreshnessChipProps) {
  const state = ageHours == null ? 'missing' : freshness(ageHours);
  return (
    <span className={`report-time ${className}`} data-age={state}>
      {prefix && <span>{prefix} </span>}
      {ageHours == null ? (
        'No recent report'
      ) : (
        <>
          <span className={compact ? 'report-label' : undefined}>last reported </span>
          {age(ageHours)}
        </>
      )}
      {simulatedStale && <em> · simulated</em>}
    </span>
  );
}

export default FreshnessChip;
