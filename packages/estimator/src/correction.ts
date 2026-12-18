/**
 * Humidity correction for low-cost optical PM2.5 sensors (PurpleAir-type).
 * Foggy winter air swells particles and makes these sensors over-read.
 *
 * US EPA correction used on the AirNow Fire and Smoke Map: Barkjohn et al.
 * 2021 (AMT 14, 4617) with the 2022/2023 extension for high concentrations.
 * VERIFICATION STATUS: pending. Coefficients written from the published
 * equation and to be checked against:
 *  - https://amt.copernicus.org/articles/14/4617/2021/
 *  - https://www.epa.gov/air-sensor-toolbox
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
