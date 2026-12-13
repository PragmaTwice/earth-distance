import { SimulationParams, SimulationState, MOON_DIST_DEFAULT_KM, SUN_DIST_DEFAULT_AU } from './physics';

export type CameraViewMode = 'earth' | 'earth-moon' | 'solar' | 'surface';

export interface PresetScenario {
  id: string;
  name: string;
  subtitle: string;
  emoji: string;
  params: SimulationParams;
  recommendedCamera: CameraViewMode;
  alignEclipse?: boolean;
  accent: string;
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'modern',
    name: '现代地球',
    subtitle: '1.00 AU · 38.4万 km',
    emoji: '🌍',
    params: { sunDistanceAU: SUN_DIST_DEFAULT_AU, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#38bdf8',
  },
  {
    id: 'snowball',
    name: '雪球地球',
    subtitle: '1.62 AU · 冰封反照率',
    emoji: '❄️',
    params: { sunDistanceAU: 1.62, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#7dd3fc',
  },
  {
    id: 'greenhouse',
    name: '失控温室',
    subtitle: '0.72 AU · 金星化警告',
    emoji: '🔥',
    params: { sunDistanceAU: 0.72, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#f59e0b',
  },
  {
    id: 'inferno',
    name: '熔岩炼狱',
    subtitle: '0.31 AU · 岩浆海与大气剥蚀',
    emoji: '🌋',
    params: { sunDistanceAU: 0.31, moonDistanceKm: MOON_DIST_DEFAULT_KM },
    recommendedCamera: 'earth',
    accent: '#ef4444',
  },
  {
    id: 'megatides',
    name: '远古巨潮',
    subtitle: '1.00 AU · 5.2万 km 巨月',
    emoji: '🌊',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 52000 },
    recommendedCamera: 'earth-moon',
    accent: '#22d3ee',
  },
  {
    id: 'roche',
    name: '洛希光环',
    subtitle: '1.00 AU · 1.5万 km 月球瓦解',
    emoji: '💍',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 15000 },
    recommendedCamera: 'earth-moon',
    accent: '#e879f9',
  },
  {
    id: 'chaotic',
    name: '失去月球',
    subtitle: '1.00 AU · 110万 km 地轴失稳',
    emoji: '🌀',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 1100000 },
    recommendedCamera: 'earth-moon',
    accent: '#a78bfa',
  },
  {
    id: 'eclipse',
    name: '日全食奇观',
    subtitle: '1.00 AU · 38.4万 km 本影投射',
    emoji: '🌑',
    params: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    alignEclipse: true,
    accent: '#fbbf24',
  },
];

