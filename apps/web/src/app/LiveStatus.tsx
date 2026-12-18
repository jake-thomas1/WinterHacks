import type { LiveData } from '../data/liveSource';
import { age, clock } from './format';

/** Live mode: when the forecast was computed, and a warning if a data feed is down. */
export function LiveStatus({ live, now }: { live: LiveData; now: Date }) {
  const computedAgo = (now.getTime() - live.computedAt.getTime()) / 3_600_000;
  const { stations, model } = live.status;
  const problems: string[] = [];
  if (stations && !stations.ok)
    problems.push(
      `The station feed (OpenAQ) is failing${stations.lastOk ? `; last good update ${age((now.getTime() - Date.parse(stations.lastOk)) / 3_600_000)}` : ''}. Estimates lean on the forecast model and grades drop.`,
    );
  if (model && !model.ok) problems.push('The forecast model feed is failing; the forecast shown may be older than usual.');
  else if (model?.error) problems.push('Weather data is temporarily unavailable, so fog, comfort and the smog-lid strip are left out.');
  const stale = computedAgo > 1;
  return (
    <div
      role="status"
      className={`rounded-2xl border px-4 py-3 text-sm ${problems.length || stale ? 'border-amber-300/40 bg-amber-300/10' : 'border-white/10 bg-navy-800'}`}
    >
      <p>
        <span className="font-semibold">Live data.</span> Forecast updated {age(computedAgo)} (at {clock(live.computedAt)} IST); it
        refreshes every 15 minutes.
      </p>
      {stale && <p className="mt-1">This is older than it should be: the backend may be paused.</p>}
      {problems.map((p) => (
        <p key={p} className="mt-1">
          {p}
        </p>
      ))}
    </div>
  );
}

export default LiveStatus;
