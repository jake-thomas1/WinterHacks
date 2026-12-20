/**
 * Ground details: everything behind one ground's estimate. The full evidence
 * breakdown (how much each source counts and why), a map of the monitors, the
 * 48-hour forecast, and a table of every nearby monitor with its freshness and
 * the stale simulator.
 */
import { DEFAULT_PARAMS, bearingDeg, pm25ToAqi, type AqiStandard, type Dashboard } from '@caw/estimator';
import { lazy, Suspense } from 'react';
import type { CSSProperties } from 'react';
import { km, pct, pm, windowLabel } from '../../app/format';
import { href } from '../../app/router';
import AqiPill from '../dashboard/AqiPill';
import FreshnessChip from '../dashboard/FreshnessChip';
import GradeBadge from '../dashboard/GradeBadge';
import StationMap from './StationMap';

const TimelineChart = lazy(() => import('../dashboard/TimelineChart'));
const { gradeA, gradeB, gradeC } = DEFAULT_PARAMS;

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

export interface GroundScreenProps {
  dashboard: Dashboard;
  groundId: string;
  aqiStandard: AqiStandard;
  onMakeStale(stationId: string): void;
  onClearStale(stationId: string): void;
}

export function GroundScreen({ dashboard: d, groundId, aqiStandard, onMakeStale, onClearStale }: GroundScreenProps) {
  const view = d.grounds.find((g) => g.ground.id === groundId);
  if (!view) {
    return (
      <div className="rounded-3xl bg-navy-800 p-5">
        <p className="font-semibold">We don't know that ground.</p>
        <a className="mt-2 inline-block text-sky-200 underline" href={href({ name: 'dashboard' })}>
          Back to today's plan
        </a>
      </div>
    );
  }
  const { ground: g, now, aqi } = view;
  const weight = new Map(now.evidence.filter((e) => e.stationId).map((e) => [e.stationId!, e]));
  const nearby = d.stations
    .filter((s) => (s.distances[g.id] ?? Infinity) <= 15)
    .sort((a, b) => a.distances[g.id]! - b.distances[g.id]!)
    .slice(0, 12);
  const best = d.windows.find((w) => w.groundId === g.id);
  const hasData = Number.isFinite(now.median);

  return (
    <div className="ground-layout">
      <a href={href({ name: 'dashboard' })} className="inline-flex min-h-11 items-center text-sm text-sky-200 underline">
        ← Back to today's plan
      </a>

      <section aria-labelledby="gd-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 id="gd-title" className="text-2xl font-semibold">
            {g.name}
          </h2>
          <GradeBadge grade={now.grade} reason={now.gradeReason} size="lg" />
        </div>
        <p className="mt-1 text-sm text-haze-300">{now.gradeReason.replace(/^[A-D]: (.)/, (_, first: string) => first.toUpperCase())}</p>
        {hasData ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-haze-400">Air right now (estimate)</p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                <span className="text-4xl font-bold tabular-nums">{pm(now.median)}</span>
                <span className="text-sm text-haze-300">µg/m³ PM2.5</span>
                <AqiPill aqi={aqi} standard={aqiStandard} />
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm text-haze-300">
                80% range · {pm(now.lo80)}–{pm(now.hi80)} µg/m³
              </p>
              <p className="mt-1 text-sm text-haze-300">
                {pct(now.pSafe)} chance it's under {d.threshold} µg/m³ right now.
              </p>
            </div>
            <div className="rounded-2xl bg-navy-900/60 p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-haze-400">Best window here</p>
              {best ? (
                <p className="mt-1">
                  <span className="font-semibold">{windowLabel(best.start, best.end, d.asOf)}</span>
                  <br />
                  <span className="text-haze-300">{best.why}</span>
                </p>
              ) : (
                <p className="mt-1 text-haze-300">No clearly safe window here in the next 48 hours.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-haze-300">No data for this ground right now. We won't guess.</p>
        )}
      </section>

      <section aria-labelledby="ev-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 id="ev-title" className="text-lg font-semibold">
          What this estimate is based on
        </h2>
        <p className="mt-1 text-sm text-haze-300">
          Each source counts in proportion to how much we trust it: closer, fresher, upwind reference monitors count most. Old readings are
          shifted forward using the forecast model's trend instead of being thrown away.
        </p>
        <ul className="sources">
          {now.evidence.map((e) => (
            <li key={e.stationId ?? e.kind}>
              <div className="source-title">
                <strong>{e.label}</strong>
                <span>{pm(e.pm25)} µg/m³</span>
              </div>
              <div className="contribution">
                <span>{pct(e.weight)}</span>
                <div>
                  <div style={{ width: pct(e.weight) }} data-kind={e.kind} />
                </div>
              </div>
              <p>{e.reason.startsWith(e.label + ', ') ? e.reason.slice(e.label.length + 2) : e.reason}</p>
            </li>
          ))}
        </ul>
        <details className="mt-5 border-t border-white/10 text-sm leading-relaxed text-haze-300">
          <summary className="cursor-pointer py-3 font-semibold text-frost">How confidence and the range work</summary>
          <p>
            The 80% range is designed to contain the actual PM2.5 reading about 8 times in 10. The confidence grade describes the evidence
            behind the estimate.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
            <dt className="font-semibold">A</dt>
            <dd>
              One monitor provides at least {pct(gradeA.minWeight)} of the estimate, is within {gradeA.maxKm} km and reported within{' '}
              {gradeA.maxAgeHours} hours.
            </dd>
            <dt className="font-semibold">B</dt>
            <dd>
              Monitors provide at least {pct(gradeB.minStationShare)}. The leading monitor is within {gradeB.maxKm} km and reported within{' '}
              {gradeB.maxAgeHours} hours.
            </dd>
            <dt className="font-semibold">C</dt>
            <dd>Monitor contributions reach {pct(gradeC.minStationShare)} or more, but the evidence falls short of A or B.</dd>
            <dt className="font-semibold">D</dt>
            <dd>Monitor contributions are below {pct(gradeC.minStationShare)}, or no recent observations are available.</dd>
          </dl>
        </details>
      </section>

      <section aria-labelledby="map-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 id="map-title" className="mb-3 text-lg font-semibold">
          Monitors around {g.name}
        </h2>
        <StationMap view={view} stations={d.stations} />
      </section>

      <section aria-labelledby="gd-fc-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 id="gd-fc-title" className="mb-3 text-lg font-semibold">
          Next 48 hours at {g.name}
        </h2>
        <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-navy-900" aria-label="Loading chart" />}>
          <TimelineChart
            groundName={g.name}
            timeline={view.timeline}
            windows={d.windows.filter((w) => w.groundId === g.id)}
            threshold={d.threshold}
            asOf={d.asOf}
          />
        </Suspense>
      </section>

      <section aria-labelledby="tbl-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 id="tbl-title" className="text-lg font-semibold">
          Nearby monitors
        </h2>
        <p className="mt-1 text-sm text-haze-300">
          Try "Make quiet" on the monitor with the most weight: it simulates that monitor going offline, and you can watch the confidence
          and the recommendation change.
        </p>
        <ul className="nearby">
          {nearby.map((s) => {
            const a = s.pm25 !== null ? pm25ToAqi(s.pm25, aqiStandard) : null;
            const ev = weight.get(s.id);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-haze-400">
                    {km(s.distances[g.id]!)} {compass(bearingDeg(g.lat, g.lon, s.lat, s.lon))} ·{' '}
                    {s.grade === 'reference' ? 'reference monitor' : 'low-cost sensor'} ·{' '}
                    {ev ? <span className="text-sky-200">{pct(ev.weight)} of the estimate</span> : 'not used'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {s.pm25 !== null && a && (
                      <span className="air-level" style={{ '--severity': a.band.color } as CSSProperties}>
                        <strong>{pm(s.pm25)} µg/m³</strong> · <span className="severity">{a.band.name}</span>
                      </span>
                    )}
                    <FreshnessChip ageHours={s.ageHours} simulatedStale={s.simulatedStale} />
                  </div>
                </div>
                {s.simulatedStale ? (
                  <button
                    type="button"
                    onClick={() => onClearStale(s.id)}
                    className="min-h-11 whitespace-nowrap rounded-xl border border-orange-300/50 px-3 text-sm font-medium text-orange-100"
                  >
                    Restore
                  </button>
                ) : (
                  ev && (
                    <button
                      type="button"
                      onClick={() => onMakeStale(s.id)}
                      className="min-h-11 whitespace-nowrap rounded-xl border border-white/15 px-3 text-sm font-medium text-haze-300 hover:text-frost"
                      aria-label={`Simulate ${s.name} going quiet`}
                    >
                      Make quiet
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
        {nearby.length === 0 && (
          <p className="mt-3 text-sm text-haze-300">No monitors within 15 km. Estimates here rely on the forecast model.</p>
        )}
      </section>
    </div>
  );
}

export default GroundScreen;
