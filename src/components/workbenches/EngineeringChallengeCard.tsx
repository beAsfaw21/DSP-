import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, PlayCircle, RotateCcw, Target, Wrench } from 'lucide-react';

export interface ChallengeAction {
  id: string;
  label: string;
  onApply: () => void;
  explanation: string;
}

export interface ChallengeMetricSnapshot {
  label: string;
  value: string;
}

interface EngineeringChallengeCardProps {
  title: string;
  problemStory: string;
  goalText: string;
  onLoadProblem: () => void;
  solutions: ChallengeAction[];
  liveMetrics: ChallengeMetricSnapshot[];
  accentColor?: 'cyan' | 'emerald' | 'teal' | 'sky';
  testId?: string;
}

const ACCENT_STYLES = {
  cyan: 'border-cyan-500/35 text-cyan-300',
  emerald: 'border-emerald-500/35 text-emerald-300',
  teal: 'border-teal-500/35 text-teal-300',
  sky: 'border-sky-500/35 text-sky-300',
};

export const EngineeringChallengeCard: React.FC<EngineeringChallengeCardProps> = ({
  title,
  problemStory,
  goalText,
  onLoadProblem,
  solutions,
  liveMetrics,
  accentColor = 'cyan',
  testId,
}) => {
  const [problemLoaded, setProblemLoaded] = useState(false);
  const [beforeMetrics, setBeforeMetrics] = useState<ChallengeMetricSnapshot[] | null>(null);
  const [appliedSolution, setAppliedSolution] = useState<ChallengeAction | null>(null);

  const handleTriggerProblem = () => {
    setAppliedSolution(null);
    setBeforeMetrics(null);
    setProblemLoaded(true);
    onLoadProblem();
  };

  const handleTrySolution = (sol: ChallengeAction) => {
    setBeforeMetrics(liveMetrics.map((m) => ({ ...m })));
    setAppliedSolution(sol);
    sol.onApply();
  };

  return (
    <div
      data-testid={testId}
      className="bg-[#070B14] border border-slate-800 rounded-md p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 flex-1 min-w-0">
          <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${ACCENT_STYLES[accentColor].split(' ')[1]}`}>
            <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>G. Engineering Problem &amp; Solution: {title}</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{problemStory}</p>
          <p className="text-[11px] text-slate-400">
            <strong className="text-slate-300">Goal: </strong>
            {goalText}
          </p>
        </div>

        <button
          type="button"
          onClick={handleTriggerProblem}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
        >
          {problemLoaded ? (
            <>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reload Problem
            </>
          ) : (
            <>
              <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Load Problem Scenario
            </>
          )}
        </button>
      </div>

      {/* Testable Solution Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-1">
          <Wrench className="w-3 h-3" aria-hidden="true" />
          Try a fix:
        </span>
        {solutions.map((sol) => {
          const isSelected = appliedSolution?.id === sol.id;
          return (
            <button
              key={sol.id}
              type="button"
              onClick={() => handleTrySolution(sol)}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                isSelected
                  ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                  : 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200'
              }`}
            >
              {sol.label}
            </button>
          );
        })}
      </div>

      {/* Live Before -> After Verification Box */}
      {appliedSolution && beforeMetrics && (
        <div className="bg-[#0B1220] border border-emerald-500/35 rounded p-3 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Result After Trying &ldquo;{appliedSolution.label}&rdquo;</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {liveMetrics.map((afterItem, idx) => {
              const beforeItem = beforeMetrics[idx];
              return (
                <div
                  key={afterItem.label}
                  className="bg-[#070B14] border border-slate-800 rounded px-2.5 py-1.5 min-w-0"
                >
                  <div className="text-[11px] text-slate-400 truncate">{afterItem.label}</div>
                  <div className="flex flex-wrap items-center gap-1 font-mono tabular-nums text-xs mt-0.5">
                    <span className="text-amber-300">{beforeItem?.value ?? '—'}</span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                    <span className="text-emerald-300 font-semibold">{afterItem.value}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-slate-200 leading-relaxed">{appliedSolution.explanation}</p>
        </div>
      )}
    </div>
  );
};
