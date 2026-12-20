import { useEffect, useRef, type ReactNode } from 'react';

export interface VideoModeProps {
  /** Supplied by the shell using isVideoMode() from videoModeQuery.ts. */
  enabled: boolean;
  /** Advances one state and reports whether a state changed. */
  onStep: () => boolean;
  children: ReactNode;
  className?: string;
}

function isTextEntryTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

export function VideoMode({ enabled, onStep, children, className = '' }: VideoModeProps) {
  const onStepRef = useRef(onStep);

  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'ArrowRight' ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isTextEntryTarget(event.target)
      ) {
        return;
      }
      if (onStepRef.current()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled]);

  return (
    <div
      data-video-mode={enabled ? 'true' : undefined}
      className={`${enabled ? 'text-lg [&_button:not(.inline)]:min-h-12 [&_button]:text-base [&_h1]:text-4xl [&_h2]:text-3xl [&_label]:text-base [&_p]:text-base [&_span]:text-base' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export default VideoMode;
