import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ROCHE_LIMIT_KM, SimulationState } from '../simulation/physics';
import { CameraViewMode } from '../simulation/scenarios';
import { CoastalSurfaceScene } from './CoastalSurfaceScene';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  CLOUD_FRAGMENT_SHADER,
  CLOUD_VERTEX_SHADER,
  EARTH_FRAGMENT_SHADER,
  EARTH_VERTEX_SHADER,
  MOON_FRAGMENT_SHADER,
  MOON_VERTEX_SHADER,
  RING_FRAGMENT_SHADER,
  RING_VERTEX_SHADER,
  SUN_FRAGMENT_SHADER,
  SUN_VERTEX_SHADER,
  TIDE_SHELL_FRAGMENT_SHADER,
  TIDE_SHELL_VERTEX_SHADER,
} from './shaders';
import { generatePlanetTextures } from './textures';

const EARTH_RADIUS = 2.0;
const MOON_RADIUS = 0.545; // True Earth-to-Moon physical radius ratio (~0.2725)
const RING_INNER = 2.75;
const RING_OUTER = 5.2;
const SUN_RADIUS = 5.5;

const SUN_DIRECTION = new THREE.Vector3(-0.82, 0.14, 0.55).normalize();

function sunVisualDistance(au: number): number {
  return 14.0 + 34.0 * Math.pow(au, 0.85);
}

function moonVisualDistance(km: number): number {
  // Smooth perceptual mapping:
  // 12,000 km -> 3.05 | 18,470 km (Roche) -> 3.72 | 50,000 km -> 5.65 | 384,400 km -> 13.0 | 1,200,000 km -> 21.8
  const norm = Math.max(0, (km - 12000) / (1200000 - 12000));
  return 3.05 + 18.8 * Math.pow(norm, 0.48);
}

function createRadialGlowTexture(innerColor: string, midColor: string, outerColor: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerColor);
  grad.addColorStop(0.22, midColor);
  grad.addColorStop(0.55, outerColor);
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCircleOrbitLine(radius: number, color: number, opacity: number, segments = 160): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineLoop(geo, mat);
}

function createRadialRingGeometry(innerR: number, outerR: number, segments = 144): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = v.length();
    const u = (r - innerR) / (outerR - innerR);
    uv.setXY(i, THREE.MathUtils.clamp(u, 0, 1), 0.5);
  }
  geo.rotateX(-Math.PI / 2);
  return geo;
}

interface SmoothVisualState {
  sunDistanceAU: number;
  moonDistanceKm: number;
  surfaceTempC: number;
  iceCoverage: number;
  oceanLevel: number;
  vegetationCoverage: number;
  desertFraction: number;
  volcanicActivity: number;
  magmaCoverage: number;
  tidalBulgeVisual: number;
  cityLightsIntensity: number;
  cloudCoverage: number;
  steamShroud: number;
  atmosphereStripping: number;
  rocheDisintegration: number;
  axialChaos: number;
  solarIrradianceNorm: number;
  moonOrbitPeriodDays: number;
  dayLengthHours: number;
  sunAngularDeg: number;
  moonAngularDeg: number;
}

export interface EarthSceneCallbacks {
  onViewModeChange?: (mode: CameraViewMode) => void;
  onTransitionOverlay?: (opacity: number, label: string | null) => void;
}

interface DebrisParticle {
  radius: number;
  angle: number;
  speed: number;
  yOffset: number;
  scale: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

export class EarthSystemScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private clock = new THREE.Clock();
  private rafId = 0;
  private simTime = 0;
  private timeScale = 1.0;
  private showGuides = true;

  // Target & smoothly interpolated state
  private targetState: SimulationState;
  private smooth: SmoothVisualState;

  // Scene hierarchy
  private earthTiltGroup: THREE.Group;
  private earthSpinGroup: THREE.Group;
  private earthMesh: THREE.Mesh;
  private tideShellMesh: THREE.Mesh;
  private cloudMesh: THREE.Mesh;
  private atmosphereMesh: THREE.Mesh;
  private axisLine: THREE.Line;
  private rocheRingMesh: THREE.Mesh;
  private debrisInstanced: THREE.InstancedMesh;
  private debrisParticles: DebrisParticle[] = [];

  private moonOrbitGroup: THREE.Group;
  private moonMesh: THREE.Mesh;
  private moonOrbitLine: THREE.LineLoop;
  private rocheLimitGuide: THREE.LineLoop;
  private moonAngle = 0.72;
  private targetEclipseAngle: number | null = null;

  private sunGroup: THREE.Group;
  private sunMesh: THREE.Mesh;
  private sunCoronaSprite: THREE.Sprite;
  private solarGuidesGroup: THREE.Group;
  private earthOrbitGuideLine: THREE.LineLoop;
  private habitableZoneMesh: THREE.Mesh;

  private solarWindPoints: THREE.Points;
  private solarWindMeta: Array<{ phase: number; spreadY: number; spreadZ: number; speed: number }> = [];

  // Shader material references
  private earthMat: THREE.ShaderMaterial;
  private tideMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private atmoMat: THREE.ShaderMaterial;
  private moonMat: THREE.ShaderMaterial;
  private ringMat: THREE.ShaderMaterial;
  private sunMat: THREE.ShaderMaterial;

