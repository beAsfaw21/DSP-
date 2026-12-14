import React, { useState } from 'react';
import { ArrowRight, Calculator, Layers } from 'lucide-react';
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
  const [activeEqId, setActiveEqId] = useState<string>(equations[0]?.id ?? '');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  const selectedEq = equations.find((e) => e.id === activeEqId) ?? equations[0];
  const activeSymbolObj =
    selectedEq?.symbols.find((s) => s.symbol === selectedSymbol) ?? selectedEq?.symbols[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1.5 max-w-4xl">
          <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Interactive Mathematical Models &amp; Live Parameter Bindings</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100">
            Governing Equations &amp; Variable Relationships
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">{theoreticalBackground}</p>
        </div>
      </div>

      {/* Equation Selector Bar */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select governing equation">
        {equations.map((eq, idx) => {
          const isSelected = selectedEq?.id === eq.id;
          return (
            <button
              key={eq.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setActiveEqId(eq.id);
                setSelectedSymbol(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors text-left ${
                isSelected
                  ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                  : 'bg-[#080D18] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              <span className="font-mono text-cyan-400 mr-1.5">0{idx + 1}.</span>
              <span>{eq.title}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Selected Equation Stage */}
      {selectedEq && (
        <article className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base sm:text-lg font-semibold text-slate-100">
              {selectedEq.title}
            </h3>
            <span className="text-xs font-mono text-slate-400">Result Units: {selectedEq.units}</span>
          </div>

          {/* Highlighted Mathematical Formula + Live Coupled Value */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 lab-grid-surface border border-slate-800 rounded-md px-5 py-4 flex flex-col justify-center gap-2">
              <div className="text-xs text-slate-400 font-medium">Mathematical Formulation</div>
              <div className="font-mono text-sm sm:text-base text-slate-50 overflow-x-auto leading-relaxed">
                {selectedEq.formula}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#070B14] border border-cyan-500/35 rounded-md px-4 py-3.5 flex flex-col justify-center gap-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Live Executed Experiment Value</span>
              </div>
              <div className="font-mono tabular-nums text-xs sm:text-sm text-cyan-100 leading-relaxed">
                {liveById[selectedEq.id] ?? 'Run simulation to compute live equation values.'}
              </div>
            </div>
          </div>

          {/* Interactive Variable Inspector: Click any symbol to inspect physical role & causal chain */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                Interactive Symbol &amp; Causal Flow Inspector (click any symbol)
              </span>
              <span className="text-xs text-slate-400">
                {selectedEq.symbols.length} defined terms
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedEq.symbols.map((sym, idx) => {
                const isSymActive = activeSymbolObj?.symbol === sym.symbol;
                return (
                  <React.Fragment key={sym.symbol}>
                    <button
                      type="button"
                      onClick={() => setSelectedSymbol(sym.symbol)}
                      className={`px-3 py-1.5 rounded border font-mono text-xs transition-colors ${
                        isSymActive
                          ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#080D18] border-slate-700 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {sym.symbol}
                    </button>
                    {idx < selectedEq.symbols.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {activeSymbolObj && (
              <div className="bg-[#080D18] border border-slate-800 rounded-md px-4 py-3 flex flex-wrap items-baseline justify-between gap-3 text-xs sm:text-sm">
                <div>
                  <span className="font-mono font-semibold text-cyan-300 mr-2">
                    {activeSymbolObj.symbol}
                  </span>
                  <span className="text-slate-100">{activeSymbolObj.meaning}</span>
                </div>
                <span className="font-mono text-xs text-amber-300 shrink-0">
                  Unit: {activeSymbolObj.unit}
                </span>
              </div>
            )}
          </div>

          {/* Full Structured Context: Purpose, Assumptions, Experiment Link */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80 text-xs sm:text-sm leading-relaxed">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-300">What It Calculates</div>
              <p className="text-slate-200 text-xs leading-relaxed">{selectedEq.whatItCalculates}</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-amber-300">Model Assumptions</div>
              <p className="text-slate-300 text-xs leading-relaxed">{selectedEq.assumptions}</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-emerald-300">Connection to Experiment</div>
              <p className="text-slate-200 text-xs leading-relaxed">{selectedEq.experimentRelation}</p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
