import React from 'react';
import { RichEquationSpec } from '../../data/investigatorIntelligence';

export interface LiveEquationBinding {
  equationId: string;
  liveSummary: string;
}

interface EquationsGuideGridProps {
  equations: RichEquationSpec[];
  liveBindings?: LiveEquationBinding[];
  theoreticalBackground: string;
}

export const EquationsGuideGrid: React.FC<EquationsGuideGridProps> = ({
  equations,
  liveBindings = [],
  theoreticalBackground,
}) => {
  const liveById = Object.fromEntries(liveBindings.map((b) => [b.equationId, b.liveSummary]));

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Theoretical Background &amp; Governing Mathematical Equations
        </h2>
        <p className="text-sm text-slate-200 leading-relaxed max-w-5xl">{theoreticalBackground}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 pt-3 border-t border-slate-800/90">
        {equations.map((eq) => {
          const live = liveById[eq.id];
          return (
            <article
              key={eq.id}
              className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base font-semibold text-cyan-300">{eq.title}</h3>
                <span className="text-xs font-mono text-slate-400">Units: {eq.units}</span>
              </div>

              <div className="bg-[#070B14] border border-slate-800 rounded-md px-4 py-3.5 font-mono text-sm sm:text-[15px] text-slate-50 overflow-x-auto leading-relaxed">
                {eq.formula}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-sm leading-relaxed">
                <div className="lg:col-span-5 space-y-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                      What It Calculates
                    </span>
                    <p className="text-slate-200 mt-0.5">{eq.whatItCalculates}</p>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                      Assumptions
                    </span>
                    <p className="text-slate-300 text-xs mt-0.5">{eq.assumptions}</p>
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                    Symbol Definitions &amp; Units
                  </span>
                  <div className="overflow-x-auto bg-[#080D18] border border-slate-800 rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 px-3 font-semibold">Symbol</th>
                          <th className="py-2 px-3 font-semibold">Physical Meaning</th>
                          <th className="py-2 px-3 font-semibold">Units</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {eq.symbols.map((sym) => (
                          <tr key={sym.symbol}>
                            <td className="py-2 px-3 font-mono text-cyan-300 whitespace-nowrap">
                              {sym.symbol}
                            </td>
                            <td className="py-2 px-3 text-slate-200">{sym.meaning}</td>
                            <td className="py-2 px-3 font-mono text-slate-400 whitespace-nowrap">
                              {sym.unit}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                <div className="text-slate-300">
                  <strong className="text-slate-100 font-semibold">Relation to Experiment: </strong>
                  {eq.experimentRelation}
                </div>
                {live && (
                  <div className="bg-[#070B14] border border-cyan-500/30 rounded px-3 py-2 font-mono tabular-nums text-cyan-200">
                    <strong className="font-sans text-cyan-300 font-semibold">Live Output Readout: </strong>
                    {live}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
