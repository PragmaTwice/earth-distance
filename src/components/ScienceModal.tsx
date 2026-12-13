import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { pickText, SCIENCE_TOPICS } from '../simulation/scenarios';

interface ScienceModalProps {
  open: boolean;
  onClose: () => void;
}

export const ScienceModal: React.FC<ScienceModalProps> = ({ open, onClose }) => {
  const { locale, t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass-panel rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-sky-400/25"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
          <div className="flex items-center gap-2.5">
            <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/30">
              <BookOpen className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white">{t.scienceModalTitle}</h2>
              <p className="text-xs text-slate-400">{t.scienceModalSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModalLabel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SCIENCE_TOPICS.map((topic) => (
            <article
              key={topic.id}
              className="rounded-xl p-3.5 bg-slate-900/70 border border-slate-700/45 space-y-2"
            >
              <h3 className="text-sm font-bold text-sky-200">{pickText(topic.title, locale)}</h3>
              <div className="font-mono text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-950/80 text-amber-300 border border-slate-800">
                {topic.formula}
              </div>
              <p className="text-xs font-medium text-slate-200">
                {pickText(topic.summary, locale)}
              </p>
              <p className="text-[11.5px] text-slate-400 leading-relaxed">
                {pickText(topic.detail, locale)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
