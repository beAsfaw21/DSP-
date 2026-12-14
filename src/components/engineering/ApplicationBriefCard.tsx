import React, { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Compass, HelpCircle } from 'lucide-react';
import { ApplicationBriefSpec } from '../../data/investigatorIntelligence';

interface ApplicationBriefCardProps {
  brief: ApplicationBriefSpec;
}

export const ApplicationBriefCard: React.FC<ApplicationBriefCardProps> = ({ brief }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-3 flex-1 min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Part A: Real-World Problem */}
            <div className="lg:col-span-7 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>A. Real-World Problem</span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{brief.context}</p>
              <p className="text-xs text-amber-200/90 leading-relaxed flex items-start gap-1.5 pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-amber-300">Without random signal analysis: </strong>
                  {brief.whatFailsWithoutIt}
                </span>
              </p>
            </div>

            {/* Part B: Investigation Question */}
            <div className="lg:col-span-5 bg-[#070B14] border border-slate-800 rounded-md p-3.5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>B. Investigation Question</span>
              </div>
              <p className="text-sm font-medium text-slate-50 leading-relaxed">
                {brief.practicalQuestion}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 border border-slate-700 rounded-md hover:border-cyan-500/50 bg-[#080D18] shrink-0"
        >
          {expanded ? 'Hide Engineer Notes' : 'Goal & Approach'}
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="pt-3 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs leading-relaxed">
          <div>
            <div className="font-semibold text-slate-100 mb-1">Engineer&apos;s Goal</div>
            <p className="text-slate-300">{brief.engineeringObjective}</p>
          </div>
          <div>
            <div className="font-semibold text-cyan-300 mb-1">Why This Method Helps</div>
            <p className="text-slate-300">{brief.techniqueRationale}</p>
          </div>
          <div>
            <div className="font-semibold text-amber-300 mb-1">Scope Limits</div>
            <p className="text-slate-300">{brief.limitations}</p>
          </div>
          <div>
            <div className="font-semibold text-emerald-300 mb-1">Next Engineering Step</div>
            <p className="text-slate-300">{brief.proposedImprovements}</p>
          </div>
        </div>
      )}
    </div>
  );
};
