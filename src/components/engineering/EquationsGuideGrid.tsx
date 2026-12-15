import React, { useState } from 'react';
import { Calculator, Layers, SlidersHorizontal } from 'lucide-react';
import { RichEquationSpec } from '../../data/investigatorIntelligence';
import { FormattedMathText } from './FormattedMathText';
import { MathFormula } from './MathFormula';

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
  const [selectedSymbolId, setSelectedSymbolId] = useState<string | null>(null);

  const selectedEq = equations.find((e) => e.id === activeEqId) ?? equations[0];
  const activeSymbolObj =
    selectedEq?.symbols.find((s) => s.id === selectedSymbolId) ?? selectedEq?.symbols[0];

  const displayedLatex =
    (activeSymbolObj &&
      selectedEq?.highlightTemplates?.[activeSymbolObj.id]) ||
    selectedEq?.latex ||
    '';

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1.5 max-w-4xl">
          <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mathematical Models · Formatted LaTeX &amp; Live Values</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100">
            Key Equations &amp; How Variables Affect Results
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">{theoreticalBackground}</p>
        </div>
      </div>

      {/* Equation Selector Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select equation">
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
                setSelectedSymbolId(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors text-left ${
                isSelected
                  ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                  : 'bg-[#080D18] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              <span className="font-mono text-cyan-400 mr-1.5">0{idx + 1}.</span>
              <span>{eq.title.replace(/^\d+\.\s*/, '')}</span>
            </button>
          );
        })}
      </div>

      {/* Active Equation Card */}
      {selectedEq && (
        <article className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base sm:text-lg font-semibold text-slate-100">
              {selectedEq.title}
            </h3>
            <span className="text-xs font-mono text-slate-400">Units: {selectedEq.units}</span>
          </div>

          {/* Formatted KaTeX LaTeX Equation + Live Computed Telemetry */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 lab-grid-surface border border-slate-800 rounded-md px-5 py-4 flex flex-col justify-center gap-2 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400 font-medium">
                <span>Formatted Equation</span>
                {activeSymbolObj && (
                  <span className="text-cyan-300">
                    Highlighting: <MathFormula tex={activeSymbolObj.symbolLatex} />
                  </span>
                )}
              </div>
              <div className="py-1 text-slate-50">
                <MathFormula
                  tex={displayedLatex}
                  display
                  ariaLabel={selectedEq.formula}
                />
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#070B14] border border-cyan-500/35 rounded-md px-4 py-3.5 flex flex-col justify-center gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Live Numbers From Current Run</span>
              </div>
              <div className="font-mono tabular-nums text-xs sm:text-sm text-cyan-100 leading-relaxed">
                <FormattedMathText
                  text={liveById[selectedEq.id] ?? 'Run the simulation to see live numbers here.'}
                />
              </div>
            </div>
          </div>

          {/* Interactive Symbol & "What Happens When Variables Change?" Explorer */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Click any symbol to highlight it and see what happens when it changes:
              </span>
              <span className="text-xs text-slate-400">
                {selectedEq.symbols.length} key symbols
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedEq.symbols.map((sym) => {
                const isSymActive = activeSymbolObj?.id === sym.id;
                return (
                  <button
                    key={sym.id}
                    type="button"
                    onClick={() => setSelectedSymbolId(sym.id)}
                    className={`px-3 py-1.5 rounded border text-xs transition-colors inline-flex items-center gap-2 ${
                      isSymActive
                        ? 'bg-cyan-400/20 border-cyan-400 text-cyan-100'
                        : 'bg-[#080D18] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <MathFormula tex={sym.symbolLatex} />
                    <span className="text-slate-400 font-normal">({sym.unit})</span>
                  </button>
                );
              })}
            </div>

            {activeSymbolObj && (
              <div className="bg-[#080D18] border border-cyan-500/30 rounded-md px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs sm:text-sm">
                <div className="md:col-span-6 space-y-1">
                  <div className="text-cyan-300 font-semibold flex items-center gap-2">
                    <MathFormula tex={activeSymbolObj.symbolLatex} />
                    <span>— What it means</span>
                  </div>
                  <p className="text-slate-100">{activeSymbolObj.meaning}</p>
                  <div className="font-mono text-xs text-amber-300">
                    Unit: {activeSymbolObj.unit}
                  </div>
                </div>
                <div className="md:col-span-6 md:border-l md:border-slate-800 md:pl-4 space-y-1">
                  <div className="text-emerald-300 font-semibold">
                    What changes when it moves?
                  </div>
                  <p className="text-slate-200 leading-relaxed">{activeSymbolObj.whenChanged}</p>
                </div>
              </div>
            )}
          </div>

          {/* 4 Plain-English Equation Context Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-800/80 text-xs leading-relaxed">
            <div className="space-y-1">
              <div className="font-semibold text-slate-200">Plain-English Meaning</div>
              <p className="text-slate-300">{selectedEq.whatItCalculates}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-cyan-300">When Variables Change</div>
              <p className="text-slate-300">{selectedEq.whatChangesWhenMoved}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-amber-300">When It Works Best</div>
              <p className="text-slate-300">{selectedEq.assumptions}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-emerald-300">How This App Uses It</div>
              <p className="text-slate-200">{selectedEq.experimentRelation}</p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
