import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  Presentation,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { InvestigatorId, InvestigatorSpec } from '../data/investigators';
import { INVESTIGATION_QA } from '../data/investigationQA';
import {
  FinalInvestigationAnswerData,
  INVESTIGATOR_INTELLIGENCE,
  ResultsEvidenceData,
} from '../data/investigatorIntelligence';
import {
  ComparativeDecision,
  EngineeringAlert,
  ProposedAdjustment,
} from '../dsp/engineeringIntelligence';
import {
  BeforeAfterVerification,
  EngineeringAlertsPanel,
} from './engineering/EngineeringAlertsPanel';
import { EquationsGuideGrid, LiveEquationBinding } from './engineering/EquationsGuideGrid';
import { FormattedMathText } from './engineering/FormattedMathText';
import { MainAndExpectedQaPanel } from './engineering/MainAndExpectedQaPanel';
import { MathFormula } from './engineering/MathFormula';
import { MethodComparisonGuide } from './engineering/MethodComparisonGuide';
import { OutputExplanationsPanel } from './engineering/OutputExplanationsPanel';
import { ResultsEvidencePanel } from './engineering/ResultsEvidencePanel';
import { TechnicalDefensePanel } from './engineering/TechnicalDefensePanel';
import { TroubleshootingPanel } from './engineering/TroubleshootingPanel';

export interface NumericalRow {
  metric: string;
  theoretical: string;
  conditionA: string;
  conditionB: string;
  unit: string;
}

export interface ComparisonAnalysis {
  whatChanged: string;
  whyItChanged: string;
  mathProperty: string;
  engineeringConclusion: string;
  whatToInvestigateNext?: string;
  whatEngineerShouldDo?: string;
}

const INVESTIGATOR_THEMES: Record<
  InvestigatorId,
  { accentText: string; accentBorder: string; domainTag: string }
> = {
  inv01: {
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-500/40',
    domainTag: 'Audio, Electronic & Sensor Noise Generation',
  },
  inv02: {
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-500/40',
    domainTag: 'Image Noise, Camera Sensors & Sample Convergence',
  },
  inv03: {
    accentText: 'text-teal-300',
    accentBorder: 'border-teal-500/40',
    domainTag: 'Audio Pitch, Speech, Vibration & Video Periodicity',
  },
  inv04: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    domainTag: 'Audio Spectra, Interference & Frequency Analysis',
  },
  inv05: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    domainTag: 'Audio, Image, Video & Wireless Digital Communication',
  },
};

interface InvestigatorLayoutProps {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
  onOpenUnifiedPresentation?: () => void;
  onReset: () => void;
  theoreticalControls: React.ReactNode;
  theoreticalPlots: React.ReactNode;
  theoreticalBanner?: React.ReactNode;
  applicationControls: React.ReactNode;
  applicationPlots: React.ReactNode;
  applicationBanner?: React.ReactNode;
  applicationWorkbench?: React.ReactNode;
  numericalRows: NumericalRow[];
  conditionALabel: string;
  conditionBLabel: string;
  comparisonAnalysis: ComparisonAnalysis;
  interpretationText: string;
  directAnswerText: string;
  disclaimer?: string;
  applicationTitleOverride?: string;
  applicationHeaderSlot?: React.ReactNode;
  alerts?: EngineeringAlert[];
  onApplyAdjustment?: (adjustment: ProposedAdjustment) => void;
  liveEquationBindings?: LiveEquationBinding[];
  comparativeDecision?: ComparativeDecision;
  activeAppBriefKey?: string;
  onSelectAppBriefKey?: (key: string) => void;
  resultsEvidence?: ResultsEvidenceData;
  finalAnswer?: FinalInvestigationAnswerData;
}

