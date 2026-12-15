import React from 'react';
import { CheckCircle2, Lightbulb, XCircle } from 'lucide-react';
import { ResultsEvidenceData } from '../../data/investigatorIntelligence';
import { FormattedMathText } from './FormattedMathText';

export interface ResultsComparisonSummary {
  whatChanged: string;
  whyItChanged: string;
  mathProperty: string;
  engineeringConclusion: string;
  whatToInvestigateNext?: string;
  whatEngineerShouldDo?: string;
}

interface ResultsEvidencePanelProps {
  directAnswerText: string;
  interpretationText: string;
  comparisonAnalysis: ResultsComparisonSummary;
  resultsEvidence?: ResultsEvidenceData;
  accentTextClass: string;
  fallbackInvestigateNext?: string;
  fallbackEngineerAction?: string;
}

export const ResultsEvidencePanel: React.FC<ResultsEvidencePanelProps> = ({
  directAnswerText,
  interpretationText,
  comparisonAnalysis,
  resultsEvidence,
  accentTextClass,
  fallbackInvestigateNext,
  fallbackEngineerAction,
}) => {
  return (
    <section
      aria-label="Results and Evidence"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
      data-testid="structured-interpretation-deck"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3EB] pb-3.5">
        <div className="flex items-center gap-2">
          <Lightbulb className={`w-5 h-5 ${accentTextClass} shrink-0`} aria-hidden="true" />
          <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
            Live Evidence Breakdown (From Active Simulation)
          </h2>
        </div>
        <span className="text-[16px] text-[#52647A]">
          Every statement updates live from the calculated Condition A and B outputs
        </span>
      </div>

      {/* Headline Live Answer */}
      <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-5 space-y-1.5">
        <div className="text-[16px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Live Evidence Summary
        </div>
        <p className="text-[18px] text-[#172B4D] font-medium leading-[1.6]">
          <FormattedMathText text={directAnswerText} />
        </p>
      </div>

      {/* Per-Output Live Evidence Cards */}
      {resultsEvidence && resultsEvidence.items.length > 0 && (
        <div className="space-y-3">
          <div className="text-[16px] font-semibold uppercase tracking-wider text-[#52647A]">
            Key Output Breakdown (Actual Measured Values)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {resultsEvidence.items.map((item) => (
              <article
                key={item.metric}
                className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-3 text-[17px] leading-[1.6]"
              >
                <div className="space-y-1 border-b border-[#DCE3EB] pb-2.5">
                  <div className="font-semibold text-[#175CD3] text-[19px]">{item.metric}</div>
                  <div className="font-mono tabular-nums font-semibold text-[#172B4D] text-[16px]">
                    {item.measuredValue}
                  </div>
                </div>
                <div className="space-y-2 text-[#52647A]">
                  <div>
                    <strong className="text-[#172B4D]">What it measures: </strong>
                    <FormattedMathText text={item.whatItMeasures} />
                  </div>
                  <div>
                    <strong className="text-[#175CD3]">What changed &amp; why: </strong>
                    <FormattedMathText text={item.whatChangedAndWhy} />
                  </div>
                  <div>
                    <strong className="text-[#15803D]">Engineering meaning: </strong>
                    <FormattedMathText text={item.engineeringMeaning} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* What Happened / Why / Engineering Meaning / Next / Engineer Action */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-[17px] leading-[1.6]">
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
          <div className="text-[18px] font-semibold text-[#175CD3]">01. What Changed?</div>
          <p className="text-[#172B4D]">
            <FormattedMathText text={comparisonAnalysis.whatChanged} />
          </p>
          <p className="text-[16px] text-[#52647A] pt-2 border-t border-[#DCE3EB]">
            <FormattedMathText text={interpretationText} />
          </p>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
          <div className="text-[18px] font-semibold text-[#175CD3]">02. Why Did It Change?</div>
          <p className="text-[#172B4D]">
            <FormattedMathText text={comparisonAnalysis.whyItChanged} />
          </p>
          <p className="text-[16px] text-[#52647A] pt-2 border-t border-[#DCE3EB]">
            <FormattedMathText text={comparisonAnalysis.mathProperty} />
          </p>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
          <div className="text-[18px] font-semibold text-[#15803D]">03. What It Tells Us</div>
          <p className="text-[#172B4D]">
            <FormattedMathText text={comparisonAnalysis.engineeringConclusion} />
          </p>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
          <div className="text-[18px] font-semibold text-[#B45309]">04. Next Condition to Test</div>
          <p className="text-[#172B4D]">
            <FormattedMathText
              text={
                comparisonAnalysis.whatToInvestigateNext ??
                fallbackInvestigateNext ??
                'Adjust one parameter above and watch how Condition A and Condition B diverge.'
              }
            />
          </p>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
          <div className="text-[18px] font-semibold text-[#15803D]">05. Recommended Action</div>
          <p className="text-[#172B4D]">
            <FormattedMathText
              text={
                comparisonAnalysis.whatEngineerShouldDo ??
                fallbackEngineerAction ??
                'Test a corrective option below to compare before vs. after numbers.'
              }
            />
          </p>
        </div>
      </div>

      {/* Explicit What Can vs. Cannot Be Concluded */}
      {resultsEvidence && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[17px] leading-[1.6]">
          <div className="bg-[#F0FDF4] border border-[#15803D]/30 rounded-lg p-5 space-y-2.5">
            <div className="inline-flex items-center gap-2 font-semibold text-[18px] text-[#15803D]">
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>What We CAN Conclude From These Results</span>
            </div>
            <ul className="space-y-1.5 text-[#172B4D] list-disc pl-5">
              {resultsEvidence.canConclude.map((pt, idx) => (
                <li key={idx}>
                  <FormattedMathText text={pt} />
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#FFFBEB] border border-[#B45309]/30 rounded-lg p-5 space-y-2.5">
            <div className="inline-flex items-center gap-2 font-semibold text-[18px] text-[#B45309]">
              <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>What We CANNOT Conclude (Over-Claim Guardrail)</span>
            </div>
            <ul className="space-y-1.5 text-[#172B4D] list-disc pl-5">
              {resultsEvidence.cannotConclude.map((pt, idx) => (
                <li key={idx}>
                  <FormattedMathText text={pt} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
};
