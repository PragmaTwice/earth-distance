import React, { createContext, useContext, useEffect, useState } from 'react';
import { EclipseType } from '../simulation/physics';
import { CameraViewMode } from '../simulation/scenarios';

export type Locale = 'en' | 'zh';

const STORAGE_KEY = 'earth-distance-locale';

export function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
    const navLang = window.navigator.language?.toLowerCase() ?? '';
    return navLang.startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

export interface TranslationBundle {
  pageTitle: string;
  brandTitle: string;
  brandSubtitle: string;
  modeSandbox: string;
  modeMission: string;
  cameraLabels: Record<CameraViewMode, string>;
  pause: string;
  timeSpeedTitle: (label: string) => string;
  showHud: string;
  hideHudTitle: string;
  guidesTitle: string;
  audioOnTitle: string;
  audioOffTitle: string;
  scienceTitle: string;
  drawerToggleTitle: string;
  switchLangLabel: string;
  switchLangTitle: string;

  // Atmospheric transitions & toasts
  enteringAtmosphere: string;
  leavingAtmosphere: string;
  toastLandedCoastal: string;
  toastSurfaceEclipse: string;
  toastSpaceEclipse: string;
  toastMissionUnlocked: (badge: string) => string;

  // Presets panel
  presetsHeading: string;
  presetsSub: string;

  // Control deck
  sunDistanceLabel: string;
  habitableZoneTag: string;
  millionKm: (val: string) => string;
  moonDistanceLabel: string;
  insideRocheBadge: string;
  formatMoonKm: (km: number) => string;
  sunTicks: { mercury: string; venus: string; modernEarth: string; mars: string; far: string };
  moonTicks: { roche: string; megatides: string; modernMoon: string; unstable: string };
  hintSurface: string;
  hintSpace: string;
  btnReturnSpace: string;
  btnLandCoast: string;
  btnSurfaceEclipse: string;
  btnSpaceEclipse: string;
  btnSurfaceEclipseTitle: string;
  btnSpaceEclipseTitle: string;
  btnResetEarth: string;

  // Telemetry panel
  telemetryTitle: string;
  habitabilityLabel: string;
  albedoLabel: (val: string) => string;
  metricTemp: string;
  metricGreenhouse: (delta: number) => string;
  metricTide: string;
  metricTideRing: string;
  metricTideRingSub: string;
  metricTideRatio: (ratio: string) => string;
  metricIrradiance: string;
  metricSolarConst: (pct: number) => string;
  metricOrbit: string;
  metricYearDays: (days: number) => string;
  metricRingDaySub: (hours: string) => string;
  metricMoonDaySub: (days: string, hours: string) => string;
  metricAxis: string;
  metricAxisChaotic: (deg: number) => string;
  metricAxisStable: string;
  metricAxisChaoticSub: string;
  metricAxisStableSub: string;
  metricEclipse: string;
  eclipseNames: Record<EclipseType, string>;
  metricEclipseRingSub: string;
  metricEclipseAngles: (sunDeg: string, moonDeg: string) => string;
  barOcean: string;
  barIce: string;
  barVolcano: string;
  commentaryTitle: string;
  openScienceBtn: string;

  // Mission panel
  missionsHeading: string;
  missionsProgress: (done: number, total: number) => string;
  difficultyLabels: Record<'beginner' | 'intermediate' | 'expert', string>;
  hintShow: string;
  hintHide: string;
  missionAccomplished: (badge: string) => string;
  nextMissionBtn: string;

  // Science modal
  scienceModalTitle: string;
  scienceModalSub: string;
  closeModalLabel: string;
}

