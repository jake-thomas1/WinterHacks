import type { Dashboard, GroundView } from '@caw/estimator';
import { ChartSpline } from 'lucide-react';
import { lazy, Suspense, type ReactNode } from 'react';

const TimelineChart = lazy(() => import('./TimelineChart'));

interface ForecastPanelProps {
  dashboard: Dashboard;
  view: GroundView;
  children?: ReactNode;
}

export default function ForecastPanel({ dashboard, view, children }: ForecastPanelProps) {
  return (
    <section id="forecast" aria-labelledby="forecast-title" className="scroll-mt-4 rounded-3xl bg-navy-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="forecast-title" className="text-lg font-semibold">
          <ChartSpline /> Next 48 hours{!children && ` at ${view.ground.name}`}
        </h2>
        {children}
      </div>
      <div className="mt-4">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-navy-900" aria-label="Loading chart" />}>
          <TimelineChart
            groundName={view.ground.name}
            timeline={view.timeline}
            windows={dashboard.windows.filter((w) => w.groundId === view.ground.id)}
            threshold={dashboard.threshold}
            asOf={dashboard.asOf}
          />
        </Suspense>
      </div>
    </section>
  );
}
