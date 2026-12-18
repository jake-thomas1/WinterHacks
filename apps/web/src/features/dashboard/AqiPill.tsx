import { onColor } from '../../app/format';

export interface AqiInfo {
  value: number;
  category: string;
  color: string;
  beyondIndex: boolean;
}

/** AQI category pill: standard AQI colour plus the category name in text. */
export function AqiPill({ aqi, standard }: { aqi: AqiInfo | null; standard: 'NAQI' | 'US_EPA' }) {
  if (!aqi) return <span className="text-xs text-haze-400">AQI unavailable</span>;
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ background: aqi.color, color: onColor(aqi.color) }}
    >
      {aqi.category} · {standard === 'NAQI' ? 'AQI' : 'US AQI'} {aqi.beyondIndex ? `${aqi.value}+` : aqi.value}
    </span>
  );
}

export default AqiPill;
