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
      toneClass: 'text-[#175CD3]',
    },
    {
      num: '02',
      label: 'What We Did',
      text: data.whatWeDid,
      toneClass: 'text-[#175CD3]',
    },
    {
      num: '03',
      label: 'What We Observed',
      text: data.whatWeObserved,
      toneClass: 'text-[#B45309]',
    },
    {
      num: '04',
      label: 'Why It Happened',
      text: data.whyItHappened,
      toneClass: 'text-[#15803D]',
    },
    {
      num: '05',
      label: 'What the Results Mean',
      text: data.whatResultsMean,
      toneClass: 'text-[#175CD3]',
    },
    {
      num: '06',
      label: 'Our Engineering Recommendation',
      text: data.recommendation,
      toneClass: 'text-[#15803D]',
    },
    {
      num: '07',
      label: 'Limitations of Our Investigation',
      text: data.limitations,
      toneClass: 'text-[#B45309]',
    },
    {
      num: '08',
      label: 'Final Conclusion',
      text: data.finalConclusion,
      toneClass: 'text-[#172B4D]',
    },
  ];

  return (
    <section
      aria-label="Final Investigation Answer"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs overflow-hidden"
      data-testid="final-investigation-answer"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#F5F7FA] transition-colors"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
            <CheckSquare className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
            <span>H. Final Investigation Answer (Evidence-Backed Defense Summary)</span>
          </div>
          <p className="text-[16px] text-[#52647A]">
            Concise 8-part live presentation answer tied directly to your executed simulation values.
          </p>
        </div>
        {open ? (
          <ChevronUp className="w-5 h-5 text-[#52647A] shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-5 h-5 text-[#52647A] shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-6 pb-6 pt-4 border-t border-[#DCE3EB] space-y-5">
          {data.supportingFormulaLatex && (
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-[#172B4D] overflow-x-auto">
                <MathFormula
                  tex={data.supportingFormulaLatex}
                  ariaLabel={data.supportingFormulaCaption}
                />
              </div>
              {data.supportingFormulaCaption && (
                <p className="text-[16px] text-[#52647A] sm:text-right max-w-md">
                  {data.supportingFormulaCaption}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[17px] leading-[1.6]">
            {items.map((item) => (
              <article
                key={item.num}
                className={`rounded-md p-4 border space-y-1.5 ${
                  item.num === '08'
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] md:col-span-2'
                    : 'bg-[#F5F7FA] border-[#DCE3EB]'
                }`}
              >
                <div className={`text-[16px] font-semibold ${item.toneClass}`}>
                  <span className="font-mono mr-2">{item.num}.</span>
                  <span>{item.label}</span>
                </div>
                <p className="text-[#172B4D] leading-[1.65]">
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