export interface MissionDefinition {
  id: string;
  title: string;
  badge: string;
  difficulty: '入门' | '进阶' | '专家';
  description: string;
  hint: string;
  startParams: SimulationParams;
  recommendedCamera: CameraViewMode;
  objectives: {
    label: string;
    check: (state: SimulationState) => boolean;
  }[];
  debrief: string;
}

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'goldilocks',
    title: '寻找黄金宜居带',
    badge: '绿洲建筑师',
    difficulty: '入门',
    description:
      '地球当前被遗弃在冰冷的火星轨道外侧且月球过近。请同时调节日地距离与地月距离，让地球重焕生机，恢复人类文明灯火！',
    hint: '将日地距离拉近至 0.94–1.08 AU 左右，同时把月球退回到 25 万–55 万 km 的温和区间。',
    startParams: { sunDistanceAU: 1.75, moonDistanceKm: 95000 },
    recommendedCamera: 'solar',
    objectives: [
      { label: '地表平均温度处于 8°C – 24°C', check: (s) => s.surfaceTempC >= 8 && s.surfaceTempC <= 24 },
      { label: '潮汐高度控制在 10 米以内', check: (s) => s.coastalTideMeters <= 10 },
      { label: '宜居指数达到 90 分以上', check: (s) => s.habitabilityScore >= 90 },
    ],
    debrief:
      '成功！液态海洋、温和潮汐与稳定黄赤交角共同构成了“黄金宜居带”的苛刻条件，地球夜面的万家灯火再次亮起。',
  },
  {
    id: 'roche-rings',
    title: '锻造地球行星环',
    badge: '洛希拆解师',
    difficulty: '入门',
    description:
      '利用地球的潮汐引力将月球撕碎成媲美土星的壮丽行星环，但同时保持液态海洋存在，不要让地球冻成冰球或煮沸！',
    hint: '将地月距离拉近到流体洛希极限（18,470 km）以内，并保持日地距离在 0.92–1.05 AU 左右。',
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth-moon',
    objectives: [
      { label: '越过洛希极限（月球完全瓦解为星环）', check: (s) => s.rocheDisintegration >= 0.8 },
      { label: '保持液态海洋占比 ≥ 80%', check: (s) => s.oceanLevel >= 0.8 && s.iceCoverage < 0.45 },
    ],
    debrief:
      '太壮观了！当卫星闯入洛希极限内部时，行星的潮汐拉伸力压倒了卫星的自引力，将其化作环绕赤道的璀璨星环，并在云层上投下永恒的环影。',
  },
  {
    id: 'snowball-earth',
    title: '触发雪球地球正反馈',
    badge: '冰河实验家',
    difficulty: '入门',
    description:
      '地球历史上曾多次陷入几乎全面冰封的“雪球地球”时期。请逐步增大日地距离，观察冰雪反照率正反馈如何将全球吞噬。',
    hint: '将日地距离推远至 1.50 AU 以上，观察冰雪覆盖率与行星反照率的飙升。',
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    objectives: [
      { label: '全球冰雪覆盖率 ≥ 95%', check: (s) => s.iceCoverage >= 0.95 },
      { label: '行星反照率因冰面反射飙升至 ≥ 0.58', check: (s) => s.bondAlbedo >= 0.58 },
    ],
    debrief:
      '你亲手复现了冰雪反照率正反馈！一旦冰盖跨过中纬度临界线，高反射率会让太阳能量大量流失，即便略微回暖也极难自行融化。',
  },
  {
    id: 'mega-tides',
    title: '百米巨浪的边缘试探',
    badge: '狂潮观测者',
    difficulty: '进阶',
    description:
      '大约 40 亿年前月球距离地球远比今天近得多。请在不撕碎月球的前提下，制造出超过 120 米的全球超级海啸，同时确保海洋仍为液态！',
    hint: '保持地月距离在 2.2 万–8 万 km 之间（大于 1.85 万 km 洛希极限），且日地距离保持温暖。',
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth-moon',
    objectives: [
      { label: '月球保持完整（未进入洛希极限）', check: (s) => !s.isWithinRocheLimit },
      { label: '沿海潮差超过 120 米', check: (s) => s.coastalTideMeters >= 120 },
      { label: '液态海洋保持 ≥ 70%', check: (s) => s.oceanLevel >= 0.7 && s.iceCoverage < 0.5 },
    ],
    debrief:
      '震撼！因为引潮力遵循立方反比律（1/r³），月球拉近几倍便足以掀起百米巨浪，同时剧烈的潮汐摩擦还会加热地幔并引爆火山。',
  },
  {
    id: 'venus-warning',
    title: '金星化：失控温室',
    badge: '气候预警员',
    difficulty: '进阶',
    description:
      '金星与地球体积相近，却因离太阳更近而沦为炼狱。请将地球移入内太阳系，触发海洋彻底沸腾的失控温室效应，但不要让地壳熔融成岩浆。',
    hint: '将日地距离调至约 0.58–0.76 AU（金星轨道在 0.72 AU），让温度进入 140°C – 360°C。',
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 384400 },
    recommendedCamera: 'earth',
    objectives: [
      { label: '海洋完全蒸发（液态海洋 ≤ 5%）', check: (s) => s.oceanLevel <= 0.05 },
      { label: '形成厚重金星式蒸汽云罩', check: (s) => s.steamShroud >= 0.7 },
      { label: '地表保持固态未熔融（< 400°C）', check: (s) => s.surfaceTempC < 400 },
    ],
    debrief:
      '警钟长鸣！水蒸气本身就是强效温室气体，一旦海洋开始大规模蒸发，正反馈就会迅速把宜居行星推向不可逆的金星化结局。',
  },
  {
    id: 'annular-architect',
    title: '从日全食到日环食',
    badge: '天体几何师',
    difficulty: '专家',
    description:
      '现代地球恰好能看到完美日全食，是因为太阳直径约是月球的 400 倍、距离也恰好远 400 倍。请调节地月距离，让太阳呈现“日环食”状态，同时尽量维持气候稳定（不要让地轴失稳）。',
    hint: '把月球略微推远至 43 万–55 万 km 之间（超过 40 万 km 月面视角即小于太阳，但低于 56 万 km 可避免地轴剧烈失稳）。',
    startParams: { sunDistanceAU: 1.0, moonDistanceKm: 280000 },
    recommendedCamera: 'earth-moon',
    objectives: [
      { label: '日食形态转变为“日环食”', check: (s) => s.eclipseType === 'annular' },
      { label: '自转轴混沌度低于 15%', check: (s) => s.axialChaos < 0.15 },
      { label: '保持高度宜居（宜居指数 ≥ 85）', check: (s) => s.habitabilityScore >= 85 },
    ],
    debrief:
      '精彩的天体几何洞察！现实中月球正以每年约 3.8 厘米的速度远离地球——约 6 亿年后，地球上将再也看不到日全食，只剩日环食。',
  },
];

