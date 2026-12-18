/**
 * The one hook every screen uses. It owns the replay clock, the stale
 * simulator and the AQI-standard toggle, and returns a ready `Dashboard`
 * (see packages/estimator/src/dashboard.ts for its shape).
 *
 * Demo mode (default) computes the dashboard in the browser from the recorded
 * episode with the same `buildDashboard()` the backend Lambda uses. Live mode
 * (`?live=1`) will read the dashboard from AppSync once the AWS backend is
 * deployed (Phase 2); until then it falls back to the demo and says so.
 */
import { buildDashboard, type AqiStandard, type Dashboard } from '@caw/estimator';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { campus, loadDemo, type DemoData } from './demoSource';

export type DataMode = 'demo' | 'live';

export const requestedMode = (): DataMode =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('live') === '1' ? 'live' : 'demo';

export interface DashboardState {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  /** What the user asked for. */
  requestedMode: DataMode;
  /** What is actually shown. */
  mode: DataMode;
  dashboard?: Dashboard;
  demo?: DemoData;
  asOf?: Date;
  staleHours: Record<string, number>;
  aqiStandard: AqiStandard;
}

export interface DashboardActions {
  setAsOf(d: Date): void;
  resetAsOf(): void;
  /** Stale simulator: the station stopped reporting `hours` before the replay time. */
  makeStale(stationId: string, hours?: number): void;
  clearStale(stationId?: string): void;
  setAqiStandard(s: AqiStandard): void;
}

export const DEFAULT_STALE_HOURS = 6;

export function useDashboard(): DashboardState & DashboardActions {
  const [demo, setDemo] = useState<DemoData>();
  const [error, setError] = useState<string>();
  const [asOf, setAsOfState] = useState<Date>();
  const [staleHours, setStaleHours] = useState<Record<string, number>>({});
  const [aqiStandard, setAqiStandard] = useState<AqiStandard>(campus.aqiStandard);
  const wanted = useMemo(requestedMode, []);

  useEffect(() => {
    let alive = true;
    loadDemo()
      .then((d) => {
        if (!alive) return;
        setDemo(d);
        setAsOfState((cur) => cur ?? new Date(d.meta.defaultAsOf));
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  // Scrubbing recomputes 3 grounds × 96 slots; defer so the slider stays smooth.
  const deferredAsOf = useDeferredValue(asOf);
  const dashboard = useMemo(() => {
    if (!demo || !deferredAsOf) return undefined;
    return buildDashboard(demo.snapshot, campus, { asOf: deferredAsOf, staleHours, aqiStandard });
  }, [demo, deferredAsOf, staleHours, aqiStandard]);

  const setAsOf = useCallback(
    (d: Date) => {
      if (!demo) return;
      const t = Math.min(demo.maxAsOf.getTime(), Math.max(demo.minAsOf.getTime(), d.getTime()));
      setAsOfState(new Date(t));
    },
    [demo],
  );
  const resetAsOf = useCallback(() => demo && setAsOfState(new Date(demo.meta.defaultAsOf)), [demo]);
  const makeStale = useCallback(
    (id: string, hours = DEFAULT_STALE_HOURS) => setStaleHours((s) => ({ ...s, [id]: hours })),
    [],
  );
  const clearStale = useCallback(
    (id?: string) =>
      setStaleHours((s) => {
        if (!id) return {};
        const { [id]: _, ...rest } = s;
        void _;
        return rest;
      }),
    [],
  );

  return {
    status: error ? 'error' : dashboard ? 'ready' : 'loading',
    error,
    requestedMode: wanted,
    mode: 'demo',
    dashboard,
    demo,
    asOf,
    staleHours,
    aqiStandard,
    setAsOf,
    resetAsOf,
    makeStale,
    clearStale,
    setAqiStandard,
  };
}
