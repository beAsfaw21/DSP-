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

export const EngineeringChallengeCard: React.FC<EngineeringChallengeCardProps> = ({
  title,
  problemStory,
  goalText,
  onLoadProblem,
  solutions,
  liveMetrics,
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
      className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 text-[18px] font-semibold text-[#175CD3]">
            <Target className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>G. Engineering Problem &amp; Solution: {title}</span>
          </div>
          <p className="text-[17px] text-[#172B4D] leading-[1.6]">{problemStory}</p>
          <p className="text-[16px] text-[#52647A] leading-[1.6]">
            <strong className="text-[#172B4D]">Goal: </strong>
            {goalText}
          </p>
        </div>

        <button
          type="button"
          onClick={handleTriggerProblem}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-[16px] font-semibold rounded-md border border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7] transition-colors whitespace-nowrap shrink-0"
        >
          {problemLoaded ? (
            <>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload Problem
            </>
          ) : (
            <>
              <PlayCircle className="w-4 h-4" aria-hidden="true" />
              Load Problem Scenario
            </>
          )}
        </button>
      </div>

      {/* Testable Solution Buttons */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <span className="inline-flex items-center gap-1.5 text-[16px] font-medium text-[#52647A] mr-1">
          <Wrench className="w-4 h-4" aria-hidden="true" />
          Try a fix:
        </span>
        {solutions.map((sol) => {
          const isSelected = appliedSolution?.id === sol.id;
          return (
            <button
              key={sol.id}
              type="button"
              onClick={() => handleTrySolution(sol)}
              className={`px-4 py-2 rounded-md text-[16px] font-medium border transition-colors ${
                isSelected
                  ? 'bg-[#F0FDF4] border-[#15803D] text-[#15803D]'
                  : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:text-[#175CD3]'
              }`}
            >
              {sol.label}
            </button>
          );
        })}
      </div>

      {/* Live Before -> After Verification Box */}
      {appliedSolution && beforeMetrics && (
        <div className="bg-[#FFFFFF] border border-[#BBF7D0] rounded-md p-4 space-y-3 text-[16px]">
          <div className="flex items-center gap-2 font-semibold text-[#15803D]">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Result After Trying &ldquo;{appliedSolution.label}&rdquo;</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {liveMetrics.map((afterItem, idx) => {
              const beforeItem = beforeMetrics[idx];
              return (
                <div
                  key={afterItem.label}
                  className="bg-[#F5F7FA] border border-[#DCE3EB] rounded px-3.5 py-2.5 min-w-0"
                >
                  <div className="text-[14px] text-[#52647A] truncate">{afterItem.label}</div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[16px] mt-1">
                    <span className="text-[#B45309] font-medium">{beforeItem?.value ?? '—'}</span>
                    <ArrowRight className="w-4 h-4 text-[#52647A] shrink-0" aria-hidden="true" />
                    <span className="text-[#15803D] font-bold">{afterItem.value}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[#172B4D] text-[17px] leading-[1.6]">{appliedSolution.explanation}</p>
        </div>
      )}
    </div>
  );
};
