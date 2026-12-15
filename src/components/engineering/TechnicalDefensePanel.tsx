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
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4 scroll-mt-16"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-cyan-300">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>10. Other Possible Technical Questions &amp; Defense Answers</span>
        </div>
        <span className="text-xs text-slate-400">
          Method choice, alternatives, assumptions, unreliable regimes, sensitivity &amp; cross-investigation links
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item, idx) => (
          <article
            key={item.id}
            data-testid={`technical-defense-card-${item.id}`}
            className="bg-[#080D18] border border-slate-800 rounded-lg p-4 space-y-2.5 text-xs sm:text-sm leading-relaxed"
          >
            <div className="space-y-1">
              <div className="text-[11px] font-mono text-cyan-400">
                Defense Q{idx + 1} · {item.topic}
              </div>
              <h3 className="text-sm font-semibold text-slate-100 leading-snug">
                {item.question}
              </h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              <FormattedMathText text={item.answer} />
            </p>

            {item.keyEquationLatex && (
              <div className="bg-[#0B1220] border border-slate-800 rounded px-3 py-2 text-slate-100 overflow-x-auto">
                <MathFormula tex={item.keyEquationLatex} />
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};
