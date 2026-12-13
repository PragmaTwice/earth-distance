import React from 'react';
import { Moon, Mouse, Mountain, Orbit, RotateCcw, Sun, Eclipse } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  MOON_DIST_DEFAULT_KM,
  MOON_DIST_MAX_KM,
  MOON_DIST_MIN_KM,
  ROCHE_LIMIT_KM,
  SimulationParams,
  SimulationState,
  SUN_DIST_MAX_AU,
  SUN_DIST_MIN_AU,
} from '../simulation/physics';
import { CameraViewMode } from '../simulation/scenarios';

interface ControlDeckProps {
  params: SimulationParams;
  state: SimulationState;
  cameraView: CameraViewMode;
  onChange: (next: SimulationParams) => void;
  onReset: () => void;
  onTriggerEclipse: () => void;
  onToggleSurface: () => void;
}

const SLIDER_MAX = 1000;

function logToValue(pos: number, min: number, max: number): number {
  const t = Math.max(0, Math.min(1, pos / SLIDER_MAX));
  return min * Math.pow(max / min, t);
}

function valueToLog(val: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  const t = Math.log(clamped / min) / Math.log(max / min);
  return Math.round(t * SLIDER_MAX);
}

function logPercent(val: number, min: number, max: number): number {
  return (valueToLog(val, min, max) / SLIDER_MAX) * 100;
}

