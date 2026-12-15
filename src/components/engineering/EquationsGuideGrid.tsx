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
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DCE3EB] pb-4">
        <div className="space-y-2 max-w-4xl">
          <div className="flex items-center gap-2 text-[16px] font-semibold text-[#175CD3]">
            <Calculator className="w-4 h-4" aria-hidden="true" />
            <span>Mathematical Models · Formatted LaTeX &amp; Live Values</span>
          </div>
          <h2 className="text-[23px] sm:text-[26px] font-semibold text-[#172B4D]">
            Key Equations &amp; How Variables Affect Results
          </h2>
          <p className="text-[18px] text-[#52647A] leading-[1.6]">{theoreticalBackground}</p>
        </div>
      </div>

      {/* Equation Selector Tabs */}
      <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="Select equation">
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
              className={`px-4 py-2.5 text-[16px] font-semibold rounded-md border transition-colors text-left ${
                isSelected
                  ? 'bg-[#175CD3] border-[#175CD3] text-white'
                  : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
              }`}
            >
              <span className={`font-mono mr-1.5 ${isSelected ? 'text-white/90' : 'text-[#175CD3]'}`}>
                0{idx + 1}.
              </span>
              <span>{eq.title.replace(/^\d+\.\s*/, '')}</span>
            </button>
          );
        })}
      </div>

      {/* Active Equation Card */}
      {selectedEq && (
        <article className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[20px] sm:text-[22px] font-semibold text-[#172B4D]">
              {selectedEq.title}
            </h3>
            <span className="text-[16px] font-mono text-[#52647A]">Units: {selectedEq.units}</span>
          </div>

          {/* Formatted KaTeX LaTeX Equation + Live Computed Telemetry */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-5 py-4 flex flex-col justify-center gap-2 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[15px] text-[#52647A] font-medium">
                <span>Formatted Equation</span>
                {activeSymbolObj && (
                  <span className="text-[#175CD3] font-semibold">
                    Highlighting: <MathFormula tex={activeSymbolObj.symbolLatex} />
                  </span>
                )}
              </div>
              <div className="py-1 text-[#172B4D] overflow-x-auto">
                <MathFormula
                  tex={displayedLatex}
                  display
                  ariaLabel={selectedEq.formula}
                />
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg px-4 py-4 flex flex-col justify-center gap-2 min-w-0">
              <div className="flex items-center gap-2 text-[16px] font-semibold text-[#175CD3]">
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Live Numbers From Current Run</span>
              </div>
              <div className="font-mono tabular-nums text-[16px] sm:text-[17px] text-[#172B4D] leading-relaxed">
                <FormattedMathText
                  text={liveById[selectedEq.id] ?? 'Run the simulation to see live numbers here.'}
                />
              </div>
            </div>
          </div>

          {/* Interactive Symbol & "What Happens When Variables Change?" Explorer */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[17px] font-semibold text-[#172B4D]">
                <SlidersHorizontal className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
                Click any symbol to highlight it and see what happens when it changes:
              </span>
              <span className="text-[15px] text-[#52647A]">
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
                    className={`px-3.5 py-2 rounded-md border text-[16px] transition-colors inline-flex items-center gap-2 ${
                      isSymActive
                        ? 'bg-[#EFF6FF] border-[#175CD3] text-[#175CD3] font-semibold'
                        : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                    }`}
                  >
                    <MathFormula tex={sym.symbolLatex} />
                    <span className="text-[#52647A] font-normal">({sym.unit})</span>
                  </button>
                );
              })}
            </div>

            {activeSymbolObj && (
              <div className="bg-[#FFFFFF] border border-[#175CD3]/30 rounded-lg px-5 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 text-[17px]">
                <div className="md:col-span-6 space-y-1.5">
                  <div className="text-[#175CD3] font-semibold flex items-center gap-2">
                    <MathFormula tex={activeSymbolObj.symbolLatex} />
                    <span>— What it means</span>
                  </div>
                  <p className="text-[#172B4D]">{activeSymbolObj.meaning}</p>
                  <div className="font-mono text-[15px] font-semibold text-[#B45309]">
                    Unit: {activeSymbolObj.unit}
                  </div>
                </div>
                <div className="md:col-span-6 md:border-l md:border-[#DCE3EB] md:pl-5 space-y-1.5">
                  <div className="text-[#15803D] font-semibold">
                    What changes when it moves?
                  </div>
                  <p className="text-[#172B4D] leading-[1.6]">{activeSymbolObj.whenChanged}</p>
                </div>
              </div>
            )}
          </div>

          {/* 4 Plain-English Equation Context Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#DCE3EB] text-[17px] leading-[1.6]">
            <div className="space-y-1.5">
              <div className="font-semibold text-[#172B4D]">Plain-English Meaning</div>
              <p className="text-[#52647A]">{selectedEq.whatItCalculates}</p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#175CD3]">When Variables Change</div>
              <p className="text-[#52647A]">{selectedEq.whatChangesWhenMoved}</p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#B45309]">When It Works Best</div>
              <p className="text-[#52647A]">{selectedEq.assumptions}</p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[#15803D]">How This App Uses It</div>
              <p className="text-[#172B4D]">{selectedEq.experimentRelation}</p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