  // Camera & Space/Surface transition state
  private viewMode: CameraViewMode = 'earth';
  private activeLayer: 'space' | 'surface' = 'space';
  private surfaceScene: CoastalSurfaceScene;
  private callbacks: EarthSceneCallbacks;
  private isCameraTransitioning = false;
  private camTargetPos = new THREE.Vector3(0.6, 1.6, 6.2);
  private camTargetLookAt = new THREE.Vector3(0, 0, 0);
  private transitionStage: 'idle' | 'fade_in' | 'fade_out' = 'idle';
  private transitionProgress = 0;
  private pendingLayer: 'space' | 'surface' = 'space';
  private pendingSpaceView: CameraViewMode = 'earth';
  private transitionLabel: string | null = null;
  private autoZoomCooldown = 0;

  // Reusable temp math objects (zero per-frame GC churn)
  private tmpVec3A = new THREE.Vector3();
  private tmpVec3B = new THREE.Vector3();
  private tmpVec3C = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpScale = new THREE.Vector3();

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialState: SimulationState,
    callbacks: EarthSceneCallbacks = {}
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.targetState = initialState;
    this.smooth = {
      sunDistanceAU: initialState.params.sunDistanceAU,
      moonDistanceKm: initialState.params.moonDistanceKm,
      surfaceTempC: initialState.surfaceTempC,
      iceCoverage: initialState.iceCoverage,
      oceanLevel: initialState.oceanLevel,
      vegetationCoverage: initialState.vegetationCoverage,
      desertFraction: initialState.desertFraction,
      volcanicActivity: initialState.volcanicActivity,
      magmaCoverage: initialState.magmaCoverage,
      tidalBulgeVisual: initialState.tidalBulgeVisual,
      cityLightsIntensity: initialState.cityLightsIntensity,
      cloudCoverage: initialState.cloudCoverage,
      steamShroud: initialState.steamShroud,
      atmosphereStripping: initialState.atmosphereStripping,
      rocheDisintegration: initialState.rocheDisintegration,
      axialChaos: initialState.axialChaos,
      solarIrradianceNorm: initialState.solarIrradianceWm2 / 1361,
      moonOrbitPeriodDays: initialState.moonOrbitPeriodDays,
      dayLengthHours: initialState.dayLengthHours,
      sunAngularDeg: initialState.sunAngularDeg,
      moonAngularDeg: initialState.moonAngularDeg,
    };

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#02050c');

