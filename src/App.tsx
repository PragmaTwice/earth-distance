import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Eye,
  EyeOff,
  Globe,
  Languages,
  Mountain,
  Orbit,
  PanelLeft,
  Pause,
  Play,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CosmosSoundscape } from './audio/soundscape';
import { ControlDeck } from './components/ControlDeck';
import { MissionPanel } from './components/MissionPanel';
import { ScienceModal } from './components/ScienceModal';
import { TelemetryPanel } from './components/TelemetryPanel';
import { useI18n } from './i18n';
import { EarthSystemScene } from './scene/EarthSystemScene';
import {
  computeSimulationState,
  MOON_DIST_DEFAULT_KM,
  SimulationParams,
  SUN_DIST_DEFAULT_AU,
} from './simulation/physics';
import {
  CameraViewMode,
  MISSIONS,
  MissionDefinition,
  pickText,
  PRESET_SCENARIOS,
  PresetScenario,
} from './simulation/scenarios';

type AppMode = 'sandbox' | 'mission';

const CAMERA_ICONS: Record<CameraViewMode, React.ReactNode> = {
  surface: <Mountain className="w-3.5 h-3.5" />,
  earth: <Globe className="w-3.5 h-3.5" />,
  'earth-moon': <Orbit className="w-3.5 h-3.5" />,
  solar: <Sun className="w-3.5 h-3.5" />,
};

const CAMERA_ORDER: CameraViewMode[] = ['surface', 'earth', 'earth-moon', 'solar'];

