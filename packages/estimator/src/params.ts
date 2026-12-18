/**
 * Estimator parameters. Defaults are hand-set starting points; the Tier 2
 * leave-one-out backtest overwrites them (stored as CONFIG/PARAMS in DynamoDB).
 * All sigmas are in log-space, i.e. on y = ln(PM2.5 + 1).
 */
export interface EstimatorParams {
  /** Model prior sd after bias correction. ~0.55 ≈ a factor of 1.7 either way. */
  sigmaModel: number;
  /** Irreducible sd of a perfect co-located reference station. */
  sigma0: number;
  /** Extra sd per km of separation. */
  kDistPerKm: number;
  /** Extra sd per hour of staleness (after time-shifting). */
  kTimePerHour: number;
  /** Extra sd by sensor grade. */
  sigmaGrade: { reference: number; lowcost: number };
  /** Extra sd by wind geometry. */
  sigmaWind: { upwind: number; crosswind: number; downwind: number; calm: number };
  /** Wind below this (km/h) counts as calm. */
  calmWindKmh: number;
  /** Max |time-shift| applied to a stale reading, log units (ln 2 = factor of 2). */
  maxShift: number;
  /** Exclusion limits. */
  maxDistanceKm: number;
  maxAgeHours: number;
  /** Keep only the K best stations: neighbouring stations share errors, so more is not proportionally better. */
  maxStations: number;
  /**
   * Error correlation between stations. With n equally good sources the fused
   * variance is inflated by (1 + rho·(n−1))/n relative to a single source
   * rather than 1/n, so piling on nearby monitors does not fake certainty.
   */
  rho: number;
  /** Floor on fused sd. */
  sigmaFloor: number;
  /** Hours of history used for model bias correction. */
  biasWindowHours: number;
  /** Grade thresholds (see gradeFor). Ages are "reported X ago" at the data's as-of time. */
  gradeA: { maxKm: number; maxAgeHours: number; minWeight: number };
  gradeB: { maxKm: number; maxAgeHours: number; minStationShare: number };
  gradeC: { minStationShare: number };
}

/**
 * sigmaModel, sigma0, kDistPerKm and kTimePerHour were tuned by leave-one-out
 * on the recorded Delhi episode (scripts/tune-params.ts → config/params.tuned.json):
 * 80% bands cover the truth 80% / 77% / 79% of the time at +0 / +3 / +6 h, versus
 * 38–42% for the first hand-set guess (0.55 / 0.12 / 0.045 / 0.06), which was
 * badly overconfident. Delhi PM2.5 differs by up to 2× between monitors 1–2 km
 * apart, hence the large distance term.
 */
export const DEFAULT_PARAMS: EstimatorParams = {
  sigmaModel: 0.75,
  sigma0: 0.4,
  kDistPerKm: 0.15,
  kTimePerHour: 0.15,
  sigmaGrade: { reference: 0, lowcost: 0.2 },
  sigmaWind: { upwind: 0, crosswind: 0.06, downwind: 0.12, calm: 0.1 },
  calmWindKmh: 3,
  maxShift: Math.LN2,
  maxDistanceKm: 25,
  maxAgeHours: 12,
  maxStations: 5,
  rho: 0.3,
  sigmaFloor: 0.08,
  biasWindowHours: 24,
  // CPCB data typically arrives ~2 h after the hour it describes, so "fresh" here means ≤ 3 h.
  gradeA: { maxKm: 2, maxAgeHours: 3, minWeight: 0.5 },
  gradeB: { maxKm: 6, maxAgeHours: 5, minStationShare: 0.4 },
  gradeC: { minStationShare: 0.15 },
};

export function withParams(over?: Partial<EstimatorParams>): EstimatorParams {
  return {
    ...DEFAULT_PARAMS,
    ...over,
    sigmaGrade: { ...DEFAULT_PARAMS.sigmaGrade, ...over?.sigmaGrade },
    sigmaWind: { ...DEFAULT_PARAMS.sigmaWind, ...over?.sigmaWind },
    gradeA: { ...DEFAULT_PARAMS.gradeA, ...over?.gradeA },
    gradeB: { ...DEFAULT_PARAMS.gradeB, ...over?.gradeB },
    gradeC: { ...DEFAULT_PARAMS.gradeC, ...over?.gradeC },
  };
}
