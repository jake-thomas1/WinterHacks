import { bearingDeg, pm25ToAqi, type AqiStandard, type Dashboard, type GroundView, type StationStatus } from '@caw/estimator';
import SimulationAction, { type SimulationControls } from './SimulationAction';
import { useMemo, type CSSProperties } from 'react';
import { km, pct, pm } from '../../app/format';
import { campus } from '../../data/demoSource';
import FreshnessChip from './FreshnessChip';

interface NearbyMonitors extends SimulationControls {
  view: GroundView;
}

const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

interface MonitorRow {
  station: StationStatus;
  proximity: string;
  weight?: number;
}

function groundRows(d: Dashboard, { ground, now }: GroundView): MonitorRow[] {
  const weights = new Map(now.evidence.map((e) => [e.stationId, e.weight]));
  return d.stations
    .filter((s) => (s.distances[ground.id] ?? Infinity) <= 15)
    .sort((a, b) => a.distances[ground.id]! - b.distances[ground.id]!)
    .slice(0, 12)
    .map((s) => {
      const bearing = bearingDeg(ground.lat, ground.lon, s.lat, s.lon);
      return {
        station: s,
        proximity: `${km(s.distances[ground.id]!)} ${compass[Math.round(bearing / 45) % 8]}`,
        weight: weights.get(s.id),
      };
    });
}

export function StationList({
  dashboard: d,
  aqiStandard,
  nearby,
}: {
  dashboard: Dashboard;
  aqiStandard: AqiStandard;
  nearby?: NearbyMonitors;
}) {
  const view = nearby?.view;
  const rows = useMemo<MonitorRow[]>(() => {
    if (view) return groundRows(d, view);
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
          station: s,
          proximity: `${km(dist)} from ${d.grounds.find((g) => g.ground.id === gid)!.ground.name}`,
          dist,
        };
      })
      .sort((a, b) => a.dist - b.dist);
  }, [d, view]);

  let description = `${d.status.stationsReporting} of ${d.status.stationsNearby} monitors within ${campus.searchRadiusKm} km have reported in the last 12 hours.`;
  if (nearby) {
    description = rows.length
      ? 'Choose “Make quiet” to simulate an outage at a contributing monitor. Choose “Restore” to bring its readings back.'
      : 'No monitors within 15 km. Estimates here rely on the forecast model.';
  }

  return (
    <section aria-labelledby="stations-title" className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10">
      <h2 id="stations-title" className="text-lg font-semibold">
        {nearby ? 'Nearby monitors' : 'Monitors behind these estimates'}
      </h2>
      <p className="mt-1 text-sm text-haze-300">{description}</p>
      {rows.length > 0 && (
        <table className="monitor-table" data-nearby={!!nearby} aria-labelledby="stations-title">
          <thead>
            <tr>
              <th scope="col">Monitor</th>
              <th scope="col">{nearby ? 'Distance' : 'Nearest ground'}</th>
              <th scope="col">Monitor type</th>
              <th scope="col">
                PM2.5 <span>(µg/m³)</span>
              </th>
              <th scope="col">{aqiStandard === 'NAQI' ? 'India AQI' : 'US AQI'}</th>
              <th scope="col" className="reported">
                Last reported
              </th>
              {nearby && (
                <>
                  <th scope="col" className="weight">
                    Weight
                  </th>
                  <th scope="col">Simulation</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ station: s, proximity, weight }) => {
              const aqi = s.pm25 !== null ? pm25ToAqi(s.pm25, aqiStandard) : null;
              return (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td className="proximity">{proximity}</td>
                  <td className="sensor-type">{s.grade === 'reference' ? 'reference monitor' : 'low-cost sensor'}</td>
                  <td className="reading">
                    {s.pm25 === null ? (
                      '—'
                    ) : (
                      <>
                        {pm(s.pm25)}
                        <span className="reading-unit"> µg/m³</span>
                      </>
                    )}
                  </td>
                  <td>
                    {aqi ? (
                      <span className="severity" style={{ '--severity': aqi.band.color } as CSSProperties}>
                        {aqi.band.name}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="reported">
                    <FreshnessChip ageHours={s.ageHours} simulatedStale={s.simulatedStale} compact />
                  </td>
                  {nearby && (
                    <>
                      <td className="weight">
                        {weight === undefined ? (
                          'Not used'
                        ) : (
                          <>
                            <strong>{pct(weight)}</strong>
                            <span className="weight-label"> of estimate</span>
                          </>
                        )}
                      </td>
                      <td className="simulation-cell">
                        {s.simulatedStale || weight !== undefined ? (
                          <SimulationAction station={s} onMakeStale={nearby.onMakeStale} onClearStale={nearby.onClearStale} />
                        ) : (
                          <span className="sr-only">No contribution to simulate</span>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default StationList;
