import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { AudienceQuestionSpec } from '../../data/investigatorIntelligence';
import { FormattedMathText } from './FormattedMathText';
import { MathFormula } from './MathFormula';

interface AudienceQuestionsPanelProps {
  applicationTitle: string;
  questions: AudienceQuestionSpec[];
}

export const AudienceQuestionsPanel: React.FC<AudienceQuestionsPanelProps> = ({
  applicationTitle,
  questions,
}) => {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, true])),
  );

  useEffect(() => {
    setOpenIds(Object.fromEntries(questions.map((q) => [q.id, true])));
  }, [questions]);

  if (questions.length === 0) return null;

  const allExpanded = questions.every((q) => openIds[q.id]);

  const toggleAll = () => {
    if (allExpanded) {
      setOpenIds({});
    } else {
      setOpenIds(Object.fromEntries(questions.map((q) => [q.id, true])));
    }
  };

  return (
    <section
      aria-label="Questions We Should Be Ready to Answer"
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4"
      data-testid="audience-questions-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Questions We Should Be Ready to Answer ({questions.length})</span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Audience &amp; lecturer defense questions tailored for {applicationTitle}.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="px-3 py-1.5 text-xs font-medium text-cyan-300 border border-slate-700 rounded-md hover:border-cyan-500/50 bg-[#080D18] whitespace-nowrap"
        >
          {allExpanded ? 'Collapse All Answers' : 'Expand All Answers'}
        </button>
      </div>

      <div className="space-y-2.5">
        {questions.map((q, idx) => {
          const isOpen = !!openIds[q.id];
          return (
            <article
              key={q.id}
              className="bg-[#080D18] border border-slate-800 rounded-md overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIds((prev) => ({ ...prev, [q.id]: !isOpen }))}
                aria-expanded={isOpen}
                className="w-full px-4 py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-900/40 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-mono text-cyan-400">
                    Q{idx + 1} · {q.category}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                    {q.question}
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 pb-3.5 pt-2 border-t border-slate-800/80 space-y-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  <p>
                    <FormattedMathText text={q.answer} />
                  </p>
                  {q.formulaLatex && (
                    <div className="bg-[#0B1220] border border-slate-800 rounded px-3 py-2 text-slate-100 overflow-x-auto">
                      <MathFormula tex={q.formulaLatex} />
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
