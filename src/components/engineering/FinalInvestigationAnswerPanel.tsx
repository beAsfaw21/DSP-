import React, { useState } from 'react';
import { CheckSquare, ChevronDown, ChevronUp } from 'lucide-react';
import { FinalInvestigationAnswerData } from '../../data/investigatorIntelligence';
import { FormattedMathText } from './FormattedMathText';
import { MathFormula } from './MathFormula';

interface FinalInvestigationAnswerPanelProps {
  data: FinalInvestigationAnswerData;
}

export const FinalInvestigationAnswerPanel: React.FC<FinalInvestigationAnswerPanelProps> = ({
  data,
}) => {
  const [open, setOpen] = useState(true);

  const items: { num: string; label: string; text: string; toneClass: string }[] = [
    {
      num: '01',
      label: 'Our Investigation Question',
      text: data.question,
      toneClass: 'text-cyan-300',
    },
    {
      num: '02',
      label: 'What We Did',
      text: data.whatWeDid,
      toneClass: 'text-sky-300',
    },
    {
      num: '03',
      label: 'What We Observed',
      text: data.whatWeObserved,
      toneClass: 'text-amber-300',
    },
    {
      num: '04',
      label: 'Why It Happened',
      text: data.whyItHappened,
      toneClass: 'text-emerald-300',
    },
    {
      num: '05',
      label: 'What the Results Mean',
      text: data.whatResultsMean,
      toneClass: 'text-cyan-300',
    },
    {
      num: '06',
      label: 'Our Engineering Recommendation',
      text: data.recommendation,
      toneClass: 'text-emerald-300',
    },
    {
      num: '07',
      label: 'Limitations of Our Investigation',
      text: data.limitations,
      toneClass: 'text-amber-300',
    },
    {
      num: '08',
      label: 'Final Conclusion',
      text: data.finalConclusion,
      toneClass: 'text-slate-100',
    },
  ];

  return (
    <section
      aria-label="Final Investigation Answer"
      className="bg-[#0F1624] border border-cyan-500/35 rounded-lg overflow-hidden"
      data-testid="final-investigation-answer"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-900/40 transition-colors"
      >
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <CheckSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>H. Final Investigation Answer (Evidence-Backed Defense Summary)</span>
          </div>
          <p className="text-xs text-slate-400">
            Concise 8-part live presentation answer tied directly to your executed simulation values.
          </p>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-4">
          {data.supportingFormulaLatex && (
            <div className="bg-[#080D18] border border-slate-800 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-slate-100 overflow-x-auto">
                <MathFormula
                  tex={data.supportingFormulaLatex}
                  ariaLabel={data.supportingFormulaCaption}
                />
              </div>
              {data.supportingFormulaCaption && (
                <p className="text-xs text-slate-400 sm:text-right max-w-md">
                  {data.supportingFormulaCaption}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs sm:text-sm leading-relaxed">
            {items.map((item) => (
              <article
                key={item.num}
                className={`rounded-md p-3.5 border space-y-1 ${
                  item.num === '08'
                    ? 'bg-[#080D18] border-emerald-500/40 md:col-span-2'
                    : 'bg-[#080D18] border-slate-800'
                }`}
              >
                <div className={`text-xs font-semibold ${item.toneClass}`}>
                  <span className="font-mono mr-1.5">{item.num}.</span>
                  <span>{item.label}</span>
                </div>
                <p className="text-slate-200 leading-relaxed">
                  <FormattedMathText text={item.text} />
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
