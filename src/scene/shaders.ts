export const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = normalize(position);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const EARTH_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uDataMap;
  uniform sampler2D uCloudMap;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonPos;
  uniform float uMoonRadius;
  uniform vec3 uMoonDir;

  // Environmental state uniforms
  uniform float uIceCoverage;
  uniform float uOceanLevel;
  uniform float uVegetation;
  uniform float uDesert;
  uniform float uVolcanic;
  uniform float uMagma;
  uniform float uTidalBulge;
  uniform float uCityLights;
  uniform float uCloudCoverage;
  uniform float uSteamShroud;
  uniform float uAtmoStripping;
  uniform float uRocheDisintegration;
  uniform float uSolarIrradianceNorm;

  // Ring plane transform (Earth equatorial up vector in world space)
  uniform vec3 uEarthUp;
  uniform float uRingInner;
  uniform float uRingOuter;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Computes Moon eclipse shadow factor (1.0 = fully lit, 0.12 = deep umbra)
  float computeEclipseShadow(vec3 worldPos, vec3 sunDir, vec3 moonPos, float moonRad) {
    if (uRocheDisintegration > 0.72 || moonRad <= 0.001) return 1.0;
    vec3 toMoon = moonPos - worldPos;
    float proj = dot(toMoon, sunDir);
    if (proj <= 0.0) return 1.0;
    vec3 closest = toMoon - sunDir * proj;
    float dist = length(closest);
    // Penumbra widens slightly with distance; umbra is tight dark core
    float penumbra = moonRad * 1.45;
    float umbra = moonRad * 0.68;
    float shadow = smoothstep(umbra, penumbra, dist);
    float strength = (1.0 - uRocheDisintegration * 1.35);
    return mix(1.0, mix(0.10, 1.0, shadow), clamp(strength, 0.0, 1.0));
  }

  // Computes shadow cast onto Earth by its equatorial Roche ring system
  float computeRingShadow(vec3 worldPos, vec3 sunDir) {
    if (uRocheDisintegration < 0.04) return 1.0;
    float denom = dot(sunDir, uEarthUp);
    if (abs(denom) < 0.001) return 1.0;
    float t = -dot(worldPos, uEarthUp) / denom;
    if (t <= 0.0) return 1.0;
    vec3 hit = worldPos + sunDir * t;
    float r = length(hit);
    if (r < uRingInner || r > uRingOuter) return 1.0;
    float u = (r - uRingInner) / (uRingOuter - uRingInner);
    float band = 0.55 + 0.45 * sin(u * 48.0) * cos(u * 17.0);
    float gap = 1.0 - 0.8 * exp(-pow((u - 0.56) / 0.035, 2.0));
    float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.86, 1.0, u));
    float opacity = clamp(env * band * gap * uRocheDisintegration * 0.72, 0.0, 0.75);
    return 1.0 - opacity;
  }

  void main() {
    vec4 data = texture2D(uDataMap, vUv);
    float elev = data.r;
    float humidity = data.g;
    float cityMask = data.b;
    float fissure = data.a;

    // Subtle elevation bump normal perturbation for mountain ranges
    vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
    float hL = texture2D(uDataMap, vUv - vec2(texel.x, 0.0)).r;
    float hR = texture2D(uDataMap, vUv + vec2(texel.x, 0.0)).r;
    float hD = texture2D(uDataMap, vUv - vec2(0.0, texel.y)).r;
    float hU = texture2D(uDataMap, vUv + vec2(0.0, texel.y)).r;

    vec3 N = normalize(vWorldNormal);
    vec3 upRef = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);

    float seaLevel = 0.46;
    float isLandBase = smoothstep(seaLevel - 0.008, seaLevel + 0.008, elev);

    // Tidal bulge alignment (both sub-lunar & antipodal sides experience peak high tide!)
    float tideAlign = pow(abs(dot(N, normalize(uMoonDir))), 2.2);
    float tideSurgeHeight = uTidalBulge * 0.115 * tideAlign * uOceanLevel;
    float effectiveSeaLevel = seaLevel + tideSurgeHeight - (1.0 - uOceanLevel) * 0.38;

    float landMask = smoothstep(effectiveSeaLevel - 0.01, effectiveSeaLevel + 0.01, elev);
    float oceanMask = 1.0 - landMask;

    // Apply bump relief primarily on land and exposed dry basins
    float bumpStrength = mix(0.25, 2.8, max(landMask, 1.0 - uOceanLevel));
    vec3 bumpedN = normalize(N + (T * (hL - hR) + B * (hD - hU)) * bumpStrength);

    // --- 1. Ocean & Dry Seabed Color ---
    float depth = clamp((effectiveSeaLevel - elev) / max(0.05, effectiveSeaLevel), 0.0, 1.0);
    vec3 deepOcean = vec3(0.015, 0.085, 0.22);
    vec3 midOcean = vec3(0.03, 0.19, 0.40);
    vec3 shallowOcean = vec3(0.06, 0.44, 0.56);
    vec3 oceanCol = mix(shallowOcean, midOcean, smoothstep(0.0, 0.25, depth));
    oceanCol = mix(oceanCol, deepOcean, smoothstep(0.22, 0.85, depth));

    // Animated roaring foam along mega-tide flood line & bulge crest
    float waveNoise = noise2(vUv * vec2(260.0, 130.0) + vec2(uTime * 0.55, -uTime * 0.2));
    float coastalFlood = smoothstep(seaLevel - 0.03, seaLevel + 0.08, elev) * oceanMask * uTidalBulge;
    float crestFoam = smoothstep(0.55, 0.95, tideAlign) * uTidalBulge * smoothstep(0.42, 0.78, waveNoise) * 0.65;
    float surgeFoam = clamp(coastalFlood * (0.7 + 0.6 * waveNoise) * 1.4 + crestFoam, 0.0, 0.92);
    oceanCol = mix(oceanCol, vec3(0.82, 0.93, 0.98), surgeFoam * uOceanLevel);

    // Desiccated ocean basin (when oceans boil away in Runaway Greenhouse / Inferno)
    vec3 dryBasin = mix(vec3(0.46, 0.36, 0.27), vec3(0.24, 0.17, 0.13), depth);
    vec3 saltFlat = vec3(0.70, 0.63, 0.52);
    dryBasin = mix(dryBasin, saltFlat, smoothstep(0.18, 0.0, depth) * 0.45);
    oceanCol = mix(dryBasin, oceanCol, smoothstep(0.0, 0.35, uOceanLevel));

    // --- 2. Dynamic Land Biomes ---
    float landAlt = clamp((elev - seaLevel) / (1.0 - seaLevel), 0.0, 1.0);
    float absLat = abs(vLocalPos.y);

    vec3 lushForest = vec3(0.09, 0.30, 0.12);
    vec3 temperateGreen = vec3(0.20, 0.39, 0.17);
    vec3 savanna = vec3(0.48, 0.47, 0.24);
    vec3 desertCol = vec3(0.73, 0.58, 0.38);
    vec3 redDesert = vec3(0.62, 0.36, 0.22);
    vec3 highlandRock = vec3(0.38, 0.34, 0.31);
    vec3 alpineSnow = vec3(0.92, 0.95, 0.98);

    // Effective vegetation locally combines map humidity with global vegetation health
    float localGreen = clamp(humidity * (0.25 + 1.15 * uVegetation) - uDesert * 0.58, 0.0, 1.0);
    vec3 aridBlend = mix(desertCol, redDesert, smoothstep(0.35, 0.95, uDesert) * 0.65);
    vec3 bioCol = mix(aridBlend, savanna, smoothstep(0.14, 0.38, localGreen));
    bioCol = mix(bioCol, temperateGreen, smoothstep(0.36, 0.66, localGreen));
    bioCol = mix(bioCol, lushForest, smoothstep(0.64, 0.92, localGreen));

    // Mountain rock & alpine snow
    bioCol = mix(bioCol, highlandRock, smoothstep(0.42, 0.74, landAlt));
    float snowLine = mix(0.96, 0.52, clamp(1.0 - uDesert * 0.9, 0.0, 1.0));
    bioCol = mix(bioCol, alpineSnow, smoothstep(snowLine - 0.08, snowLine + 0.08, landAlt) * (1.0 - uMagma));

    // Combine Ocean + Land
    vec3 surfaceCol = mix(oceanCol, bioCol, landMask);

    // --- 3. Dynamic Polar Ice & Snowball Earth Feedback ---
    // Latitude-driven expansion from poles to equator, organically modulated by elevation & noise
    float iceNoise = (humidity - 0.5) * 0.14 + (elev - 0.46) * 0.22;
    float iceThreshold = 1.04 - uIceCoverage * 1.16;
    float iceMask = smoothstep(iceThreshold - 0.09, iceThreshold + 0.09, absLat + iceNoise);
    // Guarantee full snowball coverage when uIceCoverage approaches 1.0
    iceMask = max(iceMask, smoothstep(0.93, 0.995, uIceCoverage));
    iceMask *= (1.0 - smoothstep(0.05, 0.35, uMagma));

    vec3 seaIceCol = vec3(0.76, 0.89, 0.97);
    vec3 glacialIceCol = vec3(0.92, 0.96, 1.00);
    vec3 iceCol = mix(seaIceCol, glacialIceCol, mix(0.25, 1.0, isLandBase));
    surfaceCol = mix(surfaceCol, iceCol, iceMask);

    // --- 4. Scorched Crust, Volcanic Rifts & Molten Magma ---
    float scorch = clamp(uMagma * 1.15 + uVolcanic * 0.45, 0.0, 1.0);
    vec3 basaltCrust = vec3(0.11, 0.085, 0.08);
    surfaceCol = mix(surfaceCol, basaltCrust, smoothstep(0.15, 0.85, scorch) * 0.88);

    // Animated glowing lava rivers & tidal volcanic fissures (seamless 2-octave rotated noise)
    float lavaPulse = 0.78 + 0.22 * sin(uTime * 2.4 + fissure * 18.0 + vLocalPos.x * 9.0);
    float tidalVolcBoost = mix(1.0, 1.45, tideAlign * uTidalBulge);
    float fissureMask = smoothstep(0.68 - uVolcanic * 0.42 - uMagma * 0.34, 0.88, fissure * tidalVolcBoost);
    // At high magma coverage, former ocean basins fill with organic flowing magma lakes
    vec2 lavaCoord1 = vec2(vLocalPos.x * 9.5 + vLocalPos.z * 6.5, vLocalPos.y * 11.0 - vLocalPos.x * 5.0);
    vec2 lavaCoord2 = vec2(vLocalPos.z * 19.0 - vLocalPos.y * 14.0, vLocalPos.x * 17.0 + vLocalPos.z * 12.0);
    float lavaFlow = noise2(lavaCoord1 + vec2(uTime * 0.14, -uTime * 0.09)) * 0.65
                   + noise2(lavaCoord2 - vec2(uTime * 0.18, uTime * 0.12)) * 0.35;
    float magmaBasin = smoothstep(0.45, 0.92, uMagma) * (1.0 - isLandBase) * (0.42 + 0.58 * lavaFlow);
    float lavaGlow = clamp(max(fissureMask * max(uVolcanic, uMagma), magmaBasin), 0.0, 1.0);

    vec3 lavaColor = mix(vec3(0.92, 0.14, 0.02), vec3(1.0, 0.58, 0.10), smoothstep(0.25, 0.75, lavaGlow * lavaPulse));
    lavaColor = mix(lavaColor, vec3(1.0, 0.94, 0.65), smoothstep(0.72, 1.0, lavaGlow * lavaPulse));

    // --- 5. Lighting, Specular Glint, Eclipse & Ring Shadows ---
    vec3 sunDir = normalize(uSunDir);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndotlRaw = dot(N, sunDir);
    float ndotlBumped = dot(bumpedN, sunDir);
    float diffuse = smoothstep(-0.08, 0.12, ndotlRaw) * max(ndotlBumped, 0.0);

    float eclipseShadow = computeEclipseShadow(vWorldPos, sunDir, uMoonPos, uMoonRadius);
    float ringShadow = computeRingShadow(vWorldPos, sunDir);
    float totalShadow = eclipseShadow * ringShadow;

    // Brightness adapts subtly to solar irradiance (compressed so distant Earth remains legible yet clearly dim)
    float sunBrightness = clamp(0.42 + 0.88 * pow(uSolarIrradianceNorm, 0.32), 0.32, 1.75);
    vec3 sunTint = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.97, 0.92), clamp(uSolarIrradianceNorm, 0.0, 1.0));
    sunTint = mix(sunTint, vec3(1.0, 0.82, 0.62), smoothstep(1.8, 8.0, uSolarIrradianceNorm));

    // Subtle cloud shadow on surface
    vec2 cloudUv = vec2(fract(vUv.x + uTime * 0.0045), vUv.y);
    float cloudSample = texture2D(uCloudMap, cloudUv).r;
    float cloudDensity = smoothstep(1.0 - uCloudCoverage * 0.95, 1.0 - uCloudCoverage * 0.25, cloudSample);
    float cloudShadow = 1.0 - cloudDensity * 0.24 * (1.0 - uSteamShroud * 0.4);

    // Specular ocean glint (only on unfrozen liquid ocean!)
    float waterSpecMask = oceanMask * (1.0 - iceMask) * smoothstep(0.15, 0.75, uOceanLevel) * (1.0 - surgeFoam * 0.7);
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(bumpedN, halfVec), 0.0), 46.0) * waterSpecMask * 0.85 * totalShadow * cloudShadow;

    // Warm twilight terminator scattering
    float terminator = exp(-pow((ndotlRaw + 0.02) / 0.13, 2.0)) * (1.0 - uAtmoStripping * 0.85);
    vec3 twilightCol = mix(vec3(0.95, 0.36, 0.14), vec3(0.95, 0.58, 0.22), uSteamShroud) * terminator * 0.22 * totalShadow;

    // Night-side ambient (very dark navy with slight starlight)
    vec3 nightAmbient = surfaceCol * vec3(0.018, 0.028, 0.055);
    vec3 dayLit = surfaceCol * sunTint * sunBrightness * (0.04 + 0.98 * diffuse * totalShadow * cloudShadow);
    vec3 color = max(nightAmbient, dayLit) + vec3(spec) * sunTint * sunBrightness + twilightCol;

    // Night-side glowing human civilization lights!
    float nightMask = smoothstep(0.12, -0.18, ndotlRaw);
    float cityVis = cityMask * uCityLights * nightMask * (1.0 - iceMask * 0.85) * (1.0 - lavaGlow) * (1.0 - cloudDensity * 0.42);
    vec3 cityGlow = mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.88, 0.56), cityMask) * cityVis * 1.45;
    color += cityGlow;

    // Emissive magma & volcanic fissures shine brilliantly on both day and night sides
    color = mix(color, lavaColor * 1.55, lavaGlow);

    // Subtle atmospheric aerial perspective / limb Fresnel scatter
    float fresnel = pow(1.0 - max(dot(N, viewDir), 0.0), 3.4);
    vec3 atmoTint = mix(vec3(0.24, 0.62, 1.0), vec3(0.62, 0.88, 1.0), uIceCoverage * 0.75);
    atmoTint = mix(atmoTint, vec3(1.0, 0.62, 0.24), uSteamShroud);
    atmoTint = mix(atmoTint, vec3(1.0, 0.28, 0.12), uAtmoStripping * 0.85);
    float atmoDayFactor = smoothstep(-0.25, 0.45, ndotlRaw) * totalShadow;
    float atmoStrength = (0.38 + 0.35 * uSteamShroud) * (1.0 - uAtmoStripping * 0.45);
    color += atmoTint * fresnel * (0.08 + 0.92 * atmoDayFactor) * atmoStrength;

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const TIDE_SHELL_VERTEX_SHADER = /* glsl */ `
  uniform vec3 uMoonDir;
  uniform float uTidalBulge;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBulgeFactor;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 worldN = normalize(mat3(modelMatrix) * normal);
    float align = abs(dot(worldN, normalize(uMoonDir)));
    float bulge = pow(align, 2.2);
    // Subtle traveling wave ripples over the tidal ellipsoid
    float ripple = sin(align * 24.0 - uTime * 3.5) * 0.008 * uTidalBulge;
    float disp = uTidalBulge * (0.145 * bulge + ripple);

    vec3 displaced = position + normal * disp;
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = worldN;
    vBulgeFactor = bulge;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const TIDE_SHELL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uSunDir;
  uniform float uTidalBulge;
  uniform float uOceanLevel;
  uniform float uIceCoverage;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vBulgeFactor;
  varying vec2 vUv;

  void main() {
    float liquidFactor = uOceanLevel * (1.0 - smoothstep(0.65, 0.96, uIceCoverage));
    float visibility = smoothstep(0.18, 0.88, uTidalBulge) * liquidFactor;
    if (visibility < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    float ndotl = smoothstep(-0.15, 0.65, dot(N, L));

    // Animated roaring wave bands concentrated near the tidal bulge maxima
    float bands = 0.5 + 0.5 * sin(vBulgeFactor * 36.0 - uTime * 4.2 + sin(vUv.x * 50.0) * 1.4);
    float crest = smoothstep(0.45, 0.98, vBulgeFactor) * (0.45 + 0.55 * bands);

    vec3 waterCol = mix(vec3(0.06, 0.48, 0.78), vec3(0.75, 0.95, 1.0), crest * 0.85);
    vec3 litCol = waterCol * (0.16 + 0.95 * ndotl);

    float alpha = visibility * (0.10 + 0.34 * vBulgeFactor + 0.25 * fresnel + 0.22 * crest);
    gl_FragColor = vec4(litCol, clamp(alpha, 0.0, 0.68));
  }
`;

