import {
  MOON_DIST_DEFAULT_KM,
  SimulationLocale,
  SimulationParams,
  SimulationState,
  SUN_DIST_DEFAULT_AU,
} from './physics';

export type CameraViewMode = 'earth' | 'earth-moon' | 'solar' | 'surface';

export interface LocalizedText {
  en: string;
  zh: string;
}

export function pickText(text: LocalizedText, locale: SimulationLocale): string {
  return text[locale];
}

export interface PresetScenario {
  id: string;
  name: LocalizedText;
  subtitle: LocalizedText;
  emoji: string;
  params: SimulationParams;
  recommendedCamera: CameraViewMode;
  alignEclipse?: boolean;
  accent: string;
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'modern',
    name: { en: 'Modern Earth', zh: '现代地球' },
    subtitle: { en: '1.00 AU · 384,400 km', zh: '1.00 AU · 38.4万 km' },
    emoji: '🌍',
    params: { sunDistanceAU: SUN_DIST_DEFAULT_AU, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#38bdf8',
  },
  {
    id: 'snowball',
    name: { en: 'Snowball Earth', zh: '雪球地球' },
    subtitle: { en: '1.62 AU · Ice-Albedo Freeze', zh: '1.62 AU · 冰封反照率' },
    emoji: '❄️',
    params: { sunDistanceAU: 1.62, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#7dd3fc',
  },
  {
    id: 'greenhouse',
    name: { en: 'Runaway Greenhouse', zh: '失控温室' },
    subtitle: { en: '0.72 AU · Venusian Fate', zh: '0.72 AU · 金星化警告' },
    emoji: '🔥',
    params: { sunDistanceAU: 0.72, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#f59e0b',
  },
  {
    id: 'inferno',
    name: { en: 'Molten Inferno', zh: '熔岩炼狱' },
    subtitle: { en: '0.31 AU · Magma & Solar Wind', zh: '0.31 AU · 岩浆海与大气剥蚀' },
    emoji: '🌋',
    params: { sunDistanceAU: 0.31, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#ef4444',
  },
  {
    id: 'megatides',
    name: { en: 'Ancient Mega-Tides', zh: '远古巨潮' },
    subtitle: { en: '1.00 AU · 52k km Moon', zh: '1.00 AU · 5.2万 km 巨月' },
    emoji: '🌊',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 52000 },
    recommendedCamera: 'earth-moon',
    accent: '#22d3ee',
  },
  {
    id: 'roche',
    name: { en: 'Roche Limit Rings', zh: '洛希光环' },
    subtitle: { en: '1.00 AU · 15,000 km Shatter', zh: '1.00 AU · 1.5万 km 月球瓦解' },
    emoji: '💍',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 15000 },
    recommendedCamera: 'earth-moon',
    accent: '#e879f9',
  },
  {
    id: 'chaotic',
    name: { en: 'Lost Moon', zh: '失去月球' },
    subtitle: { en: '1.00 AU · 1.1M km Chaotic Axis', zh: '1.00 AU · 110万 km 地轴失稳' },
    emoji: '🌀',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 1100000 },
    recommendedCamera: 'earth-moon',
    accent: '#a78bfa',
  },
  {
    id: 'eclipse',
    name: { en: 'Total Solar Eclipse', zh: '日全食奇观' },
    subtitle: { en: '1.00 AU · Umbra Projection', zh: '1.00 AU · 38.4万 km 本影投射' },
    emoji: '🌑',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    alignEclipse: true,
    accent: '#fbbf24',
  },
];

