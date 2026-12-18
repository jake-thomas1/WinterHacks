/**
 * AQI scales for PM2.5.
 *
 * Sources and verification status (checked 18 Dec 2026):
 *  - US EPA, VERIFIED against the 2024 PM NAAQS AQI fact sheet (effective 6 May 2024):
 *    https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf
 *    Good 0.0–9.0, Moderate 9.1–35.4, USG 35.5–55.4, Unhealthy 55.5–125.4,
 *    Very Unhealthy 125.5–225.4, Hazardous 225.5+ (301+). The fact sheet gives no
 *    upper end for Hazardous; we anchor 325.4 = 500 per EPA's 2024 Technical
 *    Assistance Document for AQI reporting (not re-checked here).
 *    Bands are joined at the upper breakpoint (e.g. 9.0) so the scale is continuous
 *    for unrounded estimates; EPA's official procedure truncates PM2.5 to 0.1 first.
 *  - CPCB NAQI, NOT YET VERIFIED: https://cpcb.nic.in/National-Air-Quality-Index/
 *    could not be opened from the dev container (the site serves an incomplete TLS
 *    certificate chain). Values are the published NAQI PM2.5 (24-h) breakpoints
 *    0–30 / 31–60 / 61–90 / 91–120 / 121–250 / 250+; the Severe upper anchor
 *    (380 = 500) is a convention for interpolation only. TODO: check in a browser.
 * NAQI is defined on 24-hour averages and US AQI on 24-hour (NowCast for
 * hourly reporting); we apply them to hourly estimates as an *indicative*
 * category, and the UI says so.
 */

export interface AqiBand {
  name: string;
  /** Concentration range, µg/m³. */
  cLo: number;
  cHi: number;
  /** Index range. */
  iLo: number;
  iHi: number;
  color: string;
  /** General, cautious wording. Not medical advice. */
  advice: string;
}

export type AqiStandard = 'NAQI' | 'US_EPA';

export const NAQI_PM25: AqiBand[] = [
  { name: 'Good', cLo: 0, cHi: 30, iLo: 0, iHi: 50, color: '#00b050', advice: 'Minimal impact. A good time for practice.' },
  { name: 'Satisfactory', cLo: 30, cHi: 60, iLo: 50, iHi: 100, color: '#92d050', advice: 'Minor breathing discomfort for sensitive people.' },
  { name: 'Moderate', cLo: 60, cHi: 90, iLo: 100, iHi: 200, color: '#ffff00', advice: 'Breathing discomfort for people with asthma or heart or lung conditions. Sensitive players should consider lighter drills.' },
  { name: 'Poor', cLo: 90, cHi: 120, iLo: 200, iHi: 300, color: '#ff9900', advice: 'Breathing discomfort on prolonged exposure. Consider reducing prolonged or heavy exertion.' },
  { name: 'Very Poor', cLo: 120, cHi: 250, iLo: 300, iHi: 400, color: '#ff0000', advice: 'Respiratory illness on prolonged exposure. Consider avoiding heavy exertion outdoors.' },
  { name: 'Severe', cLo: 250, cHi: 380, iLo: 400, iHi: 500, color: '#c00000', advice: 'Affects healthy people too. Consider moving practice indoors.' },
];

export const US_EPA_PM25: AqiBand[] = [
  { name: 'Good', cLo: 0, cHi: 9.0, iLo: 0, iHi: 50, color: '#00e400', advice: 'Air quality is satisfactory.' },
  { name: 'Moderate', cLo: 9.0, cHi: 35.4, iLo: 50, iHi: 100, color: '#ffff00', advice: 'Unusually sensitive people should consider reducing prolonged or heavy exertion.' },
  { name: 'Unhealthy for Sensitive Groups', cLo: 35.4, cHi: 55.4, iLo: 100, iHi: 150, color: '#ff7e00', advice: 'Sensitive groups should reduce prolonged or heavy exertion.' },
  { name: 'Unhealthy', cLo: 55.4, cHi: 125.4, iLo: 150, iHi: 200, color: '#ff0000', advice: 'Everyone should consider reducing prolonged or heavy exertion.' },
  { name: 'Very Unhealthy', cLo: 125.4, cHi: 225.4, iLo: 200, iHi: 300, color: '#8f3f97', advice: 'Everyone should avoid prolonged or heavy exertion.' },
  { name: 'Hazardous', cLo: 225.4, cHi: 325.4, iLo: 300, iHi: 500, color: '#7e0023', advice: 'Everyone should avoid all physical activity outdoors.' },
];

export const AQI_GUIDANCE_LINKS: Record<AqiStandard, string> = {
  NAQI: 'https://cpcb.nic.in/National-Air-Quality-Index/',
  US_EPA: 'https://www.airnow.gov/aqi/aqi-basics/',
};

export function bandsFor(std: AqiStandard): AqiBand[] {
  return std === 'NAQI' ? NAQI_PM25 : US_EPA_PM25;
}

export interface AqiResult {
  aqi: number;
  band: AqiBand;
  /** True when the concentration is above the top of the scale. */
  beyondIndex: boolean;
}

/** Piecewise-linear interpolation within the band (continuous bands, no rounding gaps). */
export function pm25ToAqi(pm25: number, std: AqiStandard = 'NAQI'): AqiResult {
  const bands = bandsFor(std);
  const c = Math.max(0, pm25);
  const top = bands[bands.length - 1]!;
  if (c > top.cHi) return { aqi: top.iHi, band: top, beyondIndex: true };
  const band = bands.find((b) => c <= b.cHi) ?? top;
  const aqi = band.iLo + ((band.iHi - band.iLo) * (c - band.cLo)) / (band.cHi - band.cLo);
  return { aqi: Math.round(aqi), band, beyondIndex: false };
}
