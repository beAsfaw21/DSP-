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
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            What These Output Numbers Mean
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Plain-English guide to every measured number, its formula, and what high or low values tell you.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenAll((v) => !v)}
          aria-expanded={openAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 border border-slate-700 rounded-md hover:border-cyan-500/50 bg-[#080D18]"
        >
          {openAll ? 'Compact View' : 'Show Full Guide'}
          {openAll ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {outputs.map((item) => (
          <article
            key={item.metric}
            className="bg-[#080D18] border border-slate-800 rounded-lg p-4 space-y-2.5 flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold text-cyan-300">{item.metric}</h3>
                <span className="text-xs font-mono text-slate-400">{item.units}</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{item.whatItMeasures}</p>
              <div className="bg-[#0F1624] border border-slate-800 rounded px-3 py-2 text-slate-100 overflow-x-auto">
                <MathFormula tex={item.formulaLatex} ariaLabel={item.formulaSummary} />
              </div>
            </div>

            {openAll && (
              <dl className="pt-2.5 border-t border-slate-800/80 space-y-2 text-xs leading-relaxed">
                <div>
                  <dt className="text-emerald-300 font-semibold">If Higher</dt>
                  <dd className="text-slate-300">{item.higherMeans}</dd>
                </div>
                <div>
                  <dt className="text-amber-300 font-semibold">If Lower</dt>
                  <dd className="text-slate-300">{item.lowerMeans}</dd>
                </div>
                <div>
                  <dt className="text-slate-200 font-semibold">Why Engineers Check It</dt>
                  <dd className="text-slate-300">{item.engineeringSignificance}</dd>
                </div>
                <div>
                  <dt className="text-rose-300 font-semibold">Watch Out For</dt>
                  <dd className="text-slate-400">{item.limitations}</dd>
                </div>
                <div>
                  <dt className="text-cyan-300 font-semibold">Check Alongside</dt>
                  <dd className="text-slate-300 font-mono">{item.companionMetrics.join(' · ')}</dd>
                </div>
              </dl>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};
