export const SUN_DIST_DEFAULT_AU = 1.0;
export const SUN_DIST_MIN_AU = 0.25;
export const SUN_DIST_MAX_AU = 3.2;

export const MOON_DIST_DEFAULT_KM = 384400;
export const MOON_DIST_MIN_KM = 12000;
export const MOON_DIST_MAX_KM = 1200000;

/** Fluid Roche limit for the Earth-Moon system (~2.44 * R_earth * (rho_e / rho_m)^(1/3)) */
export const ROCHE_LIMIT_KM = 18470;
export const AU_IN_KM = 149597870.7;

const SOLAR_CONSTANT_W_M2 = 1361;
const STEFAN_BOLTZMANN = 5.670374419e-8;

export type SimulationLocale = 'en' | 'zh';

export type PlanetRegime =
  | 'habitable'
  | 'tropical'
  | 'ice_age'
  | 'snowball'
  | 'moist_greenhouse'
  | 'runaway_greenhouse'
  | 'molten_inferno'
  | 'mega_tides'
  | 'roche_rings'
  | 'chaotic_axis';

export type EclipseType = 'total' | 'annular' | 'transit' | 'ring_shadow';

export interface SimulationParams {
  /** Sun-Earth distance in Astronomical Units (AU). Modern Earth = 1.0 */
  sunDistanceAU: number;
  /** Earth-Moon distance in kilometers. Modern Moon = 384,400 km */
  moonDistanceKm: number;
}

export interface SimulationState {
  params: SimulationParams;

  // Core orbital & radiative quantities
  sunDistanceMillionKm: number;
  moonDistanceLD: number;
  solarIrradianceWm2: number;
  bondAlbedo: number;
  greenhouseDeltaC: number;
  tidalHeatingDeltaC: number;
  surfaceTempC: number;
  yearLengthDays: number;
  moonOrbitPeriodDays: number;
  dayLengthHours: number;

  // Tidal & Roche mechanics
  lunarTideRatio: number;
  solarTideRatio: number;
  totalTideRatio: number;
  coastalTideMeters: number;
  /** 0..1 normalized visual tidal bulge intensity for 3D shader */
  tidalBulgeVisual: number;
  /** 0 = intact Moon, 0..1 = fracturing & forming rings, 1 = full planetary ring */
  rocheDisintegration: number;
  isWithinRocheLimit: boolean;

  // Axial tilt & eclipse geometry
  axialTiltDeg: number;
  axialChaos: number;
  sunAngularDeg: number;
  moonAngularDeg: number;
  eclipseType: EclipseType;

  // Visual / environmental biome fractions (0..1)
  iceCoverage: number;
  oceanLevel: number;
  vegetationCoverage: number;
  desertFraction: number;
  volcanicActivity: number;
  magmaCoverage: number;
  cloudCoverage: number;
  /** 0 = crisp white clouds, 1 = dense golden Venusian steam shroud */
  steamShroud: number;
  /** 0 = intact atmosphere, 1 = severely stripped by solar wind */
  atmosphereStripping: number;
  cityLightsIntensity: number;

