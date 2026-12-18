/**
 * Small numeric helpers. Everything in the estimator works in log-space:
 *   y = ln(PM2.5 + 1)
 * because PM2.5 concentrations are roughly lognormal.
 */

export const toLog = (pm25: number): number => Math.log(Math.max(pm25, 0) + 1);
export const fromLog = (y: number): number => Math.max(Math.exp(y) - 1, 0);

/**
 * Standard normal CDF. Abramowitz & Stegun 7.1.26 erf approximation
 * (max abs error ~1.5e-7), which is far below our modelling error.
 */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
