import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { OutputGuideSpec } from '../../data/investigatorIntelligence';
import { MathFormula } from './MathFormula';

interface OutputExplanationsPanelProps {
  outputs: OutputGuideSpec[];
}

export const OutputExplanationsPanel: React.FC<OutputExplanationsPanelProps> = ({ outputs }) => {
  const [openAll, setOpenAll] = useState(true);

  return (
    <section
      aria-label="What These Numbers Mean"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EB] pb-3.5">
        <div>
          <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
            What These Output Numbers Mean
          </h2>
          <p className="text-[17px] text-[#52647A] mt-0.5">
            Plain-English guide to every measured number, its formula, and what high or low values tell you.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenAll((v) => !v)}
          aria-expanded={openAll}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold text-[#175CD3] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] bg-[#F5F7FA]"
        >
          {openAll ? 'Compact View' : 'Show Full Guide'}
          {openAll ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {outputs.map((item) => (
          <article
            key={item.metric}
            className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-4 space-y-3 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <h3 className="text-[19px] font-semibold text-[#175CD3]">{item.metric}</h3>
                <span className="text-[15px] font-mono text-[#52647A]">{item.units}</span>
              </div>
              <p className="text-[17px] text-[#172B4D] leading-[1.6]">{item.whatItMeasures}</p>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3.5 py-2.5 text-[#172B4D] overflow-x-auto">
                <MathFormula tex={item.formulaLatex} ariaLabel={item.formulaSummary} />
              </div>
            </div>

            {openAll && (
              <dl className="pt-3 border-t border-[#DCE3EB] space-y-2.5 text-[16px] leading-[1.6]">
                <div>
                  <dt className="text-[#15803D] font-semibold">If Higher</dt>
                  <dd className="text-[#172B4D]">{item.higherMeans}</dd>
                </div>
                <div>
                  <dt className="text-[#B45309] font-semibold">If Lower</dt>
                  <dd className="text-[#172B4D]">{item.lowerMeans}</dd>
                </div>
                <div>
                  <dt className="text-[#172B4D] font-semibold">Why Engineers Check It</dt>
                  <dd className="text-[#52647A]">{item.engineeringSignificance}</dd>
                </div>
                <div>
                  <dt className="text-[#B42318] font-semibold">Watch Out For</dt>
                  <dd className="text-[#52647A]">{item.limitations}</dd>
                </div>
                <div>
                  <dt className="text-[#175CD3] font-semibold">Check Alongside</dt>
                  <dd className="text-[#172B4D] font-mono text-[15px]">{item.companionMetrics.join(' · ')}</dd>
                </div>
              </dl>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};
