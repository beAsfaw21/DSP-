import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ApplicationBriefSpec } from '../../data/investigatorIntelligence';

interface ApplicationBriefCardProps {
  brief: ApplicationBriefSpec;
}

export const ApplicationBriefCard: React.FC<ApplicationBriefCardProps> = ({ brief }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-4xl">
          <div className="text-xs font-mono text-cyan-400">Engineering Application Workbench Brief</div>
          <p className="text-sm text-slate-200 leading-relaxed">
            <strong className="text-slate-50 font-semibold">Practical Question: </strong>
            {brief.practicalQuestion}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 border border-slate-700 rounded-md hover:border-cyan-500/50 bg-[#080D18] shrink-0"
        >
          {expanded ? 'Hide Engineering Brief' : 'Full Engineering Brief'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      </div>

      {expanded && (
        <div className="pt-3 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs leading-relaxed">
          <div>
            <div className="font-semibold text-slate-100 mb-1">1. Engineering Context</div>
            <p className="text-slate-300">{brief.context}</p>
          </div>
          <div>
            <div className="font-semibold text-slate-100 mb-1">2. Objective &amp; Selected Technique</div>
            <p className="text-slate-300">
              <span className="text-cyan-200 font-medium">{brief.selectedTechnique}</span> — {brief.engineeringObjective}
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-100 mb-1">3. Why Chosen</div>
            <p className="text-slate-300">{brief.techniqueRationale}</p>
          </div>
          <div>
            <div className="font-semibold text-amber-300 mb-1">4. Alternatives &amp; Trade-Offs</div>
            <p className="text-slate-300">{brief.alternativesAndTradeOffs}</p>
          </div>
          <div>
            <div className="font-semibold text-rose-300 mb-1">5. Model Limitations</div>
            <p className="text-slate-300">{brief.limitations}</p>
          </div>
          <div>
            <div className="font-semibold text-emerald-300 mb-1">6. Proposed Engineering Improvements</div>
            <p className="text-slate-300">{brief.proposedImprovements}</p>
          </div>
        </div>
      )}
    </div>
  );
};