    this.camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      800
    );
    this.camera.position.set(0.8, 1.5, 6.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 2.95;
    this.controls.maxDistance = 175;
    this.controls.addEventListener('start', () => {
      this.isCameraTransitioning = false;
    });

    // Procedural Textures
    const textures = generatePlanetTextures();

    // Ground-level Coastal Town 3D Scene (shares WebGL context & procedural Moon/Ring textures)
    this.surfaceScene = new CoastalSurfaceScene(textures);

    // Deep-Space Starfield
    this.buildStarfield();

    // --- Earth System Hierarchy ---
    this.earthTiltGroup = new THREE.Group();
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.44);
    this.scene.add(this.earthTiltGroup);

    this.earthSpinGroup = new THREE.Group();
    this.earthTiltGroup.add(this.earthSpinGroup);

    // 1. Earth Surface Sphere
    this.earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: {
        uDataMap: { value: textures.earthDataTexture },
        uCloudMap: { value: textures.cloudTexture },
        uTime: { value: 0 },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uMoonPos: { value: new THREE.Vector3(10, 0, 0) },
        uMoonRadius: { value: MOON_RADIUS },
        uMoonDir: { value: new THREE.Vector3(1, 0, 0) },
        uIceCoverage: { value: this.smooth.iceCoverage },
        uOceanLevel: { value: this.smooth.oceanLevel },
        uVegetation: { value: this.smooth.vegetationCoverage },
        uDesert: { value: this.smooth.desertFraction },
        uVolcanic: { value: this.smooth.volcanicActivity },
        uMagma: { value: this.smooth.magmaCoverage },
        uTidalBulge: { value: this.smooth.tidalBulgeVisual },
        uCityLights: { value: this.smooth.cityLightsIntensity },
        uCloudCoverage: { value: this.smooth.cloudCoverage },
        uSteamShroud: { value: this.smooth.steamShroud },
        uAtmoStripping: { value: this.smooth.atmosphereStripping },
        uRocheDisintegration: { value: this.smooth.rocheDisintegration },
        uSolarIrradianceNorm: { value: this.smooth.solarIrradianceNorm },
        uEarthUp: { value: new THREE.Vector3(0, 1, 0) },
        uRingInner: { value: RING_INNER },
        uRingOuter: { value: RING_OUTER },
      },
    });
    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS, 96, 64), this.earthMat);
    // Start rotated so Eurasia/Africa/Pacific look great right on launch
    this.earthSpinGroup.rotation.y = -2.25;
    this.earthSpinGroup.add(this.earthMesh);

    // 2. Dynamic Tidal Ocean Shell (Prolate Ellipsoid Deforming Toward Moon)
    this.tideMat = new THREE.ShaderMaterial({
      vertexShader: TIDE_SHELL_VERTEX_SHADER,
      fragmentShader: TIDE_SHELL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMoonDir: { value: new THREE.Vector3(1, 0, 0) },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uTidalBulge: { value: 0 },
        uOceanLevel: { value: 1 },
        uIceCoverage: { value: 0.1 },
        uTime: { value: 0 },
      },
    });
    this.tideShellMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS * 1.008, 72, 48), this.tideMat);
    this.earthTiltGroup.add(this.tideShellMesh);

    // 3. Dynamic Cloud Sphere
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCloudMap: { value: textures.cloudTexture },
        uTime: { value: 0 },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uMoonPos: { value: new THREE.Vector3(10, 0, 0) },
        uMoonRadius: { value: MOON_RADIUS },
        uCloudCoverage: { value: this.smooth.cloudCoverage },
        uSteamShroud: { value: this.smooth.steamShroud },
        uVolcanic: { value: this.smooth.volcanicActivity },
        uAtmoStripping: { value: this.smooth.atmosphereStripping },
        uRocheDisintegration: { value: this.smooth.rocheDisintegration },
        uEarthUp: { value: new THREE.Vector3(0, 1, 0) },
        uRingInner: { value: RING_INNER },
        uRingOuter: { value: RING_OUTER },
      },
    });
    this.cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS * 1.022, 72, 48), this.cloudMat);
    this.earthSpinGroup.add(this.cloudMesh);

    // 4. Outer Atmospheric Scattering Halo
    this.atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: SUN_DIRECTION.clone() },
        uIceCoverage: { value: this.smooth.iceCoverage },
        uSteamShroud: { value: this.smooth.steamShroud },
        uAtmoStripping: { value: this.smooth.atmosphereStripping },
      },
    });
    this.atmosphereMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_RADIUS * 1.13, 64, 48), this.atmoMat);
    this.earthTiltGroup.add(this.atmosphereMesh);

    // 5. Spin Axis Pole Indicator (subtle, becomes prominent when axial tilt destabilizes)
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -EARTH_RADIUS * 1.55, 0),
      new THREE.Vector3(0, EARTH_RADIUS * 1.55, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.25,
    });
    this.axisLine = new THREE.Line(axisGeo, axisMat);
    this.earthTiltGroup.add(this.axisLine);

    // 6. Planetary Ring System (formed when Moon crosses Roche Limit)
    this.ringMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX_SHADER,
      fragmentShader: RING_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uRingMap: { value: textures.ringTexture },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uEarthRadius: { value: EARTH_RADIUS },
        uOpacity: { value: 0 },
      },
    });
    this.rocheRingMesh = new THREE.Mesh(createRadialRingGeometry(RING_INNER, RING_OUTER, 144), this.ringMat);
    this.earthTiltGroup.add(this.rocheRingMesh);

    // 7. Instanced 3D Lunar Shatter Debris Shards
    const shardCount = 950;
    const shardGeo = new THREE.DodecahedronGeometry(0.055, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xc9c2b8,
      roughness: 0.85,
      metalness: 0.1,
    });
    this.debrisInstanced = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    this.debrisInstanced.visible = false;
    for (let i = 0; i < shardCount; i++) {
      const t = Math.random();
      const radius = RING_INNER + Math.pow(t, 0.9) * (RING_OUTER - RING_INNER);
      // Keplerian angular velocity: inner debris orbits faster!
      const speed = 0.55 * Math.pow(RING_INNER / radius, 1.5);
      this.debrisParticles.push({
        radius,
        angle: Math.random() * Math.PI * 2,
        speed,
        yOffset: (Math.random() - 0.5) * 0.16,
        scale: 0.35 + Math.pow(Math.random(), 2.2) * 1.45,
        rotSpeedX: (Math.random() - 0.5) * 2.0,
        rotSpeedY: (Math.random() - 0.5) * 2.0,
      });
    }
    this.earthTiltGroup.add(this.debrisInstanced);

    // Directional & ambient lights for standard materials (debris shards)
    const dirLight = new THREE.DirectionalLight(0xfff5e8, 2.2);
    dirLight.position.copy(SUN_DIRECTION).multiplyScalar(60);
    this.scene.add(dirLight);
    this.scene.add(new THREE.AmbientLight(0x182640, 0.5));

    // --- Moon & Orbital Guides ---
    this.moonOrbitGroup = new THREE.Group();
    // Realistic 5.14° lunar orbital inclination
    this.moonOrbitGroup.rotation.x = THREE.MathUtils.degToRad(5.14);
    this.scene.add(this.moonOrbitGroup);

    this.moonMat = new THREE.ShaderMaterial({
      vertexShader: MOON_VERTEX_SHADER,
      fragmentShader: MOON_FRAGMENT_SHADER,
      transparent: true,
      uniforms: {
        uMoonMap: { value: textures.moonTexture },
        uSunDir: { value: SUN_DIRECTION.clone() },
        uTidalStress: { value: 0 },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
      },
    });
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(MOON_RADIUS, 48, 32), this.moonMat);
    this.moonOrbitGroup.add(this.moonMesh);

    this.moonOrbitLine = createCircleOrbitLine(1.0, 0x38bdf8, 0.22, 180);
    this.moonOrbitGroup.add(this.moonOrbitLine);

    this.rocheLimitGuide = createCircleOrbitLine(moonVisualDistance(ROCHE_LIMIT_KM), 0xf43f5e, 0.35, 128);
    this.moonOrbitGroup.add(this.rocheLimitGuide);

    // --- Sun & Solar Habitable Zone Guides ---
    this.sunGroup = new THREE.Group();
    this.scene.add(this.sunGroup);

    this.sunMat = new THREE.ShaderMaterial({
      vertexShader: SUN_VERTEX_SHADER,
      fragmentShader: SUN_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
      },
    });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_RADIUS, 48, 32), this.sunMat);
    this.sunGroup.add(this.sunMesh);

    const coronaTex = createRadialGlowTexture(
      'rgba(255, 250, 225, 1.0)',
      'rgba(255, 185, 75, 0.55)',
      'rgba(255, 95, 20, 0.14)'
    );
    const coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.sunCoronaSprite = new THREE.Sprite(coronaMat);
    this.sunCoronaSprite.scale.set(SUN_RADIUS * 5.6, SUN_RADIUS * 5.6, 1);
    this.sunGroup.add(this.sunCoronaSprite);

    // Solar system orbital guides centered on the Sun (especially illuminating in Solar Overview!)
    this.solarGuidesGroup = new THREE.Group();
    this.sunGroup.add(this.solarGuidesGroup);

    const hzInner = sunVisualDistance(0.91);
    const hzOuter = sunVisualDistance(1.24);
    const hzGeo = new THREE.RingGeometry(hzInner, hzOuter, 128);
    hzGeo.rotateX(-Math.PI / 2);
    const hzMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    this.habitableZoneMesh = new THREE.Mesh(hzGeo, hzMat);
    this.solarGuidesGroup.add(this.habitableZoneMesh);

    // Subtle borders for habitable zone
    this.solarGuidesGroup.add(createCircleOrbitLine(hzInner, 0x34d399, 0.35, 160));
    this.solarGuidesGroup.add(createCircleOrbitLine(hzOuter, 0x34d399, 0.28, 160));

    // Earth's current orbit line around Sun
    this.earthOrbitGuideLine = createCircleOrbitLine(1.0, 0x38bdf8, 0.38, 180);
    this.solarGuidesGroup.add(this.earthOrbitGuideLine);

    // --- Atmospheric Escape / Solar Wind Plasma Tail ---
    const windCount = 550;
    const windPositions = new Float32Array(windCount * 3);
    for (let i = 0; i < windCount; i++) {
      this.solarWindMeta.push({
        phase: Math.random(),
        spreadY: (Math.random() - 0.5) * 2.0,
        spreadZ: (Math.random() - 0.5) * 2.0,
        speed: 0.35 + Math.random() * 0.55,
      });
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(windPositions, 3));
    const windTex = createRadialGlowTexture(
      'rgba(255, 185, 120, 0.95)',
      'rgba(255, 90, 45, 0.45)',
      'rgba(255, 40, 20, 0.0)'
    );
    const windMat = new THREE.PointsMaterial({
      map: windTex,
      size: 0.48,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.solarWindPoints = new THREE.Points(windGeo, windMat);
    this.scene.add(this.solarWindPoints);

    // Resize handling
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Start render loop
    this.animate();
  }

  private buildStarfield(): void {
    const count = 3400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#dbeafe'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fed7aa'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 240 + Math.random() * 220;
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      // Concentrate ~30% of stars slightly toward a subtle Milky Way band
      const isMilkyWay = i < count * 0.3;
      const yVal = isMilkyWay ? (Math.random() - 0.5) * 0.34 : u;
      const sinPhi = Math.sqrt(Math.max(0, 1 - yVal * yVal));

      let x = r * sinPhi * Math.cos(theta);
      let y = r * yVal;
      let z = r * sinPhi * Math.sin(theta);

      if (isMilkyWay) {
        // Tilt the galactic plane ~32 deg
        const tilt = 0.56;
        const ny = y * Math.cos(tilt) - z * Math.sin(tilt);
        const nz = y * Math.sin(tilt) + z * Math.cos(tilt);
        y = ny;
        z = nz;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const c = palette[i % palette.length];
      const bright = isMilkyWay ? 0.45 + Math.random() * 0.45 : 0.55 + Math.random() * 0.45;
      colors[i * 3] = c.r * bright;
      colors[i * 3 + 1] = c.g * bright;
      colors[i * 3 + 2] = c.b * bright;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 1.05,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(geo, mat));
  }

  public updateSimulationState(state: SimulationState): void {
    this.targetState = state;
  }

  public setTimeScale(scale: number): void {
    this.timeScale = scale;
  }

  public setShowGuides(show: boolean): void {
    this.showGuides = show;
  }

  private applySpaceCameraTarget(mode: CameraViewMode): void {
    this.isCameraTransitioning = true;
    this.controls.minDistance = 2.95;
    this.controls.maxDistance = 175;
    this.controls.maxPolarAngle = Math.PI;
    this.controls.minPolarAngle = 0;

    if (mode === 'earth') {
      this.camTargetLookAt.set(0, 0, 0);
      this.camTargetPos.set(0.8, 1.45, 6.2);
    } else if (mode === 'earth-moon') {
      const mDist = moonVisualDistance(this.targetState.params.moonDistanceKm);
      const span = Math.max(10.5, Math.min(26, mDist * 1.45));
      this.camTargetLookAt.set(0, 0, 0);
      this.camTargetPos.set(span * 0.22, span * 0.62, span * 1.15);
    } else if (mode === 'solar') {
      const sDist = sunVisualDistance(this.targetState.params.sunDistanceAU);
      const sunPos = SUN_DIRECTION.clone().multiplyScalar(sDist);
      this.camTargetLookAt.copy(sunPos).multiplyScalar(0.55);
      const elev = Math.max(44, sDist * 0.95);
      this.camTargetPos.set(
        sunPos.x * 0.45 + 24,
        elev,
        sunPos.z * 0.45 + Math.max(48, sDist * 1.05)
      );
    }
  }

  private applySurfaceCameraDefault(immediate = false): void {
    this.controls.minDistance = 8;
    this.controls.maxDistance = 82;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.485;

    // Scenic hillside overlook framing town, visible lighthouse headland, boats, alpine mountains, ocean bay & sky cleanly between HUD panels
    this.camTargetLookAt.set(-2, 7.6, -24);
    this.camTargetPos.set(17, 13.8, 37);
    if (immediate) {
      this.camera.position.copy(this.camTargetPos);
      this.controls.target.copy(this.camTargetLookAt);
      this.isCameraTransitioning = false;
    } else {
      this.isCameraTransitioning = true;
    }
  }

  private beginLayerTransition(targetLayer: 'space' | 'surface', spaceMode: CameraViewMode): void {
    if (this.activeLayer === targetLayer && this.transitionStage === 'idle') return;
    this.pendingLayer = targetLayer;
    this.pendingSpaceView = spaceMode;
    this.transitionStage = 'fade_in';
    this.transitionProgress = 0;
    this.transitionLabel = targetLayer === 'surface' ? '正在穿越大气层 · 降落海滨小镇...' : '正在升空离开地表 · 返回太空视角...';
    this.autoZoomCooldown = 1.4;

    if (targetLayer === 'surface') {
      // Dive camera into Earth's surface during atmospheric flash
      this.isCameraTransitioning = true;
      this.camTargetLookAt.set(0, 0, 0);
      const diveDir = this.camera.position.clone().normalize();
      if (diveDir.lengthSq() < 0.01) diveDir.set(0.2, 0.3, 1).normalize();
      this.camTargetPos.copy(diveDir).multiplyScalar(2.25);
    } else {
      // Tilt camera skyward while launching out of the coastal town
      this.isCameraTransitioning = true;
      this.camTargetLookAt.set(0, 38, -25);
      this.camTargetPos.set(22, 34, 42);
    }
  }

  public setCameraView(mode: CameraViewMode): void {
    this.viewMode = mode;
    if (mode === 'surface') {
      if (this.activeLayer === 'surface') {
        this.applySurfaceCameraDefault(false);
      } else {
        this.beginLayerTransition('surface', 'earth');
      }
      return;
    }

    if (this.activeLayer === 'surface') {
      this.beginLayerTransition('space', mode);
    } else {
      this.applySpaceCameraTarget(mode);
    }
  }

  /** Smoothly aligns the Moon between Earth and Sun — works in both Space and Coastal Town views! */
  public alignSolarEclipse(): void {
    if (this.activeLayer === 'surface') {
      this.surfaceScene.triggerEclipse();
      // Aim coastal overlook directly at the centered eclipsed Sun above the ocean bay & lighthouse!
      this.isCameraTransitioning = true;
      this.camTargetLookAt.set(2, 13.5, -42);
      this.camTargetPos.set(16, 12.2, 36);
      return;
    }

    const targetAngle = Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
    this.targetEclipseAngle = targetAngle;
    this.viewMode = 'earth';
    this.isCameraTransitioning = true;
    this.camTargetLookAt.set(0, 0, 0);
    this.camTargetPos.set(-3.2, 1.6, 5.2);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const step = 1 - Math.exp(-dt * 7.0); // Snappy, silky ~0.25s visual easing

    // Smoothly interpolate visual state
    const t = this.targetState;
    const s = this.smooth;
    s.sunDistanceAU = THREE.MathUtils.lerp(s.sunDistanceAU, t.params.sunDistanceAU, step);
    s.moonDistanceKm = THREE.MathUtils.lerp(s.moonDistanceKm, t.params.moonDistanceKm, step);
    s.surfaceTempC = THREE.MathUtils.lerp(s.surfaceTempC, t.surfaceTempC, step);
    s.iceCoverage = THREE.MathUtils.lerp(s.iceCoverage, t.iceCoverage, step);
    s.oceanLevel = THREE.MathUtils.lerp(s.oceanLevel, t.oceanLevel, step);
    s.vegetationCoverage = THREE.MathUtils.lerp(s.vegetationCoverage, t.vegetationCoverage, step);
    s.desertFraction = THREE.MathUtils.lerp(s.desertFraction, t.desertFraction, step);
    s.volcanicActivity = THREE.MathUtils.lerp(s.volcanicActivity, t.volcanicActivity, step);
    s.magmaCoverage = THREE.MathUtils.lerp(s.magmaCoverage, t.magmaCoverage, step);
    s.tidalBulgeVisual = THREE.MathUtils.lerp(s.tidalBulgeVisual, t.tidalBulgeVisual, step);
    s.cityLightsIntensity = THREE.MathUtils.lerp(s.cityLightsIntensity, t.cityLightsIntensity, step);
    s.cloudCoverage = THREE.MathUtils.lerp(s.cloudCoverage, t.cloudCoverage, step);
    s.steamShroud = THREE.MathUtils.lerp(s.steamShroud, t.steamShroud, step);
    s.atmosphereStripping = THREE.MathUtils.lerp(s.atmosphereStripping, t.atmosphereStripping, step);
    s.rocheDisintegration = THREE.MathUtils.lerp(s.rocheDisintegration, t.rocheDisintegration, step);
    s.axialChaos = THREE.MathUtils.lerp(s.axialChaos, t.axialChaos, step);
    s.solarIrradianceNorm = THREE.MathUtils.lerp(s.solarIrradianceNorm, t.solarIrradianceWm2 / 1361, step);
    s.moonOrbitPeriodDays = THREE.MathUtils.lerp(s.moonOrbitPeriodDays, t.moonOrbitPeriodDays, step);
    s.dayLengthHours = THREE.MathUtils.lerp(s.dayLengthHours, t.dayLengthHours, step);
    s.sunAngularDeg = THREE.MathUtils.lerp(s.sunAngularDeg, t.sunAngularDeg, step);
    s.moonAngularDeg = THREE.MathUtils.lerp(s.moonAngularDeg, t.moonAngularDeg, step);

    this.simTime += dt * this.timeScale;
    if (this.autoZoomCooldown > 0) {
      this.autoZoomCooldown = Math.max(0, this.autoZoomCooldown - dt);
    }

    // Handle Space <-> Surface atmospheric dive fade transition
    if (this.transitionStage === 'fade_in') {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt * 2.8);
      this.callbacks.onTransitionOverlay?.(this.transitionProgress, this.transitionLabel);
      if (this.transitionProgress >= 1) {
        this.activeLayer = this.pendingLayer;
        if (this.activeLayer === 'surface') {
          this.applySurfaceCameraDefault(true);
        } else {
          this.applySpaceCameraTarget(this.pendingSpaceView);
          // Place camera slightly closer than target so it gracefully glides outward on emergence
          this.camera.position.copy(this.camTargetPos).multiplyScalar(0.75);
          this.controls.target.copy(this.camTargetLookAt);
        }
        this.transitionStage = 'fade_out';
        this.transitionProgress = 1;
      }
    } else if (this.transitionStage === 'fade_out') {
      this.transitionProgress = Math.max(0, this.transitionProgress - dt * 2.5);
      this.callbacks.onTransitionOverlay?.(
        this.transitionProgress,
        this.transitionProgress > 0.15 ? this.transitionLabel : null
      );
      if (this.transitionProgress <= 0) {
        this.transitionStage = 'idle';
        this.transitionLabel = null;
        this.callbacks.onTransitionOverlay?.(0, null);
      }
    }

    // Natural scroll-wheel zoom-in to land on Earth, or zoom-out from Surface back to Space!
    if (this.transitionStage === 'idle' && !this.isCameraTransitioning && this.autoZoomCooldown <= 0) {
      const camDist = this.camera.position.distanceTo(this.controls.target);
      if (this.activeLayer === 'space' && this.viewMode === 'earth' && camDist < 3.12) {
        this.viewMode = 'surface';
        this.beginLayerTransition('surface', 'earth');
        this.callbacks.onViewModeChange?.('surface');
      } else if (this.activeLayer === 'surface' && camDist > 78.5) {
        this.viewMode = 'earth';
        this.beginLayerTransition('space', 'earth');
        this.callbacks.onViewModeChange?.('earth');
      }
    }

    // --- 1. Earth Rotation & Chaotic Axial Wobble ---
    const spinRate = 0.14 * (24 / Math.max(6, s.dayLengthHours));
    this.earthSpinGroup.rotation.y += dt * this.timeScale * spinRate;

    // Stable 23.44° tilt normally; oscillates dramatically when Moon recedes beyond stabilization threshold!
    const baseTiltRad = THREE.MathUtils.degToRad(23.44);
    const chaosAmp = s.axialChaos * THREE.MathUtils.degToRad(34);
    const chaosTilt = baseTiltRad + Math.sin(this.simTime * 0.72) * chaosAmp;
    const chaosPrecess = Math.cos(this.simTime * 0.48) * chaosAmp * 0.75;
    this.earthTiltGroup.rotation.z = chaosTilt;
    this.earthTiltGroup.rotation.x = chaosPrecess;

    // Spin axis visibility
    const axisMat = this.axisLine.material as THREE.LineBasicMaterial;
    axisMat.opacity = this.showGuides ? 0.14 + s.axialChaos * 0.65 : s.axialChaos * 0.5;
    axisMat.color.setHex(s.axialChaos > 0.35 ? 0xf472b6 : 0x94a3b8);

    // Earth equatorial up vector in world space (for ring shadow projection)
    this.earthTiltGroup.updateMatrixWorld();
    const earthUp = this.tmpVec3A.set(0, 1, 0).transformDirection(this.earthTiltGroup.matrixWorld).normalize();

    // --- 2. Moon Orbit & Eclipse Alignment ---
    const moonDist = moonVisualDistance(s.moonDistanceKm);
    if (this.targetEclipseAngle !== null) {
      // Shortest angular path to exact eclipse alignment
      let diff = this.targetEclipseAngle - this.moonAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.moonAngle += diff * (1 - Math.exp(-dt * 4.5));
      // Flatten inclination briefly so umbra hits near Earth's equator crisply
      this.moonOrbitGroup.rotation.x = THREE.MathUtils.lerp(
        this.moonOrbitGroup.rotation.x,
        THREE.MathUtils.degToRad(1.2),
        step
      );
      if (Math.abs(diff) < 0.008) {
        this.targetEclipseAngle = null;
      }
    } else {
      // Keplerian angular speed (clamped so very close Moon looks swift yet graceful)
      const moonAngSpeed = THREE.MathUtils.clamp(
        0.16 * (27.32 / Math.max(0.45, s.moonOrbitPeriodDays)),
        0.03,
        1.85
      );
      this.moonAngle += dt * this.timeScale * moonAngSpeed;
      this.moonOrbitGroup.rotation.x = THREE.MathUtils.lerp(
        this.moonOrbitGroup.rotation.x,
        THREE.MathUtils.degToRad(5.14),
        step * 0.5
      );
    }

    this.moonMesh.position.set(Math.cos(this.moonAngle) * moonDist, 0, Math.sin(this.moonAngle) * moonDist);
    // Moon is tidally locked (always faces Earth)
    this.moonMesh.rotation.y = -this.moonAngle + Math.PI;

    // Moon world position & unit direction
    this.moonOrbitGroup.updateMatrixWorld();
    const moonWorldPos = this.tmpVec3B.copy(this.moonMesh.position).applyMatrix4(this.moonOrbitGroup.matrixWorld);
    const moonDirWorld = this.tmpVec3C.copy(moonWorldPos).normalize();

    // Moon fractures & dissolves smoothly into the Roche Ring
    const tidalStress = THREE.MathUtils.smoothstep(24500 - s.moonDistanceKm, 0, 7000);
    const moonScale = Math.max(0.01, 1.0 - s.rocheDisintegration * 0.92);
    this.moonMesh.scale.setScalar(moonScale);
    this.moonMesh.visible = s.rocheDisintegration < 0.96;
    this.moonMat.uniforms.uTidalStress.value = tidalStress;
    this.moonMat.uniforms.uOpacity.value = 1.0 - THREE.MathUtils.smoothstep(s.rocheDisintegration, 0.35, 0.96);
    this.moonMat.uniforms.uTime.value = this.simTime;

    // Moon orbit & Roche limit visual guides
    this.moonOrbitLine.scale.setScalar(moonDist);
    this.moonOrbitLine.visible = this.showGuides && s.rocheDisintegration < 0.85;
    (this.moonOrbitLine.material as THREE.LineBasicMaterial).opacity =
      this.viewMode === 'earth-moon' ? 0.32 : this.viewMode === 'solar' ? 0.14 : 0.16;

    const showRocheGuide =
      this.showGuides && (this.viewMode === 'earth-moon' || s.moonDistanceKm < 85000);
    this.rocheLimitGuide.visible = showRocheGuide;
    (this.rocheLimitGuide.material as THREE.LineBasicMaterial).opacity =
      s.moonDistanceKm < 32000 ? 0.62 : 0.26;

    // --- 3. Planetary Ring & Shattered Debris Shards ---
    this.ringMat.uniforms.uOpacity.value = s.rocheDisintegration * 0.92;
    this.rocheRingMesh.visible = s.rocheDisintegration > 0.01;

    if (s.rocheDisintegration > 0.02) {
      this.debrisInstanced.visible = true;
      const spreadScale = THREE.MathUtils.smoothstep(s.rocheDisintegration, 0.02, 0.7);
      for (let i = 0; i < this.debrisParticles.length; i++) {
        const p = this.debrisParticles[i];
        p.angle += dt * this.timeScale * p.speed;
        const r = p.radius;
        const x = Math.cos(p.angle) * r;
        const z = Math.sin(p.angle) * r;
        const y = p.yOffset * (1.4 - spreadScale * 0.6);

        this.tmpEuler.set(
          this.simTime * p.rotSpeedX + i,
          this.simTime * p.rotSpeedY,
          i * 0.37
        );
        this.tmpQuat.setFromEuler(this.tmpEuler);
        const sc = p.scale * spreadScale;
        this.tmpScale.set(sc * 1.15, sc * 0.72, sc);
        this.tmpMat4.compose(this.tmpVec3A.set(x, y, z), this.tmpQuat, this.tmpScale);
        this.debrisInstanced.setMatrixAt(i, this.tmpMat4);
      }
      this.debrisInstanced.instanceMatrix.needsUpdate = true;
      // Re-compute earthUp since tmpVec3A was reused
      earthUp.set(0, 1, 0).transformDirection(this.earthTiltGroup.matrixWorld).normalize();
    } else {
      this.debrisInstanced.visible = false;
    }

    // --- 4. Sun Distance, Corona Intensity & Solar Guides ---
    const sunDist = sunVisualDistance(s.sunDistanceAU);
    this.sunGroup.position.copy(SUN_DIRECTION).multiplyScalar(sunDist);
    this.sunMat.uniforms.uTime.value = this.simTime;

    const coronaScale = SUN_RADIUS * (4.8 + Math.min(3.5, s.solarIrradianceNorm * 0.45));
    this.sunCoronaSprite.scale.set(coronaScale, coronaScale, 1);

    // Orient Solar Guides so Earth's orbital plane passes through (0, 0, 0)
    // Align solarGuidesGroup so its local plane matches SUN_DIRECTION azimuth
    this.solarGuidesGroup.visible = this.showGuides && this.viewMode === 'solar';
    this.earthOrbitGuideLine.scale.setScalar(sunDist);
    // Tilt solarGuidesGroup so the orbit circle passes right through Earth (0,0,0) despite SUN_DIRECTION.y
    const sunElevAngle = Math.asin(SUN_DIRECTION.y);
    const sunAzim = Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x);
    this.solarGuidesGroup.rotation.set(0, -sunAzim, -sunElevAngle);

    // --- 5. Atmospheric Escape / Solar Wind Plasma Stream ---
    const windMat = this.solarWindPoints.material as THREE.PointsMaterial;
    if (s.atmosphereStripping > 0.05) {
      this.solarWindPoints.visible = true;
      windMat.opacity = s.atmosphereStripping * 0.72;
      const posAttr = this.solarWindPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const awayDir = this.tmpVec3A.copy(SUN_DIRECTION).negate();
      // Construct orthonormal basis around awayDir
      const ortho1 = new THREE.Vector3(-awayDir.z, 0, awayDir.x).normalize();
      const ortho2 = new THREE.Vector3().crossVectors(awayDir, ortho1).normalize();

      for (let i = 0; i < this.solarWindMeta.length; i++) {
        const m = this.solarWindMeta[i];
        const prog = (m.phase + this.simTime * m.speed * 0.35) % 1.0;
        const distAlongTail = EARTH_RADIUS * 0.85 + prog * (6.5 + s.atmosphereStripping * 8.0);
        const spread = EARTH_RADIUS * (0.9 + prog * 1.45);
        const swirl = Math.sin(prog * 8.0 + i) * 0.25;

        const px =
          awayDir.x * distAlongTail +
          ortho1.x * (m.spreadY * spread + swirl) +
          ortho2.x * (m.spreadZ * spread);
        const py =
          awayDir.y * distAlongTail +
          ortho1.y * (m.spreadY * spread + swirl) +
          ortho2.y * (m.spreadZ * spread);
        const pz =
          awayDir.z * distAlongTail +
          ortho1.z * (m.spreadY * spread + swirl) +
          ortho2.z * (m.spreadZ * spread);

        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;
    } else {
      this.solarWindPoints.visible = false;
    }

    // --- 6. Update Earth, Tide, Cloud, and Atmosphere Uniforms ---
    const eu = this.earthMat.uniforms;
    eu.uTime.value = this.simTime;
    eu.uMoonPos.value.copy(moonWorldPos);
    eu.uMoonRadius.value = MOON_RADIUS * moonScale;
    eu.uMoonDir.value.copy(moonDirWorld);
    eu.uIceCoverage.value = s.iceCoverage;
    eu.uOceanLevel.value = s.oceanLevel;
    eu.uVegetation.value = s.vegetationCoverage;
    eu.uDesert.value = s.desertFraction;
    eu.uVolcanic.value = s.volcanicActivity;
    eu.uMagma.value = s.magmaCoverage;
    eu.uTidalBulge.value = s.tidalBulgeVisual;
    eu.uCityLights.value = s.cityLightsIntensity;
    eu.uCloudCoverage.value = s.cloudCoverage;
    eu.uSteamShroud.value = s.steamShroud;
    eu.uAtmoStripping.value = s.atmosphereStripping;
    eu.uRocheDisintegration.value = s.rocheDisintegration;
    eu.uSolarIrradianceNorm.value = s.solarIrradianceNorm;
    eu.uEarthUp.value.copy(earthUp);

    const tu = this.tideMat.uniforms;
    tu.uMoonDir.value.copy(moonDirWorld);
    tu.uTidalBulge.value = s.tidalBulgeVisual;
    tu.uOceanLevel.value = s.oceanLevel;
    tu.uIceCoverage.value = s.iceCoverage;
    tu.uTime.value = this.simTime;

    const cu = this.cloudMat.uniforms;
    cu.uTime.value = this.simTime;
    cu.uMoonPos.value.copy(moonWorldPos);
    cu.uMoonRadius.value = MOON_RADIUS * moonScale;
    cu.uCloudCoverage.value = s.cloudCoverage;
    cu.uSteamShroud.value = s.steamShroud;
    cu.uVolcanic.value = s.volcanicActivity;
    cu.uAtmoStripping.value = s.atmosphereStripping;
    cu.uRocheDisintegration.value = s.rocheDisintegration;
    cu.uEarthUp.value.copy(earthUp);

    const au = this.atmoMat.uniforms;
    au.uIceCoverage.value = s.iceCoverage;
    au.uSteamShroud.value = s.steamShroud;
    au.uAtmoStripping.value = s.atmosphereStripping;

    // --- 7. Smooth Camera View Transitions ---
    if (this.isCameraTransitioning) {
      const camStep = 1 - Math.exp(-dt * 4.2);
      this.camera.position.lerp(this.camTargetPos, camStep);
      this.controls.target.lerp(this.camTargetLookAt, camStep);
      if (
        this.camera.position.distanceTo(this.camTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.camTargetLookAt) < 0.04
      ) {
        this.isCameraTransitioning = false;
      }
    }

    this.controls.update();

    if (this.activeLayer === 'surface') {
      const interpolatedState: SimulationState = {
        ...t,
        params: {
          sunDistanceAU: s.sunDistanceAU,
          moonDistanceKm: s.moonDistanceKm,
        },
        surfaceTempC: s.surfaceTempC,
        solarIrradianceWm2: s.solarIrradianceNorm * 1361,
        iceCoverage: s.iceCoverage,
        oceanLevel: s.oceanLevel,
        vegetationCoverage: s.vegetationCoverage,
        desertFraction: s.desertFraction,
        volcanicActivity: s.volcanicActivity,
        magmaCoverage: s.magmaCoverage,
        tidalBulgeVisual: s.tidalBulgeVisual,
        cityLightsIntensity: s.cityLightsIntensity,
        cloudCoverage: s.cloudCoverage,
        steamShroud: s.steamShroud,
        atmosphereStripping: s.atmosphereStripping,
        rocheDisintegration: s.rocheDisintegration,
        axialChaos: s.axialChaos,
        sunAngularDeg: s.sunAngularDeg,
        moonAngularDeg: s.moonAngularDeg,
      };
      this.surfaceScene.update(dt * Math.max(0.25, Math.min(this.timeScale, 4.0)), this.simTime, interpolatedState);
      this.renderer.render(this.surfaceScene.scene, this.camera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.surfaceScene.dispose();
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
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
