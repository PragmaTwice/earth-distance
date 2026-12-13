import * as THREE from 'three';

/**
 * Deterministic 3D value noise on the unit sphere so textures have ZERO seams
 * across the antimeridian and ZERO polar pinching artifacts.
 */
function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz);
}

function fbm3(x: number, y: number, z: number, octaves: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3D(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= 2.07;
    amp *= 0.5;
  }
  return value / norm;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Simplified recognizable Earth continent polygons in [lonDeg, latDeg].
 * Combined with domain-warped 3D fBm noise, these produce crisp, realistic,
 * immediately recognizable Earth landmasses without any external image dependencies.
 */
type Polygon = Array<[number, number]>;

const CONTINENT_POLYGONS: Polygon[] = [
  // North America
  [
    [-166, 65], [-160, 71], [-140, 70], [-125, 70], [-105, 69], [-92, 63],
    [-82, 62], [-78, 53], [-66, 60], [-56, 52], [-64, 45], [-70, 41],
    [-76, 35], [-81, 25], [-83, 30], [-90, 29], [-97, 26], [-96, 19],
    [-88, 21], [-87, 15], [-83, 10], [-78, 8], [-82, 8], [-92, 15],
    [-105, 20], [-112, 29], [-117, 32], [-124, 41], [-125, 49], [-136, 58],
    [-152, 60], [-162, 56],
  ],
  // Greenland
  [
    [-52, 60], [-42, 60], [-32, 68], [-20, 75], [-22, 82], [-46, 83],
    [-64, 78], [-55, 70],
  ],
  // South America
  [
    [-78, 9], [-72, 12], [-61, 10], [-50, 1], [-35, -6], [-38, -14],
    [-41, -22], [-52, -33], [-64, -41], [-68, -54], [-74, -52], [-73, -38],
    [-71, -18], [-81, -5], [-79, 2],
  ],
  // Europe (continental + Iberia + Italy + Scandinavia)
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 57],
    [5, 61], [14, 68], [28, 71], [38, 68], [44, 66], [42, 52], [38, 45],
    [28, 41], [23, 37], [19, 41], [15, 38], [12, 44], [8, 44], [3, 42], [-5, 36],
  ],
  // UK & Ireland
  [
    [-6, 50], [1, 51], [1, 53], [-2, 58], [-6, 57], [-7, 52],
  ],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [15, 32], [25, 32], [33, 31],
    [39, 20], [43, 12], [51, 11], [41, -2], [40, -15], [35, -25], [27, -33],
    [18, -34], [14, -22], [12, -6], [9, 4], [-2, 5], [-14, 10],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -13], [48, -12], [44, -18],
  ],
  // Asia (Middle East + India + China + Siberia + SE Asia)
  [
    [27, 41], [36, 36], [35, 29], [43, 13], [55, 22], [58, 25], [67, 25],
    [73, 20], [77, 8], [82, 16], [90, 22], [97, 16], [100, 6], [104, 2],
    [104, 12], [109, 12], [109, 21], [120, 24], [122, 31], [120, 39],
    [129, 36], [131, 43], [141, 52], [140, 60], [158, 56], [163, 61],
    [176, 66], [170, 70], [136, 72], [104, 76], [76, 72], [60, 69],
    [42, 66], [42, 52], [38, 45],
  ],
  // Japan
  [
    [130, 31], [136, 34], [141, 38], [145, 44], [141, 44], [136, 37], [130, 34],
  ],
  // Indonesia / Borneo / Sumatra / Java / New Guinea
  [
    [96, 5], [105, -6], [115, -8], [116, -6], [104, -1], [98, 5],
  ],
  [
    [109, 1], [116, 6], [119, 1], [115, -3], [110, -2],
  ],
  [
    [132, -2], [141, -3], [150, -10], [144, -8], [134, -5],
  ],
  // Australia
  [
    [114, -22], [123, -17], [131, -12], [136, -12], [142, -11], [146, -18],
    [153, -27], [150, -37], [140, -38], [131, -32], [115, -34], [113, -26],
  ],
  // New Zealand
  [
    [167, -46], [174, -41], [178, -37], [174, -36], [170, -43],
  ],
  // Antarctica
  [
    [-180, -72], [-120, -73], [-60, -65], [-30, -72], [30, -70], [90, -67],
    [150, -68], [180, -72], [180, -90], [-180, -90],
  ],
];