export const ControlDeck: React.FC<ControlDeckProps> = ({
  params,
  state,
  cameraView,
  onChange,
  onReset,
  onTriggerEclipse,
  onToggleSurface,
}) => {
  const { t } = useI18n();
  const isSurface = cameraView === 'surface';
  const sunSliderVal = valueToLog(params.sunDistanceAU, SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
  const moonSliderVal = valueToLog(params.moonDistanceKm, MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);

  const hzStartPct = logPercent(0.91, SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
  const hzEndPct = logPercent(1.24, SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
  const rochePct = logPercent(ROCHE_LIMIT_KM, MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);
  const chaosPct = logPercent(550000, MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);

  const sunTrackBg = `linear-gradient(90deg,
    rgba(239,68,68,0.65) 0%,
    rgba(245,158,11,0.55) ${hzStartPct * 0.72}%,
    rgba(16,185,129,0.75) ${hzStartPct}%,
    rgba(16,185,129,0.75) ${hzEndPct}%,
    rgba(56,189,248,0.55) ${hzEndPct + 8}%,
    rgba(99,102,241,0.45) 100%)`;

  const moonTrackBg = `linear-gradient(90deg,
    rgba(244,63,94,0.8) 0%,
    rgba(244,63,94,0.75) ${rochePct}%,
    rgba(245,158,11,0.6) ${rochePct + 2}%,
    rgba(56,189,248,0.65) 52%,
    rgba(56,189,248,0.55) ${chaosPct}%,
    rgba(167,139,250,0.6) 100%)`;

  return (
    <div className="glass-panel rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 w-full max-w-4xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 items-center">
        {/* Sun-Earth Distance Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-400/25 shrink-0">
                <Sun className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap">
                {t.sunDistanceLabel}
              </span>
              <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/20 hidden sm:inline truncate">
                {t.habitableZoneTag}
              </span>
            </div>
            <div className="text-right shrink-0">
              <span className="text-sm font-mono font-bold text-amber-300">
                {params.sunDistanceAU.toFixed(2)} AU
              </span>
              <span className="text-[11px] text-slate-400 ml-1.5">
                ({t.millionKm(state.sunDistanceMillionKm.toFixed(0))})
              </span>
            </div>
          </div>

          <div className="relative pt-1 pb-4">
            <input
              type="range"
              aria-label={t.sunDistanceLabel}
              min={0}
              max={SLIDER_MAX}
              value={sunSliderVal}
              onChange={(e) => {
                const nextAU = logToValue(Number(e.target.value), SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
                onChange({ ...params, sunDistanceAU: Number(nextAU.toFixed(3)) });
              }}
              className="cosmos-slider"
              style={
                {
                  background: sunTrackBg,
                  '--thumb-color': '#fbbf24',
                  '--thumb-glow': 'rgba(251,191,36,0.75)',
                } as React.CSSProperties
              }
            />
            <div className="relative h-3 mt-1 text-[10px] text-slate-400 select-none">
              {[
                { label: t.sunTicks.mercury, val: 0.39 },
                { label: t.sunTicks.venus, val: 0.72 },
                { label: t.sunTicks.modernEarth, val: 1.0, highlight: true },
                { label: t.sunTicks.mars, val: 1.52 },
                { label: t.sunTicks.far, val: 3.15 },
              ].map((tick) => {
                const left = logPercent(tick.val, SUN_DIST_MIN_AU, SUN_DIST_MAX_AU);
                return (
                  <button
                    key={tick.val}
                    type="button"
                    onClick={() => onChange({ ...params, sunDistanceAU: tick.val })}
                    style={{ left: `${left}%` }}
                    className={`absolute -translate-x-1/2 hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
                      tick.highlight ? 'text-emerald-300 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {tick.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Earth-Moon Distance Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-400/25 shrink-0">
                <Moon className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap">
                {t.moonDistanceLabel}
              </span>
              {state.isWithinRocheLimit && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-400/35 animate-pulse font-medium truncate">
                  {t.insideRocheBadge}
                </span>
              )}
            </div>
            <div className="text-right shrink-0">
              <span className="text-sm font-mono font-bold text-sky-300">
                {t.formatMoonKm(params.moonDistanceKm)}
              </span>
              <span className="text-[11px] text-slate-400 ml-1.5">
                ({state.moonDistanceLD.toFixed(2)} LD)
              </span>
            </div>
          </div>

          <div className="relative pt-1 pb-4">
            <input
              type="range"
              aria-label={t.moonDistanceLabel}
              min={0}
              max={SLIDER_MAX}
              value={moonSliderVal}
              onChange={(e) => {
                const nextKm = logToValue(Number(e.target.value), MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);
                onChange({ ...params, moonDistanceKm: Math.round(nextKm) });
              }}
              className="cosmos-slider"
              style={
                {
                  background: moonTrackBg,
                  '--thumb-color': state.isWithinRocheLimit ? '#fb7185' : '#38bdf8',
                  '--thumb-glow': state.isWithinRocheLimit
                    ? 'rgba(251,113,133,0.85)'
                    : 'rgba(56,189,248,0.75)',
                } as React.CSSProperties
              }
            />
            <div className="relative h-3 mt-1 text-[10px] text-slate-400 select-none">
              {[
                { label: t.moonTicks.roche, val: ROCHE_LIMIT_KM, danger: true },
                { label: t.moonTicks.megatides, val: 52000 },
                { label: t.moonTicks.modernMoon, val: MOON_DIST_DEFAULT_KM, highlight: true },
                { label: t.moonTicks.unstable, val: 980000 },
              ].map((tick) => {
                const left = logPercent(tick.val, MOON_DIST_MIN_KM, MOON_DIST_MAX_KM);
                return (
                  <button
                    key={tick.val}
                    type="button"
                    onClick={() => onChange({ ...params, moonDistanceKm: tick.val })}
                    style={{ left: `${left}%` }}
                    className={`absolute -translate-x-1/2 hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
                      tick.danger
                        ? 'text-rose-400 font-semibold'
                        : tick.highlight
                        ? 'text-sky-300 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {tick.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom quick action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/40 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <Mouse className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{isSurface ? t.hintSurface : t.hintSpace}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSurface}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer font-medium ${
              isSurface
                ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-400/35'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35'
            }`}
          >
            {isSurface ? <Orbit className="w-3.5 h-3.5" /> : <Mountain className="w-3.5 h-3.5" />}
            {isSurface ? t.btnReturnSpace : t.btnLandCoast}
          </button>
          <button
            type="button"
            onClick={onTriggerEclipse}
            disabled={state.rocheDisintegration > 0.65}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/22 text-amber-200 border border-amber-400/25 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={isSurface ? t.btnSurfaceEclipseTitle : t.btnSpaceEclipseTitle}
          >
            <Eclipse className="w-3.5 h-3.5" />
            {isSurface ? t.btnSurfaceEclipse : t.btnSpaceEclipse}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-600/40 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {t.btnResetEarth}
          </button>
        </div>
      </div>
    </div>
  );
};
