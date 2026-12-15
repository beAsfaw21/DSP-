import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { InvestigatorId } from '../../data/investigators';
import { TECHNICAL_DEFENSE_QA } from '../../data/technicalDefenseQA';
import { FormattedMathText } from './FormattedMathText';
import { MathFormula } from './MathFormula';

interface TechnicalDefensePanelProps {
  investigatorId: InvestigatorId;
}

export const TechnicalDefensePanel: React.FC<TechnicalDefensePanelProps> = ({
  investigatorId,
}) => {
  const items = TECHNICAL_DEFENSE_QA[investigatorId];

  return (
    <section
      id={`${investigatorId}-technical-defense`}
      aria-label="Other Possible Technical Questions and Defense Answers"
      data-testid={`technical-defense-${investigatorId}`}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs scroll-mt-16"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3EB] pb-4">
        <div className="inline-flex items-center gap-2 text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
          <ShieldCheck className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          <span>Other Possible Technical Questions &amp; Examiner Defense</span>
        </div>
        <span className="text-[16px] text-[#52647A]">
          Method choice, alternatives, assumptions, unreliable regimes, sensitivity &amp; cross-investigation links
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {items.map((item, idx) => (
          <article
            key={item.id}
            data-testid={`technical-defense-card-${item.id}`}
            className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-3 text-[17px] leading-[1.6]"
          >
            <div className="space-y-1.5">
              <div className="text-[15px] font-mono font-semibold text-[#175CD3]">
                Defense Q{idx + 1} · {item.topic}
              </div>
              <h3 className="text-[20px] font-semibold text-[#172B4D] leading-snug">
                {item.question}
              </h3>
            </div>

            <p className="text-[17px] sm:text-[18px] text-[#172B4D] leading-[1.65]">
              <FormattedMathText text={item.answer} />
            </p>

            {item.keyEquationLatex && (
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-2.5 text-[#172B4D] overflow-x-auto">
                <MathFormula tex={item.keyEquationLatex} />
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};
