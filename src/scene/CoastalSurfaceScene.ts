import * as THREE from 'three';
import { SimulationState } from '../simulation/physics';
import {
  SUN_FRAGMENT_SHADER,
  SUN_VERTEX_SHADER,
} from './shaders';
import {
  SURFACE_MOON_FRAGMENT,
  SURFACE_MOON_VERTEX,
  SURFACE_OCEAN_FRAGMENT,
  SURFACE_OCEAN_VERTEX,
  SURFACE_RING_ARCH_FRAGMENT,
  SURFACE_RING_ARCH_VERTEX,
  SURFACE_SKY_FRAGMENT,
  SURFACE_SKY_VERTEX,
  SURFACE_TERRAIN_FRAGMENT,
  SURFACE_TERRAIN_VERTEX,
} from './surfaceShaders';
import { GeneratedPlanetTextures, noise3D } from './textures';

const VOLCANO_POS = new THREE.Vector3(-28, 0, -40);
const LIGHTHOUSE_X = -10.2;
const LIGHTHOUSE_Z = 3.6;
// Sun sits cleanly in the upper-center open sky right above the ocean bay (clear of top/right HUD bars!)
const BASE_SUN_DIR = new THREE.Vector3(0.06, 0.21, -0.975).normalize();
// Moon sits dramatically in upper-left-center sky above the mountains & bay!
const BASE_MOON_DIR = new THREE.Vector3(-0.22, 0.26, -0.94).normalize();
// Oblique gibbous sunlight direction so the daytime Moon shines with rich crater relief!
const GIBBOUS_PHASE_DIR = new THREE.Vector3(0.74, 0.36, 0.56).normalize();
const SKY_SUN_DIST = 165;
const SKY_MOON_DIST = 148;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function createGlowSpriteTex(c0: string, c1: string, c2: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, c0);
  g.addColorStop(0.22, c1);
  g.addColorStop(0.54, c2);
  g.addColorStop(0.84, 'rgba(0,0,0,0)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic heightfield shaping the coastal bay, town peninsula,
 * rocky lighthouse headland, coastal alpine range, and volcano cone.
 */
function sampleTerrainHeight(x: number, z: number): number {
  // Bay opens toward +X and -Z (open ocean horizon)
  // Town peninsula sits on (x in [-22, 12], z in [2, 34])
  // Mountain range flanks the left/back (x < -14, z < 15)

  // Gentle bay seabed slope
  let h = -2.4;

  // 1. Coastal Town Peninsula & Hillside
  const townDx = (x + 2) / 21;
  const townDz = (z - 19) / 17;
  const townDist2 = townDx * townDx + townDz * townDz;
  const peninsula = Math.exp(-townDist2 * 1.15) * 6.8;
  h += peninsula;

  // Gentle upper terrace behind the town (+Z hillside)
  const behindTown = smoothstep(14, 42, z) * smoothstep(32, -26, x) * 9.5;
  h += behindTown;

  // 2. Rocky Lighthouse Headland jutting into the unobstructed center-left of the bay!
  const headDx = (x - LIGHTHOUSE_X) / 6.2;
  const headDz = (z - LIGHTHOUSE_Z) / 5.4;
  h += Math.exp(-(headDx * headDx + headDz * headDz) * 1.25) * 5.2;

  // 3. Coastal Alpine Mountain Range on left & far-left horizon
  const m1 = Math.exp(-(((x + 42) / 18) ** 2 + ((z + 12) / 20) ** 2)) * 17.5;
  const m2 = Math.exp(-(((x + 58) / 24) ** 2 + ((z + 32) / 26) ** 2)) * 22.5;
  const m3 = Math.exp(-(((x + 16) / 14) ** 2 + ((z + 54) / 16) ** 2)) * 13.0;
  const m4 = Math.exp(-(((x + 56) / 22) ** 2 + ((z - 22) / 24) ** 2)) * 16.5;
  // Distant right headland far across the bay for cinematic framing
  const farRight = Math.exp(-(((x - 62) / 24) ** 2 + ((z + 56) / 16) ** 2)) * 12.5;

  // 4. Sculpted Volcano Cone with Crater Caldera at VOLCANO_POS
  const vDist = Math.hypot(x - VOLCANO_POS.x, z - VOLCANO_POS.z);
  const vCone = Math.exp(-Math.pow(vDist / 16.5, 1.85)) * 22.5;
  const vCaldera = Math.exp(-Math.pow(vDist / 3.2, 2.2)) * 3.8;
  const volcano = Math.max(0, vCone - vCaldera);

  h += m1 + m2 + m3 + m4 + farRight + volcano;

  // 5. Organic rocky ridge noise (stronger on higher terrain, calm on town flat)
  const n1 = noise3D(x * 0.055 + 2.1, 0.5, z * 0.055 - 1.3) - 0.5;
  const n2 = noise3D(x * 0.14 - 4.2, 1.2, z * 0.14 + 3.7) - 0.5;
  const ridgeFactor = smoothstep(3.0, 14.0, h);
  h += (n1 * 4.8 + n2 * 1.9) * (0.2 + 0.8 * ridgeFactor);

  // Carve a calm harbor cove right around x in [0, 14], z in [-8, 8]
  const coveDx = (x - 7) / 9.5;
  const coveDz = (z - 1) / 8.0;
  const coveCarve = Math.exp(-(coveDx * coveDx + coveDz * coveDz) * 1.35) * 3.4;
  h -= coveCarve;

  return h;
}

interface BoatRecord {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  phase: number;
  baseYaw: number;
}

interface MeteorRecord {
  line: THREE.Line;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  progress: number;
  speed: number;
  cooldown: number;
}

export class CoastalSurfaceScene {
  public readonly scene: THREE.Scene;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private volcanoPointLight: THREE.PointLight;

  // Sky & celestial materials/meshes
  private skyMat: THREE.ShaderMaterial;
  private terrainMat: THREE.ShaderMaterial;
  private oceanMat: THREE.ShaderMaterial;
  private ringArchMat: THREE.ShaderMaterial;
  private sunMat: THREE.ShaderMaterial;
  private moonMat: THREE.ShaderMaterial;

  private sunGroup: THREE.Group;
  private sunMesh: THREE.Mesh;
  private sunCorona: THREE.Sprite;
  private eclipseCorona: THREE.Sprite;
  private moonMesh: THREE.Mesh;
  private ringArchMesh: THREE.Mesh;

  // Town dynamic elements
  private roofSnowMeshes: THREE.Mesh[] = [];
  private windowMat: THREE.MeshStandardMaterial;
  private treeFoliageMat: THREE.MeshStandardMaterial;
  private lighthouseBeam: THREE.Mesh;
  private lighthouseBulbMat: THREE.MeshBasicMaterial;
  private boats: BoatRecord[] = [];

  // Dynamic weather & atmospheric particles
  private snowPoints: THREE.Points;
  private snowMeta: Array<{ x: number; y: number; z: number; speed: number; drift: number }> = [];
  private emberPoints: THREE.Points;
  private emberMeta: Array<{ phase: number; spreadX: number; spreadZ: number; speed: number; fromVolcano: boolean }> = [];
  private steamPoints: THREE.Points;
  private steamMeta: Array<{ x: number; z: number; phase: number; speed: number }> = [];
  private meteors: MeteorRecord[] = [];

  // Eclipse showcase state
  private eclipseProgress = 0; // 0 = separate Moon & Sun, 1 = Moon aligned directly over Sun
  private eclipseActive = false;
  private eclipseHoldTimer = 0;

  private tmpColor = new THREE.Color();
  private tmpSunDir = new THREE.Vector3();
  private tmpMoonDir = new THREE.Vector3();

  constructor(textures: GeneratedPlanetTextures) {
    this.scene = new THREE.Scene();

    // Lighting
    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.1);
    this.sunLight.position.copy(BASE_SUN_DIR).multiplyScalar(120);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x8ec5fc, 0x3b4d3b, 0.72);
    this.scene.add(this.hemiLight);

    this.volcanoPointLight = new THREE.PointLight(0xff4d12, 0, 95, 1.5);
    this.volcanoPointLight.position.set(VOLCANO_POS.x, 24.5, VOLCANO_POS.z);
    this.scene.add(this.volcanoPointLight);

    // 1. Panoramic Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_SKY_VERTEX,
      fragmentShader: SURFACE_SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: BASE_SUN_DIR.clone() },
        uIceCoverage: { value: 0.1 },
        uSteamShroud: { value: 0 },
        uVolcanic: { value: 0 },
        uMagma: { value: 0 },
        uAtmoStripping: { value: 0 },
        uCloudCoverage: { value: 0.45 },
        uEclipseFactor: { value: 0 },
        uSolarIrradianceNorm: { value: 1.0 },
      },
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    // 2. Sky Sun (true apparent angular size scaling with 1/d!)
    this.sunGroup = new THREE.Group();
    this.scene.add(this.sunGroup);

    this.sunMat = new THREE.ShaderMaterial({
      vertexShader: SUN_VERTEX_SHADER,
      fragmentShader: SUN_FRAGMENT_SHADER,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
    });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 24), this.sunMat);
    this.sunGroup.add(this.sunMesh);

    const coronaTex = createGlowSpriteTex(
      'rgba(255, 252, 232, 1.0)',
      'rgba(255, 200, 95, 0.58)',
      'rgba(255, 120, 30, 0.15)'
    );
    this.sunCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: coronaTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    this.sunGroup.add(this.sunCorona);

    // Pearlescent solar eclipse corona (flares dramatically during Total Eclipse!)
    const eclipseTex = createGlowSpriteTex(
      'rgba(255, 255, 255, 0.95)',
      'rgba(186, 224, 255, 0.55)',
      'rgba(120, 175, 255, 0.12)'
    );
    this.eclipseCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: eclipseTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.sunGroup.add(this.eclipseCorona);

    // 3. Sky Moon (cratered sphere with realistic daytime gibbous lighting + sky-blue scatter!)
    this.moonMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_MOON_VERTEX,
      fragmentShader: SURFACE_MOON_FRAGMENT,
      transparent: true,
      uniforms: {
        uMoonMap: { value: textures.moonTexture },
        uPhaseLightDir: { value: GIBBOUS_PHASE_DIR.clone() },
        uSkyTint: { value: new THREE.Color('#5b9bd5') },
        uDaytimeHaze: { value: 0.42 },
        uEclipseProgress: { value: 0 },
        uTidalStress: { value: 0 },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
      },
    });
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 48, 36), this.moonMat);
    this.scene.add(this.moonMesh);

    // 4. Sweeping Sky Planetary Ring Arch (Roche Limit `< 18,470 km`!)
    const ringGeo = new THREE.RingGeometry(114, 152, 180, 1);
    const rPos = ringGeo.attributes.position;
    const rUv = ringGeo.attributes.uv;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < rPos.count; i++) {
      tmp.fromBufferAttribute(rPos, i);
      const u = (tmp.length() - 114) / (152 - 114);
      rUv.setXY(i, clamp(u, 0, 1), 0.5);
    }
    this.ringArchMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_RING_ARCH_VERTEX,
      fragmentShader: SURFACE_RING_ARCH_FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uRingMap: { value: textures.ringTexture },
        uOpacity: { value: 0 },
        uSteamShroud: { value: 0 },
        uEclipseFactor: { value: 0 },
      },
    });
    this.ringArchMesh = new THREE.Mesh(ringGeo, this.ringArchMat);
    // Arch sweeps majestically right across the open center bay sky from left mountain to right horizon!
    this.ringArchMesh.position.set(16, -68, -22);
    this.ringArchMesh.rotation.set(
      THREE.MathUtils.degToRad(14),
      THREE.MathUtils.degToRad(6),
      THREE.MathUtils.degToRad(-24)
    );
    this.ringArchMesh.visible = false;
    this.scene.add(this.ringArchMesh);

    // 5. Sculpted Coastal Terrain, Mountains & Volcano
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_TERRAIN_VERTEX,
      fragmentShader: SURFACE_TERRAIN_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: BASE_SUN_DIR.clone() },
        uFogColor: { value: new THREE.Color('#8ec5f5') },
        uVolcanoPos: { value: VOLCANO_POS.clone() },
        uWaterLevel: { value: 0 },
        uIceCoverage: { value: 0.1 },
        uOceanLevel: { value: 1.0 },
        uVegetation: { value: 0.9 },
        uDesert: { value: 0.1 },
        uVolcanic: { value: 0.0 },
        uMagma: { value: 0.0 },
        uTidalBulge: { value: 0.0 },
        uEclipseFactor: { value: 0.0 },
        uSolarIrradianceNorm: { value: 1.0 },
      },
    });
    this.buildTerrainMesh();

    // 6. Dynamic Animated Ocean Bay
    this.oceanMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_OCEAN_VERTEX,
      fragmentShader: SURFACE_OCEAN_FRAGMENT,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uWaterLevel: { value: 0 },
        uWaveAmp: { value: 0.18 },
        uIceFreeze: { value: 0.0 },
        uSunDir: { value: BASE_SUN_DIR.clone() },
        uMoonDir: { value: BASE_MOON_DIR.clone() },
        uFogColor: { value: new THREE.Color('#8ec5f5') },
        uOceanLevel: { value: 1.0 },
        uTidalBulge: { value: 0.0 },
        uSteamShroud: { value: 0.0 },
        uEclipseFactor: { value: 0.0 },
        uSolarIrradianceNorm: { value: 1.0 },
      },
    });
    const oceanGeo = new THREE.PlaneGeometry(360, 360, 140, 140);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    oceanMesh.position.set(15, 0, -45);
    this.scene.add(oceanMesh);

    // 7. Coastal Town, Harbor Pier, Lighthouse, Sailboats & Trees
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0xffd78a,
      emissive: new THREE.Color(0xffa938),
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    this.treeFoliageMat = new THREE.MeshStandardMaterial({
      color: 0x26632a,
      roughness: 0.85,
    });
    this.lighthouseBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
    this.lighthouseBeam = new THREE.Mesh(); // initialized inside buildLighthouse

    this.buildCoastalTown();
    this.buildHarborAndBoats();
    this.buildLighthouse();
    this.buildTrees();

    // 8. Weather & Sky Effect Particles (Snow, Volcanic Embers, Steam/Spray, Roche Meteors)
    this.snowPoints = this.buildSnowParticles();
    this.emberPoints = this.buildEmberParticles();
    this.steamPoints = this.buildSteamParticles();
    this.buildMeteors();
  }

  private buildTerrainMesh(): void {
    const size = 210;
    const segs = 200;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, sampleTerrainHeight(x, z));
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    this.scene.add(mesh);
  }

  private buildCoastalTown(): void {
    const townGroup = new THREE.Group();

    const wallColors = [0xf4efe6, 0xeadfce, 0xf2e4d8, 0xdce4ec, 0xf7e9d7];
    const roofColors = [0xb84a39, 0x9e3f32, 0x4b5c6b, 0xc25d3a, 0x3f4e5c];
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.7,
      transparent: true,
      opacity: 0,
    });

    // Curated hillside + bayfront town coordinates so houses cluster realistically along the cove
    const houseSpots: Array<[number, number, number, number, number]> = [
      // [x, z, width, height, yaw]
      [-7.5, 11.5, 2.2, 1.9, 0.2],
      [-4.2, 10.6, 2.5, 2.2, -0.15],
      [-1.0, 11.4, 2.0, 1.8, 0.1],
      [2.2, 12.6, 2.4, 2.1, -0.25],
      [5.5, 14.2, 2.1, 1.8, -0.35],
      [-9.8, 14.8, 2.6, 2.4, 0.3],
      [-6.0, 15.2, 2.8, 2.6, 0.08],
      [-2.2, 15.8, 2.3, 2.1, -0.1],
      [1.4, 16.5, 2.7, 2.5, 0.18],
      [5.0, 18.0, 2.2, 2.0, -0.22],
      [8.2, 17.2, 2.0, 1.7, -0.4],
      [-11.5, 18.5, 2.5, 2.3, 0.25],
      [-7.8, 19.4, 3.0, 2.7, 0.05],
      [-3.6, 20.2, 2.4, 2.2, -0.12],
      [0.6, 20.8, 2.6, 2.3, 0.14],
      [4.4, 22.0, 2.3, 2.1, -0.18],
      [-9.5, 23.2, 2.7, 2.5, 0.15],
      [-5.2, 24.0, 2.4, 2.1, -0.08],
      [-0.8, 24.8, 2.8, 2.6, 0.22],
      [3.4, 25.8, 2.2, 1.9, -0.14],
      [-13.0, 11.8, 2.1, 1.8, 0.38],
      [-14.2, 16.2, 2.3, 2.0, 0.28],
    ];

    houseSpots.forEach(([x, z, w, h, yaw], idx) => {
      const groundY = sampleTerrainHeight(x, z);
      if (groundY < 1.0) return;

      const house = new THREE.Group();
      house.position.set(x, groundY - 0.35, z);
      house.rotation.y = yaw;

      const d = w * 0.82;
      // Stone foundation plinth so hillside cottages sit solidly on sloped terrain
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(w * 1.04, 1.2, d * 1.04),
        new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92 })
      );
      plinth.position.y = 0.2;
      house.add(plinth);

      // Main walls
      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color: wallColors[idx % wallColors.length],
          roughness: 0.82,
        })
      );
      walls.position.y = 0.8 + h * 0.5;
      house.add(walls);

      // Pitched prism roof (4-sided cone rotated 45°)
      const roofRadius = Math.hypot(w, d) * 0.56;
      const roofH = h * 0.58;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(roofRadius, roofH, 4),
        new THREE.MeshStandardMaterial({
          color: roofColors[idx % roofColors.length],
          roughness: 0.75,
        })
      );
      roof.position.y = 0.8 + h + roofH * 0.48;
      roof.rotation.y = Math.PI / 4;
      house.add(roof);

      // Dynamic snow blanket sitting right on top of the roof
      const snowRoof = new THREE.Mesh(
        new THREE.ConeGeometry(roofRadius * 1.02, roofH * 0.96, 4),
        snowCapMat
      );
      snowRoof.position.y = roof.position.y + 0.08;
      snowRoof.rotation.y = Math.PI / 4;
      house.add(snowRoof);
      this.roofSnowMeshes.push(snowRoof);

      // Glowing windows on front & back faces
      const winGeo = new THREE.PlaneGeometry(w * 0.22, h * 0.26);
      [-0.24, 0.24].forEach((offset) => {
        const winFront = new THREE.Mesh(winGeo, this.windowMat);
        winFront.position.set(w * offset, 0.8 + h * 0.58, -d * 0.505);
        winFront.rotation.y = Math.PI;
        house.add(winFront);

        const winBack = new THREE.Mesh(winGeo, this.windowMat);
        winBack.position.set(w * offset, 0.8 + h * 0.58, d * 0.505);
        house.add(winBack);
      });

      townGroup.add(house);
    });

    // Bell tower / Town hall landmark right at the town center!
    const tx = -4.2;
    const tz = 17.5;
    const ty = sampleTerrainHeight(tx, tz);
    const tower = new THREE.Group();
    tower.position.set(tx, ty - 0.3, tz);
    const towerBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 5.4, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xf1e7d8, roughness: 0.8 })
    );
    towerBody.position.y = 2.7;
    tower.add(towerBody);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(1.75, 2.6, 4),
      new THREE.MeshStandardMaterial({ color: 0x3b5266, roughness: 0.7 })
    );
    spire.position.y = 6.7;
    spire.rotation.y = Math.PI / 4;
    tower.add(spire);
    const clockGlow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), this.windowMat);
    clockGlow.position.set(0, 4.3, 1.07);
    tower.add(clockGlow);
    townGroup.add(tower);

    this.scene.add(townGroup);
  }

  private buildHarborAndBoats(): void {
    const harborGroup = new THREE.Group();

    // Wooden harbor pier stretching from beach into the cove
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 11.5), woodMat);
    deck.position.set(4.5, 1.15, 4.8);
    deck.rotation.y = 0.28;
    harborGroup.add(deck);

    // Pier pilings
    for (let i = 0; i < 6; i++) {
      const t = (i / 5 - 0.5) * 10.2;
      const px = 4.5 + Math.sin(0.28) * t;
      const pz = 4.8 + Math.cos(0.28) * t;
      [-0.85, 0.85].forEach((side) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 8), woodMat);
        post.position.set(px + Math.cos(0.28) * side, -0.5, pz - Math.sin(0.28) * side);
        harborGroup.add(post);
      });
    }

    // 4 Charming Sailboats anchored in the harbor bay
    const boatConfigs: Array<[number, number, number, number]> = [
      [9.5, 2.2, 0xe11d48, 0.4],
      [12.8, -3.5, 0x0284c7, -0.7],
      [0.8, -1.8, 0xd97706, 1.1],
      [15.4, 4.8, 0x059669, -0.2],
    ];

    boatConfigs.forEach(([bx, bz, hullColor, yaw], idx) => {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.52, 2.6),
        new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.6 })
      );
      hull.position.y = 0.22;
      boat.add(hull);

      const deckWhite = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.18, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
      );
      deckWhite.position.y = 0.5;
      boat.add(deckWhite);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 3.1, 6),
        new THREE.MeshStandardMaterial({ color: 0xd6d3d1 })
      );
      mast.position.set(0, 1.95, 0.1);
      boat.add(mast);

      const sailGeo = new THREE.BufferGeometry();
      sailGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([0, 0.8, 0.1, 0, 3.3, 0.1, 0, 0.9, -1.15]), 3)
      );
      sailGeo.computeVertexNormals();
      const sail = new THREE.Mesh(
        sailGeo,
        new THREE.MeshStandardMaterial({ color: 0xfffbeb, side: THREE.DoubleSide, roughness: 0.7 })
      );
      boat.add(sail);

      boat.position.set(bx, 0, bz);
      boat.rotation.y = yaw;
      harborGroup.add(boat);
      this.boats.push({ group: boat, baseX: bx, baseZ: bz, phase: idx * 1.6, baseYaw: yaw });
    });

    this.scene.add(harborGroup);
  }

  private buildLighthouse(): void {
    const lx = LIGHTHOUSE_X;
    const lz = LIGHTHOUSE_Z;
    const ly = sampleTerrainHeight(lx, lz);

    const lh = new THREE.Group();
    lh.position.set(lx, ly - 0.35, lz);

    // Striped red-and-white conical lighthouse tower
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });

    const bands = [
      { y: 1.0, rBot: 1.35, rTop: 1.18, h: 2.0, mat: whiteMat },
      { y: 3.0, rBot: 1.18, rTop: 1.02, h: 2.0, mat: redMat },
      { y: 5.0, rBot: 1.02, rTop: 0.88, h: 2.0, mat: whiteMat },
      { y: 6.7, rBot: 0.88, rTop: 0.78, h: 1.4, mat: redMat },
    ];
    bands.forEach((b) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, b.h, 16), b.mat);
      m.position.y = b.y;
      lh.add(m);
    });

    // Gallery deck + Lantern room + Cap
    const gallery = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 0.92, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    gallery.position.y = 7.5;
    lh.add(gallery);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.15, 14), this.lighthouseBulbMat);
    lantern.position.y = 8.2;
    lh.add(lantern);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.9, 14), redMat);
    cap.position.y = 9.2;
    lh.add(cap);

    // Volumetric rotating lighthouse beam
    const beamGeo = new THREE.ConeGeometry(3.2, 24, 16, 1, true);
    beamGeo.translate(0, -12, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lighthouseBeam = new THREE.Mesh(beamGeo, beamMat);
    this.lighthouseBeam.position.y = 8.2;
    lh.add(this.lighthouseBeam);

    this.scene.add(lh);
  }

  private buildTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    const treeGroup = new THREE.Group();

    // Deterministic scatter on green coastal hills surrounding the town
    for (let i = 0; i < 65; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const rad = 11 + (i % 19) * 1.45;
      const tx = -4 + Math.cos(angle) * rad;
      const tz = 18 + Math.sin(angle) * rad * 0.85;
      // Avoid crowding right inside town core or lighthouse
      if (tx > -11 && tx < 7 && tz > 10 && tz < 25) continue;
      if (Math.hypot(tx - LIGHTHOUSE_X, tz - LIGHTHOUSE_Z) < 4.5) continue;

      const ty = sampleTerrainHeight(tx, tz);
      if (ty < 1.8 || ty > 12.5) continue;

      const scale = 0.78 + (i % 5) * 0.16;
      const tree = new THREE.Group();
      tree.position.set(tx, ty - 0.1, tz);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.18 * scale, 1.0 * scale, 6), trunkMat);
      trunk.position.y = 0.5 * scale;
      tree.add(trunk);

      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.85 * scale, 2.2 * scale, 7), this.treeFoliageMat);
      cone1.position.y = 1.9 * scale;
      tree.add(cone1);

      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.62 * scale, 1.7 * scale, 7), this.treeFoliageMat);
      cone2.position.y = 3.0 * scale;
      tree.add(cone2);

      treeGroup.add(tree);
    }

    this.scene.add(treeGroup);
  }

  private buildSnowParticles(): THREE.Points {
    const count = 360;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const m = {
        x: (Math.random() - 0.5) * 95,
        y: Math.random() * 38,
        z: (Math.random() - 0.5) * 95 + 6,
        speed: 2.2 + Math.random() * 2.5,
        drift: Math.random() * Math.PI * 2,
      };
      this.snowMeta.push(m);
      pos[i * 3] = m.x;
      pos[i * 3 + 1] = m.y;
      pos[i * 3 + 2] = m.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = createGlowSpriteTex('rgba(255,255,255,1)', 'rgba(225,244,255,0.65)', 'rgba(200,235,255,0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 0.65,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildEmberParticles(): THREE.Points {
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const fromVolcano = i < 150;
      this.emberMeta.push({
        phase: Math.random(),
        spreadX: (Math.random() - 0.5) * (fromVolcano ? 14 : 85),
        spreadZ: (Math.random() - 0.5) * (fromVolcano ? 14 : 85),
        speed: 0.22 + Math.random() * 0.35,
        fromVolcano,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = createGlowSpriteTex('rgba(255,240,180,1)', 'rgba(255,110,25,0.8)', 'rgba(180,30,10,0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 1.45,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildSteamParticles(): THREE.Points {
    const count = 160;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Keep steam & coastal sea spray strictly over the bay & volcano (never close to camera lens!)
      this.steamMeta.push({
        x: (Math.random() - 0.35) * 62,
        z: -48 + Math.random() * 42,
        phase: Math.random(),
        speed: 0.18 + Math.random() * 0.24,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = createGlowSpriteTex('rgba(255,235,205,0.42)', 'rgba(220,210,195,0.16)', 'rgba(200,200,200,0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      size: 4.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildMeteors(): void {
    // Shooting stars streaking through the coastal sky when Roche rings rain debris!
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, -1),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xffe4b5,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      this.scene.add(line);
      this.meteors.push({
        line,
        start: new THREE.Vector3(-40 + i * 24, 65 + (i % 3) * 14, -110),
        dir: new THREE.Vector3(0.72, -0.52, 0.15).normalize(),
        progress: Math.random(),
        speed: 0.45 + Math.random() * 0.4,
        cooldown: i * 1.1,
      });
    }
  }

  public triggerEclipse(): void {
    this.eclipseActive = true;
    this.eclipseHoldTimer = 14.0;
  }

  public update(dt: number, simTime: number, state: SimulationState): void {
    const step = 1 - Math.exp(-dt * 4.5);

    // 1. Solar Eclipse Alignment State (can be triggered right from the coastal town!)
    if (this.eclipseActive) {
      this.eclipseHoldTimer -= dt;
      if (this.eclipseHoldTimer <= 0 || state.rocheDisintegration > 0.65) {
        this.eclipseActive = false;
      }
    }
    const targetEclipse = this.eclipseActive && state.rocheDisintegration <= 0.65 ? 1.0 : 0.0;
    this.eclipseProgress = THREE.MathUtils.lerp(this.eclipseProgress, targetEclipse, 1 - Math.exp(-dt * 4.2));
    if (this.eclipseActive && Math.abs(1 - this.eclipseProgress) < 0.015) {
      this.eclipseProgress = 1.0;
    }

    // Axial tilt chaos subtly sways the Sun's altitude in the coastal sky!
    const chaosShift = state.axialChaos * 0.15 * Math.sin(simTime * 0.72);
    this.tmpSunDir.set(BASE_SUN_DIR.x, clamp(BASE_SUN_DIR.y + chaosShift, 0.09, 0.52), BASE_SUN_DIR.z).normalize();

    // Moon smoothly glides across the sky into exact Sun alignment during Eclipse demonstration
    this.tmpMoonDir.copy(BASE_MOON_DIR).lerp(this.tmpSunDir, this.eclipseProgress).normalize();

    // Compute how strongly the Moon currently covers the Sun (Total vs Annular vs Transit!)
    const angRatio = state.moonAngularDeg / Math.max(0.01, state.sunAngularDeg);
    const alignmentStrength = smoothstep(0.75, 0.99, this.eclipseProgress) * (1 - state.rocheDisintegration);
    const eclipseCoverage = alignmentStrength * clamp(angRatio * angRatio, 0, 1);
    const isTotalNow = alignmentStrength > 0.85 && angRatio >= 0.94;

    // 2. Position & Scale Sky Sun and Sky Moon with true-to-physics relative apparent angular sizes!
    const sunRadius = clamp(5.6 / state.params.sunDistanceAU, 1.9, 19.5);
    this.sunGroup.position.copy(this.tmpSunDir).multiplyScalar(SKY_SUN_DIST);
    this.sunMesh.scale.setScalar(sunRadius);
    this.sunMat.uniforms.uTime.value = simTime;

    const coronaDim = 1 - state.steamShroud * 0.55;
    const sunCoronaScale = sunRadius * (4.4 + Math.min(2.2, (state.solarIrradianceWm2 / 1361) * 0.32));
    this.sunCorona.scale.set(sunCoronaScale, sunCoronaScale, 1);
    (this.sunCorona.material as THREE.SpriteMaterial).opacity = clamp(
      (1.0 - eclipseCoverage * 0.88) * coronaDim,
      0.08,
      1.0
    );

    // Pearlescent diamond-ring / total solar eclipse corona!
    this.eclipseCorona.scale.set(sunRadius * 4.5, sunRadius * 4.5, 1);
    (this.eclipseCorona.material as THREE.SpriteMaterial).opacity = isTotalNow
      ? alignmentStrength * 0.94 * (1 - state.steamShroud * 0.8)
      : 0;

    // Moon apparent radius matches exact angular ratio against Sun (clamped gracefully so Supermoon frames cleanly in sky!)
    const moonDistFactor = SKY_MOON_DIST / SKY_SUN_DIST;
    const trueRatioMoonRadius = sunRadius * moonDistFactor * (state.moonAngularDeg / Math.max(0.01, state.sunAngularDeg));
    const moonRadius = clamp(trueRatioMoonRadius, 1.0, 21.5);
    this.moonMesh.position.copy(this.tmpMoonDir).multiplyScalar(SKY_MOON_DIST);
    const moonScale = moonRadius * Math.max(0.01, 1 - state.rocheDisintegration * 0.92);
    this.moonMesh.scale.setScalar(moonScale);
    this.moonMesh.visible = state.rocheDisintegration < 0.96;
    this.moonMesh.lookAt(0, 12, 0);

    const tidalStress = smoothstep(24500, 17500, state.params.moonDistanceKm);
    const phaseLight = this.moonMat.uniforms.uPhaseLightDir.value as THREE.Vector3;
    phaseLight.copy(GIBBOUS_PHASE_DIR).lerp(this.tmpSunDir, this.eclipseProgress).normalize();
    this.moonMat.uniforms.uEclipseProgress.value = this.eclipseProgress;
    this.moonMat.uniforms.uTidalStress.value = tidalStress;
    this.moonMat.uniforms.uOpacity.value = 1 - smoothstep(0.35, 0.96, state.rocheDisintegration);
    this.moonMat.uniforms.uTime.value = simTime;

    // 3. Sweeping Roche Limit Planetary Ring Arch across the sky!
    this.ringArchMesh.visible = state.rocheDisintegration > 0.02;
    this.ringArchMat.uniforms.uOpacity.value = state.rocheDisintegration * 0.92;
    this.ringArchMat.uniforms.uSteamShroud.value = state.steamShroud;
    this.ringArchMat.uniforms.uEclipseFactor.value = eclipseCoverage;

    // 4. Compute Horizon Fog Color matching the sky shader so terrain & ocean blend seamlessly
    const solarIrrNorm = state.solarIrradianceWm2 / 1361;
    const solarDim = clamp(0.42 + 0.62 * Math.pow(solarIrrNorm, 0.32), 0.28, 1.35);
    const fogCol = this.tmpColor.setRGB(0.56, 0.78, 0.96);
    fogCol.lerp(new THREE.Color(0.68, 0.82, 0.92), state.iceCoverage * 0.85);
    fogCol.lerp(new THREE.Color(0.92, 0.56, 0.2), state.steamShroud);
    const infernoMix = clamp(Math.max(state.magmaCoverage * 0.95, state.atmosphereStripping * 0.85), 0, 1);
    fogCol.lerp(new THREE.Color(0.65, 0.18, 0.06), infernoMix);
    fogCol.lerp(new THREE.Color(0.48, 0.32, 0.24), state.volcanicActivity * 0.45 * (1 - infernoMix));
    fogCol.multiplyScalar(solarDim);
    fogCol.lerp(new THREE.Color(0.28, 0.15, 0.14), eclipseCoverage * 0.82);

    // Sync daytime sky scatter tint onto the Moon's shadowed side so daytime Moon blends organically with the sky!
    (this.moonMat.uniforms.uSkyTint.value as THREE.Color).copy(fogCol);
    this.moonMat.uniforms.uDaytimeHaze.value = clamp(
      (0.55 - state.atmosphereStripping * 0.45) * (1 - state.steamShroud * 0.35),
      0.08,
      0.6
    );

    // 5. Dynamic Sea Level & Mega-Tide Wave Surge!
    // Modern Earth: y = 0.0, waveAmp = 0.18
    // Mega-Tides: ocean surges rhythmically up to y = +3.35 with towering 2.2-unit foaming rollers flooding the pier & waterfront!
    // Runaway Greenhouse: ocean drops to y = -2.8 exposing the cracked seabed!
    const tideCycle = 0.5 + 0.5 * Math.sin(simTime * 0.85);
    const megaSurge = state.tidalBulgeVisual * (0.9 + 2.55 * tideCycle) * (1 - state.iceCoverage * 0.92);
    const evapDrop = (1 - state.oceanLevel) * -2.9;
    const waterLevel = evapDrop + megaSurge * state.oceanLevel;
    const waveAmp = (0.16 + state.tidalBulgeVisual * 2.25) * state.oceanLevel;

    // 6. Update Sky, Terrain & Ocean Uniforms
    const su = this.skyMat.uniforms;
    su.uTime.value = simTime;
    su.uSunDir.value.copy(this.tmpSunDir);
    su.uIceCoverage.value = state.iceCoverage;
    su.uSteamShroud.value = state.steamShroud;
    su.uVolcanic.value = state.volcanicActivity;
    su.uMagma.value = state.magmaCoverage;
    su.uAtmoStripping.value = state.atmosphereStripping;
    su.uCloudCoverage.value = state.cloudCoverage;
    su.uEclipseFactor.value = eclipseCoverage;
    su.uSolarIrradianceNorm.value = solarIrrNorm;

    const tu = this.terrainMat.uniforms;
    tu.uTime.value = simTime;
    tu.uSunDir.value.copy(this.tmpSunDir);
    tu.uFogColor.value.copy(fogCol);
    tu.uWaterLevel.value = waterLevel;
    tu.uIceCoverage.value = state.iceCoverage;
    tu.uOceanLevel.value = state.oceanLevel;
    tu.uVegetation.value = state.vegetationCoverage;
    tu.uDesert.value = state.desertFraction;
    tu.uVolcanic.value = state.volcanicActivity;
    tu.uMagma.value = state.magmaCoverage;
    tu.uTidalBulge.value = state.tidalBulgeVisual;
    tu.uEclipseFactor.value = eclipseCoverage;
    tu.uSolarIrradianceNorm.value = solarIrrNorm;

    const ou = this.oceanMat.uniforms;
    ou.uTime.value = simTime;
    ou.uWaterLevel.value = waterLevel;
    ou.uWaveAmp.value = waveAmp;
    ou.uIceFreeze.value = state.iceCoverage;
    ou.uSunDir.value.copy(this.tmpSunDir);
    ou.uMoonDir.value.copy(this.tmpMoonDir);
    ou.uFogColor.value.copy(fogCol);
    ou.uOceanLevel.value = state.oceanLevel;
    ou.uTidalBulge.value = state.tidalBulgeVisual;
    ou.uSteamShroud.value = state.steamShroud;
    ou.uEclipseFactor.value = eclipseCoverage;
    ou.uSolarIrradianceNorm.value = solarIrrNorm;

    // 7. Update Scene Lights
    this.sunLight.position.copy(this.tmpSunDir).multiplyScalar(120);
    this.sunLight.intensity = clamp(1.1 + 1.05 * Math.pow(solarIrrNorm, 0.35), 0.35, 3.2) * (1 - eclipseCoverage * 0.88);
    this.sunLight.color.setRGB(
      1.0,
      clamp(0.95 - state.steamShroud * 0.3 - state.magmaCoverage * 0.25, 0.45, 1.0),
      clamp(0.88 - state.steamShroud * 0.55 - state.magmaCoverage * 0.45, 0.25, 1.0)
    );
    this.hemiLight.color.copy(fogCol);
    this.hemiLight.intensity = clamp(0.45 + 0.35 * solarDim, 0.18, 0.95) * (1 - eclipseCoverage * 0.72);

    this.volcanoPointLight.intensity = Math.max(state.volcanicActivity, state.magmaCoverage) * (28 + 8 * Math.sin(simTime * 5.0));

    // 8. Town Dynamic Materials: Roof Snow, Glowing Windows, Lighthouse Beacon, Trees, Boats!
    const roofSnowOpacity = smoothstep(0.16, 0.68, state.iceCoverage) * (1 - state.magmaCoverage);
    if (this.roofSnowMeshes.length > 0) {
      const mat = this.roofSnowMeshes[0].material as THREE.MeshStandardMaterial;
      mat.opacity = roofSnowOpacity;
    }

    // House windows glow warmly when civilization is alive, especially brighter during Eclipse twilight or dim Snowball sky!
    const darkSkyBoost = 0.35 + eclipseCoverage * 1.45 + smoothstep(0.7, 0.2, solarIrrNorm) * 0.85;
    this.windowMat.emissiveIntensity = state.cityLightsIntensity * darkSkyBoost;

    // Rotating coastal lighthouse beacon — only shines visibly in twilight, eclipse, storm, or dim outer-solar gloom!
    this.lighthouseBeam.rotation.y += dt * 1.15;
    const darknessNeed = clamp(
      eclipseCoverage * 0.9 + smoothstep(0.55, 0.18, solarIrrNorm) * 0.65 + state.steamShroud * 0.35,
      0,
      1
    );
    const beaconVis = darknessNeed * 0.34 * (0.25 + 0.75 * state.cityLightsIntensity);
    this.lighthouseBeam.visible = beaconVis > 0.02;
    (this.lighthouseBeam.material as THREE.MeshBasicMaterial).opacity = beaconVis;
    this.lighthouseBulbMat.color.setHex(state.cityLightsIntensity > 0.2 ? 0xfff3b0 : 0x475569);

    // Coastal Trees respond vividly: lush emerald -> autumn/parched -> snow-white -> charred dark
    const treeCol = this.tmpColor.setRGB(0.15, 0.4, 0.17);
    treeCol.lerp(new THREE.Color(0.56, 0.42, 0.2), clamp(state.desertFraction * 0.9, 0, 1));
    treeCol.lerp(new THREE.Color(0.88, 0.95, 1.0), smoothstep(0.25, 0.78, state.iceCoverage));
    treeCol.lerp(new THREE.Color(0.12, 0.1, 0.1), smoothstep(0.2, 0.8, Math.max(state.magmaCoverage, state.volcanicActivity * 0.6)));
    this.treeFoliageMat.color.lerp(treeCol, step);

    // Boats bob gently on waves, rock wildly during Mega-Tides, freeze locked in sea ice, or sit stranded on dried bay floor!
    const seaMobility = (1 - smoothstep(0.45, 0.9, state.iceCoverage)) * smoothstep(0.08, 0.3, state.oceanLevel);
    this.boats.forEach((b) => {
      const floorY = sampleTerrainHeight(b.baseX, b.baseZ) + 0.08;
      const waveY =
        waterLevel +
        Math.sin(b.baseZ * 0.24 - simTime * 1.9 + b.phase) * waveAmp * 0.55 * seaMobility;
      const finalY = Math.max(floorY, waveY);
      b.group.position.y = finalY;

      if (finalY <= floorY + 0.05 && state.oceanLevel < 0.35) {
        // Stranded and heeled over on dry seabed!
        b.group.rotation.z = 0.48;
        b.group.rotation.x = 0.12;
      } else {
        const rock = (0.06 + state.tidalBulgeVisual * 0.45) * seaMobility;
        b.group.rotation.z = Math.sin(simTime * 2.1 + b.phase) * rock;
        b.group.rotation.x = Math.cos(simTime * 1.6 + b.phase) * rock * 0.8;
      }
    });

    // 9. Update Dynamic Weather Particles
    // Snowfall
    const snowMat = this.snowPoints.material as THREE.PointsMaterial;
    const snowIntensity = smoothstep(5, -12, state.surfaceTempC) * (1 - state.atmosphereStripping * 0.9);
    snowMat.opacity = snowIntensity * 0.82;
    this.snowPoints.visible = snowIntensity > 0.02;
    if (this.snowPoints.visible) {
      const attr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.snowMeta.length; i++) {
        const m = this.snowMeta[i];
        m.y -= dt * m.speed;
        if (m.y < -1) m.y = 36;
        const px = m.x + Math.sin(simTime * 0.9 + m.drift) * 1.8;
        attr.setXYZ(i, px, m.y, m.z);
      }
      attr.needsUpdate = true;
    }

    // Volcanic Embers & Inferno Ash Plume
    const emberMat = this.emberPoints.material as THREE.PointsMaterial;
    const emberIntensity = Math.max(state.volcanicActivity, state.magmaCoverage);
    emberMat.opacity = smoothstep(0.12, 0.65, emberIntensity) * 0.9;
    this.emberPoints.visible = emberIntensity > 0.12;
    if (this.emberPoints.visible) {
      const attr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.emberMeta.length; i++) {
        const m = this.emberMeta[i];
        const prog = (m.phase + simTime * m.speed) % 1.0;
        if (m.fromVolcano) {
          // Billowing volcanic eruption plume soaring above the mountain caldera!
          const plumeR = 2.0 + prog * 18.0;
          const x = VOLCANO_POS.x + m.spreadX * (plumeR / 10) + prog * 12;
          const y = 21.5 + prog * 42.0;
          const z = VOLCANO_POS.z + m.spreadZ * (plumeR / 10);
          attr.setXYZ(i, x, y, z);
        } else {
          const x = m.spreadX + Math.sin(simTime + i) * 3.0;
          const y = prog * 34.0;
          const z = m.spreadZ;
          attr.setXYZ(i, x, y, z);
        }
      }
      attr.needsUpdate = true;
    }

    // Boiling Ocean Steam & Mega-Tide Sea Spray Mist
    const steamMat = this.steamPoints.material as THREE.PointsMaterial;
    const steamVis = Math.max(state.steamShroud * 0.75, state.tidalBulgeVisual * 0.55 * state.oceanLevel);
    steamMat.opacity = steamVis * 0.42;
    this.steamPoints.visible = steamVis > 0.08;
    if (this.steamPoints.visible) {
      const attr = this.steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.steamMeta.length; i++) {
        const m = this.steamMeta[i];
        const prog = (m.phase + simTime * m.speed) % 1.0;
        attr.setXYZ(i, m.x + prog * 6.0, waterLevel + 0.8 + prog * 14.0, m.z);
      }
      attr.needsUpdate = true;
    }

    // Shooting Star Meteors when Roche Planetary Rings are active!
    const meteorActive = state.rocheDisintegration > 0.25 && state.steamShroud < 0.7;
    this.meteors.forEach((m) => {
      const mat = m.line.material as THREE.LineBasicMaterial;
      if (!meteorActive) {
        mat.opacity = 0;
        return;
      }
      m.cooldown -= dt;
      if (m.cooldown > 0) {
        mat.opacity = 0;
        return;
      }
      m.progress += dt * m.speed;
      if (m.progress > 1.0) {
        m.progress = 0;
        m.cooldown = 1.2 + Math.random() * 3.5;
        m.start.set((Math.random() - 0.5) * 140, 58 + Math.random() * 32, -115 - Math.random() * 25);
        mat.opacity = 0;
        return;
      }
      const headDist = m.progress * 72;
      const tailDist = Math.max(0, headDist - 12);
      const attr = m.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.setXYZ(
        0,
        m.start.x + m.dir.x * tailDist,
        m.start.y + m.dir.y * tailDist,
        m.start.z + m.dir.z * tailDist
      );
      attr.setXYZ(
        1,
        m.start.x + m.dir.x * headDist,
        m.start.y + m.dir.y * headDist,
        m.start.z + m.dir.z * headDist
      );
      attr.needsUpdate = true;
      mat.opacity = Math.sin(m.progress * Math.PI) * state.rocheDisintegration * 0.9;
    });
  }

  public dispose(): void {
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
