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
const SCALE = (C - 16) / R_KM;

const TONE: Record<Freshness, string> = {
  fresh: '#6ee7b7',
  ageing: '#fbbf24',
  stale: '#fdba74',
};

export function StationMap({ view, stations }: { view: GroundView; stations: StationStatus[] }) {
  const g = view.ground;
  const weight = new Map(view.now.evidence.filter((e) => e.stationId).map((e) => [e.stationId!, e.weight]));
  const pts = stations
    .map((s) => ({ s, d: s.distances[g.id] ?? Infinity }))
    .filter((p) => p.d <= R_KM)
    .map(({ s, d }) => {
      const b = (bearingDeg(g.lat, g.lon, s.lat, s.lon) * Math.PI) / 180;
      return { s, d, x: C + Math.sin(b) * d * SCALE, y: C - Math.cos(b) * d * SCALE, w: weight.get(s.id) ?? 0 };
    })
    .sort((a, b) => a.w - b.w);

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`Map of ${pts.length} monitors within ${R_KM} km of ${g.name}. Bigger dots carry more weight in the estimate.`}
        className="mx-auto w-full max-w-sm"
      >
        <rect width={SIZE} height={SIZE} rx={24} fill="#0b1633" />
        {[2, 5, 10].map((r) => (
          <g key={r}>
            <circle cx={C} cy={C} r={r * SCALE} fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeDasharray="3 4" />
            <text x={C + 4} y={C - r * SCALE - 4} fill="#94a3b8" fontSize={10}>
              {r} km
            </text>
          </g>
        ))}
        <text x={C} y={14} textAnchor="middle" fill="#94a3b8" fontSize={10}>
          N
        </text>
        {pts.map(({ s, x, y, w }) => (
          <g key={s.id}>
            <circle
              cx={x}
              cy={y}
              r={4 + w * 16}
              fill={s.simulatedStale ? '#c084fc' : TONE[freshness(s.ageHours)]}
              fillOpacity={w > 0 ? 0.9 : 0.35}
              stroke={s.grade === 'lowcost' ? '#e2e8f0' : 'none'}
              strokeDasharray="2 2"
            >
              <title>
                {s.name}: {km(s.distances[g.id]!)} away, {s.ageLabel}
                {w > 0 ? `, ${Math.round(w * 100)}% of the estimate` : ', not used'}
              </title>
            </circle>
          </g>
        ))}
        <rect x={C - 7} y={C - 7} width={14} height={14} rx={3} fill="#f8fafc" />
        <text x={C} y={C + 22} textAnchor="middle" fill="#f8fafc" fontSize={11} fontWeight={600}>
          {g.name}
        </text>
      </svg>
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
          <Dot c="#c084fc" /> simulated quiet
        </span>
        <span>Bigger dot = more weight</span>
      </figcaption>
    </figure>
  );
}

const Dot = ({ c }: { c: string }) => (
  <span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c }} />
);

export default StationMap;
