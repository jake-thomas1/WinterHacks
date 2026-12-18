/**
 * Humidity correction for low-cost optical PM2.5 sensors (PurpleAir-type).
 * Foggy winter air swells particles and makes these sensors over-read.
 *
 * US EPA "extended U.S.-wide correction" used on the AirNow Fire and Smoke Map
 * (https://www.epa.gov/air-sensor-toolbox/technical-approaches-sensor-data-airnow-fire-and-smoke-map).
 *  - Base equation (< 30 µg/m³ and the RH term) VERIFIED against Barkjohn et al.
 *    2021, AMT 14, 4617, Eq. 10: PM2.5 = 0.524 × PA_cf1 − 0.0862 × RH + 5.75,
 *    PA = mean of the A and B channels (cf_1), RH in %.
 *    https://amt.copernicus.org/articles/14/4617/2021/
 *  - High-concentration pieces (≥ 30 µg/m³) from Barkjohn et al. 2022, Sensors 22,
 *    9669, NOT re-checked here (mdpi.com is not reachable from the dev container);
 *    unit tests confirm the pieces join continuously.
 *
 * Caveat: this equation was derived for PurpleAir (Plantower PMS5003). The
 * low-cost sensors near Delhi on OpenAQ are mostly AirGradient (also PMS5003-based),
 * so it is an approximation there; we also give low-cost sensors a larger
 * variance, and the leave-one-out tuning is done on reference monitors only.
 *
 * Input: the sensor's cf_1 PM2.5 (µg/m³) and RH (%). If the sensor has no RH
 * we use the model RH at its location.
 */
export function epaLowCostCorrection(pa: number, rh: number): number {
  const RH = Math.min(100, Math.max(0, rh));
  let y: number;
  if (pa < 30) {
    y = 0.524 * pa - 0.0862 * RH + 5.75;
  } else if (pa < 50) {
    const f = pa / 20 - 3 / 2;
    y = (0.786 * f + 0.524 * (1 - f)) * pa - 0.0862 * RH + 5.75;
  } else if (pa < 210) {
    y = 0.786 * pa - 0.0862 * RH + 5.75;
  } else if (pa < 260) {
    const f = pa / 50 - 21 / 5;
    y =
      (0.69 * f + 0.786 * (1 - f)) * pa -
      0.0862 * RH * (1 - f) +
      2.966 * f +
      5.75 * (1 - f) +
      8.84e-4 * pa * pa * f;
  } else {
    y = 2.966 + 0.69 * pa + 8.84e-4 * pa * pa;
  }
  return Math.max(0, y);
}