  // Summary classification & educational narrative
  habitabilityScore: number;
  regime: PlanetRegime;
  regimeLabel: string;
  biosphereLabel: string;
  headline: string;
  explanation: string;
  warnings: string[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure, deterministic planetary physics & climate model.
 * Combines Stefan-Boltzmann radiative balance, ice-albedo positive feedback,
 * water-vapor runaway greenhouse, inverse-cube tidal mechanics, Roche limit
 * tidal disruption, and lunar axial stabilization.
 */
export function computeSimulationState(
  rawParams: SimulationParams,
  locale: SimulationLocale = 'zh'
): SimulationState {
  const sunDistanceAU = clamp(rawParams.sunDistanceAU, SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
  const moonDistanceKm = clamp(rawParams.moonDistanceKm, MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);

  const sunDistanceMillionKm = (sunDistanceAU * AU_IN_KM) / 1e6;
  const moonDistanceLD = moonDistanceKm / MOON_DIST_DEFAULT_KM;

  // 1. Solar Irradiance (Inverse-Square Law)
  const solarIrradianceWm2 = SOLAR_CONSTANT_W_M2 / (sunDistanceAU * sunDistanceAU);

  // 2. Orbital Periods (Kepler's Third Law)
  const yearLengthDays = Math.pow(sunDistanceAU, 1.5) * 365.25;
  const moonOrbitPeriodDays = Math.pow(moonDistanceLD, 1.5) * 27.322;

  // 3. Roche Limit Disintegration
  // Moon begins visibly cracking around 21,500 km and fully shatters into a ring below 16,200 km
  const isWithinRocheLimit = moonDistanceKm < ROCHE_LIMIT_KM;
  const rocheDisintegration = smoothstep(20500, 15500, moonDistanceKm);

  // 4. Tidal Forces (Inverse-Cube Law)
  // Once the Moon disperses into an axisymmetric ring, coherent directional lunar tides vanish completely
  const intactMassFactor = Math.pow(1 - rocheDisintegration, 3.5);
  const lunarTideRatio = Math.pow(MOON_DIST_DEFAULT_KM / moonDistanceKm, 3) * intactMassFactor;
  const solarTideRatio = Math.pow(1.0 / sunDistanceAU, 3);

  // Modern Earth tide is ~68.5% lunar + ~31.5% solar
  const totalTideRatio = 0.685 * lunarTideRatio + 0.315 * solarTideRatio;
  // Modern average coastal spring/mean tidal range ~2.0 m
  const coastalTideMeters = 2.0 * totalTideRatio;

  // Visual bulge uses compressed logarithmic scaling so both 5x and 1000x tides look dramatic without breaking geometry
  const tidalBulgeVisual = clamp(Math.log10(Math.max(1, totalTideRatio)) / 3.1, 0, 1);

  // 5. Tidal Heating & Volcanism
  // Moderate tidal flexing starts below ~65,000 km and intensifies dramatically just outside the Roche limit,
  // then subsides sharply once the Moon disperses into an axisymmetric ring.
  const closeMoonVolcanic =
    smoothstep(65000, 20000, moonDistanceKm) * (1 - rocheDisintegration * 0.94);
  const tidalHeatingDeltaC = Math.pow(closeMoonVolcanic, 1.8) * 32;

  // 6. Ring Shadow Cooling (equatorial ring casts a seasonal shadow band, gently cooling global mean by ~3°C)
  const ringShadowCoolingC = rocheDisintegration * 3.0;

  // 7. Iterative Radiative-Climate Equilibrium Solver (Ice-Albedo + Greenhouse Feedback)
  // Start near an initial guess from irradiance so feedback converges smoothly without jarring jumps
  let tempC = 15 + (1 / Math.sqrt(sunDistanceAU) - 1) * 180;
  let bondAlbedo = 0.3;
  let greenhouseDeltaC = 33;

  for (let i = 0; i < 16; i++) {
    // Ice cover responds to temperature: ~9% at 15°C, expanding rapidly below 0°C -> Snowball Earth
    const iceFrac = clamp(
      0.08 + 0.92 * smoothstep(14, -22, tempC),
      0.0,
      1.0
    );

    // Thick bright clouds appear during moist/runaway greenhouse (48°C..320°C), raising albedo like Venus (~0.68)
    // At extreme lava temperatures (>480°C), clouds evaporate/strip, exposing dark scorched crust/magma
    const steamCloudBoost =
      smoothstep(46, 145, tempC) * (1 - smoothstep(420, 720, tempC));

    bondAlbedo = clamp(
      0.29 + iceFrac * 0.34 + steamCloudBoost * 0.25 - smoothstep(420, 820, tempC) * 0.16,
      0.13,
      0.74
    );

    // Radiative equilibrium temperature without greenhouse
    const tEqKelvin = Math.pow(
      (solarIrradianceWm2 * (1 - bondAlbedo)) / (4 * STEFAN_BOLTZMANN),
      0.25
    );
    const tEqC = tEqKelvin - 273.15;

    // Greenhouse effect:
    // Cold/Snowball Earth has dry air -> weaker water-vapor greenhouse (~14..33°C)
    // Moist-to-Runaway Greenhouse kicks in above ~36°C (Cretaceous at 28°C remained stable; Venus at 0.72 AU runs away!)
    // Inside 0.50 AU, massive CO2/silicate-vapor outgassing + intense subsolar scorching drive molten crust temps (>650°C)
    const dryColdPenalty = smoothstep(5, -45, tempC) * 19;
    const runawayBoost = smoothstep(36, 115, tempC) * 245;
    const innerScorchBoost = smoothstep(0.52, 0.25, sunDistanceAU) * 620;
    const volcanicCO2Boost = Math.pow(closeMoonVolcanic, 1.5) * 14;
    greenhouseDeltaC = Math.max(8, 33 - dryColdPenalty + runawayBoost + innerScorchBoost + volcanicCO2Boost);

    const nextTempC = tEqC + greenhouseDeltaC + tidalHeatingDeltaC - ringShadowCoolingC;
    tempC = tempC * 0.45 + nextTempC * 0.55;
  }

  const surfaceTempC = tempC;

  // 8. Axial Tilt & Day Length (Lunar Stabilization & Angular Momentum Context)
  // Closer Moon correlates with faster Earth rotation (early Earth ~6–12h day); further Moon -> slower spin
  const dayLengthHours = clamp(
    24 * Math.pow(clamp(moonDistanceLD, 0.12, 2.2), 0.48),
    6.5,
    42
  );

  // Without a close-enough Moon (>520,000 km), secular planetary resonances destabilize Earth's obliquity
  const axialChaos = smoothstep(500000, 1050000, moonDistanceKm);
  const axialTiltDeg = 23.44 + axialChaos * 28.0; // Mean excursion envelope shown to user

  // 9. Apparent Angular Sizes & Eclipse Classification
  const sunAngularDeg = 0.533 / sunDistanceAU;
  const moonAngularDeg =
    rocheDisintegration > 0.65 ? 0 : 0.518 * (MOON_DIST_DEFAULT_KM / moonDistanceKm);

  let eclipseType: EclipseType;
  if (rocheDisintegration > 0.65) {
    eclipseType = 'ring_shadow';
  } else if (moonAngularDeg >= sunAngularDeg * 0.95) {
    eclipseType = 'total';
  } else if (moonAngularDeg >= sunAngularDeg * 0.28) {
    eclipseType = 'annular';
  } else {
    eclipseType = 'transit';
  }

  // 10. Visual Surface & Atmospheric Parameters
  const iceCoverage = clamp(
    0.09 * smoothstep(26, 12, surfaceTempC) + 0.91 * smoothstep(8, -22, surfaceTempC),
    0,
    1
  );

  // Oceans boil off between 78°C and 145°C (higher boiling point under thick steam pressure)
  const oceanLevel = clamp(1 - smoothstep(78, 150, surfaceTempC), 0, 1);

  // Solar scorching & tidal volcanism
  const solarMagma = smoothstep(420, 820, surfaceTempC);
  const volcanicActivity = clamp(
    Math.max(closeMoonVolcanic * 0.92, solarMagma, smoothstep(260, 620, surfaceTempC) * 0.65),
    0,
    1
  );
  const magmaCoverage = clamp(solarMagma * 0.9 + closeMoonVolcanic * 0.42, 0, 1);

  // Atmospheric stripping by extreme solar wind & thermal escape
  const atmosphereStripping = smoothstep(0.55, 0.27, sunDistanceAU);

  // Clouds & steam shroud
  const steamShroud =
    smoothstep(42, 130, surfaceTempC) * (1 - smoothstep(450, 760, surfaceTempC));
  const coldCloudDrop = smoothstep(-5, -55, surfaceTempC) * 0.68;
  const cloudCoverage = clamp(
    (0.48 - coldCloudDrop + steamShroud * 0.52) * (1 - atmosphereStripping * 0.85),
    0.04,
    0.98
  );

  // Vegetation & deserts
  const tempForLife =
    smoothstep(-12, 8, surfaceTempC) * (1 - smoothstep(32, 62, surfaceTempC));
  const tideSurvival = 1 - smoothstep(18, 220, coastalTideMeters);
  const ringMeteorPenalty =
    rocheDisintegration > 0.1 && rocheDisintegration < 0.95 ? 0.5 : rocheDisintegration * 0.25;
  const vegetationCoverage = clamp(
    tempForLife * oceanLevel * (0.25 + 0.75 * tideSurvival) * (1 - volcanicActivity * 0.8) * (1 - axialChaos * 0.35) * (1 - ringMeteorPenalty),
    0,
    1
  );

  const desertFraction = clamp(
    smoothstep(20, 58, surfaceTempC) * (1 - magmaCoverage) +
      (1 - oceanLevel) * (1 - magmaCoverage) * 0.85,
    0,
    1
  );

  // 11. Habitability Score (0..100)
  const tempScore =
    surfaceTempC >= 5 && surfaceTempC <= 24
      ? 1.0
      : surfaceTempC < 5
      ? Math.exp(-Math.pow((5 - surfaceTempC) / 22, 2))
      : Math.exp(-Math.pow((surfaceTempC - 24) / 26, 2));

  const oceanScore = oceanLevel;
  const tideScore = clamp(1 - smoothstep(12, 180, coastalTideMeters), 0.05, 1);
  const volcanicScore = clamp(1 - volcanicActivity * 1.15, 0, 1);
  const atmoScore = clamp(1 - atmosphereStripping * 1.1, 0, 1);
  const axisScore = 1 - axialChaos * 0.28;
  const rocheScore = 1 - rocheDisintegration * 0.38;

  const rawHabitability =
    100 *
    (0.42 * tempScore + 0.18 * oceanScore + 0.16 * tideScore + 0.12 * volcanicScore + 0.12 * atmoScore) *
    (0.25 + 0.75 * tempScore) *
    (0.15 + 0.85 * oceanScore) *
    axisScore *
    rocheScore;

  const habitabilityScore = Math.round(clamp(rawHabitability, 0, 100));

  // Night-side city lights reflect advanced human civilization survival
  const cityLightsIntensity = clamp(smoothstep(38, 82, habitabilityScore), 0, 1);

  // 12. Regime Classification & Educational Narrative
  const { regime, regimeLabel, biosphereLabel, headline, explanation, warnings } =
    classifyRegime(
      {
        sunDistanceAU,
        moonDistanceKm,
        surfaceTempC,
        iceCoverage,
        oceanLevel,
        coastalTideMeters,
        rocheDisintegration,
        isWithinRocheLimit,
        volcanicActivity,
        axialChaos,
        habitabilityScore,
        steamShroud,
        atmosphereStripping,
      },
      locale
    );

  return {
    params: { sunDistanceAU, moonDistanceKm },
    sunDistanceMillionKm,
    moonDistanceLD,
    solarIrradianceWm2,
    bondAlbedo,
    greenhouseDeltaC,
    tidalHeatingDeltaC,
    surfaceTempC,
    yearLengthDays,
    moonOrbitPeriodDays,
    dayLengthHours,
    lunarTideRatio,
    solarTideRatio,
    totalTideRatio,
    coastalTideMeters,
    tidalBulgeVisual,
    rocheDisintegration,
    isWithinRocheLimit,
    axialTiltDeg,
    axialChaos,
    sunAngularDeg,
    moonAngularDeg,
    eclipseType,
    iceCoverage,
    oceanLevel,
    vegetationCoverage,
    desertFraction,
    volcanicActivity,
    magmaCoverage,
    cloudCoverage,
    steamShroud,
    atmosphereStripping,
    cityLightsIntensity,
    habitabilityScore,
    regime,
    regimeLabel,
    biosphereLabel,
    headline,
    explanation,
    warnings,
  };
}

interface ClassifyInput {
  sunDistanceAU: number;
  moonDistanceKm: number;
  surfaceTempC: number;
  iceCoverage: number;
  oceanLevel: number;
  coastalTideMeters: number;
  rocheDisintegration: number;
  isWithinRocheLimit: boolean;
  volcanicActivity: number;
  axialChaos: number;
  habitabilityScore: number;
  steamShroud: number;
  atmosphereStripping: number;
}

function classifyRegime(
  s: ClassifyInput,
  locale: SimulationLocale
): {
  regime: PlanetRegime;
  regimeLabel: string;
  biosphereLabel: string;
  headline: string;
  explanation: string;
  warnings: string[];
} {
  const isEn = locale === 'en';
  const warnings: string[] = [];

  if (s.isWithinRocheLimit) {
    warnings.push(
      isEn
        ? 'Inside fluid Roche limit (18,470 km): tidal shear shatters the Moon into a planetary ring'
        : '已越过流体洛希极限 (18,470 km)：月球被潮汐力撕裂成行星环'
    );
  } else if (s.coastalTideMeters > 50) {
    warnings.push(
      isEn
        ? `Extreme Mega-Tides: coastal tidal surges reach ${Math.round(s.coastalTideMeters)} m`
        : `极端超级潮汐：沿海潮差高达 ${Math.round(s.coastalTideMeters)} 米`
    );
  }
  if (s.volcanicActivity > 0.35) {
    warnings.push(
      isEn
        ? 'Intense tidal/thermal volcanism: crustal melting and global eruptions'
        : '剧烈潮汐/热能地质活动：地壳熔融与全球火山喷发'
    );
  }
  if (s.atmosphereStripping > 0.35) {
    warnings.push(
      isEn
        ? "Severe solar-wind stripping: Earth's atmosphere is ionizing and escaping into space"
        : '强烈太阳风剥蚀：地球大气正被电离并吹向太空'
    );
  }
  if (s.axialChaos > 0.35) {
    warnings.push(
      isEn
        ? "Lunar stabilization lost: Earth's axial tilt wobbles chaotically, triggering extreme seasons"
        : '月球引力稳定失效：地球自转轴倾角陷入混沌摆动，四季极端化'
    );
  }
  if (s.surfaceTempC > 100 && s.surfaceTempC < 450) {
    warnings.push(
      isEn
        ? 'Runaway greenhouse: liquid oceans have boiled away into thick steam'
        : '失控温室效应：液态海洋已彻底沸腾蒸发'
    );
  }
  if (s.iceCoverage > 0.85) {
    warnings.push(
      isEn
        ? 'Ice-albedo positive feedback locked in: planet frozen into Snowball Earth'
        : '冰雪反照率正反馈锁死：全球进入“雪球地球”冰封态'
    );
  }

  // Priority classification
  if (s.surfaceTempC >= 420) {
    return {
      regime: 'molten_inferno',
      regimeLabel: isEn ? 'Molten Inferno' : '熔岩炼狱',
      biosphereLabel: isEn ? 'Sterile (Silicate Magma Crust)' : '生命绝迹（硅酸盐熔融）',
      headline: isEn
        ? "Scorched by a looming Sun, Earth's crust melts into glowing magma seas"
        : '灼热恒星近在咫尺，地壳化作翻涌的岩浆海',
      explanation: isEn
        ? 'Solar irradiance surges by the inverse-square law while fierce solar wind strips away water vapor and air. Surface rock melts under hundreds to over a thousand degrees Celsius, turning Earth into a Hadean-like lava world.'
        : '太阳辐射按距离平方反比暴增，强烈太阳风将大气层与水汽剥离殆尽。地表岩石在数百至上千摄氏度高温下熔融，形成类似早期冥古宙或系外熔岩行星的炼狱景象。',
      warnings,
    };
  }

  if (s.surfaceTempC >= 115) {
    return {
      regime: 'runaway_greenhouse',
      regimeLabel: isEn ? 'Runaway Greenhouse' : '失控温室（金星化）',
      biosphereLabel: isEn ? 'Desiccated · Venusian Hellscape' : '海洋蒸干 · 极端炼狱',
      headline: isEn
        ? "Oceans boil into a choking steam shroud as Earth follows Venus's fate"
        : '海洋沸腾为厚重水汽罩，地球重演金星悲剧',
      explanation: isEn
        ? 'Too close to the Sun, evaporating oceans flood the atmosphere with water vapor—a potent greenhouse gas—triggering runaway warming. Oceans boil dry beneath a dense amber cloud deck.'
        : '当地球过于靠近太阳时，海水蒸发产生的大量水蒸气是最强的温室气体，引发“失控温室正反馈”。海洋彻底蒸干，浓密的琥珀色蒸汽云锁住热量，地表化为焦灼高压沙漠。',
      warnings,
    };
  }

  if (s.rocheDisintegration > 0.55) {
    return {
      regime: 'roche_rings',
      regimeLabel: isEn ? 'Ringed Earth (Roche)' : '洛希环带地球',
      biosphereLabel: isEn
        ? s.habitabilityScore >= 55
          ? 'Ring-Shaded · Frequent Meteors'
          : 'Ring Shadow · Stressed Ecology'
        : s.habitabilityScore >= 55
        ? '星环庇护 · 流星频发'
        : '星环阴影 · 生态承压',
      headline: isEn
        ? 'Torn apart inside the Roche limit, the Moon crowns Earth with Saturn-like rings'
        : '月球在洛希极限内瓦解，地球戴上土星般的璀璨光环',
      explanation: isEn
        ? "Within the fluid Roche limit (~18,470 km), Earth's differential gravity overcomes lunar self-gravity. The Moon shatters into billions of fragments forming an equatorial ring that casts a permanent shadow band and rains meteors."
        : '当地月距离小于流体洛希极限（约 18,470 km）时，地球对月球近端与远端的引力差超过月球自身引力，月球被撕碎为亿万碎块，在赤道上空铺展为壮观行星环，并在地表投下带状阴影与陨石雨。',
      warnings,
    };
  }

  if (s.iceCoverage >= 0.88) {
    return {
      regime: 'snowball',
      regimeLabel: isEn ? 'Snowball Earth' : '雪球地球',
      biosphereLabel: isEn ? 'Sub-Glacial Hydrothermal Microbes' : '冰下深海热泉微生物',
      headline: isEn
        ? 'Ice-albedo positive feedback freezes the oceans from poles to equator'
        : '冰雪反照率正反馈吞噬全球，蔚蓝星球化作银白冰球',
      explanation: isEn
        ? 'Farther from the Sun, polar ice sheets march toward the equator. Bright snow reflects far more sunlight back to space (albedo jumping from 0.30 to 0.62+), accelerating cooling until the entire planet locks in ice.'
        : '远离太阳使辐射骤降，两极冰盖向赤道扩张。洁白的冰雪将大量阳光反射回太空（反照率从 0.30 飙升至 0.62+），进一步加速降温，最终将整颗星球锁死在全面冰封状态。',
      warnings,
    };
  }

  if (s.coastalTideMeters >= 35) {
    return {
      regime: 'mega_tides',
      regimeLabel: isEn ? 'Mega-Tide World' : '超级潮汐世界',
      biosphereLabel: isEn
        ? s.coastalTideMeters > 200
          ? 'Resilient Deep-Ocean Life'
          : 'Inland Highland Ecosystems'
        : s.coastalTideMeters > 200
        ? '极端耐受深海生命'
        : '内陆高地生态圈',
      headline: isEn
        ? 'A colossal Supermoon unleashes hundred-meter tidal walls across the continents'
        : '巨月悬空，潮汐力按距离立方反比暴涨，百米海啸日夜冲刷大陆',
      explanation: isEn
        ? 'Tidal force scales with the inverse cube of lunar distance (1/r³): halving the distance multiplies tides by 8×; bringing the Moon 5× closer amplifies tides 125×, sweeping coastlines twice daily while heating the mantle.'
        : '引潮力与地月距离的立方成反比（1/r³）：地月距离缩半，潮汐力增强至 8 倍；缩至五分之一，潮汐力暴涨 125 倍！剧烈的海水隆起每日两次席卷低地，同时引发强潮汐加热与火山喷发。',
      warnings,
    };
  }

  if (s.surfaceTempC >= 42) {
    return {
      regime: 'moist_greenhouse',
      regimeLabel: isEn ? 'Moist Greenhouse' : '湿润温室（过热危机）',
      biosphereLabel: isEn ? 'Polar Refugia · Evaporating Seas' : '高纬耐热生态 · 海洋蒸发中',
      headline: isEn
        ? 'Equatorial heatwaves surge as dense steam clouds near the runaway tipping point'
        : '热浪席卷赤道，浓密水汽云正在推向失控温室临界点',
      explanation: isEn
        ? 'Above 40°C, moisture floods the stratosphere while tropical continents parch into deserts under thickening bright cloud decks. Moving any closer risks boiling the oceans completely.'
        : '温度突破 40°C 后，水汽加速涌入平流层，赤道地区趋于荒漠化，全球被厚重亮白云层笼罩。若继续靠近太阳，海洋将在失控温室反馈中彻底沸腾。',
      warnings,
    };
  }

  if (s.iceCoverage >= 0.35) {
    return {
      regime: 'ice_age',
      regimeLabel: isEn ? 'Glacial Ice Age' : '大冰期地球',
      biosphereLabel: isEn ? 'Tundra & Equatorial Green Belt' : '耐寒生态与赤道绿带',
      headline: isEn
        ? 'Continental glaciers advance into mid-latitudes, leaving open seas near the equator'
        : '冰川大举南侵至中纬度，液态海洋仅存于赤道暖带',
      explanation: isEn
        ? 'Weaker solar flux cools Earth below freezing across higher latitudes. Massive ice sheets cover half the globe, lowering sea levels and compressing forests and cities into warmer tropical belts.'
        : '太阳辐射减弱令全球气温跌破冰点，大陆冰盖覆盖半个地球，海平面下降。人类文明和植被被迫退缩至相对温和的赤道与低纬度沿海区域。',
      warnings,
    };
  }

  if (s.axialChaos >= 0.45) {
    return {
      regime: 'chaotic_axis',
      regimeLabel: isEn ? 'Chaotic Obliquity' : '失稳倾角地球',
      biosphereLabel: isEn ? 'Extreme Seasons · Unstable Climate' : '极端四季 · 生态动荡',
      headline: isEn
        ? "Without lunar gravitational anchoring, Earth's spin axis swings wildly over time"
        : '失去月球引力锚定，地球自转轴大幅摇摆，气候剧烈震荡',
      explanation: isEn
        ? "Beyond driving tides, the Moon acts as a gyroscope stabilizing Earth's 23.4° axial tilt. Too far away, planetary perturbations send Earth's obliquity swinging wildly, alternating scorching poles with frozen tropics."
        : '月球不仅驱动潮汐，更像一枚陀螺仪稳定着地球 23.4° 的黄赤交角。当月球过于遥远时，行星摄动会令地轴在数万年间大幅倾倒，导致极地炙烤与赤道冰封交替上演。',
      warnings,
    };
  }

  if (s.surfaceTempC >= 25) {
    return {
      regime: 'tropical',
      regimeLabel: isEn ? 'Hothouse Tropical Earth' : '热带温室地球',
      biosphereLabel: isEn ? 'Lush Rainforests & Expanding Deserts' : '繁茂热带雨林与广袤沙漠',
      headline: isEn
        ? 'Polar ice caps melt away, reviving a warm Cretaceous-like greenhouse world'
        : '极地冰盖大幅消融，地球重返恐龙时代般的暖湿气候',
      explanation: isEn
        ? 'Slightly closer to the Sun, average temperatures climb to 25–40°C. Polar sea ice nearly vanishes, high latitudes turn lush and forested, and subtropical desert belts expand dramatically.'
        : '略靠近太阳令全球平均气温升至 25–40°C，极地海冰几近消失，海平面上升。高纬度化作繁茂森林，而副热带则扩张为炎热干旱的金色沙海。',
      warnings,
    };
  }

  return {
    regime: 'habitable',
    regimeLabel: isEn ? 'Goldilocks Earth' : '黄金宜居地球',
    biosphereLabel: isEn
      ? s.habitabilityScore >= 80
        ? 'Thriving Civilization · Blue Oasis'
        : 'Stable Liquid-Ocean Biosphere'
      : s.habitabilityScore >= 80
      ? '蔚蓝文明 · 生机勃勃'
      : '稳定液态海洋生态',
    headline: isEn
      ? 'Just-right Sun and Moon distances sustain a rare cosmic oasis of life'
      : '恰到好处的日地与地月距离，孕育出宇宙中罕见的生命绿洲',
    explanation: isEn
      ? "Sitting squarely inside the Sun's habitable zone (~15°C mean temperature), Earth combines liquid oceans, gentle tides, and a Moon-stabilized 23.4° tilt to nurture thriving ecosystems and glowing cities."
      : '地球精准位于太阳系“宜居带”内，平均气温约 15°C，液态海洋、温和潮汐与稳定 23.4° 自转轴共同守护着繁盛的生物圈与璀璨的人类文明。',
    warnings,
  };
}
