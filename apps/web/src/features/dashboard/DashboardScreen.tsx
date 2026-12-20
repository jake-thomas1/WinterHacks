import { ChartSpline, MapPinned } from 'lucide-react';
/** The home screen: recommendation, grounds, forecast timeline, monitors. */
import type { Dashboard, PracticeWindow } from '@caw/estimator';
import { lazy, Suspense, type ReactNode } from 'react';
import GroundCard from './GroundCard';
import HeroCard from './HeroCard';
import StationList from './StationList';

// Recharts is most of the JS: load it after the recommendation has painted.
const TimelineChart = lazy(() => import('./TimelineChart'));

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
  const focused = d.grounds.find((g) => g.ground.id === focusGround) ?? d.grounds[0]!;
  const select = (id: string) => {
    onFocusGround(id);
    document.getElementById('forecast')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {d.status.degraded && (
        <p role="status" className="rounded-2xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
          No monitors near your grounds have reported in the last 12 hours, so every estimate below comes from the forecast
          model alone (confidence D).
        </p>
      )}

      <HeroCard dashboard={d} onSelectGround={select} actions={heroActions} />

      <section id="forecast" aria-labelledby="forecast-title" className="scroll-mt-4 rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="forecast-title" className="text-lg font-semibold">
            <ChartSpline /> Next 48 hours
          </h2>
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
        </div>
        <div className="mt-4">
          <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-navy-900" aria-label="Loading chart" />}>
            <TimelineChart
              groundName={focused.ground.name}
              timeline={focused.timeline}
              windows={d.windows.filter((w) => w.groundId === focused.ground.id)}
              threshold={d.threshold}
              asOf={d.asOf}
            />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="grounds-title">
        <h2 id="grounds-title" className="section-title">
          <MapPinned /> Grounds in Delhi
        </h2>
        <p className="comparison-caption">Current PM2.5 estimates · µg/m³</p>
        <div className="grounds">
          {d.grounds.map((g) => (
            <GroundCard
              key={g.ground.id}
              view={g}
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

      <StationList dashboard={d} aqiStandard={d.aqiStandard} />
    </>
  );
}

export default DashboardScreen;
