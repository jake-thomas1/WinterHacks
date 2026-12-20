/**
 * App root: data hook → shell → routed screen. Feature owners plug in here:
 *  - add a screen: a Route in app/router.ts, a NAV entry, and a case below;
 *  - add hero actions (share, alerts): pass them to DashboardScreen's heroActions.
 */
import { lazy, Suspense, useCallback, useState } from 'react';
import AppShell, { type NavItem } from './app/AppShell';
import Footer from './app/Footer';
import LiveStatus from './app/LiveStatus';
import ReplayBar from './app/ReplayBar';
import { href, useRoute } from './app/router';
import { VIDEO_STEPS } from './app/videoScript';
import { campus } from './data/demoSource';
import { useDashboard } from './data/useDashboard';
import DashboardScreen from './features/dashboard/DashboardScreen';
import ShareButtons from './features/share/ShareButtons';
import OnboardingOverlay from './features/onboarding/OnboardingOverlay';
import VideoMode from './features/video/VideoMode';
import { isVideoMode } from './features/video/videoModeQuery';

const videoMode = isVideoMode();

// Secondary screens load on demand so the recommendation paints first.
const GroundScreen = lazy(() => import('./features/ground/GroundScreen'));
const AboutScreen = lazy(() => import('./features/about/AboutScreen'));
const AccuracyScreen = lazy(() => import('./features/accuracy/AccuracyScreen'));
const screenFallback = <div className="h-72 animate-pulse rounded-3xl bg-navy-800" aria-label="Loading" />;

/** Screens that exist. Teammates add theirs here as they land (Ground details, How it works, Accuracy). */
const NAV: NavItem[] = [
  { route: { name: 'dashboard' }, label: 'Today' },
  { route: { name: 'accuracy' }, label: 'Accuracy' },
  { route: { name: 'about' }, label: 'How it works' },
];

export default function App() {
  const data = useDashboard();
  const route = useRoute();
  const [focusGround, setFocusGround] = useState(campus.grounds[0]!.id);
  const [videoStep, setVideoStep] = useState(0);

  // Video mode: → applies the next scripted state. Step 0 is the default state, so nothing to apply on load.
  const advance = useCallback(() => {
    if (videoStep >= VIDEO_STEPS.length - 1 || data.status !== 'ready') return false;
    const next = videoStep + 1;
    VIDEO_STEPS[next]!.apply(data);
    setVideoStep(next);
    return true;
  }, [videoStep, data]);
  const focus = videoMode ? VIDEO_STEPS[videoStep]!.focus : focusGround;
  // Static pages don't need the data controls.
  const dataScreen = videoMode || (route.name !== 'about' && route.name !== 'accuracy');

  return (
    <VideoMode enabled={videoMode} onStep={advance}>
      <AppShell
        mode={data.mode}
        aqiStandard={data.aqiStandard}
        onAqiStandard={data.setAqiStandard}
        nav={NAV}
        current={route.name}
        videoMode={videoMode}
        footer={<Footer meta={data.mode === 'demo' ? data.demo?.meta : undefined} aqiStandard={data.aqiStandard} />}
      >
        {data.requestedMode === 'live' && data.mode === 'demo' && data.liveIssue && (
          <p role="status" className="rounded-2xl border border-sky-300/40 bg-sky-300/10 px-4 py-3 text-sm">
            Live data isn't available because {data.liveIssue}, so you're seeing the recorded demo instead.
          </p>
        )}

        {dataScreen && data.live && data.asOf && <LiveStatus live={data.live} now={data.asOf} />}

        {videoMode && (
          <div aria-live="polite" className="rounded-2xl border border-sky-300/30 bg-navy-800 px-4 py-3">
            <p className="font-semibold">{VIDEO_STEPS[videoStep]!.title}</p>
            <p className="text-haze-300">{VIDEO_STEPS[videoStep]!.detail}</p>
          </div>
        )}

        {dataScreen && data.mode === 'demo' && data.demo && data.asOf && (
          <ReplayBar demo={data.demo} asOf={data.asOf} onChange={data.setAsOf} onReset={data.resetAsOf} compact={videoMode} />
        )}

        {dataScreen && Object.keys(data.staleHours).length > 0 && (
          <div role="status" className="simulation">
            Monitor outage simulation active
            <button onClick={() => data.clearStale()}>Restore all</button>
          </div>
        )}

        {dataScreen && data.status === 'loading' && (
          <div role="status" className="flex flex-col gap-5" aria-label="Loading">
            {/* Same heights as the replay bar, recommendation and chart, so nothing jumps when data arrives. */}
            {data.requestedMode === 'demo' && <div className="h-[114px] animate-pulse rounded-2xl bg-navy-900/80" />}
            <div className="h-[420px] animate-pulse rounded-3xl bg-navy-800" />
            <div className="h-[472px] animate-pulse rounded-3xl bg-navy-800" />
            <span className="sr-only">Loading air-quality data…</span>
          </div>
        )}

        {dataScreen && data.status === 'error' && (
          <div role="alert" className="rounded-3xl border border-red-300/40 bg-red-400/10 p-5">
            <p className="font-semibold">We couldn't load the air-quality data.</p>
            <p className="mt-1 text-sm text-haze-300">Check your connection and reload the page. ({data.error})</p>
          </div>
        )}

        {data.status === 'ready' && data.dashboard && route.name === 'ground' && !videoMode && (
          <Suspense fallback={screenFallback}>
            <GroundScreen
              dashboard={data.dashboard}
              groundId={route.id}
              aqiStandard={data.aqiStandard}
              onMakeStale={(id) => data.makeStale(id)}
              onClearStale={(id) => data.clearStale(id)}
            />
          </Suspense>
        )}

        {route.name === 'about' && !videoMode && (
          <Suspense fallback={screenFallback}>
            <AboutScreen />
          </Suspense>
        )}
        {route.name === 'accuracy' && !videoMode && (
          <Suspense fallback={screenFallback}>
            <AccuracyScreen />
          </Suspense>
        )}

        {dataScreen && data.status === 'ready' && data.dashboard && (route.name !== 'ground' || videoMode) && (
          <DashboardScreen
            dashboard={data.dashboard}
            focusGround={focus}
            onFocusGround={setFocusGround}
            onMakeStale={(id) => data.makeStale(id)}
            onClearStale={(id) => data.clearStale(id)}
            groundDetailHref={(id) => href({ name: 'ground', id })}
            heroActions={
              videoMode
                ? undefined
                : (w) => {
                    const g = campus.grounds.find((x) => x.id === w.groundId);
                    return (
                      <ShareButtons
                        window={w}
                        ctx={{
                          threshold: data.dashboard!.threshold,
                          url: `${window.location.origin}${window.location.pathname}${data.mode === 'live' ? '?live=1' : ''}`,
                          demo: data.mode === 'demo',
                          lat: g?.lat,
                          lon: g?.lon,
                        }}
                      />
                    );
                  }
            }
          />
        )}
      </AppShell>
      <OnboardingOverlay disabled={videoMode || route.name !== 'dashboard'} />
    </VideoMode>
  );
}
