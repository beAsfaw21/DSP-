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
    <div className="space-y-6" data-testid={`main-expected-qa-${investigatorId}`}>
      {/* 1. Main Investigation Question & 2. Direct Answer to Main Question */}
      <section
        id={`${investigatorId}-main-qa`}
        aria-label="Main Investigation Question and Direct Answer"
        className="bg-[#0F1624] border border-cyan-500/40 rounded-lg p-5 sm:p-6 space-y-5 scroll-mt-16"
      >
        <div className="space-y-2 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>1. Main Investigation Question</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Original Question Preserved · Verified With Live Simulation
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-50 leading-snug">
            {qa.main.question}
          </h2>
        </div>

        {/* 2. Direct Answer */}
        <div className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            2. Direct Answer to the Main Question
          </div>

          <div className="bg-[#080D18] border border-emerald-500/30 rounded-lg p-4 space-y-3 text-sm leading-relaxed">
            <p className="text-slate-100 font-medium">
              <FormattedMathText text={qa.main.directAnswer} />
            </p>
            <div className="pt-2 border-t border-slate-800/80 text-xs sm:text-sm text-slate-300">
              <strong className="text-cyan-300">Scientific Reason (How &amp; Why): </strong>
              <FormattedMathText text={qa.main.scientificReason} />
            </div>
          </div>

          {/* Mathematical Equation + Defined Symbols */}
          <div className="bg-[#080D18] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="text-xs font-semibold text-cyan-300">
              Governing Mathematical Law &amp; Symbol Definitions
            </div>
            <div className="bg-[#0B1220] border border-slate-800/80 rounded px-3.5 py-2.5 text-slate-100 overflow-x-auto">
              <MathFormula tex={qa.main.formulaLatex} display />
            </div>
            <p className="text-xs text-slate-400">{qa.main.formulaCaption}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {qa.main.symbols.map((sym) => (
                <div
                  key={sym.symbolLatex}
                  className="bg-[#0B1220] border border-slate-800/80 rounded px-2.5 py-2 text-xs flex items-start gap-2"
                >
                  <span className="font-semibold text-cyan-300 shrink-0 pt-0.5">
                    <MathFormula tex={sym.symbolLatex} />
                  </span>
                  <span className="text-slate-300 leading-snug">{sym.meaning}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Theory vs Experimental Observation + Connected Applications + Limitations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs leading-relaxed">
            <div className="bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-1">
              <div className="font-semibold text-cyan-300 uppercase tracking-wider text-[11px]">
                Theory vs. Experimental Observation
              </div>
              <p className="text-slate-300">
                <FormattedMathText text={qa.main.theoryVsObservation} />
              </p>
            </div>
            <div className="bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-1">
              <div className="font-semibold text-emerald-300 uppercase tracking-wider text-[11px]">
                Assigned Real-World Applications
              </div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {qa.main.connectedApplications.map((app) => (
                  <li key={app}>{app}</li>
                ))}
              </ul>
            </div>
            <div className="bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-1">
              <div className="font-semibold text-amber-300 uppercase tracking-wider text-[11px]">
                Conditions &amp; Limitations
              </div>
              <p className="text-slate-300">
                <FormattedMathText text={qa.main.limitations} />
              </p>
            </div>
          </div>

          {/* Interactive Live Verification Strip */}
          <div className="bg-[#070B14] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Interactive Live Answer Verification ({conditionALabel} vs. {conditionBLabel})</span>
              </div>
              {reliabilityAlerts.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {reliabilityAlerts.length} condition warning{reliabilityAlerts.length > 1 ? 's' : ''} active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Observation agrees with theory under current conditions
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs leading-relaxed">
              <div className="space-y-1.5 text-slate-200">
                <div>
                  <strong className="text-slate-100">Live Simulation Evidence: </strong>
                  <FormattedMathText text={directAnswerText} />
                </div>
                <div className="text-slate-300">
                  <strong className="text-cyan-300">Why Live Results Changed: </strong>
                  <FormattedMathText text={comparisonAnalysis.whyItChanged} />
                </div>
              </div>
              <div className="space-y-1.5 text-slate-300">
                <div>
                  <strong className="text-emerald-300">Theory Agreement &amp; Active Telemetry: </strong>
                  <span>{liveMetricsSummary}</span>
                </div>
                <div>
                  <strong className="text-amber-300">Mathematical Law Confirmed: </strong>
                  <FormattedMathText text={comparisonAnalysis.mathProperty} />
                </div>
              </div>
            </div>

            {reliabilityAlerts.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                {reliabilityAlerts.map((al) => (
                  <div
                    key={al.id}
                    className="bg-amber-950/25 border border-amber-500/40 rounded px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 text-amber-100 min-w-0 flex-1">
                      <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Reliability Warning: {al.title}</span>
                      </div>
                      <p className="text-slate-200">{al.whyProblematic} ({al.observedEvidence})</p>
                      {al.proposedAdjustment && (
                        <p className="text-emerald-200">
                          <strong>How to Improve Experiment: </strong>
                          {al.proposedAdjustment.whyItHelps}
                        </p>
                      )}
                    </div>
                    {al.proposedAdjustment && onApplyAdjustment && (
                      <button
                        type="button"
                        onClick={() => onApplyAdjustment(al.proposedAdjustment!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                        {al.proposedAdjustment.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {reliabilityAlerts.length === 0 && firstActionableAlert?.proposedAdjustment && onApplyAdjustment && (
              <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>
                  <strong className="text-cyan-300">Experiment Improvement Suggestion: </strong>
                  {firstActionableAlert.proposedAdjustment.whyItHelps}
                </span>
                <button
                  type="button"
                  onClick={() => onApplyAdjustment(firstActionableAlert.proposedAdjustment!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded border border-cyan-500/40 text-cyan-200 bg-[#0B1220] hover:border-cyan-400 whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" aria-hidden="true" />
                  {firstActionableAlert.proposedAdjustment.label}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Expected Questions & 4. Clear Answer Immediately Below Each Question */}
      <section
        id={`${investigatorId}-expected-qa`}
        aria-label="Expected Questions and Direct Answers"
        className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 sm:p-6 space-y-5 scroll-mt-16"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                3 &amp; 4. All Expected Questions &amp; Direct Answers ({qa.expectedQuestions.length} Questions)
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Every original application, investigation defense, and audience question is displayed below with its complete, visible scientific answer, equation, symbols, experimental evidence, and limitations.
            </p>
          </div>

          {activeAppBriefKey && (
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterScope('all')}
                className={`px-3 py-1.5 rounded border font-medium whitespace-nowrap transition-colors ${
                  filterScope === 'all'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#080D18] border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                All Expected ({qa.expectedQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterScope('active')}
                className={`px-3 py-1.5 rounded border font-medium whitespace-nowrap transition-colors ${
                  filterScope === 'active'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#080D18] border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                Active Tab Only ({qa.expectedQuestions.filter((q) => q.applicationKey === activeAppBriefKey).length})
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {visibleExpected.map((q, idx) => {
            const matchesActiveApp = q.applicationKey === activeAppBriefKey;
            return (
              <article
                key={q.id}
                data-testid={`expected-qa-card-${q.id}`}
                className="bg-[#080D18] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-3.5"
              >
                {/* 3. Expected Question */}
                <div className="space-y-1.5 border-b border-slate-800/80 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="text-cyan-400 font-semibold">Q{idx + 1}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-amber-300">{q.sourceType}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-300">{q.applicationTitle}</span>
                    </div>
                    {onSelectAppBriefKey && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectAppBriefKey(q.applicationKey);
                          const el = document.getElementById(`${investigatorId}-application`);
                          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          matchesActiveApp
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-[#0B1220] border-slate-700 text-cyan-300 hover:border-cyan-400'
                        }`}
                      >
                        <span>{matchesActiveApp ? 'Active Experiment' : 'Open App Experiment'}</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-50 leading-snug">
                    {q.question}
                  </h3>
                </div>

                {/* 4. Clear Answer Immediately Below */}
                <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
                  <div className="text-slate-100">
                    <strong className="text-emerald-300">Direct Answer: </strong>
                    <FormattedMathText text={q.directAnswer} />
                  </div>

                  <div className="text-slate-300">
                    <strong className="text-cyan-300">Scientific Reason: </strong>
                    <FormattedMathText text={q.scientificReason} />
                  </div>

                  {/* Equation & Defined Symbols */}
                  <div className="bg-[#0B1220] border border-slate-800 rounded-md p-3 space-y-2">
                    <div className="overflow-x-auto text-slate-100">
                      <MathFormula tex={q.formulaLatex} display />
                    </div>
                    <p className="text-[11px] text-slate-400">{q.formulaCaption}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {q.symbols.map((s) => (
                        <div
                          key={s.symbolLatex}
                          className="bg-[#070B14] border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-300 inline-flex items-center gap-1.5"
                        >
                          <span className="text-cyan-300 font-semibold">
                            <MathFormula tex={s.symbolLatex} />
                          </span>
                          <span className="text-slate-500">=</span>
                          <span>{s.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Assigned Application + Evidence + Theory vs Observation + Limitations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1">
                      <div className="font-semibold text-cyan-300">
                        Connected Application &amp; Evidence ({q.assignedApplication})
                      </div>
                      <p className="text-slate-300">
                        <FormattedMathText text={q.evidenceDemonstrates} />
                      </p>
                      {matchesActiveApp && (
                        <p className="text-emerald-300 pt-1 font-mono text-[11px]">
                          Live Readout: {liveMetricsSummary}
                        </p>
                      )}
                    </div>
                    <div className="bg-[#0B1220] border border-slate-800/80 rounded p-3 space-y-1.5">
                      <div>
                        <strong className="text-emerald-300">Theory vs. Observation: </strong>
                        <span className="text-slate-300">
                          <FormattedMathText text={q.theoryVsObservation} />
                        </span>
                      </div>
                      <div>
                        <strong className="text-amber-300">Limitations: </strong>
                        <span className="text-slate-300">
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
