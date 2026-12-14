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
      aria-label="Method Selection, Trade-Offs and Comparative Decision"
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-5"
    >
      <div className="border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Method Selection Rationale, Alternatives &amp; Engineering Trade-Offs
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Every estimation technique trades variance, bias, resolution, or complexity; no single method is universally optimal across all regimes.
        </p>
      </div>

      {comparativeDecision && (
        <div
          className="bg-[#080D18] border border-cyan-500/35 rounded-lg p-4 space-y-2.5"
          data-testid="comparative-engineering-decision"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-cyan-300">
              Live Condition A vs. B Engineering Decision
            </h3>
            <span className="text-xs font-mono text-amber-300">
              Objective: {comparativeDecision.objective}
            </span>
          </div>
          <p className="text-sm text-slate-100 font-medium leading-relaxed">
            {comparativeDecision.winnerLabel}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80 text-xs leading-relaxed">
            <div>
              <strong className="text-slate-200 block">Supporting Metrics</strong>
              <span className="text-slate-300 font-mono tabular-nums">{comparativeDecision.supportingMetrics}</span>
            </div>
            <div>
              <strong className="text-slate-200 block">Method Limitations</strong>
              <span className="text-slate-400">{comparativeDecision.limitations}</span>
            </div>
            <div>
              <strong className="text-slate-200 block">Sensitivity to Condition Changes</strong>
              <span className="text-slate-300">{comparativeDecision.sensitivityToChange}</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {methods.map((method) => (
          <article
            key={method.id}
            className="bg-[#080D18] border border-slate-800 rounded-lg p-4 space-y-3 text-xs leading-relaxed"
          >
            <div className="space-y-1">
              <div className="font-mono text-cyan-400">{method.topic}</div>
              <h3 className="text-sm font-semibold text-slate-100">{method.selectedMethod}</h3>
            </div>

            <div className="space-y-1.5 text-slate-300">
              <div>
                <strong className="text-slate-100">Why Selected: </strong>
                {method.whyChosen}
              </div>
              <div>
                <strong className="text-slate-100">Assumptions: </strong>
                {method.assumptions}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="bg-[#0F1624] border border-slate-800 rounded p-2.5">
                  <span className="text-emerald-300 font-semibold block mb-0.5">Strengths</span>
                  <span className="text-slate-300">{method.strengths}</span>
                </div>
                <div className="bg-[#0F1624] border border-slate-800 rounded p-2.5">
                  <span className="text-amber-300 font-semibold block mb-0.5">Limitations</span>
                  <span className="text-slate-300">{method.limitations}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="font-semibold text-slate-200">Alternative Techniques &amp; Trade-Offs</div>
              {method.alternatives.map((alt) => (
                <div key={alt.name} className="bg-[#0F1624] border border-slate-800/80 rounded p-2.5 space-y-1">
                  <div className="font-semibold text-cyan-200">{alt.name}</div>
                  <div className="text-slate-300">
                    <span className="text-slate-400">When better: </span>
                    {alt.whenSuperior}
                  </div>
                  <div className="text-slate-400">
                    <span>Trade-off: </span>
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
