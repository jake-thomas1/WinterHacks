/** "Send to squad" (WhatsApp) and "Add to calendar" (.ics) for a practice window. */
import type { PracticeWindow } from '@caw/estimator';
import { useState } from 'react';
import { icsEvent, icsFileName, shareText, whatsAppUrl, type ShareContext } from './share';

export function ShareButtons({ window: w, ctx }: { window: PracticeWindow; ctx: ShareContext }) {
  const [copied, setCopied] = useState(false);
  const text = shareText(w, ctx);

  const downloadIcs = () => {
    const blob = new Blob([icsEvent(w, ctx)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = icsFileName(w);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <a
        href={whatsAppUrl(text)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-navy-950"
      >
        <span aria-hidden="true">💬</span> Send to squad on WhatsApp
      </a>
      <button
        type="button"
        onClick={downloadIcs}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy-700 px-4 text-sm font-medium hover:bg-navy-700/70"
      >
        <span aria-hidden="true">📅</span> Add to calendar
      </button>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-haze-300 underline hover:text-frost"
      >
        {copied ? 'Copied' : 'Copy message'}
      </button>
      <span role="status" className="sr-only">
        {copied ? 'Message copied' : ''}
      </span>
    </>
  );
}

export default ShareButtons;
