/** Shared data shapes. The live ingest (DynamoDB) and the recorded demo episode both produce an `AirSnapshot`. */

export type SensorGrade = 'reference' | 'lowcost';

export interface StationReading {
  /** Station-reported timestamp (ISO, UTC). Never the ingest time. */
  t: string;
  /** PM2.5 µg/m³ as reported (before any humidity correction). */
  pm25: number;
  /** Relative humidity at the sensor (%), if the sensor reports it. */
  rh?: number;
}

export interface Station {
  id: string;
  name: string;
  lat: number;
  lon: number;
  grade: SensorGrade;
  provider?: string;
  /**
   * Replay only: hours between a reading's timestamp and when it becomes
   * visible. Live data needs none (it simply arrives late); the recorded
   * episode uses the delay measured on the live CPCB feed.
   */
  latencyHours?: number;
  readings: StationReading[];
}

/** One forecast/analysis hour from the model (Open-Meteo, CAMS-based). */
export interface ModelHour {
  t: string;
  pm25: number;
  pm10?: number;
  temp?: number;
  rh?: number;
  /** km/h */
  windSpeed?: number;
  /** Direction the wind blows FROM, degrees. */
  windDir?: number;
  /** metres */
  visibility?: number;
  /** boundary-layer height, metres */
  blh?: number;
  /** temperature at 850 hPa, °C */
  t850?: number;
}

export interface ModelSeries {
  /** `lat,lon` key, 4 dp. */
  key: string;
  lat: number;
  lon: number;
  hours: ModelHour[];
}

export interface Ground {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface AirSnapshot {
  stations: Station[];
  /** Model series at every ground and station location, keyed by `locKey(lat, lon)`. */
  models: Record<string, ModelSeries>;
}

export interface EvidenceItem {
  kind: 'station' | 'model';
  stationId?: string;
  label: string;
  /** Normalised weight, 0..1. */
  weight: number;
  distanceKm?: number;
  ageHours?: number;
  upwind?: 'upwind' | 'downwind' | 'crosswind' | 'calm';
  timeShifted?: boolean;
  /** PM2.5 this source contributes (µg/m³), after time-shift/correction. */
  pm25: number;
  reason: string;
}

export type Grade = 'A' | 'B' | 'C' | 'D';

export interface Estimate {
  groundId: string;
  t: string;
  /** Median PM2.5, µg/m³. */
  median: number;
  /** 80% interval, µg/m³. */
  lo80: number;
  hi80: number;
  /** log-space mean and sd. */
  mu: number;
  sigma: number;
  pSafe: number;
  threshold: number;
  grade: Grade;
  gradeReason: string;
  evidence: EvidenceItem[];
}
