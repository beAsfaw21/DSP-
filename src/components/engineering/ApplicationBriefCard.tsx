import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  HelpCircle,
  Scale,
} from 'lucide-react';
import { ApplicationBriefSpec } from '../../data/investigatorIntelligence';
import { MathFormula } from './MathFormula';

interface ApplicationBriefCardProps {
  brief: ApplicationBriefSpec;
  sectionFilter?: 'all' | 'ab' | 'cd';
}

export const ApplicationBriefCard: React.FC<ApplicationBriefCardProps> = ({
  brief,
  sectionFilter = 'all',
}) => {
  const [cdExpanded, setCdExpanded] = useState(sectionFilter === 'cd');
  const showAB = sectionFilter === 'all' || sectionFilter === 'ab';
  const showCD = sectionFilter === 'cd' || (sectionFilter === 'all' && cdExpanded);

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-5 sm:p-6 space-y-5">
      {showAB && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* A. The Real-World Problem */}
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-[15px] font-semibold uppercase tracking-wider text-[#175CD3]">
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>A. The Real-World Problem</span>
            </div>
            <p className="text-[17px] text-[#172B4D] leading-[1.6]">{brief.context}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px] leading-[1.6]">
              <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3.5">
                <span className="font-semibold text-[#172B4D] block mb-1">
                  Why This Matters
                </span>
                <span className="text-[#52647A]">{brief.whyImportant}</span>
              </div>
              <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3.5">
                <span className="font-semibold text-[#172B4D] block mb-1">
                  Where It Is Used
                </span>
                <span className="text-[#52647A]">{brief.whereUsed}</span>
              </div>
            </div>

            <p className="text-[16px] text-[#B45309] leading-[1.6] flex items-start gap-2 pt-1">
              <AlertCircle
                className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong className="text-[#B45309]">Risk if undetected or misunderstood: </strong>
                {brief.whatFailsWithoutIt}
              </span>
            </p>
          </div>

          {/* B. Our Investigation Question */}
          <div className="lg:col-span-5 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 text-[15px] font-semibold uppercase tracking-wider text-[#15803D]">
                <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>B. Our Investigation Question</span>
              </div>
              <p className="text-[19px] font-semibold text-[#172B4D] leading-snug">
                {brief.practicalQuestion}
              </p>
              <div className="pt-2.5 border-t border-[#DCE3EB] text-[16px] text-[#52647A] leading-[1.6]">
                <strong className="text-[#172B4D]">What we want to discover: </strong>
                {brief.whatWeWantToDiscover}
              </div>
            </div>

            {sectionFilter === 'all' && (
              <button
                type="button"
                onClick={() => setCdExpanded((v) => !v)}
                aria-expanded={cdExpanded}
                data-testid="toggle-cd-rationale"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[16px] font-medium text-[#175CD3] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] bg-[#FFFFFF] transition-colors w-full sm:w-auto"
              >
                {cdExpanded
                  ? 'Hide C & D (Why Application & Method)'
                  : 'Show C & D: Why This Application & Method'}
                {cdExpanded ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* C. Why We Selected This Application & D. Why We Selected This Method */}
      {showCD && (
        <div
          className={`${showAB ? 'pt-5 border-t border-[#DCE3EB]' : ''} grid grid-cols-1 lg:grid-cols-12 gap-5 text-[16px] leading-[1.6]`}
          data-testid="brief-cd-rationale"
        >
          {/* C. Why We Selected This Application */}
          <div className="lg:col-span-5 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 space-y-3">
            <div className="inline-flex items-center gap-2 font-semibold uppercase tracking-wider text-[#175CD3]">
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>C. Why We Selected This Application</span>
            </div>
            <p className="text-[#172B4D] text-[17px] leading-[1.6]">
              {brief.whySelectedApplication}
            </p>
            <div className="pt-2.5 border-t border-[#DCE3EB] space-y-1">
              <div className="font-semibold text-[#172B4D]">Engineering Objective</div>
              <p className="text-[#52647A]">{brief.engineeringObjective}</p>
            </div>
            <div className="pt-2.5 border-t border-[#DCE3EB] space-y-2">
              <div className="font-semibold text-[#175CD3]">Supporting Formula</div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded px-4 py-3 text-[#172B4D] overflow-x-auto">
                <MathFormula tex={brief.keyFormulaLatex} ariaLabel={brief.keyFormulaCaption} />
              </div>
              <p className="text-[#52647A]">{brief.keyFormulaCaption}</p>
            </div>
          </div>

          {/* D. Why We Selected This Method */}
          <div className="lg:col-span-7 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 space-y-3.5">
            <div className="inline-flex items-center gap-2 font-semibold uppercase tracking-wider text-[#15803D]">
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>D. Why We Selected This Method</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                <div className="font-semibold text-[#172B4D]">Selected Technique</div>
                <p className="text-[#52647A]">{brief.selectedTechnique}</p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                <div className="font-semibold text-[#175CD3]">Why Suitable &amp; What It Reveals</div>
                <p className="text-[#52647A]">{brief.techniqueRationale}</p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                <div className="font-semibold text-[#B45309]">Why Not Alternatives First?</div>
                <p className="text-[#52647A]">{brief.whyNotAlternatives}</p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                <div className="font-semibold text-[#15803D]">When Another Method Is Better</div>
                <p className="text-[#52647A]">{brief.whenAlternativesBetter}</p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#DCE3EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[#52647A]">
              <span>
                <strong className="text-[#172B4D]">Scope Limit: </strong>
                {brief.limitations}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
