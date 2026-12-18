/**
 * The one hook every screen uses. It owns the replay clock, the stale
 * simulator and the AQI-standard toggle, and returns a ready `Dashboard`
 * (see packages/estimator/src/dashboard.ts for its shape).
 *
 * Demo mode (default) computes the dashboard in the browser from the recorded
 * episode with the same `buildDashboard()` the backend Lambda uses. Live mode
 * (`?live=1`) fetches the latest snapshot from AppSync (see liveSource.ts),
 * refreshes it every 5 minutes and keeps the clock at "now". If live data
 * can't load, it falls back to the demo and says why (`liveIssue`).
 */
import { buildDashboard, type AqiStandard, type Dashboard } from '@caw/estimator';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { campus, loadDemo, type DemoData } from './demoSource';
import { LiveUnavailable, loadLive, type LiveData } from './liveSource';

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
  live?: LiveData;
  /** Why live was asked for but the demo is showing. */
  liveIssue?: string;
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
const LIVE_REFRESH_MS = 5 * 60_000;
const CLOCK_TICK_MS = 60_000;

export function useDashboard(): DashboardState & DashboardActions {
  const [demo, setDemo] = useState<DemoData>();
  const [error, setError] = useState<string>();
  const [asOf, setAsOfState] = useState<Date>();
  const [staleHours, setStaleHours] = useState<Record<string, number>>({});
  const [aqiStandard, setAqiStandard] = useState<AqiStandard>(campus.aqiStandard);
  const wanted = useMemo(requestedMode, []);

  const [live, setLive] = useState<LiveData>();
  const [liveIssue, setLiveIssue] = useState<string>();

  useEffect(() => {
    let alive = true;
    const startDemo = () =>
      loadDemo()
        .then((d) => {
          if (!alive) return;
          setDemo(d);
          setAsOfState((cur) => cur ?? new Date(d.meta.defaultAsOf));
        })
        .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));

    if (wanted === 'demo') {
      void startDemo();
      return () => {
        alive = false;
      };
    }

    let gotLive = false;
    const fetchLive = () =>
      loadLive()
        .then((l) => {
          if (!alive) return;
          gotLive = true;
          setLive(l);
          setLiveIssue(undefined);
          setAsOfState(new Date());
        })
        .catch((e: unknown) => {
          if (!alive) return;
          // A failed refresh keeps the last good live data; a failed first load falls back to the demo.
          if (gotLive) return;
          setLiveIssue(e instanceof LiveUnavailable ? e.message : 'live data failed to load');
          if (!(e instanceof LiveUnavailable)) console.error(e);
          void startDemo();
        });
    void fetchLive();
    const refresh = setInterval(() => gotLive && void fetchLive(), LIVE_REFRESH_MS);
    // Freshness chips age in real time.
    const tick = setInterval(() => gotLive && setAsOfState(new Date()), CLOCK_TICK_MS);
    return () => {
      alive = false;
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [wanted]);

  // Scrubbing recomputes 3 grounds × 96 slots; defer so the slider stays smooth.
  const deferredAsOf = useDeferredValue(asOf);
  const dashboard = useMemo(() => {
    if (!deferredAsOf) return undefined;
    if (live) return buildDashboard(live.snapshot, campus, { asOf: deferredAsOf, staleHours, aqiStandard, params: live.params });
    if (!demo) return undefined;
    return buildDashboard(demo.snapshot, campus, { asOf: deferredAsOf, staleHours, aqiStandard });
  }, [live, demo, deferredAsOf, staleHours, aqiStandard]);

  const setAsOf = useCallback(
    (d: Date) => {
      if (!demo || live) return;
      const t = Math.min(demo.maxAsOf.getTime(), Math.max(demo.minAsOf.getTime(), d.getTime()));
      setAsOfState(new Date(t));
    },
    [demo, live],
  );
  const resetAsOf = useCallback(
    () => (live ? setAsOfState(new Date()) : demo && setAsOfState(new Date(demo.meta.defaultAsOf))),
    [demo, live],
  );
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
    mode: live ? 'live' : 'demo',
    dashboard,
    demo,
    live,
    liveIssue,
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
