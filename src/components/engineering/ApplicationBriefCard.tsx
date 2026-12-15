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
    <div className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4">
      {showAB && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* A. The Real-World Problem */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>A. The Real-World Problem</span>
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">{brief.context}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs leading-relaxed">
              <div className="bg-[#070B14] border border-slate-800/90 rounded p-2.5">
                <span className="font-semibold text-slate-200 block mb-0.5">
                  Why This Matters
                </span>
                <span className="text-slate-300">{brief.whyImportant}</span>
              </div>
              <div className="bg-[#070B14] border border-slate-800/90 rounded p-2.5">
                <span className="font-semibold text-slate-200 block mb-0.5">
                  Where It Is Used
                </span>
                <span className="text-slate-300">{brief.whereUsed}</span>
              </div>
            </div>

            <p className="text-xs text-amber-200/95 leading-relaxed flex items-start gap-1.5 pt-0.5">
              <AlertCircle
                className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong className="text-amber-300">Risk if undetected or misunderstood: </strong>
                {brief.whatFailsWithoutIt}
              </span>
            </p>
          </div>

          {/* B. Our Investigation Question */}
          <div className="lg:col-span-5 bg-[#070B14] border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>B. Our Investigation Question</span>
              </div>
              <p className="text-sm sm:text-base font-semibold text-slate-50 leading-snug">
                {brief.practicalQuestion}
              </p>
              <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-300 leading-relaxed">
                <strong className="text-slate-200">What we want to discover: </strong>
                {brief.whatWeWantToDiscover}
              </div>
            </div>

            {sectionFilter === 'all' && (
              <button
                type="button"
                onClick={() => setCdExpanded((v) => !v)}
                aria-expanded={cdExpanded}
                data-testid="toggle-cd-rationale"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-cyan-200 border border-slate-700 rounded-md hover:border-cyan-500/60 bg-[#0B1220] transition-colors w-full sm:w-auto"
              >
                {cdExpanded
                  ? 'Hide C & D (Why Application & Method)'
                  : 'Show C & D: Why This Application & Method'}
                {cdExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* C. Why We Selected This Application & D. Why We Selected This Method */}
      {showCD && (
        <div
          className={`${showAB ? 'pt-4 border-t border-slate-800' : ''} grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs leading-relaxed`}
          data-testid="brief-cd-rationale"
        >
          {/* C. Why We Selected This Application */}
          <div className="lg:col-span-5 bg-[#070B14] border border-slate-800 rounded-md p-4 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-sky-300">
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>C. Why We Selected This Application</span>
            </div>
            <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">
              {brief.whySelectedApplication}
            </p>
            <div className="pt-2 border-t border-slate-800/80 space-y-1">
              <div className="font-semibold text-slate-300">Engineering Objective</div>
              <p className="text-slate-400">{brief.engineeringObjective}</p>
            </div>
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="font-semibold text-cyan-300">Supporting Formula</div>
              <div className="bg-[#0B1220] border border-slate-800 rounded px-3 py-2 text-slate-100 overflow-x-auto">
                <MathFormula tex={brief.keyFormulaLatex} ariaLabel={brief.keyFormulaCaption} />
              </div>
              <p className="text-slate-400">{brief.keyFormulaCaption}</p>
            </div>
          </div>

          {/* D. Why We Selected This Method */}
          <div className="lg:col-span-7 bg-[#070B14] border border-slate-800 rounded-md p-4 space-y-3">
            <div className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-emerald-300">
              <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>D. Why We Selected This Method</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1">
                <div className="font-semibold text-slate-100">Selected Technique</div>
                <p className="text-slate-300">{brief.selectedTechnique}</p>
              </div>
              <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1">
                <div className="font-semibold text-cyan-300">Why Suitable &amp; What It Reveals</div>
                <p className="text-slate-300">{brief.techniqueRationale}</p>
              </div>
              <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1">
                <div className="font-semibold text-amber-300">Why Not Alternatives First?</div>
                <p className="text-slate-300">{brief.whyNotAlternatives}</p>
              </div>
              <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1">
                <div className="font-semibold text-emerald-300">When Another Method Is Better</div>
                <p className="text-slate-300">{brief.whenAlternativesBetter}</p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-slate-400">
              <span>
                <strong className="text-slate-200">Scope Limit: </strong>
                {brief.limitations}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
