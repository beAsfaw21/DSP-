import React from 'react';
import { MethodComparisonSpec } from '../../data/investigatorIntelligence';
import { ComparativeDecision } from '../../dsp/engineeringIntelligence';

interface MethodComparisonGuideProps {
  methods: MethodComparisonSpec[];
  comparativeDecision?: ComparativeDecision;
}

export const MethodComparisonGuide: React.FC<MethodComparisonGuideProps> = ({
  methods,
  comparativeDecision,
}) => {
  return (
    <section
      aria-label="Method Comparison and Engineering Trade-Offs"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
    >
      <div className="border-b border-[#DCE3EB] pb-3.5">
        <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
          Method &amp; Alternative Comparisons (Pros, Cons &amp; When Another Wins)
        </h2>
        <p className="text-[17px] text-[#52647A] mt-0.5">
          Every method trades one thing for another (for example, noise smoothness vs. sharp detail). Here is how each option compares.
        </p>
      </div>

      {comparativeDecision && (
        <div
          className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-xl p-5 space-y-3"
          data-testid="comparative-engineering-decision"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[20px] font-semibold text-[#175CD3]">
              Which Active Condition Performed Better?
            </h3>
            <span className="text-[16px] font-mono font-semibold text-[#B45309]">
              Goal: {comparativeDecision.objective}
            </span>
          </div>
          <p className="text-[18px] text-[#172B4D] font-semibold leading-[1.6]">
            {comparativeDecision.winnerLabel}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#175CD3]/20 text-[16px] leading-[1.6]">
            <div>
              <strong className="text-[#172B4D] block">Numbers Supporting This</strong>
              <span className="text-[#172B4D] font-mono tabular-nums">{comparativeDecision.supportingMetrics}</span>
            </div>
            <div>
              <strong className="text-[#172B4D] block">What to Keep in Mind</strong>
              <span className="text-[#52647A]">{comparativeDecision.limitations}</span>
            </div>
            <div>
              <strong className="text-[#172B4D] block">What Changes If Settings Move</strong>
              <span className="text-[#52647A]">{comparativeDecision.sensitivityToChange}</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {methods.map((method) => (
          <article
            key={method.id}
            className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-3.5 text-[17px] leading-[1.6]"
          >
            <div className="space-y-1">
              <div className="font-mono text-[15px] font-semibold text-[#175CD3]">{method.topic}</div>
              <h3 className="text-[20px] font-semibold text-[#172B4D]">{method.selectedMethod}</h3>
            </div>

            <div className="space-y-2 text-[#172B4D]">
              <div>
                <strong className="text-[#172B4D]">Why we use it here: </strong>
                {method.whyChosen}
              </div>
              <div>
                <strong className="text-[#172B4D]">When it works best: </strong>
                <span className="text-[#52647A]">{method.assumptions}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5">
                  <span className="text-[#15803D] font-semibold block mb-1">What It Does Well</span>
                  <span className="text-[#172B4D]">{method.strengths}</span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5">
                  <span className="text-[#B45309] font-semibold block mb-1">Where It Struggles</span>
                  <span className="text-[#52647A]">{method.limitations}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
              <div className="font-semibold text-[#172B4D]">Other Methods &amp; Trade-Offs</div>
              {method.alternatives.map((alt) => (
                <div key={alt.name} className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1">
                  <div className="font-semibold text-[#175CD3]">{alt.name}</div>
                  <div className="text-[#172B4D]">
                    <span className="text-[#52647A] font-medium">Use when: </span>
                    {alt.whenSuperior}
                  </div>
                  <div className="text-[#52647A]">
                    <span className="font-medium">Trade-off: </span>
                    {alt.tradeOffs}
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
