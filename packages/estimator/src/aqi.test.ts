import { describe, expect, it } from 'vitest';
import { pm25ToAqi } from './aqi.js';
import { epaLowCostCorrection } from './correction.js';

describe('AQI scales', () => {
  it('NAQI categories at band edges', () => {
    expect(pm25ToAqi(0).aqi).toBe(0);
    expect(pm25ToAqi(30).band.name).toBe('Good');
    expect(pm25ToAqi(45).band.name).toBe('Satisfactory');
    expect(pm25ToAqi(60).aqi).toBe(100);
    expect(pm25ToAqi(75).band.name).toBe('Moderate');
    expect(pm25ToAqi(100).band.name).toBe('Poor');
    expect(pm25ToAqi(200).band.name).toBe('Very Poor');
    expect(pm25ToAqi(300).band.name).toBe('Severe');
    expect(pm25ToAqi(900)).toMatchObject({ aqi: 500, beyondIndex: true });
  });

  it('US EPA (2024) categories', () => {
    expect(pm25ToAqi(9.0, 'US_EPA').aqi).toBe(50);
    expect(pm25ToAqi(35.4, 'US_EPA').aqi).toBe(100);
    expect(pm25ToAqi(55.4, 'US_EPA').aqi).toBe(150);
    expect(pm25ToAqi(100, 'US_EPA').band.name).toBe('Unhealthy');
    expect(pm25ToAqi(250, 'US_EPA').band.name).toBe('Hazardous');
  });

  it('AQI is monotonic in concentration', () => {
    for (const std of ['NAQI', 'US_EPA'] as const) {
      let prev = -1;
      for (let c = 0; c <= 400; c += 0.5) {
        const a = pm25ToAqi(c, std).aqi;
        expect(a).toBeGreaterThanOrEqual(prev);
        prev = a;
      }
    }
  });
});

describe('low-cost sensor correction', () => {
  it('lowers readings and lowers them more in humid air', () => {
    expect(epaLowCostCorrection(100, 50)).toBeLessThan(100);
    expect(epaLowCostCorrection(100, 95)).toBeLessThan(epaLowCostCorrection(100, 50));
  });

  it('is continuous across the piecewise boundaries', () => {
    for (const edge of [30, 50, 210, 260]) {
      const below = epaLowCostCorrection(edge - 1e-6, 60);
      const above = epaLowCostCorrection(edge + 1e-6, 60);
      expect(Math.abs(above - below)).toBeLessThan(0.01);
    }
  });

  it('never goes negative', () => {
    expect(epaLowCostCorrection(0, 100)).toBe(0);
  });
});
