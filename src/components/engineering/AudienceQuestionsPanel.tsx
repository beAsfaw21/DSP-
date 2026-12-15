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
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-6 space-y-5"
      data-testid="audience-questions-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EB] pb-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
            <MessageSquare className="w-5 h-5 text-[#B45309] shrink-0" aria-hidden="true" />
            <span>Questions We Should Be Ready to Answer ({questions.length})</span>
          </div>
          <p className="text-[16px] text-[#52647A] mt-1">
            Audience &amp; lecturer defense questions tailored for {applicationTitle}.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="px-4 py-2 text-[16px] font-medium text-[#175CD3] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] bg-[#F5F7FA] whitespace-nowrap"
        >
          {allExpanded ? 'Collapse All Answers' : 'Expand All Answers'}
        </button>
      </div>

      <div className="space-y-3">
        {questions.map((q, idx) => {
          const isOpen = !!openIds[q.id];
          return (
            <article
              key={q.id}
              className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIds((prev) => ({ ...prev, [q.id]: !isOpen }))}
                aria-expanded={isOpen}
                className="w-full px-5 py-4 flex items-start justify-between gap-3 text-left hover:bg-[#EFF6FF]/60 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-[14px] font-mono font-semibold text-[#175CD3]">
                    Q{idx + 1} · {q.category}
                  </div>
                  <div className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {q.question}
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-[#52647A] shrink-0 mt-1" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#52647A] shrink-0 mt-1" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div className="px-5 pb-5 pt-3 border-t border-[#DCE3EB] bg-[#FFFFFF] space-y-3 text-[17px] text-[#172B4D] leading-[1.65]">
                  <p>
                    <FormattedMathText text={q.answer} />
                  </p>
                  {q.formulaLatex && (
                    <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded px-4 py-3 text-[#172B4D] overflow-x-auto">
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
