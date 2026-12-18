import { useMemo, useState } from 'react';
import episodeJson from '../../../demo/episode.json?raw';
import campusJson from '../../../config/campus.json?raw';
import { buildDashboard, type Campus, type TimelinePoint } from '../../../packages/estimator/src/dashboard.js';
import { loadEpisode, type EpisodeFile } from '../../../packages/estimator/src/episode.js';
import Explainer, { type ExplainerTopic } from './components/Explainer.tsx';
import InversionStrip from './features/inversion/InversionStrip.tsx';
import OnboardingOverlay from './features/onboarding/OnboardingOverlay.tsx';
import VideoMode from './features/video/VideoMode.tsx';
import { isVideoMode } from './features/video/videoMode.ts';
import type { Grade } from '../../../packages/estimator/src/types.js';

const episode = JSON.parse(episodeJson) as EpisodeFile;
const campus = JSON.parse(campusJson) as Campus;
const demoSnapshot = loadEpisode(episode);
const videoMode = isVideoMode();

const VIDEO_STAGES = [
  { title: 'Find a good time and ground', detail: 'Start with the best available practice window.' },
  { title: 'See how certain the estimate is', detail: 'The shaded range shows the 80% uncertainty band.' },
  { title: 'Check the nearby evidence', detail: 'A station outage changes how much evidence supports this ground.' },
] as const;

const PLOT_INSET_LEFT = 28;
const PLOT_INSET_RIGHT = 8;
const GRADE_TOPICS: Record<Grade, ExplainerTopic> = {
  A: 'grade-A',
  B: 'grade-B',
  C: 'grade-C',
  D: 'grade-D',
};

function timeLabel(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: campus.timezone,
  }).format(new Date(value));
}