const ZH_BUNDLE: TranslationBundle = {
  pageTitle: '日地月引力学堂 — Earth Distance 3D',
  brandTitle: '日地月引力学堂',
  brandSubtitle: 'Earth Distance 3D · 轨道与行星气候实验室',
  modeSandbox: '自由探索',
  modeMission: '科学挑战',
  cameraLabels: {
    surface: '地表小镇',
    earth: '地球特写',
    'earth-moon': '地月全景',
    solar: '日地全景',
  },
  pause: '暂停',
  timeSpeedTitle: (label) => `时间流速：${label}`,
  showHud: '显示控制面板',
  hideHudTitle: '纯净观赏模式（隐藏界面）',
  guidesTitle: '显示/隐藏轨道与洛希极限参考线',
  audioOnTitle: '关闭太空环境音效',
  audioOffTitle: '开启太空环境音效',
  scienceTitle: '打开天体物理百科',
  drawerToggleTitle: '展开/收起左侧情景与任务面板',
  switchLangLabel: 'EN',
  switchLangTitle: 'Switch to English',

  enteringAtmosphere: '正在穿越大气层 · 降落海滨小镇...',
  leavingAtmosphere: '正在升空离开地表 · 返回太空视角...',
  toastLandedCoastal: '已降落至地球海滨小镇：试着拖动滑杆观察海洋、高山与日月变化！',
  toastSurfaceEclipse: '月球正滑过海湾上空的太阳，请欣赏地表日食天象！',
  toastSpaceEclipse: '正在将月球移入日地连线，观看实时日食投影...',
  toastMissionUnlocked: (badge) => `挑战达成！解锁勋章「${badge}」`,

  presetsHeading: '经典天文情景',
  presetsSub: '一键体验',

  sunDistanceLabel: '日地距离',
  habitableZoneTag: '宜居带 0.91–1.24 AU',
  millionKm: (val) => `${val} 百万 km`,
  moonDistanceLabel: '地月距离',
  insideRocheBadge: '洛希极限内!',
  formatMoonKm: (km) => (km >= 10000 ? `${(km / 10000).toFixed(2)} 万 km` : `${Math.round(km).toLocaleString()} km`),
  sunTicks: {
    mercury: '水星',
    venus: '金星',
    modernEarth: '现代地球',
    mars: '火星',
    far: '3.2 AU',
  },
  moonTicks: {
    roche: '洛希极限',
    megatides: '巨潮',
    modernMoon: '现代月球',
    unstable: '失稳区',
  },
  hintSurface: '海滨小镇视角 · 拖动环视海湾/高山/日月 · 滚轮拉远返回太空',
  hintSpace: '左键拖动旋转 · 滚轮放大靠近地球可直接降落海滨小镇',
  btnReturnSpace: '返回太空视角',
  btnLandCoast: '降落海滨小镇',
  btnSurfaceEclipse: '观看天空日食',
  btnSpaceEclipse: '演示日食投影',
  btnSurfaceEclipseTitle: '将月球移至太阳正前方，在海滨小镇实时观看日全食/日环食',
  btnSpaceEclipseTitle: '将月球精准对准日地连线，实时观看月影扫过地球表面',
  btnResetEarth: '重置现代地球',

  telemetryTitle: '地球环境遥测',
  habitabilityLabel: '宜居指数',
  albedoLabel: (val) => `反照率 ${val}`,
  metricTemp: '地表均温',
  metricGreenhouse: (delta) => `温室 +${delta}°C`,
  metricTide: '沿海潮差',
  metricTideRing: '环带分散 (<1m)',
  metricTideRingSub: '洛希瓦解态',
  metricTideRatio: (ratio) => `${ratio}× 现代潮汐`,
  metricIrradiance: '太阳辐射',
  metricSolarConst: (pct) => `${pct}% 地球常数`,
  metricOrbit: '公转与月期',
  metricYearDays: (days) => `${days} 天/年`,
  metricRingDaySub: (hours) => `星环公转 · 日长 ${hours}h`,
  metricMoonDaySub: (days, hours) => `月期 ${days}天 · 日${hours}h`,
  metricAxis: '地轴稳定性',
  metricAxisChaotic: (deg) => `混沌 ±${deg}°`,
  metricAxisStable: '稳定 23.4°',
  metricAxisChaoticSub: '四季剧烈震荡',
  metricAxisStableSub: '月球引力锚定',
  metricEclipse: '日食奇观',
  eclipseNames: {
    total: '日全食',
    annular: '日环食',
    transit: '微小凌日',
    ring_shadow: '行星环日影',
  },
  metricEclipseRingSub: '赤道环影',
  metricEclipseAngles: (sunDeg, moonDeg) => `日${sunDeg}° / 月${moonDeg}°`,
  barOcean: '液态海洋',
  barIce: '冰雪覆盖',
  barVolcano: '火山/熔岩',
  commentaryTitle: '实时科学解读',
  openScienceBtn: '查看公式百科',

  missionsHeading: '科学挑战任务',
  missionsProgress: (done, total) => `${done} / ${total} 完成`,
  difficultyLabels: {
    beginner: '入门',
    intermediate: '进阶',
    expert: '专家',
  },
  hintShow: '需要提示？',
  hintHide: '收起科学提示',
  missionAccomplished: (badge) => `挑战达成！获得勋章「${badge}」`,
  nextMissionBtn: '进入下一个挑战',

  scienceModalTitle: '日地月天体物理百科',
  scienceModalSub: '本模拟器背后的核心行星气候与轨道力学规律',
  closeModalLabel: '关闭百科',
};