export const CLOUD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uCloudMap;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonPos;
  uniform float uMoonRadius;
  uniform float uCloudCoverage;
  uniform float uSteamShroud;
  uniform float uVolcanic;
  uniform float uAtmoStripping;
  uniform float uRocheDisintegration;
  uniform vec3 uEarthUp;
  uniform float uRingInner;
  uniform float uRingOuter;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float computeEclipseShadow(vec3 worldPos, vec3 sunDir, vec3 moonPos, float moonRad) {
    if (uRocheDisintegration > 0.72 || moonRad <= 0.001) return 1.0;
    vec3 toMoon = moonPos - worldPos;
    float proj = dot(toMoon, sunDir);
    if (proj <= 0.0) return 1.0;
    float dist = length(toMoon - sunDir * proj);
    float shadow = smoothstep(moonRad * 0.72, moonRad * 1.48, dist);
    return mix(1.0, mix(0.14, 1.0, shadow), clamp(1.0 - uRocheDisintegration * 1.35, 0.0, 1.0));
  }

  float computeRingShadow(vec3 worldPos, vec3 sunDir) {
    if (uRocheDisintegration < 0.04) return 1.0;
    float denom = dot(sunDir, uEarthUp);
    if (abs(denom) < 0.001) return 1.0;
    float t = -dot(worldPos, uEarthUp) / denom;
    if (t <= 0.0) return 1.0;
    vec3 hit = worldPos + sunDir * t;
    float r = length(hit);
    if (r < uRingInner || r > uRingOuter) return 1.0;
    float u = (r - uRingInner) / (uRingOuter - uRingInner);
    float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.86, 1.0, u));
    return 1.0 - env * uRocheDisintegration * 0.55;
  }

  void main() {
    // Two-layer scrolling cloud field for smooth wind evolution
    vec2 uv1 = vec2(fract(vUv.x + uTime * 0.0045), vUv.y);
    vec2 uv2 = vec2(fract(vUv.x - uTime * 0.0022 + 0.37), clamp(vUv.y + sin(vUv.x * 6.2831) * 0.015, 0.0, 1.0));

    float c1 = texture2D(uCloudMap, uv1).r;
    float c2 = texture2D(uCloudMap, uv2).r;
    float raw = mix(c1, c2, 0.35);

    // Coverage threshold
    float low = mix(0.72, 0.14, uCloudCoverage);
    float high = mix(0.95, 0.58, uCloudCoverage);
    float alpha = smoothstep(low, high, raw);
    // Thick Venusian steam shroud blankets the planet nearly completely
    alpha = mix(alpha, 0.78 + 0.22 * raw, uSteamShroud * 0.9);
    alpha *= (1.0 - uAtmoStripping * 0.88);

    if (alpha < 0.015) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDir);
    float ndotl = dot(N, L);
    float dayFactor = smoothstep(-0.18, 0.24, ndotl);

    float shadow = computeEclipseShadow(vWorldPos, L, uMoonPos, uMoonRadius) * computeRingShadow(vWorldPos, L);

    vec3 normalCloud = vec3(0.96, 0.98, 1.0);
    vec3 steamCloud = mix(vec3(0.95, 0.78, 0.44), vec3(0.84, 0.52, 0.20), raw);
    vec3 ashCloud = vec3(0.45, 0.38, 0.36);

    vec3 cloudCol = mix(normalCloud, steamCloud, uSteamShroud);
    cloudCol = mix(cloudCol, ashCloud, uVolcanic * 0.48 * (1.0 - uSteamShroud * 0.5));

    // Warm sunset tint along terminator
    float sunset = exp(-pow((ndotl + 0.02) / 0.14, 2.0));
    vec3 lit = cloudCol * (0.04 + 0.96 * dayFactor * shadow) + vec3(0.95, 0.45, 0.18) * sunset * 0.26 * shadow;

    gl_FragColor = vec4(lit, clamp(alpha * mix(0.86, 0.95, uSteamShroud), 0.0, 0.96));
  }
