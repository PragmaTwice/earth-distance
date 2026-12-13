export const SURFACE_SKY_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SURFACE_SKY_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uSunDir;
  uniform float uIceCoverage;
  uniform float uSteamShroud;
  uniform float uVolcanic;
  uniform float uMagma;
  uniform float uAtmoStripping;
  uniform float uCloudCoverage;
  uniform float uEclipseFactor;
  uniform float uSolarIrradianceNorm;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = clamp(dir.y, 0.0, 1.0);
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);

    // Base habitable sky colors
    vec3 zenithBlue = vec3(0.08, 0.28, 0.66);
    vec3 horizonBlue = vec3(0.56, 0.78, 0.96);

    // Snowball / frigid polar sky
    vec3 zenithIce = vec3(0.10, 0.20, 0.36);
    vec3 horizonIce = vec3(0.68, 0.82, 0.92);

    // Runaway Greenhouse / Venusian dense amber sky
    vec3 zenithVenus = vec3(0.42, 0.22, 0.06);
    vec3 horizonVenus = vec3(0.92, 0.56, 0.20);

    // Molten Inferno / Stripped dark crimson ash sky
    vec3 zenithInferno = vec3(0.06, 0.03, 0.04);
    vec3 horizonInferno = vec3(0.65, 0.18, 0.06);

    // Dim outer-solar brightness attenuation
    float solarDim = clamp(0.42 + 0.62 * pow(uSolarIrradianceNorm, 0.32), 0.28, 1.35);

    vec3 zenith = mix(zenithBlue, zenithIce, uIceCoverage * 0.85);
    vec3 horizon = mix(horizonBlue, horizonIce, uIceCoverage * 0.85);

    zenith = mix(zenith, zenithVenus, uSteamShroud);
    horizon = mix(horizon, horizonVenus, uSteamShroud);

    float infernoMix = clamp(max(uMagma * 0.95, uAtmoStripping * 0.85), 0.0, 1.0);
    zenith = mix(zenith, zenithInferno, infernoMix);
    horizon = mix(horizon, horizonInferno, infernoMix);

    // Volcanic ash darkening when close-Moon volcanoes erupt
    zenith = mix(zenith, vec3(0.16, 0.13, 0.14), uVolcanic * 0.5 * (1.0 - infernoMix));
    horizon = mix(horizon, vec3(0.48, 0.32, 0.24), uVolcanic * 0.45 * (1.0 - infernoMix));

    zenith *= solarDim;
    horizon *= solarDim;

    // Dramatic 360° Eclipse Twilight!
    vec3 eclipseZenith = vec3(0.015, 0.025, 0.075);
    vec3 eclipseHorizon = vec3(0.45, 0.22, 0.14);
    zenith = mix(zenith, eclipseZenith, uEclipseFactor * 0.92);
    horizon = mix(horizon, eclipseHorizon, uEclipseFactor * 0.78);

    float horizonCurve = pow(1.0 - y, 2.6);
    vec3 sky = mix(zenith, horizon, horizonCurve);

    // Warm Mie sun scattering glow around the Sun
    float sunGlowTight = pow(sunDot, 22.0) * 0.45;
    float sunGlowWide = pow(sunDot, 4.0) * 0.24;
    vec3 sunScatterCol = mix(vec3(1.0, 0.92, 0.75), vec3(1.0, 0.62, 0.22), max(uSteamShroud, infernoMix));
    sky += sunScatterCol * (sunGlowTight + sunGlowWide) * (1.0 - uEclipseFactor * 0.75) * clamp(solarDim, 0.35, 1.5);

    // Procedural high-altitude clouds projected onto sky dome
    if (dir.y > 0.01) {
      vec2 cloudUv = dir.xz / (dir.y + 0.24) * 1.45 + vec2(uTime * 0.018, uTime * 0.006);
      float c = fbm(cloudUv);
      float low = mix(0.68, 0.24, uCloudCoverage);
      float high = mix(0.92, 0.66, uCloudCoverage);
      float cloudMask = smoothstep(low, high, c);
      cloudMask = mix(cloudMask, 0.72 + 0.28 * c, uSteamShroud * 0.85);
      cloudMask *= smoothstep(0.01, 0.18, dir.y) * (1.0 - uAtmoStripping * 0.85);

      vec3 cloudCol = mix(vec3(0.96, 0.98, 1.0), vec3(0.95, 0.72, 0.38), uSteamShroud);
      cloudCol = mix(cloudCol, vec3(0.35, 0.26, 0.25), uVolcanic * 0.55);
      cloudCol *= (0.45 + 0.65 * solarDim) * (1.0 - uEclipseFactor * 0.72);
      // Warm sun-rim silver lining on clouds
      cloudCol += sunScatterCol * pow(sunDot, 6.0) * 0.35 * (1.0 - uEclipseFactor * 0.8);

      sky = mix(sky, cloudCol, clamp(cloudMask * 0.85, 0.0, 0.92));
    }

    // Stars peek through during Total Eclipse, stripped atmosphere, or dim outer-solar sky!
    float starVisibility = clamp(
      max(uEclipseFactor * 0.95, max(uAtmoStripping * 0.85, smoothstep(0.32, 0.10, uSolarIrradianceNorm) * 0.75)),
      0.0,
      1.0
    ) * smoothstep(0.06, 0.32, dir.y) * (1.0 - uSteamShroud * 0.9);

    if (starVisibility > 0.02) {
      vec2 starGrid = floor(dir.xz / max(0.15, dir.y + 0.1) * 95.0);
      float sRand = hash21(starGrid);
      if (sRand > 0.982) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + sRand * 120.0);
        sky += vec3(0.88, 0.94, 1.0) * starVisibility * twinkle * 0.95;
      }
    }

    // Subtle below-horizon ground bounce
    if (dir.y < 0.0) {
      sky = mix(horizon, horizon * 0.35, smoothstep(0.0, -0.35, dir.y));
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export const SURFACE_TERRAIN_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SURFACE_TERRAIN_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform vec3 uVolcanoPos;
  uniform float uWaterLevel;
  uniform float uIceCoverage;
  uniform float uOceanLevel;
  uniform float uVegetation;
  uniform float uDesert;
  uniform float uVolcanic;
  uniform float uMagma;
  uniform float uTidalBulge;
  uniform float uEclipseFactor;
  uniform float uSolarIrradianceNorm;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.13 + vec2(3.1, -2.4);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    float y = vWorldPos.y;
    float slope = 1.0 - clamp(N.y, 0.0, 1.0);
    float nDetail = fbm(vWorldPos.xz * 0.14);
    float nFine = noise2(vWorldPos.xz * 0.9);

    // 1. Base biomes by elevation & slope
    vec3 drySeabed = mix(vec3(0.44, 0.36, 0.27), vec3(0.62, 0.56, 0.46), nDetail);
    vec3 sandCol = vec3(0.76, 0.67, 0.48) * (0.9 + 0.18 * nFine);
    vec3 lushGrass = mix(vec3(0.14, 0.38, 0.14), vec3(0.24, 0.48, 0.19), nDetail);
    vec3 dryGrass = mix(vec3(0.54, 0.47, 0.26), vec3(0.66, 0.51, 0.32), nDetail);
    vec3 desertRock = mix(vec3(0.64, 0.42, 0.25), vec3(0.48, 0.31, 0.21), nDetail);
    vec3 alpineRock = mix(vec3(0.32, 0.33, 0.36), vec3(0.48, 0.46, 0.45), nDetail);

    vec3 meadow = mix(dryGrass, lushGrass, clamp(uVegetation * 1.15, 0.0, 1.0));
    meadow = mix(meadow, desertRock, smoothstep(0.35, 0.95, uDesert) * 0.78);

    // Underwater / dried bay floor below y = 0.2
    vec3 col = mix(drySeabed, sandCol, smoothstep(-1.4, 0.6, y));
    // Sandy beach to coastal meadow
    col = mix(col, meadow, smoothstep(0.95, 2.35, y + (nDetail - 0.5) * 0.8));
    // Steep cliffs and high rocky peaks
    float rockMask = clamp(smoothstep(0.22, 0.52, slope) + smoothstep(10.5, 16.5, y) * 0.75, 0.0, 1.0);
    col = mix(col, alpineRock, rockMask);

    // Wet coastal shoreline band right near active water level
    if (uOceanLevel > 0.15) {
      float wetBand = smoothstep(uWaterLevel + 1.1, uWaterLevel - 0.1, y) * smoothstep(uWaterLevel - 2.2, uWaterLevel + 0.1, y);
      col *= mix(1.0, 0.62, wetBand * uOceanLevel);
      // Crashing tidal surge foam line on shore during Mega-Tides
      float foamLine = smoothstep(0.55, 0.0, abs(y - uWaterLevel)) * (0.25 + 0.75 * uTidalBulge) * smoothstep(0.35, 0.75, nFine);
      col = mix(col, vec3(0.88, 0.95, 1.0), foamLine * uOceanLevel * (1.0 - uIceCoverage * 0.8));
    }

    // 2. Dynamic Snowline (crowns alpine peaks normally, descends to sea level in Ice Age / Snowball Earth!)
    float snowLine = mix(17.5, -2.5, smoothstep(0.04, 0.86, uIceCoverage));
    snowLine += (nDetail - 0.5) * 2.8 + slope * 4.2 * (1.0 - smoothstep(0.65, 0.95, uIceCoverage));
    float snowMask = smoothstep(snowLine - 1.4, snowLine + 1.4, y);
    snowMask = max(snowMask, smoothstep(0.92, 0.99, uIceCoverage));
    snowMask *= (1.0 - smoothstep(0.05, 0.35, uMagma));
    vec3 snowCol = mix(vec3(0.86, 0.93, 0.99), vec3(0.97, 0.99, 1.0), nDetail);
    col = mix(col, snowCol, snowMask);

    // 3. Scorched Basalt & Volcanic Lava Rivers!
    float scorch = clamp(uMagma * 1.15 + uVolcanic * 0.35, 0.0, 1.0);
    col = mix(col, vec3(0.11, 0.09, 0.09), smoothstep(0.18, 0.85, scorch) * 0.88);

    // Volcano cone caldera + flowing magma streams cascading down the volcano slopes
    float distVolc = length(vWorldPos.xz - uVolcanoPos.xz);
    float angleVolc = atan(vWorldPos.z - uVolcanoPos.z, vWorldPos.x - uVolcanoPos.x);
    float lavaChannel = pow(0.5 + 0.5 * sin(angleVolc * 7.0 + nDetail * 5.2), 6.0);
    float volcanoFlow = smoothstep(22.0, 2.5, distVolc) * lavaChannel * smoothstep(3.0, 14.0, y);
    float craterGlow = smoothstep(4.2, 1.0, distVolc) * smoothstep(16.0, 20.5, y);

    // Global molten cracks in dried bay floor & ground during Molten Inferno
    float cracks = smoothstep(0.72 - uMagma * 0.32, 0.88, 1.0 - abs(fbm(vWorldPos.xz * 0.16 + vec2(uTime * 0.04, 0.0)) * 2.0 - 1.0));
    float magmaLake = smoothstep(0.5, 0.95, uMagma) * smoothstep(0.8, -1.8, y) * (0.5 + 0.5 * nDetail);

    float lavaIntensity = clamp(
      max((volcanoFlow * 0.9 + craterGlow * 1.4) * max(uVolcanic, uMagma), max(cracks * uMagma * 1.1, magmaLake)),
      0.0,
      1.0
    );

    // 4. Lighting & Atmospheric Distance Fog
    vec3 L = normalize(uSunDir);
    float ndotl = max(dot(N, L), 0.0);
    float solarLight = clamp(0.45 + 0.72 * pow(uSolarIrradianceNorm, 0.32), 0.3, 1.55) * (1.0 - uEclipseFactor * 0.82);

    vec3 skyAmb = mix(vec3(0.22, 0.32, 0.46), uFogColor * 0.55, 0.6) * (0.35 + 0.65 * (1.0 - uEclipseFactor * 0.75));
    vec3 sunTint = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.95, 0.85), clamp(uSolarIrradianceNorm, 0.0, 1.0));
    vec3 lit = col * (skyAmb + sunTint * ndotl * 1.12 * solarLight);

    // Emissive molten lava glow
    float pulse = 0.82 + 0.18 * sin(uTime * 3.0 + distVolc * 0.7);
    vec3 lavaCol = mix(vec3(0.95, 0.18, 0.02), vec3(1.0, 0.78, 0.24), lavaIntensity * pulse);
    lit = mix(lit, lavaCol * 1.6, lavaIntensity);

    // Exponential distance fog blending mountains softly into horizon
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * (0.0052 + uMagma * 0.002 + uVolcanic * 0.003), 1.6));
    lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 0.92));

    gl_FragColor = vec4(lit, 1.0);
  }