// Major mountain belts: [lon, lat, radiusLon, radiusLat, heightBoost]
const MOUNTAIN_ZONES: Array<[number, number, number, number, number]> = [
  [86, 31, 18, 8, 0.42],    // Himalayas & Tibetan Plateau
  [-70, -20, 6, 26, 0.34],  // Andes
  [-112, 43, 10, 16, 0.28], // Rockies
  [11, 46, 8, 4, 0.26],     // Alps
  [37, 2, 7, 14, 0.22],     // East African Highlands
  [-150, 63, 12, 5, 0.24],  // Alaska Range
  [60, 59, 4, 12, 0.16],    // Urals
];

// Major desert / arid centers: [lon, lat, radiusLon, radiusLat, aridity]
const DESERT_ZONES: Array<[number, number, number, number, number]> = [
  [12, 23, 28, 10, 0.95],   // Sahara
  [45, 24, 14, 9, 0.92],    // Arabia
  [62, 39, 18, 9, 0.72],    // Central Asia / Karakum
  [98, 42, 16, 7, 0.78],    // Gobi / Taklamakan
  [132, -24, 16, 9, 0.85],  // Australian Outback
  [-110, 31, 10, 9, 0.75],  // Sonora / SW USA
  [19, -24, 7, 8, 0.76],    // Kalahari / Namib
  [-69, -23, 4, 10, 0.8],   // Atacama
];

// Major human civilization city light hubs: [lon, lat, spreadDeg, intensity]
const CITY_HUBS: Array<[number, number, number, number]> = [
  // North America
  [-74, 40.7, 5.5, 1.0],
  [-87.6, 41.8, 5.0, 0.85],
  [-118.2, 34.0, 4.0, 0.9],
  [-122.4, 37.8, 3.0, 0.75],
  [-96.8, 32.8, 4.5, 0.75],
  [-80.2, 25.8, 3.0, 0.7],
  [-99.1, 19.4, 3.2, 0.8],
  // Europe
  [-0.1, 51.5, 4.5, 0.95],
  [2.3, 48.8, 5.0, 0.95],
  [9.0, 50.0, 6.5, 0.95],
  [12.5, 42.5, 5.0, 0.9],
  [-3.7, 40.4, 4.0, 0.78],
  [21.0, 52.2, 5.0, 0.75],
  [37.6, 55.7, 4.5, 0.85],
  [29.0, 41.0, 4.0, 0.78],
  // Africa & Middle East
  [31.2, 30.0, 3.2, 0.95], // Cairo & Nile Delta
  [32.5, 25.5, 2.2, 0.55], // Upper Nile
  [3.0, 36.7, 3.5, 0.6],
  [3.4, 6.5, 3.0, 0.65],   // Lagos
  [28.0, -26.2, 3.5, 0.72], // Johannesburg
  [46.7, 24.7, 4.0, 0.72], // Riyadh / Gulf
  [55.3, 25.2, 3.0, 0.8],  // Dubai
  // Asia
  [77.2, 28.6, 7.0, 0.95], // Northern India / Ganges
  [72.8, 19.1, 5.5, 0.88], // Mumbai / West India
  [80.2, 13.1, 5.0, 0.8],  // South India
  [116.4, 39.9, 6.5, 1.0], // Beijing / North China Plain
  [121.5, 31.2, 6.0, 1.0], // Shanghai / Yangtze Delta
  [113.3, 23.1, 5.5, 0.98], // Pearl River Delta
  [104.1, 30.6, 4.5, 0.78], // Chengdu / Chongqing
  [127.0, 37.5, 3.5, 0.92], // Seoul / Korea
  [139.7, 35.7, 4.2, 1.0],  // Tokyo / Honshu
  [106.8, -6.2, 4.0, 0.75], // Java
  [100.5, 13.8, 3.8, 0.7],  // Bangkok
  // South America & Oceania
  [-46.6, -23.5, 4.8, 0.88], // São Paulo / Rio
  [-58.4, -34.6, 3.8, 0.78], // Buenos Aires
  [-74.1, 4.7, 3.5, 0.65],
  [151.2, -33.9, 3.2, 0.78], // Sydney / Melbourne
];