export default function App() {
  const { locale, t, toggleLocale } = useI18n();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<EarthSystemScene | null>(null);
  const audioRef = useRef<CosmosSoundscape | null>(null);
  const tRef = useRef(t);
  tRef.current = t;

  const [params, setParams] = useState<SimulationParams>({
    sunDistanceAU: SUN_DIST_DEFAULT_AU,
    moonDistanceKm: MOON_DIST_DEFAULT_KM,
  });
  const [mode, setMode] = useState<AppMode>('sandbox');
  const [activePresetId, setActivePresetId] = useState<string | null>('modern');
  const [activeMission, setActiveMission] = useState<MissionDefinition>(MISSIONS[0]);
  const [completedMissions, setCompletedMissions] = useState<string[]>([]);
  const [justCompletedMissionId, setJustCompletedMissionId] = useState<string | null>(null);

  const [cameraView, setCameraView] = useState<CameraViewMode>('earth');
  const [timeScale, setTimeScale] = useState<number>(1);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [audioOn, setAudioOn] = useState<boolean>(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [scienceOpen, setScienceOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [transitionVeil, setTransitionVeil] = useState<{
    opacity: number;
    targetLayer: 'surface' | 'space' | null;
  }>({
    opacity: 0,
    targetLayer: null,
  });

  const simState = useMemo(() => computeSimulationState(params, locale), [params, locale]);

  const timeSpeeds = useMemo(
    () => [
      { label: t.pause, value: 0 },
      { label: '1×', value: 1 },
      { label: '5×', value: 5 },
      { label: '20×', value: 20 },
    ],
    [t.pause]
  );

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = computeSimulationState({
      sunDistanceAU: SUN_DIST_DEFAULT_AU,
      moonDistanceKm: MOON_DIST_DEFAULT_KM,
    });
    const earthScene = new EarthSystemScene(container, initial, {
      onViewModeChange: (nextMode) => {
        setCameraView(nextMode);
        if (nextMode === 'surface') {
          setToast(tRef.current.toastLandedCoastal);
        }
      },
      onTransitionOverlay: (opacity, targetLayer) => {
        setTransitionVeil({ opacity, targetLayer });
      },
    });
    sceneRef.current = earthScene;

    const soundscape = new CosmosSoundscape();
    audioRef.current = soundscape;

    return () => {
      earthScene.dispose();
      sceneRef.current = null;
      soundscape.dispose();
      audioRef.current = null;
    };
  }, []);

  // Push updated physical state to Three.js scene & audio engine
  useEffect(() => {
    sceneRef.current?.updateSimulationState(simState);
    const extremity = Math.max(
      simState.volcanicActivity,
      simState.tidalBulgeVisual * 0.8,
      simState.atmosphereStripping,
      simState.rocheDisintegration * 0.7
    );
    audioRef.current?.updateAmbience(extremity);
  }, [simState]);

  // Sync time scale & guides
  useEffect(() => {
    sceneRef.current?.setTimeScale(timeScale);
  }, [timeScale]);

  useEffect(() => {
    sceneRef.current?.setShowGuides(showGuides);
  }, [showGuides]);

  // Check mission completion dynamically
  useEffect(() => {
    if (mode !== 'mission') return;
    const passed = activeMission.objectives.every((obj) => obj.check(simState));
    if (passed && !completedMissions.includes(activeMission.id)) {
      setCompletedMissions((prev) => [...prev, activeMission.id]);
      setJustCompletedMissionId(activeMission.id);
      audioRef.current?.playMissionComplete();
      setToast(t.toastMissionUnlocked(pickText(activeMission.badge, locale)));
    }
  }, [mode, activeMission, simState, completedMissions, locale, t]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleParamsChange = (next: SimulationParams) => {
    setParams(next);
    setActivePresetId(null);
  };

  const handleSelectPreset = (preset: PresetScenario) => {
    setParams({ ...preset.params });
    setActivePresetId(preset.id);
    if (cameraView !== 'surface') {
      setCameraView(preset.recommendedCamera);
      sceneRef.current?.setCameraView(preset.recommendedCamera);
    }
    if (preset.alignEclipse) {
      sceneRef.current?.alignSolarEclipse();
      setToast(cameraView === 'surface' ? t.toastSurfaceEclipse : t.toastSpaceEclipse);
    }
  };

  const handleCameraChange = (view: CameraViewMode) => {
    setCameraView(view);
    sceneRef.current?.setCameraView(view);
  };

  const handleToggleSurface = () => {
    const next: CameraViewMode = cameraView === 'surface' ? 'earth' : 'surface';
    handleCameraChange(next);
  };

  const handleSwitchMode = (nextMode: AppMode) => {
    setMode(nextMode);
    if (nextMode === 'mission') {
      setJustCompletedMissionId(null);
      setParams({ ...activeMission.startParams });
      setActivePresetId(null);
      setCameraView(activeMission.recommendedCamera);
      sceneRef.current?.setCameraView(activeMission.recommendedCamera);
    }
  };

  const handleSelectMission = (mission: MissionDefinition) => {
    setActiveMission(mission);
    setJustCompletedMissionId(null);
    setParams({ ...mission.startParams });
    setActivePresetId(null);
    setCameraView(mission.recommendedCamera);
    sceneRef.current?.setCameraView(mission.recommendedCamera);
  };

  const handleNextMission = () => {
    const idx = MISSIONS.findIndex((m) => m.id === activeMission.id);
    const next = MISSIONS[(idx + 1) % MISSIONS.length];
    handleSelectMission(next);
  };

  const handleResetModern = () => {
    const modern = PRESET_SCENARIOS[0];
    handleSelectPreset(modern);
  };

  const handleTriggerEclipse = () => {
    if (simState.rocheDisintegration > 0.65) return;
    if (cameraView !== 'surface') {
      setCameraView('earth');
    }
    sceneRef.current?.alignSolarEclipse();
    setToast(cameraView === 'surface' ? t.toastSurfaceEclipse : t.toastSpaceEclipse);
  };

  const handleToggleAudio = () => {
    if (!audioRef.current) return;
    const isNowOn = audioRef.current.toggle();
    setAudioOn(isNowOn);
  };

  const veilText =
    transitionVeil.targetLayer === 'surface'
      ? t.enteringAtmosphere
      : transitionVeil.targetLayer === 'space'
      ? t.leavingAtmosphere
      : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#02050c]">
      {/* Full-screen 3D WebGL Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0 cursor-grab active:cursor-grabbing" />

      {/* Atmospheric Entry / Launch Transition Veil */}
      {transitionVeil.opacity > 0.005 && (
        <div
          className="fixed inset-0 z-30 pointer-events-none flex items-center justify-center transition-none"
          style={{
            opacity: transitionVeil.opacity,
            background:
              simState.magmaCoverage > 0.45
                ? 'radial-gradient(circle, rgba(255,140,60,0.88), rgba(65,12,8,0.96))'
                : simState.steamShroud > 0.55
                ? 'radial-gradient(circle, rgba(251,191,36,0.85), rgba(92,45,12,0.95))'
                : simState.iceCoverage > 0.75
                ? 'radial-gradient(circle, rgba(224,242,254,0.92), rgba(30,58,138,0.92))'
                : 'radial-gradient(circle, rgba(186,230,253,0.92), rgba(14,116,144,0.92))',
          }}
        >
          {veilText && (
            <div className="px-5 py-2.5 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/25 text-white text-sm font-semibold tracking-wide shadow-2xl">
              {veilText}
            </div>
          )}
        </div>
      )}

      {/* Celebratory / Status Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
          <div className="glass-panel px-4 py-2 rounded-full border border-emerald-400/45 text-emerald-200 text-xs font-semibold shadow-2xl flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Clean HUD Reveal Button when HUD is hidden */}
      {hudHidden && (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="fixed top-4 right-4 z-30 glass-panel px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-2 cursor-pointer"
        >
          <Eye className="w-4 h-4 text-sky-400" />
          {t.showHud}
        </button>
      )}

      {/* Main HUD Overlay */}
      {!hudHidden && (
        <div className="relative z-10 w-full h-full pointer-events-none flex flex-col justify-between p-3 sm:p-4 gap-3">
          {/* TOP BAR */}
          <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
            {/* Brand & Mode Switcher */}
            <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-white shadow-md shrink-0">
                  <Globe className="w-4 h-4" />
                </span>
                <div>
                  <h1 className="text-sm font-bold tracking-tight text-white leading-none">
                    {t.brandTitle}
                  </h1>
                  <p className="text-[10px] text-slate-400 mt-0.5 hidden xl:block">
                    {t.brandSubtitle}
                  </p>
                </div>
              </div>

              <div className="hidden md:block h-6 w-px bg-slate-700/60" />

              {/* Mode Switcher */}
              <div className="flex items-center bg-slate-900/80 rounded-xl p-0.5 border border-slate-700/50">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('sandbox')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    mode === 'sandbox'
                      ? 'bg-sky-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {t.modeSandbox}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('mission')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    mode === 'mission'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  {t.modeMission}
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      mode === 'mission'
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {completedMissions.length}/{MISSIONS.length}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Top Controls: Camera + Time + Utilities + Language Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Camera Switch */}
              <div className="glass-panel rounded-xl p-1 flex items-center gap-0.5">
                {CAMERA_ORDER.map((camId) => {
                  const isActive = cameraView === camId;
                  const activeClasses =
                    camId === 'surface'
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/45'
                      : 'bg-sky-500/25 text-sky-200 border border-sky-400/40';
                  return (
                    <button
                      key={camId}
                      type="button"
                      onClick={() => handleCameraChange(camId)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                        isActive
                          ? activeClasses
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
                      }`}
                    >
                      {CAMERA_ICONS[camId]}
                      <span className="hidden sm:inline">{t.cameraLabels[camId]}</span>
                    </button>
                  );
                })}
              </div>

              {/* Time Speed */}
              <div className="glass-panel rounded-xl p-1 flex items-center gap-0.5">
                {timeSpeeds.map((sp) => (
                  <button
                    key={sp.value}
                    type="button"
                    onClick={() => setTimeScale(sp.value)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-mono font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      timeScale === sp.value
                        ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                    title={t.timeSpeedTitle(sp.label)}
                  >
                    {sp.value === 0 ? (
                      <Pause className="w-3 h-3" />
                    ) : sp.value === 1 ? (
                      <Play className="w-3 h-3" />
                    ) : null}
                    {sp.label}
                  </button>
                ))}
              </div>

              {/* Utility Buttons + Language Switcher */}
              <div className="glass-panel rounded-xl p-1 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen((v) => !v)}
                  className={`lg:hidden p-1.5 rounded-lg transition-colors cursor-pointer ${
                    mobileDrawerOpen ? 'text-sky-300 bg-sky-500/15' : 'text-slate-400 hover:text-white'
                  }`}
                  title={t.drawerToggleTitle}
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleLocale}
                  className="px-2 py-1 rounded-lg text-xs font-semibold text-sky-200 hover:text-white hover:bg-sky-500/20 transition-colors cursor-pointer inline-flex items-center gap-1"
                  title={t.switchLangTitle}
                >
                  <Languages className="w-3.5 h-3.5 text-sky-400" />
                  <span>{t.switchLangLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    showGuides ? 'text-sky-300 bg-sky-500/15' : 'text-slate-400 hover:text-white'
                  }`}
                  title={t.guidesTitle}
                >
                  <Compass className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    audioOn ? 'text-emerald-300 bg-emerald-500/15' : 'text-slate-400 hover:text-white'
                  }`}
                  title={audioOn ? t.audioOnTitle : t.audioOffTitle}
                >
                  {audioOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setScienceOpen(true)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-800/60 transition-colors cursor-pointer"
                  title={t.scienceTitle}
                >
                  <BookOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHudHidden(true)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer"
                  title={t.hideHudTitle}
                >
                  <EyeOff className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* MIDDLE AREA: Left Sidebar (Presets or Missions) + Open 3D Center + Right Telemetry */}
          <div className="flex-1 flex items-stretch justify-between gap-3 min-h-0 overflow-hidden">
            {/* Left Drawer */}
            <div
              className={`pointer-events-auto h-full flex items-start ${
                mobileDrawerOpen ? 'block' : 'hidden lg:flex'
              }`}
            >
              {mode === 'sandbox' ? (
                <aside className="glass-panel rounded-2xl p-3.5 w-[242px] max-h-full overflow-y-auto space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t.presetsHeading}
                    </span>
                    <span className="text-[10px] text-slate-500">{t.presetsSub}</span>
                  </div>
                  <div className="space-y-1.5">
                    {PRESET_SCENARIOS.map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset)}
                          className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400/60 shadow-sm'
                              : 'bg-slate-900/55 border-slate-700/40 hover:bg-slate-800/75 hover:border-slate-600/60'
                          }`}
                        >
                          <span className="text-lg leading-none">{preset.emoji}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-100 truncate">
                              {pickText(preset.name, locale)}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {pickText(preset.subtitle, locale)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </aside>
              ) : (
                <MissionPanel
                  activeMission={activeMission}
                  completedIds={completedMissions}
                  state={simState}
                  justCompleted={justCompletedMissionId === activeMission.id}
                  onSelectMission={handleSelectMission}
                  onNextMission={handleNextMission}
                />
              )}
            </div>

            {/* Right Telemetry Panel */}
            <div className="pointer-events-auto hidden md:flex items-start h-full ml-auto">
              <TelemetryPanel state={simState} onOpenScience={() => setScienceOpen(true)} />
            </div>
          </div>

          {/* BOTTOM CONTROL DECK */}
          <footer className="pointer-events-auto">
            <ControlDeck
              params={params}
              state={simState}
              cameraView={cameraView}
              onChange={handleParamsChange}
              onReset={handleResetModern}
              onTriggerEclipse={handleTriggerEclipse}
              onToggleSurface={handleToggleSurface}
            />
          </footer>
        </div>
      )}

      {/* Science Encyclopedia Modal */}
      <ScienceModal open={scienceOpen} onClose={() => setScienceOpen(false)} />
    </div>
  );
}