export interface ScienceTopic {
  id: string;
  title: string;
  formula: string;
  summary: string;
  detail: string;
}

export const SCIENCE_TOPICS: ScienceTopic[] = [
  {
    id: 'inverse-square',
    title: '太阳辐射平方反比律与宜居带',
    formula: 'S = S₀ / d²   (S₀ ≈ 1361 W/m²)',
    summary: '日地距离微小的变化，会被平方放大为剧烈的能量增减。',
    detail:
      '地球距离太阳 1 AU（约 1.5 亿公里）时接收约 1361 W/m² 的太阳常数。若移至金星轨道（0.72 AU），太阳辐射近乎翻倍；若移至火星轨道（1.52 AU），辐射则骤降至原来的 43%。',
  },
  {
    id: 'ice-albedo',
    title: '冰雪反照率正反馈（雪球地球）',
    formula: 'T_eq = [ S(1 - A) / (4σ) ]^(1/4)',
    summary: '越冷 → 冰越多 → 反光越强 → 更冷，形成雪崩式降温。',
    detail:
      '海洋反照率仅约 0.06，而新雪与海冰高达 0.6–0.85。一旦地球降温令冰盖扩张至中低纬度，更多阳光被反射回太空，正反馈会将整颗星球锁死为“雪球地球”。',
  },
  {
    id: 'runaway-greenhouse',
    title: '水汽失控温室效应（金星化）',
    formula: 'ΔT ↑ → 蒸发 ↑ → 水汽温室 ↑ → ΔT ↑↑',
    summary: '水蒸气是最强的温室气体，过热海洋会自我沸腾。',
    detail:
      '当行星靠近恒星导致地表气温越过临界点，饱和水汽压呈指数级上升，大气捕获红外辐射的能力急剧增强，最终将整个海洋煮干为致密灼热的蒸汽大气层。',
  },
  {
    id: 'tidal-cube',
    title: '潮汐力立方反比律',
    formula: 'F_tide ∝ M / r³',
    summary: '引潮力比万有引力衰减更快，地月距离减半，潮汐暴增 8 倍！',
    detail:
      '潮汐源于月球对地球近月面与远月面的引力差。现代月球距地 38.44 万公里，带来约 1–2 米的温和潮汐；若拉近至 5 万公里，引潮力将暴涨 450 倍以上，引发百米巨潮与剧烈潮汐火山。',
  },
  {
    id: 'roche-limit',
    title: '洛希极限与行星光环',
    formula: 'd_Roche ≈ 2.44 R⊕ (ρ⊕ / ρ_M)^(1/3) ≈ 18,470 km',
    summary: '闯入洛希极限的卫星会被潮汐力彻底撕碎。',
    detail:
      '当月球逼近至距地心约 1.85 万公里以内，地球对月球不同部位的引力撕扯超过月球自身的万有引力，月球将解体并沿着赤道轨道铺展为类似土星的宏伟碎屑光环。',
  },
  {
    id: 'obliquity-eclipse',
    title: '黄赤交角稳定与日食巧合',
    formula: 'θ_☉ ≈ 0.533° / d_AU ,   θ_☽ ≈ 0.518° × (r₀ / r)',
    summary: '月球既是地球四季的稳定陀螺，也是日全食的宇宙巧合制造者。',
    detail:
      '太阳直径约是月球的 400 倍，日地距离也恰好是地月距离的约 400 倍，两者在地球天空的张角几乎完全一致。同时，月球的引力矩抑制了地球自转轴的混沌摆动，守护了长期稳定的四季更替。',
  },
];
