import React from 'react';
import {
  AlertTriangle,
  Clock,
  Compass,
  Droplets,
  Flame,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Waves,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { SimulationState } from '../simulation/physics';

interface TelemetryPanelProps {
  state: SimulationState;
  onOpenScience: () => void;
}

function formatTemp(c: number): string {
  const sign = c > 0 ? '+' : '';
  return `${sign}${c.toFixed(1)}°C`;
}

function habitabilityColor(score: number): string {
  if (score >= 80) return 'text-emerald-400';
  if (score >= 50) return 'text-amber-300';
  if (score >= 25) return 'text-orange-400';
  return 'text-rose-400';
}

function habitabilityBarBg(score: number): string {
  if (score >= 80) return 'from-emerald-500 to-teal-300';
  if (score >= 50) return 'from-amber-500 to-yellow-300';
  if (score >= 25) return 'from-orange-500 to-amber-400';
  return 'from-rose-600 to-red-400';
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({ state, onOpenScience }) => {
  const { t } = useI18n();
  const isRing = state.rocheDisintegration > 0.72;

  const tideDisplay = isRing
    ? t.metricTideRing
    : state.coastalTideMeters >= 1000
    ? `${(state.coastalTideMeters / 1000).toFixed(2)} km`
    : state.coastalTideMeters >= 10
    ? `${Math.round(state.coastalTideMeters)} m`
    : `${state.coastalTideMeters.toFixed(1)} m`;

  const moonDaysStr =
    state.moonOrbitPeriodDays < 10
      ? state.moonOrbitPeriodDays.toFixed(1)
      : String(Math.round(state.moonOrbitPeriodDays));

  return (
    <aside className="glass-panel rounded-2xl p-3.5 w-full sm:w-[316px] max-h-full overflow-y-auto space-y-3 text-slate-100">
      {/* Habitability Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              {t.telemetryTitle}
            </div>
            <div className="text-base font-bold text-white truncate">{state.regimeLabel}</div>
          </div>
          <div className="text-right shrink-0">
            <div
              className={`text-2xl font-mono font-extrabold leading-none ${habitabilityColor(
                state.habitabilityScore
              )}`}
            >
              {state.habitabilityScore}
              <span className="text-xs font-normal text-slate-400 ml-0.5">/100</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">{t.habitabilityLabel}</div>
          </div>
        </div>

        <div className="h-2 rounded-full bg-slate-800/90 overflow-hidden border border-slate-700/60">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${habitabilityBarBg(
              state.habitabilityScore
            )}`}
            style={{ width: `${Math.max(2, state.habitabilityScore)}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-300 font-medium truncate">{state.biosphereLabel}</span>
          <span className="text-slate-400 shrink-0">{t.albedoLabel(state.bondAlbedo.toFixed(2))}</span>
        </div>
      </div>

      {/* 2x3 Physical Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2">
        <MetricCard
          icon={<Thermometer className="w-3.5 h-3.5 text-amber-300" />}
          label={t.metricTemp}
          value={formatTemp(state.surfaceTempC)}
          sub={t.metricGreenhouse(Math.round(state.greenhouseDeltaC))}
          highlight={state.surfaceTempC > 60 || state.surfaceTempC < -20}
        />
        <MetricCard
          icon={<Waves className="w-3.5 h-3.5 text-cyan-300" />}
          label={t.metricTide}
          value={tideDisplay}
          sub={isRing ? t.metricTideRingSub : t.metricTideRatio(state.totalTideRatio.toFixed(1))}
          highlight={state.coastalTideMeters > 30}
        />
        <MetricCard
          icon={<Sun className="w-3.5 h-3.5 text-yellow-300" />}
          label={t.metricIrradiance}
          value={`${Math.round(state.solarIrradianceWm2)} W/m²`}
          sub={t.metricSolarConst(Math.round((state.solarIrradianceWm2 / 1361) * 100))}
        />
        <MetricCard
          icon={<Clock className="w-3.5 h-3.5 text-indigo-300" />}
          label={t.metricOrbit}
          value={t.metricYearDays(Math.round(state.yearLengthDays))}
          sub={
            isRing
              ? t.metricRingDaySub(state.dayLengthHours.toFixed(0))
              : t.metricMoonDaySub(moonDaysStr, state.dayLengthHours.toFixed(0))
          }
        />
        <MetricCard
          icon={<Compass className="w-3.5 h-3.5 text-violet-300" />}
          label={t.metricAxis}
          value={
            state.axialChaos > 0.35
              ? t.metricAxisChaotic(Math.round(state.axialChaos * 34))
              : t.metricAxisStable
          }
          sub={state.axialChaos > 0.35 ? t.metricAxisChaoticSub : t.metricAxisStableSub}
          highlight={state.axialChaos > 0.35}
        />
        <MetricCard
          icon={<Sparkles className="w-3.5 h-3.5 text-sky-300" />}
          label={t.metricEclipse}
          value={t.eclipseNames[state.eclipseType]}
          sub={
            isRing
              ? t.metricEclipseRingSub
              : t.metricEclipseAngles(
                  state.sunAngularDeg.toFixed(2),
                  state.moonAngularDeg.toFixed(2)
                )
          }
        />
      </div>

      {/* Planetary Surface Composition Mini Bars */}
      <div className="bg-slate-900/60 rounded-xl p-2.5 border border-slate-700/40 space-y-1.5">
        <MiniBar
          icon={<Droplets className="w-3 h-3 text-sky-400" />}
          label={t.barOcean}
          value={state.oceanLevel * (1 - state.iceCoverage * 0.92)}
          color="bg-sky-400"
        />
        <MiniBar
          icon={<Snowflake className="w-3 h-3 text-cyan-200" />}
          label={t.barIce}
          value={state.iceCoverage}
          color="bg-cyan-200"
        />
        <MiniBar
          icon={<Flame className="w-3 h-3 text-orange-400" />}
          label={t.barVolcano}
          value={Math.max(state.volcanicActivity, state.magmaCoverage)}
          color="bg-gradient-to-r from-orange-500 to-rose-500"
        />
      </div>

      {/* Live Warnings */}
      {state.warnings.length > 0 && (
        <div className="space-y-1.5">
          {state.warnings.slice(0, 3).map((warn, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 text-[11px] leading-snug px-2.5 py-2 rounded-lg bg-rose-500/12 border border-rose-500/25 text-rose-200"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {/* Dynamic Educational Commentary */}
      <div className="bg-slate-900/75 rounded-xl p-3 border border-sky-500/20 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider">
            {t.commentaryTitle}
          </span>
          <button
            type="button"
            onClick={onOpenScience}
            className="text-[11px] text-sky-400 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
          >
            {t.openScienceBtn}
          </button>
        </div>
        <p className="text-xs font-semibold text-slate-100 leading-snug">{state.headline}</p>
        <p className="text-[11.5px] text-slate-300 leading-relaxed">{state.explanation}</p>
      </div>
    </aside>
  );
};

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}

const MetricCard: React.FC<MetricCardProps> = ({ icon, label, value, sub, highlight }) => (
  <div
    className={`rounded-xl p-2.5 border transition-colors ${
      highlight ? 'bg-rose-950/35 border-rose-500/35' : 'bg-slate-900/65 border-slate-700/45'
    }`}
  >
    <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 mb-0.5">
      {icon}
      <span className="truncate">{label}</span>
    </div>
    <div className="text-xs sm:text-[13px] font-mono font-bold text-white truncate">{value}</div>
    <div className="text-[10px] text-slate-400 truncate mt-0.5">{sub}</div>
  </div>
);

interface MiniBarProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}

const MiniBar: React.FC<MiniBarProps> = ({ icon, label, value, color }) => {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <div className="flex items-center gap-1 w-24 text-slate-300 shrink-0">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-8 text-right font-mono text-[10px] text-slate-400">{pct}%</span>
    </div>
  );
};