export const InvestigatorLayout: React.FC<InvestigatorLayoutProps> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
  onOpenUnifiedPresentation,
  onReset,
  theoreticalControls,
  theoreticalPlots,
  theoreticalBanner,
  applicationControls,
  applicationPlots,
  applicationBanner,
  applicationWorkbench,
  numericalRows,
  conditionALabel,
  conditionBLabel,
  comparisonAnalysis,
  interpretationText,
  directAnswerText,
  disclaimer,
  applicationTitleOverride,
  applicationHeaderSlot,
  alerts,
  onApplyAdjustment,
  liveEquationBindings,
  comparativeDecision,
  activeAppBriefKey,
  onSelectAppBriefKey,
  resultsEvidence,
  finalAnswer,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [theoryOpen, setTheoryOpen] = useState(false);
  const [baselineSnapshot, setBaselineSnapshot] = useState<{
    adjustmentLabel: string;
    rows: NumericalRow[];
  } | null>(null);

  const theme = INVESTIGATOR_THEMES[spec.id];
  const intel = INVESTIGATOR_INTELLIGENCE[spec.id];
  const qaSpec = INVESTIGATION_QA[spec.id];
  const briefEntries = Object.values(intel.applicationBriefs);
  const activeBrief =
    (activeAppBriefKey && intel.applicationBriefs[activeAppBriefKey]) || briefEntries[0];

  const headlineMetrics = useMemo(() => numericalRows.slice(0, 4), [numericalRows]);

  const handleApplyWithBaseline = (adjustment: ProposedAdjustment) => {
    setBaselineSnapshot({
      adjustmentLabel: adjustment.label,
      rows: numericalRows.map((r) => ({ ...r })),
    });
    onApplyAdjustment?.(adjustment);
  };

  const verification: BeforeAfterVerification | null = useMemo(() => {
    if (!baselineSnapshot) return null;
    const deltas = baselineSnapshot.rows.slice(0, 4).map((beforeRow) => {
      const currentRow = numericalRows.find((r) => r.metric === beforeRow.metric);
      return {
        label: beforeRow.metric,
        before: `${beforeRow.conditionB} ${beforeRow.unit}`.trim(),
        after: currentRow ? `${currentRow.conditionB} ${currentRow.unit}`.trim() : 'Updated',
      };
    });
    return {
      adjustmentLabel: baselineSnapshot.adjustmentLabel,
      deltas,
      onDismiss: () => setBaselineSnapshot(null),
    };
  }, [baselineSnapshot, numericalRows]);

  const resolvedFinalAnswer: FinalInvestigationAnswerData = useMemo(
    () =>
      finalAnswer ?? {
        question: activeBrief?.practicalQuestion ?? spec.investigationQuestion,
        whatWeDid: `Compared ${conditionALabel} against ${conditionBLabel} inside ${applicationTitleOverride ?? spec.applicationTitle}.`,
        whatWeObserved: directAnswerText,
        whyItHappened: comparisonAnalysis.whyItChanged,
        whatResultsMean: comparisonAnalysis.engineeringConclusion,
        recommendation:
          comparisonAnalysis.whatEngineerShouldDo ??
          activeBrief?.proposedImprovements ??
          'Apply the lower-error configuration verified in the simulation.',
        limitations: activeBrief?.limitations ?? spec.limitations.join(' '),
        finalConclusion: `${comparisonAnalysis.engineeringConclusion} ${interpretationText}`,
        supportingFormulaLatex: activeBrief?.keyFormulaLatex,
        supportingFormulaCaption: activeBrief?.keyFormulaCaption,
      },
    [
      finalAnswer,
      activeBrief,
      spec,
      conditionALabel,
      conditionBLabel,
      applicationTitleOverride,
      directAnswerText,
      comparisonAnalysis,
      interpretationText,
    ],
  );

  return (
    <div className="space-y-8 pb-12">
      {/* Focused Investigator Header + Headline Live Measurements + Quick Section Navigation */}
      <header className="border-b border-slate-800 pb-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="space-y-2 max-w-4xl min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className={`font-mono font-semibold ${theme.accentText}`}>
                Investigator {spec.number}
              </span>
              <span aria-hidden="true">·</span>
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditingName(false);
                  }}
                  className="inline-flex items-center gap-1.5"
                >
                  <label htmlFor={`name-edit-${spec.id}`} className="sr-only">
                    Investigator Name
                  </label>
                  <input
                    id={`name-edit-${spec.id}`}
                    type="text"
                    value={investigatorName}
                    onChange={(e) => onUpdateName(e.target.value)}
                    onBlur={() => setEditingName(false)}
                    autoFocus
                    className="bg-slate-900 border border-cyan-500/60 rounded px-2 py-0.5 text-xs text-slate-100 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-medium px-1.5 py-0.5"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="text-slate-200 hover:text-cyan-300 underline decoration-slate-700 underline-offset-4 transition-colors"
                  title="Click to edit investigator name"
                >
                  {investigatorName}
                </button>
              )}
              <span aria-hidden="true">·</span>
              <span>{theme.domainTag}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
              {spec.title}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">{spec.problemStatement}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`#${spec.id}-demo`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-cyan-200 bg-cyan-500/15 border border-cyan-500/40 rounded-md hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
              Interactive Apps
            </a>
            <button
              type="button"
              onClick={() => {
                setBaselineSnapshot(null);
                onReset();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0F172A] border border-slate-700 rounded-md hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
            {onOpenUnifiedPresentation && (
              <button
                type="button"
                onClick={onOpenUnifiedPresentation}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/50 rounded-md hover:bg-emerald-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                Present Unified Project (All 5)
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPresentation}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
              Present Investigation
            </button>
          </div>
        </div>

        {/* Live 4-Channel Telemetry Readout Strip */}
        <div
          aria-label="Live Condition Comparison Metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
        >
          {headlineMetrics.map((m) => (
            <div
              key={m.metric}
              className="bg-[#0B1220] border border-slate-800 rounded-lg px-4 py-3 space-y-1.5 min-w-0"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 truncate">{m.metric}</span>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">{m.unit}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-0.5 font-mono tabular-nums">
                <div className="min-w-0">
                  <div className="text-[10px] text-cyan-400 truncate">{conditionALabel}</div>
                  <div className="text-sm sm:text-base font-bold text-slate-100 truncate">
                    {m.conditionA}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-amber-400 truncate">{conditionBLabel}</div>
                  <div className="text-sm sm:text-base font-bold text-amber-100 truncate">
                    {m.conditionB}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Clean 11-Section Jump Navigation */}
        <nav
          aria-label="Investigation sections"
          className="bg-[#0B1220] border border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400"
        >
          <a href={`#${spec.id}-main-qa`} className="hover:text-cyan-300 transition-colors">
            1. Main Q&amp;A
          </a>
          <a href={`#${spec.id}-expected-qa`} className="hover:text-cyan-300 transition-colors">
            2. Expected Q&amp;A
          </a>
          <a href={`#${spec.id}-application`} className="hover:text-cyan-300 transition-colors">
            3. Assigned Apps
          </a>
          <a href={`#${spec.id}-demo`} className="text-cyan-300 font-semibold hover:text-cyan-200 transition-colors">
            4–5. Interactive Apps &amp; Controls
          </a>
          <a href={`#${spec.id}-metrics`} className="hover:text-cyan-300 transition-colors">
            6. Live Evidence
          </a>
          <a href={`#${spec.id}-outputs`} className="hover:text-cyan-300 transition-colors">
            7. Outputs &amp; Equations
          </a>
          <a href={`#${spec.id}-significance`} className="hover:text-cyan-300 transition-colors">
            8. Significance
          </a>
          <a href={`#${spec.id}-methods`} className="hover:text-cyan-300 transition-colors">
            9. Methods &amp; Limits
          </a>
          <a href={`#${spec.id}-technical-defense`} className="hover:text-cyan-300 transition-colors">
            10. Technical Defense Q&amp;A
          </a>
          <a href={`#${spec.id}-conclusion`} className="hover:text-cyan-300 transition-colors">
            11. Conclusion
          </a>
        </nav>
      </header>

      {disclaimer && (
        <div
          role="note"
          className="bg-amber-950/25 border border-amber-500/35 rounded-lg px-4 py-3 text-xs sm:text-sm text-amber-200 leading-relaxed"
        >
          <strong className="font-semibold text-amber-300">Engineering Scope Notice: </strong>
          {disclaimer}
        </div>
      )}

      {/* 1. Investigation Question & Direct Answer + 2. Expected Questions & Individual Answers */}
      <MainAndExpectedQaPanel
        investigatorId={spec.id}
        activeAppBriefKey={activeAppBriefKey}
        onSelectAppBriefKey={onSelectAppBriefKey}
        conditionALabel={conditionALabel}
        conditionBLabel={conditionBLabel}
        numericalRows={numericalRows}
        directAnswerText={directAnswerText}
        comparisonAnalysis={comparisonAnalysis}
        alerts={alerts}
        onApplyAdjustment={onApplyAdjustment ? handleApplyWithBaseline : undefined}
      />

      {/* 3. Assigned Real-World Applications */}
      <section
        id={`${spec.id}-application`}
        aria-label="Assigned Real-World Applications"
        className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4 scroll-mt-16"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold text-slate-100">
              3. Assigned Real-World Applications: {applicationTitleOverride ?? spec.applicationTitle}
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Select an application domain below to drive live simulations
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs leading-relaxed">
          <div className="lg:col-span-5 bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-2">
            <div className="font-semibold uppercase tracking-wider text-cyan-300 text-[11px]">
              Owned Application Domains
            </div>
            <ul className="space-y-1 text-slate-200 list-disc pl-4">
              {spec.assignedApplications.map((app) => (
                <li key={app}>{app}</li>
              ))}
            </ul>
          </div>

          {activeBrief && (
            <div className="lg:col-span-7 bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-2">
              <div className="font-semibold uppercase tracking-wider text-emerald-300 text-[11px]">
                Active Problem Context: {activeBrief.title}
              </div>
              <p className="text-slate-200">{activeBrief.context}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-slate-300">
                <div>
                  <strong className="text-slate-100">Where used: </strong>
                  {activeBrief.whereUsed}
                </div>
                <div>
                  <strong className="text-amber-300">Risk if ignored: </strong>
                  {activeBrief.whatFailsWithoutIt}
                </div>
              </div>
            </div>
          )}
        </div>

        {applicationHeaderSlot}
      </section>

      {/* 4. Interactive Application Demonstrations & 5. Important Controls & Experimental Conditions */}
      <section
        id={`${spec.id}-demo`}
        aria-label="Interactive Application Demonstration and Experimental Controls"
        className="bg-[#0A101D] border border-cyan-500/40 rounded-xl p-5 sm:p-6 space-y-6 scroll-mt-16"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
          <h2 className="text-lg sm:text-xl font-semibold text-slate-50">
            4. Interactive Application Demonstration: {applicationTitleOverride ?? spec.applicationTitle}
          </h2>
          <span className="text-xs font-mono text-cyan-300">
            Live Simulation Centerpiece · {conditionALabel} vs. {conditionBLabel}
          </span>
        </div>

        {/* Interactive Rig / Multimedia Workbench */}
        {applicationWorkbench}

        {/* 5. Important Controls & Experimental Conditions */}
        <div className="space-y-3 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
              5. Important Controls &amp; Experimental Conditions
            </h3>
            <span className="text-xs text-slate-400">
              Vary parameters directly to inspect real-time Condition A vs. Condition B changes
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>Experimental Conditions</span>
              </div>
              {applicationControls}
            </aside>
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {applicationBanner}
              {applicationPlots}
            </div>
          </div>
        </div>

        {/* Optional Ideal Signal Verification Sandbox (Compact Toggle Below Real-World Demo) */}
        <div
          id={`${spec.id}-workbench`}
          className="bg-[#080D18] border border-slate-800 rounded-lg overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setTheoryOpen((v) => !v)}
            aria-expanded={theoryOpen}
            className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-900/40 transition-colors"
          >
            <div className="flex items-center gap-2">
              <FlaskConical className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
              <span className="text-xs sm:text-sm font-semibold text-slate-200">
                Theoretical Benchmark Sandbox (Verify Ideal Distribution / Process Math)
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="hidden sm:inline">Seeded math traces · Drag to zoom · CSV/PNG</span>
              {theoryOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )}
            </div>
          </button>

          {theoryOpen && (
            <div className="p-4 pt-3 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Ideal Process Parameters
                </h4>
                {theoreticalControls}
              </aside>
              <div className="lg:col-span-8 space-y-4 min-w-0">
                {theoreticalBanner}
                {theoreticalPlots}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6. Live Results, Graphs & Measurable Evidence */}
      <div className="space-y-5">
        <section
          id={`${spec.id}-metrics`}
          aria-label="Live Results and Measurable Evidence"
          className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3 scroll-mt-16"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              6. Live Results, Graphs &amp; Measurable Evidence
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Calculated directly from your active simulation
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs">
                  <th className="py-2.5 pr-4 font-semibold">Measurement</th>
                  <th className="py-2.5 px-4 font-semibold">Target / Expected</th>
                  <th className="py-2.5 px-4 font-semibold text-cyan-300">{conditionALabel}</th>
                  <th className="py-2.5 px-4 font-semibold text-amber-300">{conditionBLabel}</th>
                  <th className="py-2.5 pl-4 font-semibold">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {numericalRows.map((row) => (
                  <tr key={row.metric} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{row.metric}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                      {row.theoretical}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-cyan-200">
                      {row.conditionA}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-amber-200">
                      {row.conditionB}
                    </td>
                    <td className="py-2.5 pl-4 text-slate-400 font-mono text-xs">{row.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <ResultsEvidencePanel
          directAnswerText={directAnswerText}
          interpretationText={interpretationText}
          comparisonAnalysis={comparisonAnalysis}
          resultsEvidence={resultsEvidence}
          accentTextClass={theme.accentText}
          fallbackInvestigateNext={comparativeDecision?.sensitivityToChange}
          fallbackEngineerAction={
            alerts && alerts.length > 0 && alerts[0].proposedAdjustment
              ? `${alerts[0].proposedAdjustment.label}: ${alerts[0].proposedAdjustment.whyItHelps}`
              : undefined
          }
        />

        {alerts && (
          <EngineeringAlertsPanel
            alerts={alerts}
            onApplyAdjustment={onApplyAdjustment ? handleApplyWithBaseline : undefined}
            verification={verification}
          />
        )}
      </div>

      {/* 7. Explanations of Every Important Output */}
      <div id={`${spec.id}-outputs`} className="space-y-5 scroll-mt-16">
        <div className="border-b border-slate-800 pb-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            7. Explanations of Every Important Output &amp; Governing Equations
          </h2>
        </div>
        <OutputExplanationsPanel outputs={intel.outputs} />
        <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5">
          <EquationsGuideGrid
            equations={intel.equations}
            liveBindings={liveEquationBindings}
            theoreticalBackground={spec.theoreticalBackground}
          />
        </section>
      </div>

      {/* 8. Engineering Interpretation and Practical Significance */}
      <section
        id={`${spec.id}-significance`}
        aria-label="Engineering Interpretation and Practical Significance"
        className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4 scroll-mt-16"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
          8. Engineering Interpretation &amp; Practical Significance
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs sm:text-sm leading-relaxed">
          <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
            <div className="font-semibold text-cyan-300 text-xs uppercase tracking-wider">
              Engineering Interpretation
            </div>
            <p className="text-slate-200">
              <FormattedMathText text={qaSpec.engineeringInterpretation} />
            </p>
          </div>
          <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
            <div className="font-semibold text-emerald-300 text-xs uppercase tracking-wider">
              Practical Real-World Significance
            </div>
            <p className="text-slate-200">
              <FormattedMathText text={qaSpec.practicalSignificance} />
            </p>
          </div>
        </div>

        {comparativeDecision && (
          <div
            className="bg-[#080D18] border border-cyan-500/35 rounded-lg p-4 space-y-2"
            data-testid="comparative-engineering-decision"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Active Comparison Verdict
              </h3>
              <span className="text-xs font-mono text-amber-300">
                Goal: {comparativeDecision.objective}
              </span>
            </div>
            <p className="text-sm text-slate-100 font-medium leading-relaxed">
              {comparativeDecision.winnerLabel}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs text-slate-300">
              <div>
                <strong className="text-slate-100">Supporting Numbers: </strong>
                <span className="font-mono tabular-nums">{comparativeDecision.supportingMetrics}</span>
              </div>
              <div>
                <strong className="text-slate-100">Parameter Sensitivity: </strong>
                <span>{comparativeDecision.sensitivityToChange}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 9. Method Selection, Alternatives, and Limitations */}
      <section
        id={`${spec.id}-methods`}
        aria-label="Method Selection, Alternatives, and Limitations"
        className="space-y-5 scroll-mt-16"
      >
        <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-emerald-300">
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>9. Method Selection, Alternatives &amp; Limitations</span>
            </div>
            {activeBrief && (
              <span className="text-xs text-slate-400">
                Active Application: {applicationTitleOverride ?? activeBrief.title}
              </span>
            )}
          </div>

          {activeBrief && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-relaxed">
              <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
                <div className="font-semibold text-slate-100">Selected Technique &amp; Why Chosen</div>
                <p className="text-cyan-300 font-medium">{activeBrief.selectedTechnique}</p>
                <p className="text-slate-300">{activeBrief.techniqueRationale}</p>
              </div>
              <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
                <div className="font-semibold text-amber-300">Why Not Alternatives First?</div>
                <p className="text-slate-300">{activeBrief.whyNotAlternatives}</p>
                <p className="text-emerald-300 pt-1">
                  <strong>When another method wins: </strong>
                  <span className="text-slate-300">{activeBrief.whenAlternativesBetter}</span>
                </p>
              </div>
            </div>
          )}

          {activeBrief && activeBrief.solutionComparison.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
              {activeBrief.solutionComparison.map((sol) => (
                <article
                  key={sol.option}
                  className="bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-2"
                >
                  <h3 className="text-sm font-semibold text-cyan-300">{sol.option}</h3>
                  <div>
                    <strong className="text-emerald-300 block mb-0.5">Pros:</strong>
                    <p className="text-slate-200">
                      <FormattedMathText text={sol.pros} />
                    </p>
                  </div>
                  <div className="pt-1.5 border-t border-slate-800/80">
                    <strong className="text-amber-300 block mb-0.5">Cons:</strong>
                    <p className="text-slate-300">
                      <FormattedMathText text={sol.cons} />
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="bg-[#080D18] border border-amber-500/30 rounded-md p-4 space-y-1.5 text-xs">
            <div className="font-semibold text-amber-300 uppercase tracking-wider text-[11px]">
              Method &amp; Model Limitations
            </div>
            <ul className="space-y-1 text-slate-300 list-disc pl-4 leading-relaxed">
              {spec.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
              {activeBrief && <li>{activeBrief.limitations}</li>}
            </ul>
          </div>
        </div>

        <MethodComparisonGuide methods={intel.methods} />
        <TroubleshootingPanel items={intel.troubleshooting} />
      </section>

      {/* 10. Other Possible Technical Questions & Defense Answers */}
      <TechnicalDefensePanel investigatorId={spec.id} />

      {/* 11. Concise Investigation Conclusion */}
      <section
        id={`${spec.id}-conclusion`}
        aria-label="Concise Investigation Conclusion"
        data-testid={`investigation-conclusion-${spec.id}`}
        className="bg-[#0F1624] border border-emerald-500/40 rounded-lg p-5 space-y-4 scroll-mt-16"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>11. Concise Investigation Conclusion (Investigator {spec.number})</span>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Verified against live run &amp; governing theory
          </span>
        </div>

        <p className="text-sm text-slate-100 leading-relaxed font-medium">
          <FormattedMathText text={qaSpec.finalConclusion} />
        </p>

        {resolvedFinalAnswer.supportingFormulaLatex && (
          <div className="bg-[#080D18] border border-slate-800 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-slate-100 overflow-x-auto">
              <MathFormula
                tex={resolvedFinalAnswer.supportingFormulaLatex}
                ariaLabel={resolvedFinalAnswer.supportingFormulaCaption}
              />
            </div>
            {resolvedFinalAnswer.supportingFormulaCaption && (
              <p className="text-xs text-slate-400 sm:text-right max-w-md">
                {resolvedFinalAnswer.supportingFormulaCaption}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
          <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
            <div className="font-semibold text-cyan-300">What Active Run Observed</div>
            <p className="text-slate-200">
              <FormattedMathText text={resolvedFinalAnswer.whatWeObserved} />
            </p>
          </div>
          <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
            <div className="font-semibold text-emerald-300">Engineering Recommendation</div>
            <p className="text-slate-200">
              <FormattedMathText text={resolvedFinalAnswer.recommendation} />
            </p>
          </div>
          <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
            <div className="font-semibold text-slate-200">Live Takeaway</div>
            <p className="text-slate-300">
              <FormattedMathText text={resolvedFinalAnswer.finalConclusion} />
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