/**
 * Rasterize the continent polygons into an offscreen 2D canvas and blur slightly
 * to create a fast, smooth signed-distance-like continent mask before adding 3D fBm coastline detail.
 */
function buildBaseContinentMask(width: number, height: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  // Soft blur creates a smooth coastal transition gradient we can warp with fBm
  ctx.filter = `blur(${Math.max(4, Math.round(width / 160))}px)`;
  ctx.fillStyle = '#ffffff';

  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
  }

  const img = ctx.getImageData(0, 0, width, height).data;
  const mask = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    mask[i] = img[i * 4] / 255;
  }
  return mask;
}

export interface GeneratedPlanetTextures {
  earthDataTexture: THREE.DataTexture;
  cloudTexture: THREE.DataTexture;
  moonTexture: THREE.DataTexture;
  ringTexture: THREE.CanvasTexture;
}

/**
 * Generates all procedural textures needed for Earth, Clouds, Moon, and Planetary Rings.
 * Earth DataTexture channels:
 *   R = height/elevation (0..0.46 ocean bathymetry, 0.46..1.0 land elevation)
 *   G = humidity/biome moisture (0 = desert arid, 1 = lush rainforest)
 *   B = night-side city lights intensity
 *   A = mountain ridge / volcanic fissure susceptibility
 */
