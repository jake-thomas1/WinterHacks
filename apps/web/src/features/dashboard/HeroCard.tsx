/**
 * The answer, in one card: when and where to practise, the chance the air
 * stays safe, and how much to trust it. Handles the "nothing qualifies" and
 * "no data" cases with a useful fallback instead of an empty card.
 */
import { AQI_GUIDANCE_LINKS, type Dashboard, type PracticeWindow } from '@caw/estimator';
import type { ReactNode } from 'react';
import Explainer from '../../components/Explainer';
import { pct, pm, windowLabel } from '../../app/format';
import GradeBadge from './GradeBadge';

export interface HeroCardProps {
  dashboard: Dashboard;
  onSelectGround(id: string): void;
  /** Slot for actions such as squad share or alerts (owned by other features). */
  actions?: (w: PracticeWindow) => ReactNode;
}

export function HeroCard({ dashboard: d, onSelectGround, actions }: HeroCardProps) {
  const best = d.windows[0];
  const others = d.windows.slice(1);
  const fallback = d.bestAvailable;

  return (
    <section aria-labelledby="hero-title" className="rounded-3xl bg-navy-800 p-5 shadow-lg ring-1 ring-white/10 sm:p-6">
      {best ? (
        <>
          <p className="text-sm font-medium text-haze-300">Best time and ground to practise</p>
          <h2 id="hero-title" className="mt-1 text-2xl font-semibold leading-tight sm:text-3xl">
            {windowLabel(best.start, best.end, d.asOf)}
            <span className="block text-frost/90">
              <button
                type="button"
                onClick={() => onSelectGround(best.groundId)}
                className="underline decoration-haze-500 underline-offset-4 hover:decoration-frost"
              >
                {best.groundName}
              </button>
            </span>
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex items-baseline gap-2">
              <span className="text-4xl font-bold tabular-nums">{pct(best.pSafe)}</span>
              <span className="text-sm text-haze-300">chance the air stays safe the whole time</span>
              <Explainer topic="chance-safe" />
            </p>
            <GradeBadge grade={best.grade} reason={best.gradeReason} size="lg" />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-haze-300">
            Expect about {pm(best.medianPm25)} µg/m³ PM2.5 (could reach {pm(best.hi80Pm25)}). Safe limit: under {d.threshold}{' '}
            µg/m³.
          </p>
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions(best)}</div>}
          {others.length > 0 && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-haze-400">Other good windows</p>
              <ul className="mt-2 space-y-1.5">
                {others.map((w) => (
                  <li key={`${w.groundId}-${w.start}`}>
                    <button
                      type="button"
                      onClick={() => onSelectGround(w.groundId)}
                      className="flex w-full min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-navy-700"
                    >
                      <span>
                        <span className="font-medium">{w.groundName}</span>{' '}
                        <span className="text-haze-300">{windowLabel(w.start, w.end, d.asOf)}</span>
                      </span>
                      <span className="text-sm tabular-nums text-haze-300">
                        {pct(w.pSafe)} safe · {w.grade}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : fallback ? (
        <>
          <p className="text-sm font-medium text-haze-300">Next 48 hours</p>
          <h2 id="hero-title" className="mt-1 text-2xl font-semibold leading-tight sm:text-3xl">
            No clearly safe window
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-haze-300">
            The least-bad option is{' '}
            <button
              type="button"
              onClick={() => onSelectGround(fallback.groundId)}
              className="inline p-0 align-baseline font-semibold text-frost underline decoration-haze-500 underline-offset-4"
            >
              {fallback.groundName}
            </button>
            , {windowLabel(fallback.start, fallback.end, d.asOf)}, with a {pct(fallback.pSafe)} chance the air stays under{' '}
            {d.threshold} µg/m³. Consider lighter drills, a shorter session or practising indoors.{' '}
            <a className="underline" href={AQI_GUIDANCE_LINKS[d.aqiStandard]} target="_blank" rel="noreferrer">
              Official air-quality guidance
            </a>
            .
          </p>
          <div className="mt-3">
            <GradeBadge grade={fallback.grade} reason={fallback.gradeReason} />
          </div>
        </>
      ) : (
        <>
          <h2 id="hero-title" className="text-2xl font-semibold">No forecast available</h2>
          <p className="mt-2 text-sm text-haze-300">
            We couldn't get station readings or the forecast model for these grounds, so we won't guess. Try again later.
          </p>
        </>
      )}
    </section>
  );
}

export default HeroCard;