`;

export const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uSunDir;
  uniform float uIceCoverage;
  uniform float uSteamShroud;
  uniform float uAtmoStripping;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // BackSide sphere: view dot normal is negative; limb has dot near 0
    float rim = pow(clamp(1.0 + dot(N, V), 0.0, 1.0), 3.6);
    float sunFacing = smoothstep(-0.35, 0.55, dot(N, normalize(uSunDir)));

    vec3 baseBlue = vec3(0.22, 0.62, 1.0);
    vec3 iceCyan = vec3(0.55, 0.88, 1.0);
    vec3 venusAmber = vec3(1.0, 0.58, 0.20);
    vec3 strippedCrimson = vec3(1.0, 0.26, 0.10);

    vec3 col = mix(baseBlue, iceCyan, uIceCoverage * 0.72);
    col = mix(col, venusAmber, uSteamShroud);
    col = mix(col, strippedCrimson, uAtmoStripping * 0.9);

    float intensity = rim * (0.14 + 0.86 * sunFacing) * (0.85 + 0.35 * uSteamShroud) * (1.0 - uAtmoStripping * 0.35);
    gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 0.95));
  }
`;

export const MOON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const MOON_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMoonMap;
  uniform vec3 uSunDir;
  uniform float uTidalStress;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vec4 tex = texture2D(uMoonMap, vUv);
    vec3 albedo = tex.rgb;

    vec2 texel = vec2(1.0 / 512.0, 1.0 / 256.0);
    float hL = texture2D(uMoonMap, vUv - vec2(texel.x, 0.0)).a;
    float hR = texture2D(uMoonMap, vUv + vec2(texel.x, 0.0)).a;
    float hD = texture2D(uMoonMap, vUv - vec2(0.0, texel.y)).a;
    float hU = texture2D(uMoonMap, vUv + vec2(0.0, texel.y)).a;

    vec3 N = normalize(vWorldNormal);
    vec3 upRef = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec3 bumpedN = normalize(N + (T * (hL - hR) + B * (hD - hU)) * 3.0);

    vec3 L = normalize(uSunDir);
    float ndotl = max(dot(bumpedN, L), 0.0);
    // Subtle realistic Earthshine on the Moon's night side (facing Earth at origin)
    vec3 toEarth = normalize(-vWorldPos);
    float earthshine = max(dot(N, toEarth), 0.0) * 0.09;

    vec3 col = albedo * (0.04 + 1.08 * ndotl) + albedo * vec3(0.32, 0.56, 0.92) * earthshine;

    // Glowing molten fracture seams as Moon approaches the Roche Limit!
    if (uTidalStress > 0.01) {
      float crackPattern = abs(sin(vLocalPos.x * 19.0 + vLocalPos.y * 13.0) * cos(vLocalPos.z * 17.0 - vLocalPos.x * 11.0));
      float crack = smoothstep(0.18 * uTidalStress, 0.01, crackPattern);
      float pulse = 0.8 + 0.2 * sin(uTime * 5.0 + vLocalPos.y * 10.0);
      vec3 magma = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.78, 0.25), crack);
      col = mix(col, magma * 1.8 * pulse, crack * uTidalStress);
    }

    gl_FragColor = vec4(col, uOpacity);
  }
