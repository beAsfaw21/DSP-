import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Layers,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { InvestigatorId } from '../../data/investigators';
import { INVESTIGATION_QA } from '../../data/investigationQA';
import type { EngineeringAlert, ProposedAdjustment } from '../../dsp/engineeringIntelligence';
import type { ComparisonAnalysis, NumericalRow } from '../InvestigatorLayout';
import { FormattedMathText } from './FormattedMathText';
import { MathFormula } from './MathFormula';

interface MainAndExpectedQaPanelProps {
  investigatorId: InvestigatorId;
  activeAppBriefKey?: string;
  onSelectAppBriefKey?: (key: string) => void;
  conditionALabel: string;
  conditionBLabel: string;
  numericalRows: NumericalRow[];
  directAnswerText: string;
  comparisonAnalysis: ComparisonAnalysis;
  alerts?: EngineeringAlert[];
  onApplyAdjustment?: (adjustment: ProposedAdjustment) => void;
}

export const MainAndExpectedQaPanel: React.FC<MainAndExpectedQaPanelProps> = ({
  investigatorId,
  activeAppBriefKey,
  onSelectAppBriefKey,
  conditionALabel,
  conditionBLabel,
  numericalRows,
  directAnswerText,
  comparisonAnalysis,
  alerts = [],
  onApplyAdjustment,
}) => {
  const qa = INVESTIGATION_QA[investigatorId];
  const [filterScope, setFilterScope] = useState<'all' | 'active'>('all');

  const reliabilityAlerts = useMemo(
    () => alerts.filter((a) => a.severity === 'warning' || a.severity === 'invalid' || a.severity === 'caution'),
    [alerts],
  );

  const visibleExpected = useMemo(() => {
    if (filterScope === 'active' && activeAppBriefKey) {
      return qa.expectedQuestions.filter((q) => q.applicationKey === activeAppBriefKey);
    }
    return qa.expectedQuestions;
  }, [qa.expectedQuestions, filterScope, activeAppBriefKey]);

  const firstActionableAlert = useMemo(
    () => alerts.find((a) => a.proposedAdjustment),
    [alerts],
  );

  const liveMetricsSummary = useMemo(
    () =>
      numericalRows
        .slice(0, 4)
        .map((r) => `${r.metric}: ${r.conditionA} vs ${r.conditionB} ${r.unit}`.trim())
        .join(' · '),
    [numericalRows],
  );

  return (
    <div className="space-y-8" data-testid={`main-expected-qa-${investigatorId}`}>
      {/* 1. Main Investigation Question & 2. Direct Answer to Main Question */}
      <section
        id={`${investigatorId}-main-qa`}
        aria-label="Main Investigation Question and Direct Answer"
        className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-xl p-6 sm:p-7 space-y-5 shadow-xs scroll-mt-16"
      >
        <div className="space-y-2.5 border-b border-[#DCE3EB] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[16px] font-semibold uppercase tracking-wider text-[#175CD3]">
              <HelpCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Main Investigation Question &amp; Direct Answer</span>
            </span>
            <span className="text-[15px] font-mono text-[#52647A]">
              Original Question Preserved · Verified With Live Simulation
            </span>
          </div>
          <h2 className="text-[23px] sm:text-[26px] font-semibold text-[#172B4D] leading-snug">
            {qa.main.question}
          </h2>
        </div>

        {/* Direct Answer */}
        <div className="space-y-5">
          <div className="text-[16px] font-semibold uppercase tracking-wider text-[#15803D]">
            Direct Answer
          </div>

          <div className="bg-[#F0FDF4] border border-[#15803D]/30 rounded-xl p-5 space-y-3.5 text-[18px] leading-[1.65]">
            <p className="text-[#172B4D] font-medium">
              <FormattedMathText text={qa.main.directAnswer} />
            </p>
            <div className="pt-3 border-t border-[#15803D]/20 text-[17px] sm:text-[18px] text-[#172B4D]">
              <strong className="text-[#175CD3]">Scientific Reason (How &amp; Why): </strong>
              <FormattedMathText text={qa.main.scientificReason} />
            </div>
          </div>

          {/* Mathematical Equation + Defined Symbols */}
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-3.5">
            <div className="text-[18px] font-semibold text-[#175CD3]">
              Governing Mathematical Law &amp; Symbol Definitions
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[#172B4D] overflow-x-auto">
              <MathFormula tex={qa.main.formulaLatex} display />
            </div>
            <p className="text-[16px] text-[#52647A]">{qa.main.formulaCaption}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
              {qa.main.symbols.map((sym) => (
                <div
                  key={sym.symbolLatex}
                  className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3.5 py-2.5 text-[16px] flex items-start gap-2.5"
                >
                  <span className="font-semibold text-[#175CD3] shrink-0 pt-0.5">
                    <MathFormula tex={sym.symbolLatex} />
                  </span>
                  <span className="text-[#172B4D] leading-snug">{sym.meaning}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Theory vs Experimental Observation + Connected Applications + Engineering Significance + Limitations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[17px] leading-[1.6]">
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-[#175CD3] uppercase tracking-wider text-[15px]">
                Theory vs. Experimental Observation
              </div>
              <p className="text-[#172B4D]">
                <FormattedMathText text={qa.main.theoryVsObservation} />
              </p>
            </div>
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-[#15803D] uppercase tracking-wider text-[15px]">
                Assigned Real-World Applications
              </div>
              <ul className="space-y-1 text-[#172B4D] list-disc pl-5">
                {qa.main.connectedApplications.map((app) => (
                  <li key={app}>{app}</li>
                ))}
              </ul>
            </div>
            <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-[#175CD3] uppercase tracking-wider text-[15px]">
                Engineering Significance
              </div>
              <p className="text-[#172B4D]">
                <FormattedMathText text={qa.main.engineeringSignificance} />
              </p>
            </div>
            <div className="bg-[#FFFBEB] border border-[#B45309]/30 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-[#B45309] uppercase tracking-wider text-[15px]">
                Conditions &amp; Limitations
              </div>
              <p className="text-[#172B4D]">
                <FormattedMathText text={qa.main.limitations} />
              </p>
            </div>
          </div>

          {/* Interactive Live Verification Strip */}
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-[17px] font-semibold text-[#175CD3]">
                <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Interactive Live Answer Verification ({conditionALabel} vs. {conditionBLabel})</span>
              </div>
              {reliabilityAlerts.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#B45309]">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {reliabilityAlerts.length} condition warning{reliabilityAlerts.length > 1 ? 's' : ''} active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Observation agrees with theory under current conditions
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[17px] leading-[1.6]">
              <div className="space-y-2 text-[#172B4D]">
                <div>
                  <strong className="text-[#172B4D]">Live Simulation Evidence: </strong>
                  <FormattedMathText text={directAnswerText} />
                </div>
                <div className="text-[#52647A]">
                  <strong className="text-[#175CD3]">Why Live Results Changed: </strong>
                  <FormattedMathText text={comparisonAnalysis.whyItChanged} />
                </div>
              </div>
              <div className="space-y-2 text-[#52647A]">
                <div>
                  <strong className="text-[#15803D]">Theory Agreement &amp; Active Telemetry: </strong>
                  {liveMetricsSummary ? (
                    <span className="text-[#172B4D] font-mono text-[16px]">{liveMetricsSummary}</span>
                  ) : (
                    <span className="text-[#52647A] text-[16px]">
                      Open this investigator&apos;s interactive Application tab to inspect live measured metrics.
                    </span>
                  )}
                </div>
                <div>
                  <strong className="text-[#B45309]">Mathematical Law Confirmed: </strong>
                  <FormattedMathText text={comparisonAnalysis.mathProperty} />
                </div>
              </div>
            </div>

            {reliabilityAlerts.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#DCE3EB]">
                {reliabilityAlerts.map((al) => (
                  <div
                    key={al.id}
                    className="bg-[#FFFBEB] border border-[#B45309]/35 rounded-lg px-4 py-3 text-[17px] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 text-[#172B4D] min-w-0 flex-1">
                      <div className="font-semibold flex items-center gap-2 text-[#B45309]">
                        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Reliability Warning: {al.title}</span>
                      </div>
                      <p className="text-[#172B4D]">{al.whyProblematic} ({al.observedEvidence})</p>
                      {al.proposedAdjustment && (
                        <p className="text-[#15803D]">
                          <strong>How to Improve Experiment: </strong>
                          {al.proposedAdjustment.whyItHelps}
                        </p>
                      )}
                    </div>
                    {al.proposedAdjustment && onApplyAdjustment && (
                      <button
                        type="button"
                        onClick={() => onApplyAdjustment(al.proposedAdjustment!)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold rounded-md bg-[#B45309] text-white hover:bg-[#92400E] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Wrench className="w-4 h-4" aria-hidden="true" />
                        {al.proposedAdjustment.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {reliabilityAlerts.length === 0 && firstActionableAlert?.proposedAdjustment && onApplyAdjustment && (
              <div className="pt-3 border-t border-[#DCE3EB] flex flex-wrap items-center justify-between gap-3 text-[17px] text-[#52647A]">
                <span>
                  <strong className="text-[#175CD3]">Experiment Improvement Suggestion: </strong>
                  {firstActionableAlert.proposedAdjustment.whyItHelps}
                </span>
                <button
                  type="button"
                  onClick={() => onApplyAdjustment(firstActionableAlert.proposedAdjustment!)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[16px] font-semibold rounded-md border border-[#175CD3]/35 text-[#175CD3] bg-[#FFFFFF] hover:bg-[#EFF6FF] whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4" aria-hidden="true" />
                  {firstActionableAlert.proposedAdjustment.label}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Expected Questions & Individual Answers */}
      <section
        id={`${investigatorId}-expected-qa`}
        aria-label="Expected Questions and Individual Answers"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 sm:p-7 space-y-6 shadow-xs scroll-mt-16"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EB] pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
              <Layers className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
              <span>
                Expected Questions &amp; Individual Answers ({qa.expectedQuestions.length} Questions)
              </span>
            </div>
            <p className="text-[17px] text-[#52647A]">
              Every expected question is displayed with its answer, equation, symbols, supporting application evidence, engineering significance, and limitations.
            </p>
          </div>

          {activeAppBriefKey && (
            <div className="flex items-center gap-2 text-[16px]">
              <button
                type="button"
                onClick={() => setFilterScope('all')}
                className={`px-3.5 py-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                  filterScope === 'all'
                    ? 'bg-[#175CD3] border-[#175CD3] text-white'
                    : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                }`}
              >
                All Expected ({qa.expectedQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterScope('active')}
                className={`px-3.5 py-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                  filterScope === 'active'
                    ? 'bg-[#175CD3] border-[#175CD3] text-white'
                    : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                }`}
              >
                Active Tab Only ({qa.expectedQuestions.filter((q) => q.applicationKey === activeAppBriefKey).length})
              </button>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {visibleExpected.map((q, idx) => {
            const matchesActiveApp = q.applicationKey === activeAppBriefKey;
            return (
              <article
                key={q.id}
                data-testid={`expected-qa-card-${q.id}`}
                className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 sm:p-6 space-y-4"
              >
                {/* 3. Expected Question */}
                <div className="space-y-2 border-b border-[#DCE3EB] pb-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[15px] font-mono">
                      <span className="text-[#175CD3] font-bold">Q{idx + 1}</span>
                      <span className="text-[#52647A]">·</span>
                      <span className="text-[#B45309] font-semibold">{q.sourceType}</span>
                      <span className="text-[#52647A]">·</span>
                      <span className="text-[#52647A] font-sans font-medium">{q.applicationTitle}</span>
                    </div>
                    {onSelectAppBriefKey && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectAppBriefKey(q.applicationKey);
                          const el = document.getElementById(`${investigatorId}-application`);
                          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[15px] font-semibold border transition-colors whitespace-nowrap ${
                          matchesActiveApp
                            ? 'bg-[#F0FDF4] border-[#15803D]/40 text-[#15803D]'
                            : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#175CD3] hover:border-[#175CD3]'
                        }`}
                      >
                        <span>{matchesActiveApp ? 'Active Experiment' : 'Open App Experiment'}</span>
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-[20px] sm:text-[22px] font-semibold text-[#172B4D] leading-snug">
                    {q.question}
                  </h3>
                </div>

                {/* 4. Clear Answer Immediately Below */}
                <div className="space-y-4 text-[17px] sm:text-[18px] leading-[1.65]">
                  <div className="bg-[#FFFFFF] border border-[#15803D]/25 rounded-lg p-4 text-[#172B4D]">
                    <strong className="text-[#15803D]">Direct Answer: </strong>
                    <FormattedMathText text={q.directAnswer} />
                  </div>

                  <div className="text-[#172B4D]">
                    <strong className="text-[#175CD3]">Scientific Reason: </strong>
                    <FormattedMathText text={q.scientificReason} />
                  </div>

                  {/* Equation & Defined Symbols */}
                  <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2.5">
                    <div className="overflow-x-auto text-[#172B4D]">
                      <MathFormula tex={q.formulaLatex} display />
                    </div>
                    <p className="text-[16px] text-[#52647A]">{q.formulaCaption}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {q.symbols.map((s) => (
                        <div
                          key={s.symbolLatex}
                          className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-1.5 text-[15px] text-[#172B4D] inline-flex items-center gap-2"
                        >
                          <span className="text-[#175CD3] font-semibold">
                            <MathFormula tex={s.symbolLatex} />
                          </span>
                          <span className="text-[#52647A]">=</span>
                          <span>{s.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Assigned Application + Evidence + Theory vs Observation + Limitations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[17px]">
                    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                      <div className="font-semibold text-[#175CD3]">
                        Connected Application &amp; Evidence ({q.assignedApplication})
                      </div>
                      <p className="text-[#172B4D]">
                        <FormattedMathText text={q.evidenceDemonstrates} />
                      </p>
                      {matchesActiveApp && liveMetricsSummary && (
                        <p className="text-[#15803D] pt-1 font-mono text-[15px] font-semibold">
                          Live Readout: {liveMetricsSummary}
                        </p>
                      )}
                    </div>
                    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2">
                      <div>
                        <strong className="text-[#15803D]">Theory vs. Observation: </strong>
                        <span className="text-[#172B4D]">
                          <FormattedMathText text={q.theoryVsObservation} />
                        </span>
                      </div>
                      <div>
                        <strong className="text-[#175CD3]">Engineering Significance: </strong>
                        <span className="text-[#172B4D]">
                          <FormattedMathText text={q.engineeringSignificance} />
                        </span>
                      </div>
                      <div>
                        <strong className="text-[#B45309]">Conditions &amp; Limitations: </strong>
                        <span className="text-[#52647A]">
                          <FormattedMathText text={q.limitations} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
