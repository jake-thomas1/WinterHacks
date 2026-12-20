import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';

export interface OnboardingOverlayProps {
  /** Suppress onboarding, including in video mode. Suppression never marks it complete. */
  disabled?: boolean;
  /** Open for a deliberate preview even if this browser has already completed onboarding. */
  forceOpen?: boolean;
  onClose?: () => void;
}

const STORAGE_KEY = 'caw:onboarding:v1:complete';

const STEPS = [
  {
    title: 'Find a good time and ground',
    description: 'Start with the suggested session. Tap the ground name to jump to its 48-hour forecast.',
  },
  {
    title: 'Read the shaded band',
    description: 'The blue band shows the likely range of PM2.5 levels. A wider band means more uncertainty.',
  },
  {
    title: 'Check distance and freshness',
    description: 'Open Ground details to see when nearby monitors last reported and how much each one contributes.',
  },
] as const;

// Keeps the completed state available for this app session if browser storage is blocked.
let completedInMemory = false;

function hasCompletedOnboarding() {
  if (completedInMemory) return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    // Private browsing and storage policies can throw even when window exists.
    return false;
  }
}

function markOnboardingComplete() {
  completedInMemory = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, 'true');
  } catch {
    // The in-memory flag prevents reopening during this session.
  }
}

export function OnboardingOverlay({ disabled = false, forceOpen = false, onClose }: OnboardingOverlayProps) {
  const [hasNotCompleted, setHasNotCompleted] = useState(() => !hasCompletedOnboarding());
  const [dismissed, setDismissed] = useState(false);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const open = !disabled && (forceOpen ? !previewDismissed : hasNotCompleted && !dismissed);

  useEffect(() => {
    if (!open || disabled) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    initialFocusRef.current?.focus();
    return () => previousFocus?.focus();
  }, [open, disabled]);

  const finish = () => {
    markOnboardingComplete();
    setHasNotCompleted(false);
    setDismissed(true);
    setPreviewDismissed(true);
    onClose?.();
  };

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable?.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (!dialogRef.current?.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open || disabled || typeof document === 'undefined') return null;

  const current = STEPS[step]!;
  const isLastStep = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="caw-onboarding-title"
        aria-describedby="caw-onboarding-description"
        onKeyDown={onDialogKeyDown}
        className="guide w-full max-w-sm rounded-3xl border border-white/15 bg-navy-800 p-6 text-frost shadow-2xl sm:p-7"
      >
        <p className="text-sm font-medium text-haze-300">A quick guide · {step + 1} of {STEPS.length}</p>
        <h2 id="caw-onboarding-title" className="mt-3 text-2xl font-semibold tracking-tight">
          {current.title}
        </h2>
        <p id="caw-onboarding-description" className="mt-3 text-base leading-relaxed text-haze-300">
          {current.description}
        </p>

        <div className="mt-7 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={finish}
            className="min-h-11 rounded-xl px-4 text-sm font-semibold text-haze-300 underline decoration-haze-500 underline-offset-4 hover:text-frost focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frost"
          >
            Skip
          </button>
          <button
            ref={initialFocusRef}
            type="button"
            onClick={() => (isLastStep ? finish() : setStep((currentStep) => currentStep + 1))}
            className="min-h-11 min-w-28 rounded-xl bg-frost px-5 text-sm font-bold text-navy-950 transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frost"
          >
            {isLastStep ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default OnboardingOverlay;
