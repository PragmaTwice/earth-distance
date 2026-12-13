import { describe, expect, it } from 'vitest';
import {
  computeSimulationState,
  MOON_DIST_DEFAULT_KM,
  ROCHE_LIMIT_KM,
  SUN_DIST_DEFAULT_AU,
} from './physics';

describe('Planetary physics simulation model', () => {
  it('models modern Earth as temperate, habitable, with ~15°C surface temp and total eclipses', () => {
    const state = computeSimulationState({
      sunDistanceAU: SUN_DIST_DEFAULT_AU,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });

    expect(state.surfaceTempC).toBeGreaterThan(10);
    expect(state.surfaceTempC).toBeLessThan(20);
    expect(state.habitabilityScore).toBeGreaterThanOrEqual(92);
    expect(state.oceanLevel).toBeGreaterThan(0.95);
    expect(state.iceCoverage).toBeGreaterThan(0.04);
    expect(state.iceCoverage).toBeLessThan(0.25);
    expect(state.coastalTideMeters).toBeCloseTo(2.0, 1);
    expect(state.eclipseType).toBe('total');
    expect(state.regime).toBe('habitable');
    expect(state.rocheDisintegration).toBe(0);
  });

  it('triggers Snowball Earth with high albedo at 1.65 AU', () => {
    const state = computeSimulationState({
      sunDistanceAU: 1.65,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });

    expect(state.surfaceTempC).toBeLessThan(-35);
    expect(state.iceCoverage).toBeGreaterThan(0.95);
    expect(state.bondAlbedo).toBeGreaterThan(0.55);
    expect(state.regime).toBe('snowball');
  });

  it('triggers Runaway Greenhouse with boiled oceans near Venus orbit (0.72 AU)', () => {
    const state = computeSimulationState({
      sunDistanceAU: 0.72,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });

    expect(state.surfaceTempC).toBeGreaterThan(140);
    expect(state.surfaceTempC).toBeLessThan(400);
    expect(state.oceanLevel).toBeLessThan(0.05);
    expect(state.steamShroud).toBeGreaterThan(0.7);
    expect(state.regime).toBe('runaway_greenhouse');
  });

  it('triggers Molten Inferno and atmospheric stripping at 0.30 AU', () => {
    const state = computeSimulationState({
      sunDistanceAU: 0.3,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });

    expect(state.surfaceTempC).toBeGreaterThan(500);
    expect(state.magmaCoverage).toBeGreaterThan(0.5);
    expect(state.atmosphereStripping).toBeGreaterThan(0.7);
    expect(state.regime).toBe('molten_inferno');
  });

  it('obeys inverse-cube tidal amplification for close Moon and triggers Mega-Tides', () => {
    const modern = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });
    const halfDist = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: MOON_DIST_DEFAULT_KM / 2,
    });
    const closeMoon = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: 50000,
    });

    expect(halfDist.lunarTideRatio).toBeCloseTo(modern.lunarTideRatio * 8, 1);
    expect(closeMoon.coastalTideMeters).toBeGreaterThan(300);
    expect(closeMoon.isWithinRocheLimit).toBe(false);
    expect(closeMoon.regime).toBe('mega_tides');
  });

  it('shatters the Moon into a planetary ring inside the Roche limit while keeping 1 AU Earth temperate', () => {
    const state = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: ROCHE_LIMIT_KM - 3500,
    });

    expect(state.isWithinRocheLimit).toBe(true);
    expect(state.rocheDisintegration).toBeGreaterThan(0.85);
    expect(state.eclipseType).toBe('ring_shadow');
    expect(state.regime).toBe('roche_rings');
    expect(state.surfaceTempC).toBeGreaterThan(5);
    expect(state.iceCoverage).toBeLessThan(0.35);
    expect(state.oceanLevel).toBeGreaterThan(0.9);
    expect(state.volcanicActivity).toBeLessThan(0.15);
    expect(state.coastalTideMeters).toBeLessThan(1.5);
    expect(state.tidalBulgeVisual).toBeLessThan(0.05);
  });

  it('destabilizes axial tilt and changes eclipses when the Moon recedes far away', () => {
    const annularState = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: 480000,
    });
    const chaoticState = computeSimulationState({
      sunDistanceAU: 1.0,
      moonDistanceKm: 1100000,
    });

    expect(annularState.eclipseType).toBe('annular');
    expect(annularState.axialChaos).toBeLessThan(0.1);
    expect(chaoticState.axialChaos).toBeGreaterThan(0.85);
    expect(chaoticState.regime).toBe('chaotic_axis');
  });

  it('produces localized English and Chinese narratives cleanly', () => {
    const enState = computeSimulationState(
      { sunDistanceAU: SUN_DIST_DEFAULT_AU, moonDistanceKm: MOON_DIST_DEFAULT_KM },
      'en'
    );
    const zhState = computeSimulationState(
      { sunDistanceAU: SUN_DIST_DEFAULT_AU, moonDistanceKm: MOON_DIST_DEFAULT_KM },
      'zh'
    );

    expect(enState.regimeLabel).toBe('Goldilocks Earth');
    expect(zhState.regimeLabel).toBe('黄金宜居地球');
    expect(enState.headline).toMatch(/[A-Za-z]/);
  });
});
