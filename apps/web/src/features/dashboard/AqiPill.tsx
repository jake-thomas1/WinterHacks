import type { CSSProperties } from 'react';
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
    <span className="air-level" style={{ '--severity': aqi.color } as CSSProperties}>
      {aqi.category} · {standard === 'NAQI' ? 'AQI' : 'US AQI'} {aqi.beyondIndex ? `${aqi.value}+` : aqi.value}
    </span>
  );
}

export default AqiPill;