export interface MissionDefinition {
  id: string;
  title: LocalizedText;
  badge: LocalizedText;
  difficulty: 'beginner' | 'intermediate' | 'expert';
  description: LocalizedText;
  hint: LocalizedText;
  startParams: SimulationParams;
  recommendedCamera: CameraViewMode;
  objectives: {
    label: LocalizedText;
    check: (state: SimulationState) => boolean;
  }[];
  debrief: LocalizedText;
}

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'goldilocks',
    title: { en: 'Goldilocks Zone', zh: '寻找黄金宜居带' },
    badge: { en: 'Oasis Architect', zh: '绿洲建筑师' },
    difficulty: 'beginner',
    description: {
      en: 'Earth is stranded beyond Mars\'s icy orbit with a dangerously close Moon. Tune both Sun–Earth and Earth–Moon distances to restore a thriving biosphere and glowing cities!',
      zh: '地球当前被遗弃在冰冷的火星轨道外侧且月球过近。请同时调节日地距离与地月距离，让地球重焕生机，恢复人类文明灯火！',
    },
    hint: {
      en: 'Bring Sun–Earth distance to ~0.94–1.08 AU and move the Moon back to 250,000–550,000 km.',
      zh: '将日地距离拉近至 0.94–1.08 AU 左右，同时把月球退回到 25 万–55 万 km 的温和区间。',
    },
    startParams: { sunDistanceAU: 1.75, moonDistanceKm: 95000 },
    recommendedCamera: 'solar',
    objectives: [
      {
        label: { en: 'Mean surface temp between 8°C and 24°C', zh: '地表平均温度处于 8°C – 24°C' },
        check: (s) => s.surfaceTempC >= 8 && s.surfaceTempC <= 24,
      },
      {
        label: { en: 'Keep coastal tides under 10 m', zh: '潮汐高度控制在 10 米以内' },
        check: (s) => s.coastalTideMeters <= 10,
      },
      {
        label: { en: 'Reach Habitability Score ≥ 90', zh: '宜居指数达到 90 分以上' },
        check: (s) => s.habitabilityScore >= 90,
      },
    ],
    debrief: {
      en: 'Success! Liquid oceans, gentle tides, and a stable axial tilt define the delicate Goldilocks Zone, bringing Earth\'s night-side city lights back to life.',
      zh: '成功！液态海洋、温和潮汐与稳定黄赤交角共同构成了“黄金宜居带”的苛刻条件，地球夜面的万家灯火再次亮起。',
    },
  },
  {
    id: 'roche-rings',
    title: { en: 'Earth Ring Forge', zh: '锻造地球行星环' },
    badge: { en: 'Roche Sculptor', zh: '洛希拆解师' },
    difficulty: 'beginner',
    description: {
      en: 'Use Earth\'s tidal shear to shatter the Moon into Saturn-like rings—while keeping Earth\'s oceans liquid instead of freezing or boiling!',
      zh: '利用地球的潮汐引力将月球撕碎成媲美土星的壮丽行星环，但同时保持液态海洋存在，不要让地球冻成冰球或煮沸！',
    },
    hint: {
      en: 'Pull the Moon inside the fluid Roche limit (< 18,470 km) and keep Sun–Earth distance near 0.92–1.05 AU.',
      zh: '将地月距离拉近到流体洛希极限（18,470 km）以内，并保持日地距离在 0.92–1.05 AU 左右。',
    },
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth-moon',
    objectives: [
      {
        label: { en: 'Cross Roche limit (full lunar breakup)', zh: '越过洛希极限（月球完全瓦解为星环）' },
        check: (s) => s.rocheDisintegration >= 0.8,
      },
      {
        label: { en: 'Preserve liquid oceans (≥ 80% ocean, < 45% ice)', zh: '保持液态海洋占比 ≥ 80%' },
        check: (s) => s.oceanLevel >= 0.8 && s.iceCoverage < 0.45,
      },
    ],
    debrief: {
      en: 'Spectacular! Inside the Roche limit, planetary tidal shear overcomes lunar self-gravity, spreading the Moon into a luminous equatorial ring.',
      zh: '太壮观了！当卫星闯入洛希极限内部时，行星的潮汐拉伸力压倒了卫星的自引力，将其化作环绕赤道的璀璨星环，并在云层上投下永恒的环影。',
    },
  },
  {
    id: 'snowball-earth',
    title: { en: 'Snowball Earth', zh: '触发雪球地球正反馈' },
    badge: { en: 'Cryo Physicist', zh: '冰河实验家' },
    difficulty: 'beginner',
    description: {
      en: 'Earth has frozen nearly solid multiple times in its ancient past. Push Earth outward and watch ice-albedo positive feedback lock the globe in ice.',
      zh: '地球历史上曾多次陷入几乎全面冰封的“雪球地球”时期。请逐步增大日地距离，观察冰雪反照率正反馈如何将全球吞噬。',
    },
    hint: {
      en: 'Increase Sun–Earth distance beyond ~1.50 AU and observe ice cover and albedo surge.',
      zh: '将日地距离推远至 1.50 AU 以上，观察冰雪覆盖率与行星反照率的飙升。',
    },
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    objectives: [
      {
        label: { en: 'Global ice coverage ≥ 95%', zh: '全球冰雪覆盖率 ≥ 95%' },
        check: (s) => s.iceCoverage >= 0.95,
      },
      {
        label: { en: 'Bond albedo climbs to ≥ 0.58', zh: '行星反照率因冰面反射飙升至 ≥ 0.58' },
        check: (s) => s.bondAlbedo >= 0.58,
      },
    ],
    debrief: {
      en: 'You triggered ice-albedo positive feedback! Once ice reaches mid-latitudes, reflected sunlight accelerates cooling until the entire planet freezes over.',
      zh: '你亲手复现了冰雪反照率正反馈！一旦冰盖跨过中纬度临界线，高反射率会让太阳能量大量流失，即便略微回暖也极难自行融化。',
    },
  },
  {
    id: 'mega-tides',
    title: { en: 'Edge of Mega-Tides', zh: '百米巨浪的边缘试探' },
    badge: { en: 'Tidal Watcher', zh: '狂潮观测者' },
    difficulty: 'intermediate',
    description: {
      en: 'Four billion years ago, the Moon orbited far closer to Earth. Unleash >120 m global tidal surges without shattering the Moon or losing liquid oceans!',
      zh: '大约 40 亿年前月球距离地球远比今天近得多。请在不撕碎月球的前提下，制造出超过 120 米的全球超级海啸，同时确保海洋仍为液态！',
    },
    hint: {
      en: 'Set Earth–Moon distance between 22,000 km and 80,000 km (outside the 18,470 km Roche limit) while keeping Sun distance warm.',
      zh: '保持地月距离在 2.2 万–8 万 km 之间（大于 1.85 万 km 洛希极限），且日地距离保持温暖。',
    },
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth-moon',
    objectives: [
      {
        label: { en: 'Keep Moon intact (outside Roche limit)', zh: '月球保持完整（未进入洛希极限）' },
        check: (s) => !s.isWithinRocheLimit,
      },
      {
        label: { en: 'Coastal tidal range exceeds 120 m', zh: '沿海潮差超过 120 米' },
        check: (s) => s.coastalTideMeters >= 120,
      },
      {
        label: { en: 'Liquid oceans remain ≥ 70%', zh: '液态海洋保持 ≥ 70%' },
        check: (s) => s.oceanLevel >= 0.7 && s.iceCoverage < 0.5,
      },
    ],
    debrief: {
      en: 'Incredible! Because tidal force obeys an inverse-cube law (1/r³), bringing the Moon closer unleashes towering tsunamis and intense tidal volcanism.',
      zh: '震撼！因为引潮力遵循立方反比律（1/r³），月球拉近几倍便足以掀起百米巨浪，同时剧烈的潮汐摩擦还会加热地幔并引爆火山。',
    },
  },
  {
    id: 'venus-warning',
    title: { en: 'Venusian Runaway', zh: '金星化：失控温室' },
    badge: { en: 'Climate Sentinel', zh: '气候预警员' },
    difficulty: 'intermediate',
    description: {
      en: 'Venus is Earth\'s twin in size, yet became a scorching hellscape closer to the Sun. Move Earth inward to boil off the oceans without melting the rocky crust.',
      zh: '金星与地球体积相近，却因离太阳更近而沦为炼狱。请将地球移入内太阳系，触发海洋彻底沸腾的失控温室效应，但不要让地壳熔融成岩浆。',
    },
    hint: {
      en: 'Move Earth to ~0.58–0.76 AU (Venus orbits at 0.72 AU) so surface temp sits between 140°C and 360°C.',
      zh: '将日地距离调至约 0.58–0.76 AU（金星轨道在 0.72 AU），让温度进入 140°C – 360°C。',
    },
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    objectives: [
      {
        label: { en: 'Boil oceans dry (liquid ocean ≤ 5%)', zh: '海洋完全蒸发（液态海洋 ≤ 5%）' },
        check: (s) => s.oceanLevel <= 0.05,
      },
      {
        label: { en: 'Form a dense Venusian steam cloud deck', zh: '形成厚重金星式蒸汽云罩' },
        check: (s) => s.steamShroud >= 0.7,
      },
      {
        label: { en: 'Keep rocky crust solid (< 400°C)', zh: '地表保持固态未熔融（< 400°C）' },
        check: (s) => s.surfaceTempC < 400,
      },
    ],
    debrief: {
      en: 'A stark planetary warning: water vapor amplifies infrared trapping exponentially, turning an ocean world irreversibly into a Venus-like pressure cooker.',
      zh: '警钟长鸣！水蒸气本身就是强效温室气体，一旦海洋开始大规模蒸发，正反馈就会迅速把宜居行星推向不可逆的金星化结局。',
    },
  },
  {
    id: 'annular-architect',
    title: { en: 'Ring of Fire Eclipse', zh: '从日全食到日环食' },
    badge: { en: 'Celestial Geometer', zh: '天体几何师' },
    difficulty: 'expert',
    description: {
      en: 'Modern Earth enjoys total solar eclipses because the Sun is ~400× wider and ~400× farther than the Moon. Adjust lunar distance to produce an Annular Eclipse while keeping Earth\'s climate & tilt stable!',
      zh: '现代地球恰好能看到完美日全食，是因为太阳直径约是月球的 400 倍、距离也恰好远 400 倍。请调节地月距离，让太阳呈现“日环食”状态，同时尽量维持气候稳定（不要让地轴失稳）。',
    },
    hint: {
      en: 'Push the Moon slightly farther to ~430,000–550,000 km so its apparent diameter falls below the Sun\'s without destabilizing Earth\'s axis.',
      zh: '把月球略微推远至 43 万–55 万 km 之间（超过 40 万 km 月面视角即小于太阳，但低于 56 万 km 可避免地轴剧烈失稳）。',
    },
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 280000 },
    recommendedCamera: 'earth-moon',
    objectives: [
      {
        label: { en: 'Shift eclipse geometry to Annular Eclipse', zh: '日食形态转变为“日环食”' },
        check: (s) => s.eclipseType === 'annular',
      },
      {
        label: { en: 'Keep axial chaos below 15%', zh: '自转轴混沌度低于 15%' },
        check: (s) => s.axialChaos < 0.15,
      },
      {
        label: { en: 'Maintain high habitability (≥ 85)', zh: '保持高度宜居（宜居指数 ≥ 85）' },
        check: (s) => s.habitabilityScore >= 85,
      },
    ],
    debrief: {
      en: 'Brilliant celestial geometry! Because the Moon drifts away by ~3.8 cm/year today, Earth will lose total solar eclipses in ~600 million years, leaving only annular rings of fire.',
      zh: '精彩的天体几何洞察！现实中月球正以每年约 3.8 厘米的速度远离地球——约 6 亿年后，地球上将再也看不到日全食，只剩日环食。',
    },
  },
];

