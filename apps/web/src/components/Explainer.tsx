import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type ExplainerTopic =
  | 'grade-A'
  | 'grade-B'
  | 'grade-C'
  | 'grade-D'
  | 'band-80'
  | 'chance-safe'
  | 'last-reported';

type ExplainerContentProps =
  | { topic: ExplainerTopic; text?: string }
  | { text: string; topic?: never };

export type ExplainerProps = ExplainerContentProps & {
  label?: string;
  className?: string;
};

const GLOSSARY: Record<ExplainerTopic, string> = {
  'grade-A':
    "A means one nearby station, within 2 km and reported within 3 hours, provides at least half of this estimate's evidence.",
  'grade-B':
    'B means stations provide at least 40% of the evidence, with the leading station within 6 km and reported within 5 hours.',
  'grade-C':
    'C means the forecast model provides most of the estimate, with at least some recent station evidence to check it.',
  'grade-D':
    'D means recent station evidence is too limited to check the forecast model; sometimes no data is available at all.',
  'band-80':
    'The shaded band is the range where the estimate expects the true PM2.5 level to fall about 8 times out of 10.',
  'chance-safe':
    'This is the estimated chance that PM2.5 stays below the safe limit (60 µg/m³ by default) during this period.',
  'last-reported': "How long ago this station's latest reading was measured.",
};

const DEFAULT_LABELS: Record<ExplainerTopic, string> = {
  'grade-A': 'What does grade A mean?',
  'grade-B': 'What does grade B mean?',
  'grade-C': 'What does grade C mean?',
  'grade-D': 'What does grade D mean?',
  'band-80': 'What does the 80% band mean?',
  'chance-safe': 'What does chance safe mean?',
  'last-reported': 'What does last reported mean?',
};

interface PopoverPosition {
  left: number;
  top: number;
  placement: 'above' | 'below';
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function Explainer(props: ExplainerProps) {
  const { className = '' } = props;
  const topic = props.topic;
  const text = props.text ?? (topic ? GLOSSARY[topic] : '');
  const label = props.label ?? (topic ? DEFAULT_LABELS[topic] : 'More information');
  const popoverId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current || typeof window === 'undefined') return;

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxWidth = Math.min(288, window.innerWidth - 24);
      const left = clamp(rect.right - maxWidth, 12, window.innerWidth - maxWidth - 12);
      const belowTop = rect.bottom + 8;
      const placement = belowTop + 100 > window.innerHeight && rect.top > 120 ? 'above' : 'below';
      setPosition({
        left,
        top: placement === 'below' ? belowTop : Math.max(12, rect.top - 8),
        placement,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!buttonRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);

  const popover = open && position && typeof document !== 'undefined'
    ? createPortal(
        <div
          id={popoverId}
          ref={popoverRef}
          role="tooltip"
          className="z-[1000] max-w-[calc(100vw-1.5rem)] rounded-xl border border-white/15 bg-navy-800 px-3 py-2 text-sm leading-relaxed text-frost shadow-xl"
          style={{
            position: 'fixed',
            left: position.left,
            top: position.top,
            width: 'min(18rem, calc(100vw - 1.5rem))',
            transform: position.placement === 'above' ? 'translateY(-100%)' : undefined,
          }}
        >
          {text}
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-describedby={open ? popoverId : undefined}
        onClick={() => setOpen((previous) => !previous)}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-haze-400/60 text-xs font-bold text-haze-300 transition hover:border-frost hover:text-frost focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frost ${className}`}
      >
        <span aria-hidden="true">i</span>
      </button>
      {popover}
    </>
  );
}

export default Explainer;
