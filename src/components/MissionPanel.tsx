import React, { useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Circle, HelpCircle, Sparkles } from 'lucide-react';
import { useI18n } from '../i18n';
import { SimulationState } from '../simulation/physics';
import { MISSIONS, MissionDefinition, pickText } from '../simulation/scenarios';

interface MissionPanelProps {
  activeMission: MissionDefinition;
  completedIds: string[];
  state: SimulationState;
  justCompleted: boolean;
  onSelectMission: (mission: MissionDefinition) => void;
  onNextMission: () => void;
}

export const MissionPanel: React.FC<MissionPanelProps> = ({
  activeMission,
  completedIds,
  state,
  justCompleted,
  onSelectMission,
  onNextMission,
}) => {
  const { locale, t } = useI18n();
  const [showHint, setShowHint] = useState(false);

  const objectiveResults = activeMission.objectives.map((obj) => ({
    label: pickText(obj.label, locale),
    passed: obj.check(state),
  }));
  const allPassed = objectiveResults.every((o) => o.passed);

  return (
    <aside className="glass-panel rounded-2xl p-3.5 w-full sm:w-[296px] max-h-full overflow-y-auto space-y-3 text-slate-100">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Award className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
            {t.missionsHeading}
          </span>
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/25">
          {t.missionsProgress(completedIds.length, MISSIONS.length)}
        </span>
      </div>

      {/* Mission selector pills */}
      <div className="grid grid-cols-2 gap-1.5">
        {MISSIONS.map((m, idx) => {
          const isCurrent = m.id === activeMission.id;
          const isDone = completedIds.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setShowHint(false);
                onSelectMission(m);
              }}
              className={`text-left px-2.5 py-2 rounded-xl border text-[11px] transition-all cursor-pointer ${
                isCurrent
                  ? 'bg-sky-500/20 border-sky-400/60 text-white shadow-sm'
                  : 'bg-slate-900/55 border-slate-700/40 text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] text-slate-400">#{idx + 1}</span>
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              </div>
              <div className="font-semibold truncate mt-0.5">{pickText(m.title, locale)}</div>
            </button>
          );
        })}
      </div>

      {/* Active Mission Brief */}
      <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-700/50 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">{pickText(activeMission.title, locale)}</h3>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
              activeMission.difficulty === 'beginner'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                : activeMission.difficulty === 'intermediate'
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                : 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30'
            }`}
          >
            {t.difficultyLabels[activeMission.difficulty]}
          </span>
        </div>

        <p className="text-[11.5px] text-slate-300 leading-relaxed">
          {pickText(activeMission.description, locale)}
        </p>

        {/* Live Objective Checklist */}
        <div className="space-y-1.5 pt-1">
          {objectiveResults.map((obj, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 text-[11.5px] px-2.5 py-1.5 rounded-lg border transition-all ${
                obj.passed
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-slate-950/50 border-slate-700/40 text-slate-300'
              }`}
            >
              {obj.passed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <span>{obj.label}</span>
            </div>
          ))}
        </div>

        {/* Hint toggle */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {showHint ? t.hintHide : t.hintShow}
          </button>
          {showHint && (
            <p className="mt-1.5 text-[11px] text-sky-200/90 bg-sky-950/40 border border-sky-500/25 rounded-lg p-2 leading-relaxed">
              {pickText(activeMission.hint, locale)}
            </p>
          )}
        </div>
      </div>

      {/* Mission Accomplished Debrief */}
      {(allPassed || justCompleted) && (
        <div className="rounded-xl p-3 bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-400/45 space-y-2">
          <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{t.missionAccomplished(pickText(activeMission.badge, locale))}</span>
          </div>
          <p className="text-[11.5px] text-emerald-100/90 leading-relaxed">
            {pickText(activeMission.debrief, locale)}
          </p>
          <button
            type="button"
            onClick={() => {
              setShowHint(false);
              onNextMission();
            }}
            className="w-full inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
          >
            {t.nextMissionBtn}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </aside>
  );
};
