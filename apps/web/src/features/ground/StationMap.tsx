/**
 * Where the evidence comes from: the ground at the centre, every monitor within
 * 12 km placed by real distance and compass direction, rings at 2, 5 and 10 km.
 * Plain SVG (no map tiles), so it always renders, offline and on camera.
 */
import { bearingDeg, type GroundView, type StationStatus } from '@caw/estimator';
import { freshness, km, type Freshness } from '../../app/format';

const R_KM = 12;
const SIZE = 320;
const C = SIZE / 2;
// A square-root scale gives the nearest kilometre room while retaining the true bearing.
const radius = (distance: number) => (C - 16) * Math.sqrt(distance / R_KM);

const TONE: Record<Freshness, string> = {
  fresh: 'var(--map-fresh,#6ee7b7)',
  ageing: 'var(--map-ageing,#fbbf24)',
  stale: 'var(--map-stale,#fdba74)',
};

export function StationMap({ view, stations }: { view: GroundView; stations: StationStatus[] }) {
  const g = view.ground;
  const weight = new Map(view.now.evidence.filter((e) => e.stationId).map((e) => [e.stationId!, e.weight]));
  const pts = stations
    .map((s) => ({ s, d: s.distances[g.id] ?? Infinity }))
    .filter((p) => p.d <= R_KM)
    .map(({ s, d }) => {
      const b = (bearingDeg(g.lat, g.lon, s.lat, s.lon) * Math.PI) / 180;
      return {
        s,
        d,
        x: C + Math.sin(b) * radius(d),
        y: C - Math.cos(b) * radius(d),
        w: weight.get(s.id) ?? 0,
      };
    })
    .sort((a, b) => a.s.id.localeCompare(b.s.id));

  // Reserve space for the ground and the ring labels. A leader points back
  // to the measured location when stations are almost co-located.
  const occupied = [{ x: C, y: C, r: 9 }, { x: C, y: 10, r: 6 }, ...[2, 5, 10].map((d) => ({ x: C + 16, y: C - radius(d) - 8, r: 14 }))];
  const markers = pts.map((point) => {
    const { x, y, w } = point;
    const r = 3.3 + w * 12;
    let cx = x,
      cy = y;
    for (let attempt = 0; attempt < 120; attempt++) {
      if (cx > r && cx < SIZE - r && cy > r && cy < SIZE - r && occupied.every((p) => Math.hypot(cx - p.x, cy - p.y) > r + p.r + 3)) break;
      const offset = 12 + Math.floor(attempt / 12) * 5;
      const angle = (attempt * Math.PI) / 6;
      cx = x + Math.cos(angle) * offset;
      cy = y + Math.sin(angle) * offset;
    }
    occupied.push({ x: cx, y: cy, r });
    return { ...point, cx, cy, r };
  });

  return (
    <figure className="monitor-map m-0">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`Map of ${pts.length} monitors within ${R_KM} km of ${g.name}. Bigger dots carry more weight in the estimate.`}
        className="mx-auto w-full max-w-sm"
      >
        <rect width={SIZE} height={SIZE} rx={24} fill="var(--color-navy-900)" />
        {[2, 5, 10].map((r) => (
          <g key={r}>
            <circle cx={C} cy={C} r={radius(r)} fill="none" stroke="var(--color-frost)" strokeOpacity={0.12} strokeDasharray="3 4" />
            <text
              x={C + 4}
              y={C - radius(r) - 4}
              stroke="var(--color-navy-900)"
              strokeWidth={3}
              paintOrder="stroke"
              fill="var(--color-haze-400)"
              fontSize={10}
            >
              {r} km
            </text>
          </g>
        ))}
        <text x={C} y={14} textAnchor="middle" fill="var(--color-haze-400)" fontSize={10}>
          N
        </text>
        {markers.map(
          ({ s, x, y, cx, cy }) =>
            (cx !== x || cy !== y) && <line key={s.id} x1={x} y1={y} x2={cx} y2={cy} stroke="var(--color-haze-400)" strokeWidth={1.2} />,
        )}
        {markers.map(({ s, cx, cy, w, r }) => (
          <g key={s.id}>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill={
                s.simulatedStale ? 'var(--map-quiet,#c084fc)' : s.ageHours == null ? 'var(--color-haze-400)' : TONE[freshness(s.ageHours)]
              }
              fillOpacity={w > 0 ? 0.9 : 0.35}
              stroke={s.grade === 'lowcost' ? 'var(--color-frost)' : 'none'}
              strokeDasharray="2 2"
            >
              <title>
                {s.name}: {km(s.distances[g.id]!)} away, {s.ageLabel}
                {w > 0 ? `, ${Math.round(w * 100)}% of the estimate` : ', not used'}
              </title>
            </circle>
          </g>
        ))}
        <path d="M160 153 L167 160 L160 167 L153 160Z" stroke="var(--paper)" strokeWidth={2} fill="var(--color-frost)" />
      </svg>
      <div className="map-key">◆ {g.name} · Centre</div>
      <figcaption className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-haze-300">
        <span>
          <Dot c={TONE.fresh} /> reported ≤ 2.5 h ago
        </span>
        <span>
          <Dot c={TONE.ageing} /> 2.5–6 h ago
        </span>
        <span>
          <Dot c={TONE.stale} /> older
        </span>
        <span>
          <Dot c="var(--map-quiet,#c084fc)" /> simulated quiet
        </span>
        {pts.some(({ s }) => s.ageHours == null) && (
          <span>
            <Dot c="var(--color-haze-400)" /> No recent report
          </span>
        )}
        <span>
          Larger circles carry more weight. Distance rings use a square-root scale.
          {markers.some((p) => p.cx !== p.x || p.cy !== p.y) && ' Lines connect offset markers to their locations.'}
        </span>
      </figcaption>
    </figure>
  );
}

const Dot = ({ c }: { c: string }) => (
  <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c }} />
);

export default StationMap;
