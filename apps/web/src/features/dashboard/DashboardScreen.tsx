import { MapPinned } from 'lucide-react';
/** The home screen: recommendation, grounds, forecast timeline, monitors. */
import type { Dashboard, PracticeWindow } from '@caw/estimator';
import { useState, type ReactNode } from 'react';
import GroundCard from './GroundCard';
import HeroCard from './HeroCard';
import StationList from './StationList';
import ForecastPanel from './ForecastPanel';

export interface DashboardScreenProps {
  dashboard: Dashboard;
  focusGround: string;
  onFocusGround(id: string): void;
  onMakeStale(stationId: string): void;
  onClearStale(stationId: string): void;
  heroActions?: (w: PracticeWindow) => ReactNode;
  groundDetailHref?: (groundId: string) => string | undefined;
}

export function DashboardScreen({
  dashboard: d,
  focusGround,
  onFocusGround,
  onMakeStale,
  onClearStale,
  heroActions,
  groundDetailHref,
}: DashboardScreenProps) {
  const [expandedGround, setExpandedGround] = useState<string>();
  const focused = d.grounds.find((g) => g.ground.id === focusGround) ?? d.grounds[0]!;
  const select = (id: string) => {
    onFocusGround(id);
    document.getElementById('forecast')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {d.status.degraded && (
        <p role="status" className="rounded-2xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
          No monitors near your grounds have reported in the last 12 hours, so every estimate below comes from the forecast model alone
          (confidence D).
        </p>
      )}

      <HeroCard dashboard={d} onSelectGround={select} actions={heroActions} />

      <div className="outlook">
        <ForecastPanel dashboard={d} view={focused}>
          <div role="group" aria-label="Choose a ground" className="flex flex-wrap gap-1">
            {d.grounds.map((g) => (
              <button
                key={g.ground.id}
                type="button"
                aria-pressed={g.ground.id === focused.ground.id}
                onClick={() => onFocusGround(g.ground.id)}
                className={`min-h-11 rounded-full px-4 text-sm font-medium ${g.ground.id === focused.ground.id ? 'bg-haze-300 text-navy-950' : 'bg-navy-900 text-haze-300 hover:text-frost'}`}
              >
                {g.ground.name}
              </button>
            ))}
          </div>
        </ForecastPanel>

        <section aria-labelledby="grounds-title">
          <h2 id="grounds-title" className="section-title">
            <MapPinned /> Grounds in Delhi
          </h2>
          <p className="comparison-caption">Current PM2.5 estimates · 80% ranges</p>
          <div className="grounds">
            {d.grounds.map((g) => (
              <GroundCard
                key={g.ground.id}
                view={g}
                expanded={expandedGround === g.ground.id}
                onExpand={() => setExpandedGround(expandedGround === g.ground.id ? undefined : g.ground.id)}
                threshold={d.threshold}
                stations={d.stations}
                aqiStandard={d.aqiStandard}
                selected={g.ground.id === focused.ground.id}
                onSelect={() => select(g.ground.id)}
                onMakeStale={onMakeStale}
                onClearStale={onClearStale}
                detailHref={groundDetailHref?.(g.ground.id)}
              />
            ))}
          </div>
        </section>
      </div>

      <StationList dashboard={d} aqiStandard={d.aqiStandard} />
    </>
  );
}

export default DashboardScreen;
