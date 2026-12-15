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
  limitations: string[];
  accentTextClass: string;
  fallbackInvestigateNext?: string;
  fallbackEngineerAction?: string;
}

export const ResultsEvidencePanel: React.FC<ResultsEvidencePanelProps> = ({
  directAnswerText,
  interpretationText,
  comparisonAnalysis,
  resultsEvidence,
  limitations,
  accentTextClass,
  fallbackInvestigateNext,
  fallbackEngineerAction,
}) => {
  return (
    <section
      aria-label="Results and Evidence"
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-5"
      data-testid="structured-interpretation-deck"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Lightbulb className={`w-4 h-4 ${accentTextClass} shrink-0`} aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            F. Results and Evidence (From Active Simulation)
          </h2>
        </div>
        <span className="text-xs text-slate-400">
          Every statement updates live from the calculated Condition A and B outputs
        </span>
      </div>

      {/* Headline Live Answer */}
      <div className="bg-[#080D18] border border-cyan-500/30 rounded-md p-4 space-y-1">
        <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
          Live Evidence Summary
        </div>
        <p className="text-sm text-slate-50 font-medium leading-relaxed">
          <FormattedMathText text={directAnswerText} />
        </p>
      </div>

      {/* Per-Output Live Evidence Cards */}
      {resultsEvidence && resultsEvidence.items.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Key Output Breakdown (Actual Measured Values)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {resultsEvidence.items.map((item) => (
              <article
                key={item.metric}
                className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-2.5 text-xs leading-relaxed"
              >
                <div className="space-y-1 border-b border-slate-800/80 pb-2">
                  <div className="font-semibold text-cyan-300 text-sm">{item.metric}</div>
                  <div className="font-mono tabular-nums text-slate-100 text-xs">
                    {item.measuredValue}
                  </div>
                </div>
                <div className="space-y-1.5 text-slate-300">
                  <div>
                    <strong className="text-slate-100">What it measures: </strong>
                    <FormattedMathText text={item.whatItMeasures} />
                  </div>
                  <div>
                    <strong className="text-sky-300">What changed &amp; why: </strong>
                    <FormattedMathText text={item.whatChangedAndWhy} />
                  </div>
                  <div>
                    <strong className="text-emerald-300">Engineering meaning: </strong>
                    <FormattedMathText text={item.engineeringMeaning} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* What Happened / Why / Engineering Meaning / Next / Engineer Action */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-sm leading-relaxed">
        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-cyan-300">01. What Changed?</div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <FormattedMathText text={comparisonAnalysis.whatChanged} />
          </p>
          <p className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
            <FormattedMathText text={interpretationText} />
          </p>
        </div>

        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-sky-300">02. Why Did It Change?</div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <FormattedMathText text={comparisonAnalysis.whyItChanged} />
          </p>
          <p className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
            <FormattedMathText text={comparisonAnalysis.mathProperty} />
          </p>
        </div>

        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-emerald-300">03. What It Tells Us</div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <FormattedMathText text={comparisonAnalysis.engineeringConclusion} />
          </p>
        </div>

        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-amber-300">04. Next Condition to Test</div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <FormattedMathText
              text={
                comparisonAnalysis.whatToInvestigateNext ??
                fallbackInvestigateNext ??
                'Adjust one parameter above and watch how Condition A and Condition B diverge.'
              }
            />
          </p>
        </div>

        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-teal-300">05. Recommended Action</div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            <FormattedMathText
              text={
                comparisonAnalysis.whatEngineerShouldDo ??
                fallbackEngineerAction ??
                'Test a corrective option in Section G below to compare before vs. after numbers.'
              }
            />
          </p>
        </div>

        <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
          <div className="text-xs font-semibold text-slate-300">Scope Boundaries</div>
          <ul className="space-y-1 text-xs text-slate-400 list-disc pl-4 leading-relaxed">
            {limitations.map((lim, i) => (
              <li key={i}>{lim}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Explicit What Can vs. Cannot Be Concluded */}
      {resultsEvidence && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
          <div className="bg-[#080D18] border border-emerald-500/35 rounded-md p-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>What We CAN Conclude From These Results</span>
            </div>
            <ul className="space-y-1.5 text-slate-200 list-disc pl-4">
              {resultsEvidence.canConclude.map((pt, idx) => (
                <li key={idx}>
                  <FormattedMathText text={pt} />
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#080D18] border border-amber-500/35 rounded-md p-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>What We CANNOT Conclude (Over-Claim Guardrail)</span>
            </div>
            <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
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