const EN_BUNDLE: TranslationBundle = {
  pageTitle: 'Earth Distance 3D — Orbital & Planetary Climate Lab',
  brandTitle: 'Earth Distance 3D',
  brandSubtitle: 'Orbital Mechanics & Planetary Climate Lab',
  modeSandbox: 'Sandbox',
  modeMission: 'Missions',
  cameraLabels: {
    surface: 'Coastal Town',
    earth: 'Earth Focus',
    'earth-moon': 'Earth–Moon',
    solar: 'Solar System',
  },
  pause: 'Pause',
  timeSpeedTitle: (label) => `Simulation speed: ${label}`,
  showHud: 'Show Controls',
  hideHudTitle: 'Cinematic Mode (Hide HUD)',
  guidesTitle: 'Toggle orbital & Roche limit guides',
  audioOnTitle: 'Mute space ambience',
  audioOffTitle: 'Enable space ambience',
  scienceTitle: 'Open Astrophysics Notes',
  drawerToggleTitle: 'Toggle scenarios & missions drawer',
  switchLangLabel: '中文',
  switchLangTitle: '切换到简体中文',

  enteringAtmosphere: 'Entering atmosphere · Landing at Coastal Town...',
  leavingAtmosphere: 'Ascending to orbit · Returning to Space View...',
  toastLandedCoastal: 'Landed at Coastal Town: slide distances to watch the ocean, mountains & sky transform!',
  toastSurfaceEclipse: 'The Moon is gliding across the Sun over the bay — watch the sky darken!',
  toastSpaceEclipse: 'Aligning the Moon between Earth and Sun to project its eclipse shadow...',
  toastMissionUnlocked: (badge) => `Mission Complete! Unlocked "${badge}"`,

  presetsHeading: 'Classic Scenarios',
  presetsSub: '1-Click',

  sunDistanceLabel: 'Sun–Earth Distance',
  habitableZoneTag: 'HZ 0.91–1.24 AU',
  millionKm: (val) => `${val}M km`,
  moonDistanceLabel: 'Earth–Moon Distance',
  insideRocheBadge: 'Inside Roche Limit!',
  formatMoonKm: (km) => `${Math.round(km).toLocaleString()} km`,
  sunTicks: {
    mercury: 'Mercury',
    venus: 'Venus',
    modernEarth: 'Modern Earth',
    mars: 'Mars',
    far: '3.2 AU',
  },
  moonTicks: {
    roche: 'Roche Limit',
    megatides: 'Mega-Tides',
    modernMoon: 'Modern Moon',
    unstable: 'Unstable',
  },
  hintSurface: 'Coastal Town View · Drag to pan bay, peaks & sky · Scroll out to return to space',
  hintSpace: 'Drag to orbit · Scroll in close to Earth to descend into the Coastal Town',
  btnReturnSpace: 'Return to Space',
  btnLandCoast: 'Land on Coast',
  btnSurfaceEclipse: 'Watch Sky Eclipse',
  btnSpaceEclipse: 'Solar Eclipse',
  btnSurfaceEclipseTitle: 'Align the Moon across the Sun to watch a Total or Annular Eclipse from the coast',
  btnSpaceEclipseTitle: 'Align the Moon along the Sun–Earth line to cast a real umbra shadow on Earth',
  btnResetEarth: 'Reset Earth',

  telemetryTitle: 'Planetary Telemetry',
  habitabilityLabel: 'Habitability',
  albedoLabel: (val) => `Albedo ${val}`,
  metricTemp: 'Surface Temp',
  metricGreenhouse: (delta) => `Greenhouse +${delta}°C`,
  metricTide: 'Coastal Tide',
  metricTideRing: 'Ring Dispersed (<1m)',
  metricTideRingSub: 'Post-Roche Ring',
  metricTideRatio: (ratio) => `${ratio}× modern tide`,
  metricIrradiance: 'Solar Flux',
  metricSolarConst: (pct) => `${pct}% solar constant`,
  metricOrbit: 'Year & Month',
  metricYearDays: (days) => `${days} d/yr`,
  metricRingDaySub: (hours) => `Ring orbit · ${hours}h day`,
  metricMoonDaySub: (days, hours) => `Month ${days}d · ${hours}h day`,
  metricAxis: 'Axial Tilt',
  metricAxisChaotic: (deg) => `Chaotic ±${deg}°`,
  metricAxisStable: 'Stable 23.4°',
  metricAxisChaoticSub: 'Extreme seasonal swings',
  metricAxisStableSub: 'Stabilized by Moon',
  metricEclipse: 'Solar Eclipse',
  eclipseNames: {
    total: 'Total Eclipse',
    annular: 'Annular Eclipse',
    transit: 'Tiny Transit',
    ring_shadow: 'Ring Shadow',
  },
  metricEclipseRingSub: 'Equatorial shadow',
  metricEclipseAngles: (sunDeg, moonDeg) => `☉ ${sunDeg}° / ☽ ${moonDeg}°`,
  barOcean: 'Liquid Ocean',
  barIce: 'Ice Cover',
  barVolcano: 'Volcanism',
  commentaryTitle: 'Live Science Notes',
  openScienceBtn: 'Formulas & Guide',

  missionsHeading: 'Science Missions',
  missionsProgress: (done, total) => `${done} / ${total} Done`,
  difficultyLabels: {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    expert: 'Expert',
  },
  hintShow: 'Need a hint?',
  hintHide: 'Hide hint',
  missionAccomplished: (badge) => `Mission Accomplished! Badge: "${badge}"`,
  nextMissionBtn: 'Next Mission',

  scienceModalTitle: 'Astrophysics Reference',
  scienceModalSub: 'Core orbital mechanics & planetary climate physics powering this simulator',
  closeModalLabel: 'Close reference',
};

const BUNDLES: Record<Locale, TranslationBundle> = {
  zh: ZH_BUNDLE,
  en: EN_BUNDLE,
};

interface I18nContextValue {
  locale: Locale;
  t: TranslationBundle;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  t: EN_BUNDLE,
  setLocale: () => {},
  toggleLocale: () => {},
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLocale = () => {
    setLocale(locale === 'zh' ? 'en' : 'zh');
  };

  const t = BUNDLES[locale];

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    document.title = t.pageTitle;
  }, [locale, t.pageTitle]);

  return (
    <I18nContext.Provider value={{ locale, t, setLocale, toggleLocale }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