`;

export const SURFACE_OCEAN_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWaterLevel;
  uniform float uWaveAmp;
  uniform float uIceFreeze;

  varying vec3 vWorldPos;
  varying float vWaveCrest;
  varying vec3 vApproxNormal;

  void main() {
    vec3 pos = position;
    float mobility = 1.0 - smoothstep(0.45, 0.92, uIceFreeze);

    // Multi-directional coastal swells + rolling shoreward mega-tide waves
    float w1 = sin(pos.z * 0.24 - uTime * 1.9 + sin(pos.x * 0.12) * 0.8);
    float w2 = sin(pos.x * 0.38 + pos.z * 0.28 - uTime * 2.5) * 0.55;
    float w3 = cos(pos.x * 0.72 - pos.z * 0.64 + uTime * 3.2) * 0.25;
    // Sharpened rolling crest for dramatic Mega-Tide waves
    float rolling = pow(0.5 + 0.5 * w1, 2.2) * 2.0 - 0.7;

    float h = (rolling * 0.62 + w2 * 0.26 + w3 * 0.12) * uWaveAmp * mobility;
    pos.y = uWaterLevel + h;

    // Analytic approximate gradient for crisp wave normal highlights
    float dhdx = (cos(pos.x * 0.38 + pos.z * 0.28 - uTime * 2.5) * 0.21 - sin(pos.x * 0.72 - pos.z * 0.64 + uTime * 3.2) * 0.18) * uWaveAmp * mobility;
    float dhdz = (cos(pos.z * 0.24 - uTime * 1.9) * 0.30 + cos(pos.x * 0.38 + pos.z * 0.28 - uTime * 2.5) * 0.15) * uWaveAmp * mobility;
    vApproxNormal = normalize(vec3(-dhdx, 1.0, -dhdz));

    vWaveCrest = clamp((rolling * 0.6 + w2 * 0.4) * smoothstep(0.15, 2.6, uWaveAmp), 0.0, 1.0);

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SURFACE_OCEAN_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uFogColor;
  uniform float uIceFreeze;
  uniform float uOceanLevel;
  uniform float uTidalBulge;
  uniform float uSteamShroud;
  uniform float uEclipseFactor;
  uniform float uSolarIrradianceNorm;

  varying vec3 vWorldPos;
  varying float vWaveCrest;
  varying vec3 vApproxNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    if (uOceanLevel < 0.03) discard;

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 ML = normalize(uMoonDir);

    // Fine animated water micro-ripples
    float n1 = noise2(vWorldPos.xz * 0.75 + vec2(uTime * 0.55, -uTime * 0.42));
    float n2 = noise2(vWorldPos.xz * 1.9 - vec2(uTime * 0.75, uTime * 0.35));
    float mobility = 1.0 - smoothstep(0.45, 0.92, uIceFreeze);

    vec3 N = normalize(vApproxNormal + vec3((n1 - 0.5) * 0.24, 0.0, (n2 - 0.5) * 0.24) * mobility);

    // Fresnel sky reflection + deep marine color
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 deepSea = vec3(0.02, 0.14, 0.30);
    vec3 shallowTurquoise = vec3(0.05, 0.38, 0.50);
    float bayNear = smoothstep(55.0, 6.0, length(vWorldPos.xz));
    vec3 waterBase = mix(deepSea, shallowTurquoise, bayNear * 0.7);
    waterBase = mix(waterBase, uFogColor * 0.85, clamp(fresnel * 0.72, 0.0, 0.82));

    // Sparkling solar glitter path across the ocean bay
    vec3 H = normalize(L + V);
    float sunSpec = pow(max(dot(N, H), 0.0), 92.0) * 1.65 * (1.0 - uEclipseFactor * 0.92) * (1.0 - uSteamShroud * 0.75);
    vec3 sunGlintCol = mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.65, 0.25), uSteamShroud);

    // Cool silver moonlight shimmer path on the water
    vec3 HM = normalize(ML + V);
    float moonSpec = pow(max(dot(N, HM), 0.0), 48.0) * 0.38 * (1.0 - uSteamShroud * 0.8);

    // Roaring white tidal wave foam crests
    float foamNoise = noise2(vWorldPos.xz * 1.45 - vec2(0.0, uTime * 1.2));
    float foam = smoothstep(0.28, 0.85, vWaveCrest * (0.65 + 0.65 * foamNoise) + uTidalBulge * 0.25 * smoothstep(0.62, 0.9, foamNoise));
    waterBase = mix(waterBase, vec3(0.88, 0.96, 1.0), foam * 0.85 * mobility);

    // Sea ice freeze-over in Ice Age / Snowball Earth!
    float icePattern = noise2(vWorldPos.xz * 0.22) * 0.6 + noise2(vWorldPos.xz * 0.85) * 0.4;
    float iceMask = smoothstep(0.95 - uIceFreeze * 1.05, 1.08 - uIceFreeze * 0.92, icePattern);
    iceMask = max(iceMask, smoothstep(0.86, 0.97, uIceFreeze));
    // Ice crack fissures
    float crack = smoothstep(0.06, 0.0, abs(noise2(vWorldPos.xz * 0.36) - 0.5));
    vec3 seaIce = mix(vec3(0.80, 0.92, 0.99), vec3(0.32, 0.56, 0.76), crack * 0.65);

    float solarDim = clamp(0.42 + 0.65 * pow(uSolarIrradianceNorm, 0.32), 0.28, 1.4) * (1.0 - uEclipseFactor * 0.82);
    vec3 col = waterBase * (0.28 + 0.78 * solarDim) + sunGlintCol * sunSpec + vec3(0.75, 0.88, 1.0) * moonSpec;
    col = mix(col, seaIce * (0.35 + 0.75 * solarDim), iceMask);

    // Horizon atmospheric fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * 0.0062, 1.65));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.95));

    float alpha = clamp(smoothstep(0.03, 0.22, uOceanLevel) * mix(0.92, 1.0, iceMask), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const SURFACE_RING_ARCH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SURFACE_RING_ARCH_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uRingMap;
  uniform float uOpacity;
  uniform float uSteamShroud;
  uniform float uEclipseFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    if (uOpacity < 0.01) discard;
    vec4 tex = texture2D(uRingMap, vec2(vUv.x, 0.5));

    // Fade gently near the horizon through atmospheric haze
    float elevFade = smoothstep(-4.0, 22.0, vWorldPos.y);

    // Iconic Earth shadow notch cut cleanly across the upper-right sweep of the planetary ring arch!
    float azimuth = atan(vWorldPos.x, -vWorldPos.z);
    float shadowNotch = smoothstep(0.08, 0.22, abs(azimuth - 0.34));
    float lit = mix(0.16, 1.32, shadowNotch);

    // Warm golden-ivory sunlit silicate ring tint with strong daytime legibility
    vec3 col = tex.rgb * vec3(1.06, 1.01, 0.94) * lit * (1.0 - uSteamShroud * 0.6);
    float alpha = pow(tex.a, 0.72) * uOpacity * elevFade * (1.0 - uSteamShroud * 0.7) * (0.85 + 0.15 * uEclipseFactor);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

export const SURFACE_MOON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = normalize(position);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SURFACE_MOON_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uMoonMap;
  uniform vec3 uPhaseLightDir;
  uniform vec3 uSkyTint;
  uniform float uDaytimeHaze;
  uniform float uEclipseProgress;
  uniform float uTidalStress;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vec4 tex = texture2D(uMoonMap, vUv);
    vec3 albedo = tex.rgb;

    // Crisp crater bump shading
    vec2 texel = vec2(1.0 / 512.0, 1.0 / 256.0);
    float hL = texture2D(uMoonMap, vUv - vec2(texel.x, 0.0)).a;
    float hR = texture2D(uMoonMap, vUv + vec2(texel.x, 0.0)).a;
    float hD = texture2D(uMoonMap, vUv - vec2(0.0, texel.y)).a;
    float hU = texture2D(uMoonMap, vUv + vec2(0.0, texel.y)).a;

    vec3 N = normalize(vWorldNormal);
    vec3 upRef = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec3 bumpedN = normalize(N + (T * (hL - hR) + B * (hD - hU)) * 3.4);

    float ndotl = smoothstep(-0.08, 0.14, dot(bumpedN, normalize(uPhaseLightDir)));

    // In daytime blue sky, Earth's foreground atmosphere adds sky-blue scatter across the Moon's shadowed side
    // (making the Moon look authentically pale & translucent like the real daytime Moon instead of a black hole!).
    // During a Solar Eclipse, uEclipseProgress -> 1 turns it into a crisp backlit New Moon silhouette!
    vec3 litMoon = albedo * vec3(1.04, 1.02, 0.98) * (0.08 + 1.18 * ndotl);
    vec3 skyBlend = uSkyTint * uDaytimeHaze * (1.0 - uEclipseProgress * 0.96);
    vec3 col = mix(skyBlend + litMoon * 0.88, litMoon * (1.0 - uEclipseProgress * 0.94), max(ndotl * (1.0 - uEclipseProgress * 0.85), uEclipseProgress));

    // Glowing molten tidal-stress fracture cracks as Moon approaches the Roche Limit!
    if (uTidalStress > 0.01) {
      float crackPattern = abs(sin(vLocalPos.x * 19.0 + vLocalPos.y * 13.0) * cos(vLocalPos.z * 17.0 - vLocalPos.x * 11.0));
      float crack = smoothstep(0.20 * uTidalStress, 0.01, crackPattern);
      float pulse = 0.8 + 0.2 * sin(uTime * 5.0 + vLocalPos.y * 10.0);
      vec3 magma = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.80, 0.25), crack);
      col = mix(col, magma * 1.85 * pulse, crack * uTidalStress);
    }

    gl_FragColor = vec4(col, uOpacity);
  }
`;

