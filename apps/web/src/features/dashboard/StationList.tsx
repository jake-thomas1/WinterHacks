/**
 * The monitors behind today's estimates, each with its reading, distance and
 * a "last reported" chip. Shows stations that carry weight for any ground
 * plus each ground's nearest, so stale and distant sources are visible.
 */
import type { AqiStandard, Dashboard } from '@caw/estimator';
import { pm25ToAqi } from '@caw/estimator';
import { useMemo, type CSSProperties } from 'react';
import { km, pm } from '../../app/format';
import { campus } from '../../data/demoSource';
import FreshnessChip from './FreshnessChip';

export function StationList({ dashboard: d, aqiStandard }: { dashboard: Dashboard; aqiStandard: AqiStandard }) {
  const rows = useMemo(() => {
    const ids = new Set<string>();
    for (const g of d.grounds) {
      for (const e of g.now.evidence) if (e.stationId) ids.add(e.stationId);
      if (g.nearestStation) ids.add(g.nearestStation.id);
    }
    for (const s of d.stations) if (s.simulatedStale) ids.add(s.id);
    return d.stations
      .filter((s) => ids.has(s.id))
      .map((s) => {
        const [gid, dist] = Object.entries(s.distances).sort((a, b) => a[1] - b[1])[0]!;
        return {
          s,
          nearestGround: d.grounds.find((g) => g.ground.id === gid)!.ground.name,
          dist,
        };
      })
      .sort((a, b) => a.dist - b.dist);
  }, [d]);

  return (
    <section aria-labelledby="stations-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10">
      <h2 id="stations-title" className="text-lg font-semibold">
        Monitors behind these estimates
      </h2>
      <p className="mt-1 text-sm text-haze-300">
        {d.status.stationsReporting} of {d.status.stationsNearby} monitors within {campus.searchRadiusKm} km have reported in the last 12
        hours.
      </p>
      <ul className="mt-4 divide-y divide-white/10">
        {rows.map(({ s, nearestGround, dist }) => {
          const aqi = s.pm25 !== null ? pm25ToAqi(s.pm25, aqiStandard) : null;
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{s.name}</p>
                <p className="text-xs text-haze-400">
                  {km(dist)} from {nearestGround} · {s.grade === 'reference' ? 'reference monitor' : 'low-cost sensor'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {s.pm25 !== null && aqi ? (
                  <span className="air-level" style={{ '--severity': aqi.band.color } as CSSProperties}>
                    <span>
                      <span className="reading">{pm(s.pm25)} µg/m³</span> · <span className="severity">{aqi.band.name}</span>
                    </span>
                  </span>
                ) : null}
                <FreshnessChip ageHours={s.ageHours} simulatedStale={s.simulatedStale} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default StationList;
