const R_KM = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance, km (haversine). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Initial bearing from point 1 to point 2, degrees clockwise from north. */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export const angleDiff = (a: number, b: number): number => {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
};

export type WindRelation = 'upwind' | 'crosswind' | 'downwind' | 'calm';

/**
 * Is the station upwind of the ground? Wind direction is where the wind blows
 * FROM. The station is upwind when it lies in that direction from the ground,
 * i.e. the air passing the station reaches the ground next.
 */
export function windRelation(
  ground: { lat: number; lon: number },
  station: { lat: number; lon: number },
  windFromDeg: number | undefined,
  windKmh: number | undefined,
  calmKmh: number,
): WindRelation {
  if (windFromDeg === undefined || windKmh === undefined || windKmh < calmKmh) return 'calm';
  const toStation = bearingDeg(ground.lat, ground.lon, station.lat, station.lon);
  const off = angleDiff(toStation, windFromDeg);
  if (off <= 45) return 'upwind';
  if (off >= 135) return 'downwind';
  return 'crosswind';
}

export const locKey = (lat: number, lon: number): string => `${lat.toFixed(4)},${lon.toFixed(4)}`;
