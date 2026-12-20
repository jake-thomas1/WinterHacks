import { age, freshness } from '../../app/format';

export interface FreshnessChipProps {
  ageHours: number | null | undefined;
  prefix?: string;
  simulatedStale?: boolean;
  className?: string;
}

export function FreshnessChip({ ageHours, prefix, simulatedStale, className = '' }: FreshnessChipProps) {
  const state = ageHours == null ? 'missing' : freshness(ageHours);
  return (
    <span className={`report-time ${className}`} data-age={state}>
      {prefix && <span>{prefix} </span>}
      {ageHours == null ? 'No recent report' : `last reported ${age(ageHours)}`}
      {simulatedStale && <em> · simulated</em>}
    </span>
  );
}

export default FreshnessChip;