function timelinePaths(points: TimelinePoint[]) {
  if (!points.length) return { band: '', median: '' };
  const width = 720;
  const height = 144;
  const values = points.flatMap((point) => [point.lo80, point.hi80]);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const y = (value: number) => height - ((value - min) / (max - min)) * height;
  const x = (index: number) => (points.length === 1 ? width / 2 : (index / (points.length - 1)) * width);
  const high = points.map((point, index) => `${x(index)},${y(point.hi80)}`).join(' ');
  const low = [...points]
    .reverse()
    .map((point, reverseIndex) => `${x(points.length - reverseIndex - 1)},${y(point.lo80)}`)
    .join(' ');
  const median = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(index)} ${y(point.median)}`).join(' ');
  return { band: `M ${high} L ${low} Z`, median };
}

function App() {
  const [videoStage, setVideoStage] = useState(0);
  const [groundId, setGroundId] = useState(campus.grounds[0]?.id ?? '');
  const [timelineIndex, setTimelineIndex] = useState(0);
  const dashboard = useMemo(
    () =>
      buildDashboard(demoSnapshot, campus, {
        asOf: new Date(episode.meta.defaultAsOf),
        horizonHours: 48,
        staleHours: videoMode && videoStage === 2 ? { 'oaq-8472': 3 } : {},
      }),
    [videoStage],
  );
  const activeGroundId = videoMode && videoStage === 2 ? 'outer' : groundId;
  const selectedGround = useMemo(
    () => dashboard.grounds.find((item) => item.ground.id === activeGroundId) ?? dashboard.grounds[0],
    [dashboard, activeGroundId],
  );
  const timeline = useMemo(() => selectedGround?.timeline ?? [], [selectedGround]);
  const paths = useMemo(() => timelinePaths(timeline), [timeline]);
  const selectedIndex = videoMode
    ? Math.min(videoStage * 12, Math.max(0, timeline.length - 1))
    : Math.min(timelineIndex, Math.max(0, timeline.length - 1));
  const selectedPoint = timeline[selectedIndex];
  const selectedTime = selectedPoint?.t;
  const bestWindow = dashboard.windows.find((window) => window.groundId === groundId) ?? dashboard.bestAvailable;
  const gradeTopic = selectedGround ? GRADE_TOPICS[selectedGround.now.grade] : 'grade-D';

  const advanceVideoStage = () => {
    if (videoStage >= VIDEO_STAGES.length - 1) return false;
    setVideoStage(videoStage + 1);
    return true;
  };

  return (
    <VideoMode enabled={videoMode} onStep={advanceVideoStage}>
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-5 px-4 py-5 text-frost sm:gap-6 sm:px-6 sm:py-8">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-haze-400">Clear Air Window</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Cricket practice, with the air in view</h1>
          </div>
          <span className="shrink-0 rounded-full bg-haze-300 px-3 py-1 text-xs font-bold uppercase tracking-wide text-navy-950">
            Demo
          </span>
        </header>

        {videoMode && (
          <div className="rounded-xl border border-haze-400/30 bg-navy-800 px-4 py-3" aria-live="polite">
            <p className="text-sm font-semibold">Video step {videoStage + 1} of {VIDEO_STAGES.length}: {VIDEO_STAGES[videoStage]!.title}</p>
            <p className="mt-1 text-sm text-haze-300">{VIDEO_STAGES[videoStage]!.detail} Press → to continue.</p>
          </div>
        )}

        {selectedGround && (
          <>
            <section className="rounded-3xl bg-navy-800 p-5 shadow-lg ring-1 ring-white/10 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-haze-400">Best available practice window</p>
                  {bestWindow ? (
                    <>
                      <h2 className="mt-1 text-2xl font-semibold">{bestWindow.groundName}</h2>
                      <p className="mt-2 text-sm text-haze-300">
                        {timeLabel(bestWindow.start)}–{new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: campus.timezone }).format(new Date(bestWindow.end))}
                      </p>
                    </>
                  ) : (
                    <h2 className="mt-1 text-2xl font-semibold">No clear window found yet</h2>
                  )}
                </div>
                {bestWindow && (
                  <div className="rounded-2xl border border-white/10 bg-navy-900 px-4 py-3 text-right">
                    <p className="text-2xl font-bold tabular-nums">{Math.round(bestWindow.pSafe * 100)}%</p>
                    <div className="flex items-center justify-end gap-1 text-xs text-haze-300">
                      <span>chance safe</span>
                      <Explainer topic="chance-safe" />
                    </div>
                  </div>
                )}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-haze-300">
                {bestWindow?.why ?? 'We combine station readings and a forecast model, then show the evidence and uncertainty.'}
              </p>
              <p className="mt-2 text-xs text-haze-400">Demo replay: {timeLabel(dashboard.asOf)} · safe limit {dashboard.threshold} µg/m³</p>
            </section>

            <section className="rounded-3xl bg-navy-800 p-5 shadow-lg ring-1 ring-white/10 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <label htmlFor="ground-select" className="text-sm text-haze-400">Practice ground</label>
                  <select
                    id="ground-select"
                    value={selectedGround.ground.id}
                    onChange={(event) => setGroundId(event.target.value)}
                    className="mt-1 block min-h-11 max-w-full rounded-xl border border-white/15 bg-navy-900 px-3 py-2 text-base font-semibold text-frost focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frost"
                  >
                    {dashboard.grounds.map((item) => <option key={item.ground.id} value={item.ground.id}>{item.ground.name}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-haze-300">Confidence {selectedGround.now.grade}</span>
                  <Explainer topic={gradeTopic} text={selectedGround.now.gradeReason} />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3">
                <div>
                  <p className="text-xs text-haze-400">Estimated PM2.5 now</p>
                  <p className="mt-1 text-3xl font-bold tabular-nums" style={{ color: selectedGround.aqi?.color ?? '#c9d3df' }}>
                    {Math.round(selectedGround.now.median)} <span className="text-base font-semibold">µg/m³</span>
                  </p>
                  <p className="mt-1 text-xs text-haze-300">AQI {selectedGround.aqi?.value ?? 'unavailable'} · {selectedGround.aqi?.category ?? 'no category'}</p>
                </div>
                <div className="flex items-center gap-1 pb-1 text-sm text-haze-300">
                  <span>80% uncertainty band</span>
                  <Explainer topic="band-80" />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 text-xs text-haze-400" style={{ marginLeft: PLOT_INSET_LEFT, marginRight: PLOT_INSET_RIGHT }}>
                <span>{timeline[0] ? timeLabel(timeline[0].t) : 'No timeline'}</span>
                <span>Next 48 hours</span>
                <span>{timeline.at(-1) ? timeLabel(timeline.at(-1)!.t) : ''}</span>
              </div>
              <svg
                viewBox="0 0 720 144"
                preserveAspectRatio="none"
                role="img"
                aria-label="PM2.5 forecast over the next 48 hours. The blue shaded area is the 80 percent uncertainty band, and the white line is the median estimate. Values are micrograms per cubic metre."
                className="mt-2 h-32 w-[calc(100%-36px)] overflow-visible"
                style={{ marginLeft: PLOT_INSET_LEFT, marginRight: PLOT_INSET_RIGHT }}
              >
                <path d={paths.band} fill="rgba(81, 152, 225, 0.32)" />
                <path d={paths.median} fill="none" stroke="#f4f7fb" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              </svg>

              <div className="mt-2" style={{ marginLeft: PLOT_INSET_LEFT, marginRight: PLOT_INSET_RIGHT }}>
                <label htmlFor="forecast-time" className="sr-only">Select a forecast time</label>
                <input
                  id="forecast-time"
                  type="range"
                  min={0}
                  max={Math.max(0, timeline.length - 1)}
                  step={1}
                  value={selectedIndex}
                  disabled={videoMode || timeline.length < 2}
                  onChange={(event) => setTimelineIndex(Number(event.target.value))}
                  aria-valuetext={selectedTime ? timeLabel(selectedTime) : 'No forecast time'}
                  className="min-h-11 w-full accent-sky-300 disabled:opacity-50"
                />
              </div>

              <InversionStrip
                timeline={timeline}
                enabled
                plotInsetLeft={PLOT_INSET_LEFT}
                plotInsetRight={PLOT_INSET_RIGHT}
                selectedTime={selectedTime}
              />

              <div className="mt-5 rounded-2xl border border-white/10 bg-navy-900/70 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold">Selected forecast point</p>
                  <p className="text-right text-xs text-haze-400">{selectedPoint ? timeLabel(selectedPoint.t) : 'No forecast time'}</p>
                </div>
                {selectedPoint ? (
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div><p className="text-lg font-semibold">{Math.round(selectedPoint.median)} µg/m³</p><p className="text-xs text-haze-400">PM2.5 median</p></div>
                    <div>
                      <p className="text-lg font-semibold">{Math.round(selectedPoint.pSafe * 100)}%</p>
                      <div className="flex items-center justify-center gap-1 text-xs text-haze-400">
                        <span>chance safe</span>
                        <Explainer topic="chance-safe" />
                      </div>
                    </div>
                    <div><p className="text-lg font-semibold">{selectedPoint.grade}</p><p className="text-xs text-haze-400">confidence grade</p></div>
                  </div>
                ) : <p className="mt-2 text-sm text-haze-400">No timeline data is available for this ground.</p>}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-haze-300">
                <p>
                  Nearest station: {selectedGround.nearestStation?.name ?? 'not available'}
                  {selectedGround.nearestStation && ` · ${selectedGround.nearestStation.distanceKm.toFixed(1)} km away`}
                </p>
                <div className="flex items-center gap-1">
                  <span>Last reported {selectedGround.nearestStation?.ageHours == null ? 'unknown' : `${selectedGround.nearestStation.ageHours.toFixed(1)} h ago`}</span>
                  <Explainer topic="last-reported" />
                </div>
              </div>
              {videoMode && videoStage === 2 && (
                <p className="mt-3 rounded-xl bg-haze-300/10 px-3 py-2 text-sm text-haze-300">
                  Demo simulation: Bawana station readings have been hidden for 3 hours.
                </p>
              )}
            </section>
          </>
        )}
      </main>
      <OnboardingOverlay disabled={videoMode} />
    </VideoMode>
  );
}

export default App;
