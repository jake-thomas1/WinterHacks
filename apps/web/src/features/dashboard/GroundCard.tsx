import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
/**
 * One practice ground: the air now (with unit, AQI colour and the 80% band),
 * how much to trust it, the evidence behind it, and the stale simulator.
 */
import type { AqiStandard, GroundView, StationStatus } from '@caw/estimator';
import { km, pct, pm } from '../../app/format';
import AqiPill from './AqiPill';
import FreshnessChip from './FreshnessChip';
import GradeBadge from './GradeBadge';

export interface GroundCardProps {
  view: GroundView;
  stations: StationStatus[];
  aqiStandard: AqiStandard;
  selected: boolean;
  onSelect(): void;
  onMakeStale(stationId: string): void;
  onClearStale(stationId: string): void;
  /** Optional link to the full ground detail screen (when it exists). */
  detailHref?: string;
}

export function GroundCard({ view, stations, aqiStandard, selected, onSelect, onMakeStale, onClearStale, detailHref }: GroundCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { ground, now, aqi } = view;
  const stationEvidence = now.evidence.filter((e) => e.kind === 'station');
  const lead = stationEvidence[0];
  // A simulated-stale station near this ground (it has dropped out of the evidence, so look it up directly).
  const staleHere = stations
    .filter((s) => s.simulatedStale && (s.distances[ground.id] ?? Infinity) <= 12)
    .sort((a, b) => a.distances[ground.id]! - b.distances[ground.id]!)[0];
  const hasData = Number.isFinite(now.median);

  return (
    <article
      data-expanded={expanded}
      aria-labelledby={`ground-${ground.id}`}
      className={`rounded-3xl bg-navy-800 p-5 ring-1 transition ${selected ? 'ring-2 ring-sky-300/70' : 'ring-white/10'}`}
    >
      <button className="compare-ground" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span>
          <strong>{ground.name}</strong>
          <AqiPill aqi={aqi} standard={aqiStandard} />
        </span>
        {hasData && (
          <span className="ground-number">
            {pm(now.median)} <small>µg/m³</small>
          </span>
        )}
        <ChevronDown size={16} />
      </button>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`ground-${ground.id}`} className="text-lg font-semibold">
          {ground.name}
        </h3>
        <GradeBadge grade={now.grade} reason={now.gradeReason} />
      </div>

      {hasData ? (
        <div className="mt-3">
          <p className="text-xs text-haze-400">Air right now (estimate)</p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-bold tabular-nums">{pm(now.median)}</span>
            <span className="text-sm text-haze-300">µg/m³ PM2.5</span>
            <AqiPill aqi={aqi} standard={aqiStandard} />
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm text-haze-300">
            80% range · {pm(now.lo80)}–{pm(now.hi80)} µg/m³
          </p>
          <p className="mt-1 text-sm text-haze-300">{pct(now.pSafe)} chance it's under the safe limit right now.</p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-haze-300">No data for this ground right now. We won't guess.</p>
      )}

      {view.nearestStation && (
        <div className="mt-3 text-sm">
          <p className="text-haze-300">
            Nearest monitor: <span className="text-frost">{view.nearestStation.name}</span>, {km(view.nearestStation.distanceKm)} away
          </p>
          <FreshnessChip
            className="mt-1"
            ageHours={view.nearestStation.ageHours}
            simulatedStale={stations.find((s) => s.id === view.nearestStation!.id)?.simulatedStale}
          />
        </div>
      )}

      {now.evidence.length > 0 && (
        <details className="group mt-4 rounded-2xl bg-navy-900/60 px-4 py-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium">
            What this estimate is based on
            <span aria-hidden="true" className="text-haze-400 transition group-open:rotate-180">
              ▾
            </span>
          </summary>
          <p className="text-sm text-haze-300">{now.gradeReason} The range covers about 8 in 10 expected readings.</p>
          <ul className="mt-2 space-y-2.5">
            {now.evidence.slice(0, 4).map((e) => (
              <li key={e.stationId ?? e.kind} className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-10 shrink-0 text-right font-semibold tabular-nums">{pct(e.weight)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-navy-700" aria-hidden="true">
                    <span className="block h-full rounded-full bg-sky-300" style={{ width: `${Math.max(2, e.weight * 100)}%` }} />
                  </span>
                </div>
                <p className="mt-0.5 pl-12 text-haze-300">{e.reason}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="ground-actions mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className="min-h-11 rounded-xl bg-navy-700 px-4 text-sm font-medium hover:bg-navy-700/70"
        >
          {selected ? 'Showing forecast' : 'Show 48-hour forecast'}
        </button>
        {staleHere ? (
          <button
            type="button"
            onClick={() => onClearStale(staleHere.id)}
            className="min-h-11 rounded-xl border border-orange-300/50 px-4 text-sm font-medium text-orange-100"
          >
            Restore {staleHere.name.split(',')[0]}
          </button>
        ) : (
          lead?.stationId && (
            <button
              type="button"
              onClick={() => onMakeStale(lead.stationId!)}
              className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-medium text-haze-300 hover:text-frost"
              title="Demo simulator: hide this station's recent readings"
            >
              Simulate: {lead.label.split(',')[0]} goes quiet
            </button>
          )
        )}
        {detailHref && (
          <a href={detailHref} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-medium text-sky-200 underline">
            Ground details
          </a>
        )}
      </div>
    </article>
  );
}

export default GroundCard;
