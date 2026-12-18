import type { Grade } from '@caw/estimator';
import Explainer from '../../components/Explainer';

const STYLE: Record<Grade, string> = {
  A: 'bg-sky-200 text-navy-950',
  B: 'bg-sky-300/80 text-navy-950',
  C: 'bg-haze-400 text-navy-950',
  D: 'bg-haze-500/60 text-frost',
};

/** Confidence grade A–D with its plain-English reason in an explainer. */
export function GradeBadge({ grade, reason, size = 'md' }: { grade: Grade; reason: string; size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`inline-flex items-center gap-1 rounded-full font-semibold ${STYLE[grade]} ${size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs'}`}
      >
        Confidence {grade}
      </span>
      <Explainer text={reason} label={`Why confidence ${grade}?`} />
    </span>
  );
}

export default GradeBadge;