export function generatePlanetTextures(): GeneratedPlanetTextures {
  const earthW = 1024;
  const earthH = 512;
  const baseMask = buildBaseContinentMask(earthW, earthH);
  const earthData = new Uint8Array(earthW * earthH * 4);

  for (let y = 0; y < earthH; y++) {
    const v = (y + 0.5) / earthH;
    const latRad = (0.5 - v) * Math.PI; // +pi/2 at north pole, -pi/2 at south pole
    const latDeg = (latRad * 180) / Math.PI;
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);

    for (let x = 0; x < earthW; x++) {
      const u = (x + 0.5) / earthW;
      const lonRad = (u - 0.5) * Math.PI * 2;
      const lonDeg = (lonRad * 180) / Math.PI;

      // Unit sphere position for seamless 3D noise
      const sx = Math.cos(lonRad) * cosLat;
      const sy = sinLat;
      const sz = Math.sin(lonRad) * cosLat;

      // Domain-warped coastline perturbation
      const warpX = fbm3(sx * 4.2 + 3.1, sy * 4.2 - 1.7, sz * 4.2 + 0.9, 4) - 0.5;
      const warpY = fbm3(sx * 4.2 - 2.4, sy * 4.2 + 4.3, sz * 4.2 - 1.3, 4) - 0.5;

      const sampleX = ((Math.round(x + warpX * 26) % earthW) + earthW) % earthW;
      const sampleY = clamp(Math.round(y + warpY * 18), 0, earthH - 1);
      const continentMask = baseMask[sampleY * earthW + sampleX];

      // Fine coastline + terrain detail
      const detail = fbm3(sx * 10.5, sy * 10.5, sz * 10.5, 5);
      const micro = fbm3(sx * 26.0 + 7.2, sy * 26.0, sz * 26.0 - 4.1, 3);

      // Compute continuous elevation: sea level is 0.46
      const landSignal = continentMask + (detail - 0.5) * 0.38 + (micro - 0.5) * 0.12;
      let elevation: number;
      const isLand = landSignal > 0.48;

      if (!isLand) {
        // Ocean bathymetry (0.08 deep abyss .. 0.455 shallow shelf)
        const shelf = smoothstep(0.18, 0.48, landSignal);
        const ridge = Math.abs(fbm3(sx * 6.5, sy * 6.5, sz * 6.5, 3) - 0.5) * 0.14;
        elevation = clamp(0.08 + shelf * 0.375 + ridge * (1 - shelf), 0.04, 0.458);
      } else {
        // Land elevation (0.462 coastal plain .. 1.0 high peaks)
        const inland = smoothstep(0.48, 0.92, landSignal);
        let mountainBoost = 0;
        for (let m = 0; m < MOUNTAIN_ZONES.length; m++) {
          const [mlon, mlat, rlon, rlat, boost] = MOUNTAIN_ZONES[m];
          let dlon = Math.abs(lonDeg - mlon);
          if (dlon > 180) dlon = 360 - dlon;
          const dlat = Math.abs(latDeg - mlat);
          const dist2 = (dlon / rlon) ** 2 + (dlat / rlat) ** 2;
          if (dist2 < 2.2) {
            mountainBoost += Math.exp(-dist2 * 1.45) * boost;
          }
        }
        const ridged = 1.0 - Math.abs(detail * 2.0 - 1.0);
        elevation = clamp(
          0.468 + inland * 0.2 + ridged * 0.16 + mountainBoost * (0.55 + 0.65 * ridged) + (micro - 0.5) * 0.06,
          0.462,
          1.0
        );
      }

      // Moisture / biome humidity (0 = dry desert, 1 = lush tropical/temperate forest)
      const absLat = Math.abs(latDeg);
      // Equatorial rainforest peak + mid-latitude moist belt, drier around ±25 deg
      let humidity =
        0.58 +
        0.34 * Math.exp(-Math.pow(absLat / 14, 2)) -
        0.32 * Math.exp(-Math.pow((absLat - 25) / 11, 2)) +
        0.18 * Math.exp(-Math.pow((absLat - 50) / 12, 2)) +
        (detail - 0.5) * 0.25;

      for (let d = 0; d < DESERT_ZONES.length; d++) {
        const [dlon0, dlat0, rlon, rlat, aridity] = DESERT_ZONES[d];
        let dlon = Math.abs(lonDeg - dlon0);
        if (dlon > 180) dlon = 360 - dlon;
        const dlat = Math.abs(latDeg - dlat0);
        const dist2 = (dlon / rlon) ** 2 + (dlat / rlat) ** 2;
        if (dist2 < 2.5) {
          humidity -= Math.exp(-dist2 * 1.3) * aridity * 0.82;
        }
      }
      humidity = clamp(humidity, 0, 1);

      // Night-side city lights (only on land, concentrated in realistic hubs with fine urban sparkle)
      let city = 0;
      if (isLand && elevation < 0.78 && absLat < 66) {
        for (let c = 0; c < CITY_HUBS.length; c++) {
          const [clon, clat, spread, weight] = CITY_HUBS[c];
          let dlon = Math.abs(lonDeg - clon);
          if (dlon > 180) dlon = 360 - dlon;
          const dlat = Math.abs(latDeg - clat);
          const dist2 = (dlon * dlon + dlat * dlat) / (spread * spread);
          if (dist2 < 3.6) {
            city += Math.exp(-dist2 * 1.55) * weight;
          }
        }
        if (city > 0.02) {
          // Break city glow into realistic sparkling urban clusters & highways
          const sparkle = fbm3(sx * 48.0, sy * 48.0, sz * 48.0, 3);
          const fine = noise3D(sx * 120.0, sy * 120.0, sz * 120.0);
          const cluster = smoothstep(0.36, 0.76, sparkle * 0.7 + fine * 0.3);
          city = clamp(city * (0.28 + 1.35 * cluster), 0, 1);
        }
      }

      // Tectonic/volcanic fissure pattern (used for lava cracks during molten inferno & tidal volcanism)
      const tectonicRaw = 1.0 - Math.abs(fbm3(sx * 7.5 + 1.2, sy * 7.5 - 2.8, sz * 7.5 + 5.1, 4) * 2.0 - 1.0);
      const fissure = clamp(Math.pow(tectonicRaw, 3.2), 0, 1);

      const idx = (y * earthW + x) * 4;
      earthData[idx] = Math.round(elevation * 255);
      earthData[idx + 1] = Math.round(humidity * 255);
      earthData[idx + 2] = Math.round(city * 255);
      earthData[idx + 3] = Math.round(fissure * 255);
    }
  }

  const earthDataTexture = new THREE.DataTexture(earthData, earthW, earthH, THREE.RGBAFormat);
  earthDataTexture.wrapS = THREE.RepeatWrapping;
  earthDataTexture.wrapT = THREE.ClampToEdgeWrapping;
  earthDataTexture.magFilter = THREE.LinearFilter;
  earthDataTexture.minFilter = THREE.LinearMipmapLinearFilter;
  earthDataTexture.generateMipmaps = true;
  earthDataTexture.needsUpdate = true;

  // --- Cloud Layer Texture (1024 x 512) ---
  const cloudW = 1024;
  const cloudH = 512;
  const cloudData = new Uint8Array(cloudW * cloudH * 4);

  for (let y = 0; y < cloudH; y++) {
    const v = (y + 0.5) / cloudH;
    const latRad = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);

    for (let x = 0; x < cloudW; x++) {
      const u = (x + 0.5) / cloudW;
      const lonRad = (u - 0.5) * Math.PI * 2;

      const sx = Math.cos(lonRad) * cosLat;
      const sy = sinLat;
      const sz = Math.sin(lonRad) * cosLat;

      // Swirl coordinates slightly by zonal wind shear & cyclone eddies
      const swirl1 = fbm3(sx * 3.0 + 4.1, sy * 4.5, sz * 3.0 - 2.2, 3) - 0.5;
      const swirl2 = fbm3(sx * 5.2 - 1.5, sy * 5.2 + 2.7, sz * 5.2, 3) - 0.5;
      const wx = sx + swirl1 * 0.42;
      const wy = sy + swirl2 * 0.22;
      const wz = sz - swirl1 * 0.42;

      // Banded atmospheric structure + fluffy cumulus detail
      const macro = fbm3(wx * 4.8, wy * 7.2, wz * 4.8, 5);
      const wisps = fbm3(wx * 14.0 + 2.3, wy * 14.0, wz * 14.0 - 5.1, 4);
      const itcz = 0.08 * Math.exp(-Math.pow(sinLat / 0.18, 2));
      const stormBelts = 0.09 * Math.exp(-Math.pow((Math.abs(sinLat) - 0.65) / 0.22, 2));

      const density = clamp(macro * 0.7 + wisps * 0.3 + itcz + stormBelts, 0, 1);

      const idx = (y * cloudW + x) * 4;
      const val = Math.round(density * 255);
      cloudData[idx] = val;
      cloudData[idx + 1] = val;
      cloudData[idx + 2] = val;
      cloudData[idx + 3] = 255;
    }
  }

  const cloudTexture = new THREE.DataTexture(cloudData, cloudW, cloudH, THREE.RGBAFormat);
  cloudTexture.wrapS = THREE.RepeatWrapping;
  cloudTexture.wrapT = THREE.ClampToEdgeWrapping;
  cloudTexture.magFilter = THREE.LinearFilter;
  cloudTexture.minFilter = THREE.LinearMipmapLinearFilter;
  cloudTexture.generateMipmaps = true;
  cloudTexture.needsUpdate = true;

  // --- Lunar Crater & Maria Texture (512 x 256) ---
  const moonW = 512;
  const moonH = 256;
  const moonData = new Uint8Array(moonW * moonH * 4);

  // Deterministic seeded crater list on the unit sphere
  const craters: Array<[number, number, number, number, number]> = [];
  for (let i = 0; i < 120; i++) {
    const r1 = hash3(i * 13 + 7, i * 29 + 3, 101);
    const r2 = hash3(i * 17 + 11, i * 31 + 5, 211);
    const r3 = hash3(i * 19 + 13, i * 37 + 9, 307);
    const theta = r1 * Math.PI * 2;
    const z = r2 * 2 - 1;
    const rxy = Math.sqrt(Math.max(0, 1 - z * z));
    const cx = rxy * Math.cos(theta);
    const cy = z;
    const cz = rxy * Math.sin(theta);
    const radius = 0.03 + Math.pow(r3, 2.4) * 0.24;
    const depth = 0.25 + r3 * 0.6;
    craters.push([cx, cy, cz, radius, depth]);
  }

  for (let y = 0; y < moonH; y++) {
    const v = (y + 0.5) / moonH;
    const latRad = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);

    for (let x = 0; x < moonW; x++) {
      const u = (x + 0.5) / moonW;
      const lonRad = (u - 0.5) * Math.PI * 2;

      const sx = Math.cos(lonRad) * cosLat;
      const sy = sinLat;
      const sz = Math.sin(lonRad) * cosLat;

      // Lunar maria (dark basalt basins)
      const mariaNoise = fbm3(sx * 2.4 + 1.5, sy * 2.4 - 0.8, sz * 2.4 + 2.1, 4);
      const fineRegolith = fbm3(sx * 16.0, sy * 16.0, sz * 16.0, 4);
      const mariaMask = smoothstep(0.46, 0.62, mariaNoise);

      let height = 0.5 + (fineRegolith - 0.5) * 0.18 - mariaMask * 0.14;
      let albedo = 0.68 - mariaMask * 0.28 + (fineRegolith - 0.5) * 0.12;

      for (let c = 0; c < craters.length; c++) {
        const [cx, cy, cz, rad, depth] = craters[c];
        const dx = sx - cx;
        const dy = sy - cy;
        const dz = sz - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        const r2 = rad * rad * 1.9;
        if (d2 < r2) {
          const dist = Math.sqrt(d2) / rad;
          if (dist < 0.82) {
            // Bowl interior
            const bowl = 1.0 - (dist / 0.82) ** 2;
            height -= bowl * depth * 0.25;
            albedo -= bowl * 0.05;
          } else if (dist < 1.35) {
            // Raised rim & bright ejecta
            const rim = Math.sin(((dist - 0.82) / 0.53) * Math.PI);
            height += rim * depth * 0.12;
            albedo += rim * 0.14;
          }
        }
      }

      albedo = clamp(albedo, 0.2, 0.94);
      height = clamp(height, 0, 1);

      const idx = (y * moonW + x) * 4;
      // Subtle warm grey lunar regolith tint
      moonData[idx] = Math.round(albedo * 246);
      moonData[idx + 1] = Math.round(albedo * 242);
      moonData[idx + 2] = Math.round(albedo * 234);
      moonData[idx + 3] = Math.round(height * 255);
    }
  }

  const moonTexture = new THREE.DataTexture(moonData, moonW, moonH, THREE.RGBAFormat);
  moonTexture.wrapS = THREE.RepeatWrapping;
  moonTexture.wrapT = THREE.ClampToEdgeWrapping;
  moonTexture.magFilter = THREE.LinearFilter;
  moonTexture.minFilter = THREE.LinearMipmapLinearFilter;
  moonTexture.generateMipmaps = true;
  moonTexture.needsUpdate = true;

  // --- Planetary Ring Radial Texture (Roche Limit Ring System) ---
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 512;
  ringCanvas.height = 32;
  const rctx = ringCanvas.getContext('2d')!;
  for (let x = 0; x < 512; x++) {
    const t = x / 511; // 0 = inner edge, 1 = outer edge
    // Multi-band Saturn-like lunar silicate debris ring with Cassini-like resonance gaps
    const env = smoothstep(0.0, 0.14, t) * (1 - smoothstep(0.84, 1.0, t));
    const band1 = 0.55 + 0.45 * Math.sin(t * 48.0) * Math.cos(t * 17.0);
    const band2 = 0.6 + 0.4 * Math.sin(t * 130.0 + 1.2);
    const gap1 = 1.0 - 0.85 * Math.exp(-Math.pow((t - 0.56) / 0.032, 2));
    const gap2 = 1.0 - 0.65 * Math.exp(-Math.pow((t - 0.31) / 0.018, 2));
    const alpha = clamp(env * (0.35 + 0.65 * band1 * band2) * gap1 * gap2, 0, 0.94);

    // Warm lunar dust & ice-silicate tones
    const r = Math.round(lerp(225, 195, t) + (band2 - 0.5) * 24);
    const g = Math.round(lerp(212, 186, t) + (band1 - 0.5) * 18);
    const b = Math.round(lerp(195, 178, t));

    rctx.fillStyle = `rgba(${clamp(r, 0, 255)}, ${clamp(g, 0, 255)}, ${clamp(b, 0, 255)}, ${alpha.toFixed(3)})`;
    rctx.fillRect(x, 0, 1, 32);
  }

  const ringTexture = new THREE.CanvasTexture(ringCanvas);
  ringTexture.wrapS = THREE.ClampToEdgeWrapping;
  ringTexture.wrapT = THREE.RepeatWrapping;
  ringTexture.needsUpdate = true;

  return {
    earthDataTexture,
    cloudTexture,
    moonTexture,
    ringTexture,
  };
}