export interface ScienceTopic {
  id: string;
  title: LocalizedText;
  formula: string;
  summary: LocalizedText;
  detail: LocalizedText;
}

export const SCIENCE_TOPICS: ScienceTopic[] = [
  {
    id: 'inverse-square',
    title: { en: 'Inverse-Square Solar Flux & Habitable Zone', zh: '太阳辐射平方反比律与宜居带' },
    formula: 'S = S₀ / d²   (S₀ ≈ 1361 W/m²)',
    summary: {
      en: 'Small orbital shifts scale into huge changes in incoming solar energy.',
      zh: '日地距离微小的变化，会被平方放大为剧烈的能量增减。',
    },
    detail: {
      en: 'At 1 AU (~150 million km), Earth receives ~1361 W/m². Moving to Venus\'s orbit (0.72 AU) nearly doubles solar flux, while moving to Mars\'s orbit (1.52 AU) drops it to just 43%.',
      zh: '地球距离太阳 1 AU（约 1.5 亿公里）时接收约 1361 W/m² 的太阳常数。若移至金星轨道（0.72 AU），太阳辐射近乎翻倍；若移至火星轨道（1.52 AU），辐射则骤降至原来的 43%。',
    },
  },
  {
    id: 'ice-albedo',
    title: { en: 'Ice-Albedo Positive Feedback (Snowball Earth)', zh: '冰雪反照率正反馈（雪球地球）' },
    formula: 'T_eq = [ S(1 - A) / (4σ) ]^(1/4)',
    summary: {
      en: 'Colder → more ice → higher reflectivity → even colder, creating a runaway freeze.',
      zh: '越冷 → 冰越多 → 反光越强 → 更冷，形成雪崩式降温。',
    },
    detail: {
      en: 'Dark oceans reflect only ~6% of sunlight, whereas fresh snow reflects 60–85%. Once ice marches past mid-latitudes, soaring planetary albedo locks Earth into a frozen Snowball state.',
      zh: '海洋反照率仅约 0.06，而新雪与海冰高达 0.6–0.85。一旦地球降温令冰盖扩张至中低纬度，更多阳光被反射回太空，正反馈会将整颗星球锁死为“雪球地球”。',
    },
  },
  {
    id: 'runaway-greenhouse',
    title: { en: 'Water-Vapor Runaway Greenhouse', zh: '水汽失控温室效应（金星化）' },
    formula: 'ΔT ↑ → Evaporation ↑ → H₂O Greenhouse ↑ → ΔT ↑↑',
    summary: {
      en: 'Water vapor is a potent greenhouse gas—overheated oceans boil themselves dry.',
      zh: '水蒸气是最强的温室气体，过热海洋会自我沸腾。',
    },
    detail: {
      en: 'Past a critical temperature threshold, saturation vapor pressure grows exponentially. Thick steam traps outgoing infrared heat until entire oceans evaporate into a dense Venusian shroud.',
      zh: '当行星靠近恒星导致地表气温越过临界点，饱和水汽压呈指数级上升，大气捕获红外辐射的能力急剧增强，最终将整个海洋煮干为致密灼热的蒸汽大气层。',
    },
  },
  {
    id: 'tidal-cube',
    title: { en: 'Inverse-Cube Tidal Law', zh: '潮汐力立方反比律' },
    formula: 'F_tide ∝ M / r³',
    summary: {
      en: 'Tidal force falls off faster than gravity: halving lunar distance multiplies tides by 8×!',
      zh: '引潮力比万有引力衰减更快，地月距离减半，潮汐暴增 8 倍！',
    },
    detail: {
      en: 'Tides arise from the gravitational difference between Earth\'s near and far sides. At 384,400 km tides are ~1–2 m; at 50,000 km tidal forces jump >450×, unleashing mega-tsunamis and tidal volcanism.',
      zh: '潮汐源于月球对地球近月面与远月面的引力差。现代月球距地 38.44 万公里，带来约 1–2 米的温和潮汐；若拉近至 5 万公里，引潮力将暴涨 450 倍以上，引发百米巨潮与剧烈潮汐火山。',
    },
  },
  {
    id: 'roche-limit',
    title: { en: 'Roche Limit & Planetary Rings', zh: '洛希极限与行星光环' },
    formula: 'd_Roche ≈ 2.44 R⊕ (ρ⊕ / ρ_M)^(1/3) ≈ 18,470 km',
    summary: {
      en: 'A moon venturing inside the Roche limit is ripped apart by tidal shear.',
      zh: '闯入洛希极限的卫星会被潮汐力彻底撕碎。',
    },
    detail: {
      en: 'Closer than ~18,470 km from Earth\'s center, Earth\'s differential pull overwhelms the Moon\'s self-gravity, shattering it into a Saturn-like equatorial debris ring.',
      zh: '当月球逼近至距地心约 1.85 万公里以内，地球对月球不同部位的引力撕扯超过月球自身的万有引力，月球将解体并沿着赤道轨道铺展为类似土星的宏伟碎屑光环。',
    },
  },
  {
    id: 'obliquity-eclipse',
    title: { en: 'Axial Stability & Eclipse Coincidence', zh: '黄赤交角稳定与日食巧合' },
    formula: 'θ_☉ ≈ 0.533° / d_AU ,   θ_☽ ≈ 0.518° × (r₀ / r)',
    summary: {
      en: 'The Moon stabilizes Earth\'s seasons and creates the cosmic coincidence of total eclipses.',
      zh: '月球既是地球四季的稳定陀螺，也是日全食的宇宙巧合制造者。',
    },
    detail: {
      en: 'The Sun is ~400× wider than the Moon and ~400× farther away, giving them nearly identical angular diameters in Earth\'s sky. Meanwhile, lunar torque keeps Earth\'s 23.4° axial tilt stable across millions of years.',
      zh: '太阳直径约是月球的 400 倍，日地距离也恰好是地月距离的约 400 倍，两者在地球天空的张角几乎完全一致。同时，月球的引力矩抑制了地球自转轴的混沌摆动，守护了长期稳定的四季更替。',
    },
  },
];
