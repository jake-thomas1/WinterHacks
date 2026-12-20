import FieldSky from './FieldSky';
import { MapPin, ChevronRight, Clock3 } from 'lucide-react';
/**
 * The answer, in one card: when and where to practise, the chance the air
 * stays safe, and how much to trust it. Handles the "nothing qualifies" and
 * "no data" cases with a useful fallback instead of an empty card.
 */
import { AQI_GUIDANCE_LINKS, type Dashboard, type PracticeWindow } from '@caw/estimator';
import type { ReactNode } from 'react';
import { TZ, dayLabel, pct, pm, windowLabel } from '../../app/format';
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
  const ground = d.grounds.find((g) => g.ground.id === (best ?? fallback)?.groundId) ?? d.grounds[0];
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: TZ,
  }).format(new Date(d.asOf));
  const [hours, minutes] = time.split(':');
  const hour = Number(hours);

  const point = ground?.timeline[0];
  const mist = point?.blh == null ? 0 : Math.max(0, 1 - point.blh / 1200);
  const daylight = point?.daylight ?? (hour >= 7 && hour < 18 ? 1 : 0);
  const pmNow = ground?.now.median;
  const haze = Number.isFinite(pmNow) ? Math.min(1, pmNow! / 240) : 0.45;

  return (
    <section aria-labelledby="hero-title" className="practice">
      <div className="sky" aria-hidden="true">
        <FieldSky hour={hour + Number(minutes) / 60} daylight={daylight} haze={haze} mist={mist} />
      </div>
      {best ? (
        <div className="recommendation">
          <div className="landscape">
            <p className="eyebrow">
              <Clock3 size={16} /> Best practice window · {dayLabel(best.start, d.asOf)}
            </p>
            <h2 id="hero-title">{windowLabel(best.start, best.end, d.asOf).slice(dayLabel(best.start, d.asOf).length + 1)}</h2>
            <button className="venue" onClick={() => onSelectGround(best.groundId)}>
              <MapPin size={21} /> {best.groundName} <ChevronRight size={18} />
            </button>
            {actions && <div className="actions">{actions(best)}</div>}
          </div>
          <div className="metrics">
            <div>
              <small>Chance below limit</small>
              <strong>{pct(best.pSafe)}</strong>
              <p>Full session · &lt; {d.threshold} µg/m³</p>
            </div>
            <div>
              <small>Expected PM2.5</small>
              <strong>
                {pm(best.medianPm25)} <em>µg/m³</em>
              </strong>
              <p>Could reach {pm(best.hi80Pm25)} µg/m³</p>
            </div>
            <div>
              <small>Confidence</small>
              <strong>{best.grade}</strong>
              <p title={best.gradeReason}>Evidence grade</p>
              <span className="sr-only">{best.gradeReason}</span>
            </div>
          </div>
          {others.length > 0 && (
            <div className="alternates">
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
        </div>
      ) : fallback ? (
        <div className="fallback">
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
            , {windowLabel(fallback.start, fallback.end, d.asOf)}, with a {pct(fallback.pSafe)} chance the air stays under {d.threshold}{' '}
            µg/m³. Consider lighter drills, a shorter session or practising indoors.{' '}
            <a className="underline" href={AQI_GUIDANCE_LINKS[d.aqiStandard]} target="_blank" rel="noreferrer">
              Official air-quality guidance
            </a>
            .
          </p>
          <div className="mt-3">
            <GradeBadge grade={fallback.grade} reason={fallback.gradeReason} />
            <p className="text-sm">{fallback.gradeReason}</p>
          </div>
        </div>
      ) : (
        <div className="fallback">
          <h2 id="hero-title" className="text-2xl font-semibold">
            No forecast available
          </h2>
          <p className="mt-2 text-sm text-haze-300">
            We couldn't get station readings or the forecast model for these grounds, so we won't guess. Try again later.
          </p>
        </div>
      )}
    </section>
  );
}

export default HeroCard;
