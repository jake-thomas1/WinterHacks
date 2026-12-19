/**
 * "How accurate are we?": leave-one-out results on the recorded Delhi episode,
 * in plain words, plus a button that re-runs the test in your browser.
 */
import { leaveOneOut, type BacktestRow } from '@caw/estimator';
import { useState } from 'react';
import tuned from '../../../../../config/params.tuned.json';
import { loadDemo } from '../../data/demoSource';

type Method = 'modelOnly' | 'handSet' | 'tuned';
const LABEL: Record<Method, string> = {
  modelOnly: 'Forecast model alone',
  handSet: 'Our first hand-set guess',
  tuned: 'Clear Air Window (tuned)',
};
const scores = tuned.scores as Record<Method, BacktestRow[]>;
const HORIZON_LABEL: Record<number, string> = { 0: 'Right now', 3: '3 hours ahead', 6: '6 hours ahead' };

const pctTxt = (x: number) => `${Math.round(x * 100)}%`;

function CoverageBars({ rows, label, highlight }: { rows: BacktestRow[]; label: string; highlight?: boolean }) {
  return (
    <div>
      <p className={`text-sm ${highlight ? 'font-semibold text-frost' : 'text-haze-300'}`}>{label}</p>
      <ul className="mt-1 space-y-1">
        {rows.map((r) => (
          <li key={r.horizon} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0 text-haze-400">{HORIZON_LABEL[r.horizon] ?? `+${r.horizon} h`}</span>
            <span className="relative h-3 flex-1 rounded-full bg-navy-700" aria-hidden="true">
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${highlight ? 'bg-sky-300' : 'bg-haze-500'}`}
                style={{ width: `${r.coverage80 * 100}%` }}
              />
              <span className="absolute inset-y-[-3px] left-[80%] w-0.5 bg-amber-200" title="target: 80%" />
            </span>
            <span className="w-10 shrink-0 text-right font-semibold tabular-nums">{pctTxt(r.coverage80)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AccuracyScreen() {
  const [run, setRun] = useState<{ state: 'idle' | 'running' | 'done' | 'error'; rows?: BacktestRow[]; ms?: number }>({ state: 'idle' });

  const rerun = () => {
    setRun({ state: 'running' });
    // Let the "Running…" state paint before the CPU-heavy loop.
    setTimeout(() => {
      loadDemo()
        .then((d) => {
          const t0 = performance.now();
          const start = Date.parse(d.meta.start);
          const end = Date.parse(d.meta.end);
          const asOfs: Date[] = [];
          for (let t = start + 26 * 3_600_000; t < end - 6 * 3_600_000; t += 5 * 3_600_000) asOfs.push(new Date(t));
          const rows = leaveOneOut(d.snapshot, { asOfs, horizons: [0, 3, 6] });
          setRun({ state: 'done', rows, ms: performance.now() - t0 });
        })
        .catch(() => setRun({ state: 'error' }));
    }, 50);
  };

  const now = scores.tuned[0]!;
  const model = scores.modelOnly[0]!;

  return (
    <>
      <section className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="text-2xl font-semibold">How accurate are we?</h2>
        <p className="mt-2 text-haze-300">
          We tested the app the hard way: hide a real monitor, predict its reading from everything else, then compare with what it
          actually measured. We repeated that for every reference monitor near Delhi, {tuned.asOfs} times across the smog week of 13–19
          November 2026: about {now.n.toLocaleString('en-IN')} predictions per horizon.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-navy-900/60 p-4">
            <p className="text-3xl font-bold tabular-nums">{pctTxt(now.coverage80)}</p>
            <p className="text-sm text-haze-300">
              of real readings fell inside our "likely between" range, which is meant to catch 80%. So the range means what it says.
            </p>
          </div>
          <div className="rounded-2xl bg-navy-900/60 p-4">
            <p className="text-3xl font-bold tabular-nums">
              {Math.round(now.medianAbsErr)} <span className="text-base font-medium">µg/m³</span>
            </p>
            <p className="text-sm text-haze-300">
              typical error right now, versus {Math.round(model.medianAbsErr)} µg/m³ for the forecast model on its own.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="text-lg font-semibold">Does the range catch the truth 80% of the time?</h2>
        <p className="mt-1 text-sm text-haze-300">The yellow line marks 80%. Too low means the app is overconfident.</p>
        <div className="mt-4 space-y-4">
          {(['tuned', 'handSet', 'modelOnly'] as Method[]).map((m) => (
            <CoverageBars key={m} rows={scores[m]} label={LABEL[m]} highlight={m === 'tuned'} />
          ))}
        </div>
        <p className="mt-4 text-sm text-haze-300">
          Our first guess was badly overconfident: its range caught the truth less than half the time. Delhi monitors only 1–2 km apart
          often differ by a factor of two, so we widened the uncertainty until the numbers were honest.
        </p>
      </section>

      <section className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="text-lg font-semibold">Typical error (µg/m³ PM2.5)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-haze-400">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Method</th>
                {scores.tuned.map((r) => (
                  <th key={r.horizon} scope="col" className="py-2 pr-3 text-right font-medium">
                    {HORIZON_LABEL[r.horizon]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {(['tuned', 'handSet', 'modelOnly'] as Method[]).map((m) => (
                <tr key={m} className={m === 'tuned' ? 'font-semibold' : 'text-haze-300'}>
                  <th scope="row" className="py-2 pr-3 font-medium">{LABEL[m]}</th>
                  {scores[m].map((r) => (
                    <td key={r.horizon} className="py-2 pr-3 text-right tabular-nums">
                      {Math.round(r.medianAbsErr)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">
        <h2 className="text-lg font-semibold">Run the test yourself</h2>
        <p className="mt-1 text-sm text-haze-300">This re-runs the whole leave-one-out test on the recorded week, in your browser.</p>
        <button
          type="button"
          onClick={rerun}
          disabled={run.state === 'running'}
          className="mt-3 min-h-11 rounded-xl bg-haze-300 px-4 text-sm font-semibold text-navy-950 disabled:opacity-60"
        >
          {run.state === 'running' ? 'Running…' : 'Run the test'}
        </button>
        <div role="status" className="mt-3 text-sm">
          {run.state === 'done' && run.rows && (
            <>
              <CoverageBars rows={run.rows} label={`Your run (${((run.ms ?? 0) / 1000).toFixed(1)} s)`} highlight />
              <p className="mt-2 text-haze-300">
                Typical error: {run.rows.map((r) => `${Math.round(r.medianAbsErr)} µg/m³ ${HORIZON_LABEL[r.horizon]?.toLowerCase()}`).join(', ')}.
              </p>
            </>
          )}
          {run.state === 'error' && <p className="text-amber-200">Couldn't load the recorded data. Reload and try again.</p>}
        </div>
      </section>

      <section className="rounded-3xl bg-navy-800 p-5 text-sm text-haze-300 ring-1 ring-white/10 sm:p-6">
        <h2 className="text-lg font-semibold text-frost">Limits, honestly</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>The settings were tuned on this same week, so these scores flatter us a little. A fresh week is the real test.</li>
          <li>The test checks at monitors, which sit where the network is densest. A ground far from every monitor is harder, and the app
            shows that with a wider range and a lower grade.</li>
          <li>Beyond about 6 hours the estimate leans on the forecast model, so tomorrow's grades are usually C or D.</li>
        </ul>
      </section>
    </>
  );
}

export default AccuracyScreen;
