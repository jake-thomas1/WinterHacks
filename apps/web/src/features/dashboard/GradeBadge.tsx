import type { Grade } from '@caw/estimator';

export function GradeBadge({ grade, reason, size = 'md' }: { grade: Grade; reason: string; size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={size === 'lg' ? 'text-sm font-semibold' : 'text-xs font-semibold'}>Confidence {grade}</span>
      <span className="sr-only">{reason}</span>
    </span>
  );
}

export default GradeBadge;
