/**
 * Solar elevation (degrees) from the low-precision formulae in the
 * Astronomical Almanac (accurate to ~0.01° for 1950–2050), which is far more
 * than enough to decide whether there is light for cricket.
 */
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function solarElevationDeg(date: Date, lat: number, lon: number): number {
  const d = date.getTime() / 86_400_000 + 2440587.5 - 2451545.0;
  const g = rad((357.529 + 0.98560028 * d) % 360);
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = rad(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const e = rad(23.439 - 0.00000036 * d);
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmstHours = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = rad(gmstHours * 15 + lon) - ra;
  const el = Math.asin(Math.sin(rad(lat)) * Math.sin(dec) + Math.cos(rad(lat)) * Math.cos(dec) * Math.cos(ha));
  return deg(el);
}