`;

export const RING_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const RING_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uRingMap;
  uniform vec3 uSunDir;
  uniform float uEarthRadius;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    if (uOpacity < 0.008) discard;
    vec4 tex = texture2D(uRingMap, vec2(vUv.x, 0.5));
    float alpha = tex.a * uOpacity;
    if (alpha < 0.01) discard;

    // Compute Earth's real shadow cylinder across the back of the planetary ring!
    vec3 sunDir = normalize(uSunDir);
    float proj = dot(vWorldPos, sunDir);
    float shadow = 1.0;
    if (proj < 0.0) {
      float perpDist = length(vWorldPos - sunDir * proj);
      shadow = smoothstep(uEarthRadius * 0.94, uEarthRadius * 1.07, perpDist);
      shadow = mix(0.08, 1.0, shadow);
    }

    vec3 col = tex.rgb * (0.14 + 1.05 * shadow);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const SUN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vLocalPos = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SUN_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.08 + vec3(0.3, -0.4, 0.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 p = vLocalPos * 5.2 + vec3(uTime * 0.14, -uTime * 0.09, uTime * 0.11);
    float n1 = fbm(p);
    float n2 = fbm(p * 2.2 - vec3(uTime * 0.22));
    float plasma = n1 * 0.65 + n2 * 0.35;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float limb = clamp(dot(N, V), 0.0, 1.0);

    vec3 deepOrange = vec3(0.98, 0.36, 0.04);
    vec3 brightGold = vec3(1.0, 0.78, 0.28);
    vec3 hotCore = vec3(1.0, 0.98, 0.88);

    vec3 col = mix(deepOrange, brightGold, smoothstep(0.28, 0.65, plasma));
    col = mix(col, hotCore, smoothstep(0.58, 0.92, plasma) * (0.4 + 0.6 * limb));
    col *= (0.78 + 0.42 * pow(limb, 0.45));

    gl_FragColor = vec4(col, 1.0);
  }
`;
