import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  Lightbulb,
  Presentation,
  RotateCcw,
  Sigma,
  Sliders,
} from 'lucide-react';
import { InvestigatorId, InvestigatorSpec } from '../data/investigators';
import { INVESTIGATOR_INTELLIGENCE } from '../data/investigatorIntelligence';
import {
  ComparativeDecision,
  EngineeringAlert,
  ProposedAdjustment,
} from '../dsp/engineeringIntelligence';
import { ApplicationBriefCard } from './engineering/ApplicationBriefCard';
import {
  BeforeAfterVerification,
  EngineeringAlertsPanel,
} from './engineering/EngineeringAlertsPanel';
import { EquationsGuideGrid, LiveEquationBinding } from './engineering/EquationsGuideGrid';
import { MethodComparisonGuide } from './engineering/MethodComparisonGuide';
import { OutputExplanationsPanel } from './engineering/OutputExplanationsPanel';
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

type ConsoleFocusMode = 'all' | 'application' | 'theory' | 'analysis';

const INVESTIGATOR_THEMES: Record<
  InvestigatorId,
  { accentText: string; accentBorder: string; activeTab: string; domainTag: string }
> = {
  inv01: {
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-500/40',
    activeTab: 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200',
    domainTag: 'Sensor Signals & Measurement Noise',
  },
  inv02: {
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-500/40',
    activeTab: 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200',
    domainTag: 'Sample Averages & Quality Control',
  },
  inv03: {
    accentText: 'text-teal-300',
    accentBorder: 'border-teal-500/40',
    activeTab: 'bg-teal-500/15 border-teal-400/70 text-teal-200',
    domainTag: 'Time Patterns, Vibration & Pitch',
  },
  inv04: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    activeTab: 'bg-sky-500/15 border-sky-400/70 text-sky-200',
    domainTag: 'Frequency Analysis & Signal Interference',
  },
  inv05: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    activeTab: 'bg-sky-500/15 border-sky-400/70 text-sky-200',
    domainTag: 'Digital Communication & Media Links',
  },
};

interface InvestigatorLayoutProps {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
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
}

export const InvestigatorLayout: React.FC<InvestigatorLayoutProps> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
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
}) => {
  const [editingName, setEditingName] = useState(false);
  const [notesOpen, setNotesOpen] = useState(true);
  const [briefExpanded, setBriefExpanded] = useState(false);
  const [focusMode, setFocusMode] = useState<ConsoleFocusMode>('all');
  const [baselineSnapshot, setBaselineSnapshot] = useState<{
    adjustmentLabel: string;
    rows: NumericalRow[];
  } | null>(null);

  const theme = INVESTIGATOR_THEMES[spec.id];
  const intel = INVESTIGATOR_INTELLIGENCE[spec.id];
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

  const showApplication = focusMode === 'all' || focusMode === 'application';
  const showTheory = focusMode === 'all' || focusMode === 'theory';
  const showAnalysis = focusMode === 'all' || focusMode === 'analysis';

  return (
    <div className="space-y-7 pb-12">
      {/* 1. Instrument Console Header + Live Headline Telemetry Strip */}
      <header className="border-b border-slate-800 pb-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="space-y-2 max-w-4xl min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className={`font-mono font-semibold ${theme.accentText}`}>
                Investigation {spec.number}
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
            <p className="text-sm sm:text-base text-slate-200 leading-snug">
              {spec.investigationQuestion}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBaselineSnapshot(null);
                onReset();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0F172A] border border-slate-700 rounded-md hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset All
            </button>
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

        {/* Live 4-Channel Headline Telemetry Strip */}
        <div
          aria-label="Key Executed Telemetry Readouts"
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

        {/* Problem Scope, Objectives & Console Mode Switcher */}
        <div className="bg-[#0B1220] border border-slate-800 rounded-lg px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
              <strong className="text-slate-100 font-semibold">Engineering Scope: </strong>
              {spec.problemStatement}
            </p>
            <button
              type="button"
              onClick={() => setBriefExpanded((v) => !v)}
              aria-expanded={briefExpanded}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              {briefExpanded ? 'Hide Objectives & Hypothesis' : 'Objectives & Hypothesis'}
              {briefExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {briefExpanded && (
            <div className="pt-3 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-5 text-sm">
              <div className="lg:col-span-7 space-y-2">
                <div className="font-semibold uppercase tracking-wider text-slate-400 text-xs">
                  Research Objectives
                </div>
                <ul className="space-y-1.5 text-slate-200">
                  {spec.objectives.map((obj, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono text-cyan-400 tabular-nums">0{idx + 1}.</span>
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-5 lg:border-l lg:border-slate-800 lg:pl-5 space-y-2">
                <div className="font-semibold uppercase tracking-wider text-amber-300 text-xs">
                  Hypothesis
                </div>
                <p className="text-slate-300 leading-relaxed">{spec.hypothesis}</p>
              </div>
            </div>
          )}

          {/* Workspace Console View Focus Bar */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Laboratory Console Focus Mode"
              className="flex flex-wrap items-center gap-1.5"
            >
              {[
                { id: 'all' as ConsoleFocusMode, label: 'Full Learning View', Icon: Activity },
                { id: 'application' as ConsoleFocusMode, label: 'D. Interactive Lab', Icon: Cpu },
                { id: 'theory' as ConsoleFocusMode, label: 'Theory Sandbox', Icon: FlaskConical },
                { id: 'analysis' as ConsoleFocusMode, label: 'Math, Methods & Guides', Icon: Sigma },
              ].map((tab) => {
                const TabIcon = tab.Icon;
                const active = focusMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFocusMode(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? theme.activeTab
                        : 'bg-[#070B14] border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {focusMode === 'all' && (
              <nav
                aria-label="Investigation sections"
                className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-400"
              >
                <a href={`#${spec.id}-application`} className="hover:text-cyan-300 transition-colors">
                  System &amp; Experiment
                </a>
                <a href={`#${spec.id}-workbench`} className="hover:text-cyan-300 transition-colors">
                  Theory Sandbox
                </a>
                <a href={`#${spec.id}-diagnostics`} className="hover:text-cyan-300 transition-colors">
                  Warnings
                </a>
                <a href={`#${spec.id}-metrics`} className="hover:text-cyan-300 transition-colors">
                  Numbers
                </a>
                <a href={`#${spec.id}-methods`} className="hover:text-cyan-300 transition-colors">
                  G. Methods
                </a>
                <a href={`#${spec.id}-theory`} className="hover:text-cyan-300 transition-colors">
                  Math Formulas
                </a>
                <a href={`#${spec.id}-notes`} className="hover:text-cyan-300 transition-colors">
                  Notes
                </a>
              </nav>
            )}
          </div>
        </div>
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

      {/* 2. Real-World Application Console + Custom Interactive Engineering Rig */}
      {showApplication && (
        <section id={`${spec.id}-application`} className="space-y-4 scroll-mt-16">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Cpu className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
              <h2 className="text-lg font-semibold text-slate-100">
                Engineering Application: {applicationTitleOverride ?? spec.applicationTitle}
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Compare Condition A vs. Condition B on live simulated data
            </span>
          </div>

          {applicationHeaderSlot}

          {activeBrief && <ApplicationBriefCard brief={activeBrief} />}

          {/* Custom Per-Investigator Visual System Rig (Parts C & F) */}
          {applicationWorkbench}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>D. Experiment Controls</span>
              </div>
              {applicationControls}
            </aside>
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {applicationBanner}
              {applicationPlots}
            </div>
          </div>
        </section>
      )}

      {/* 3. Theoretical Simulation Workbench */}
      {showTheory && (
        <section id={`${spec.id}-workbench`} className="space-y-4 scroll-mt-16">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <FlaskConical className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
              <h2 className="text-lg font-semibold text-slate-100">
                Theory Sandbox (Test Ideal Math Behavior)
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Repeatable random seeds · Drag to zoom · Download CSV or PNG
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Math Parameters
              </h3>
              {theoreticalControls}
            </aside>
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {theoreticalBanner}
              {theoreticalPlots}
            </div>
          </div>
        </section>
      )}

      {/* 4. Engineering Diagnostics, Before/After Verification & Structured Output Interpretation */}
      {alerts && (
        <div id={`${spec.id}-diagnostics`} className="scroll-mt-16">
          <EngineeringAlertsPanel
            alerts={alerts}
            onApplyAdjustment={onApplyAdjustment ? handleApplyWithBaseline : undefined}
            verification={verification}
          />
        </div>
      )}

      {(showApplication || showAnalysis) && (
        <>
          {/* Numerical Telemetry Table */}
          <section
            id={`${spec.id}-metrics`}
            className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3 scroll-mt-16"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Measured Numbers Side-by-Side
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Calculated directly from your current run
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

          {/* Section E: Explain the Results in Clear Student English (5 Core Questions) */}
          <section
            aria-label="Explain the Results"
            className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-5"
            data-testid="structured-interpretation-deck"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Lightbulb className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  E. Explain the Results
                </h2>
              </div>
              <span className="text-xs text-slate-400">
                Plain-English answers based directly on your live numbers
              </span>
            </div>

            <div className="bg-[#080D18] border border-cyan-500/30 rounded-md p-4 space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Direct Answer to Our Question
              </div>
              <p className="text-sm text-slate-50 font-medium leading-relaxed">{directAnswerText}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-sm leading-relaxed">
              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-cyan-300">01. What Happened?</div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {comparisonAnalysis.whatChanged}
                </p>
                <p className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  {interpretationText}
                </p>
              </div>

              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-sky-300">02. Why Did It Happen?</div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {comparisonAnalysis.whyItChanged}
                </p>
                <p className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  {comparisonAnalysis.mathProperty}
                </p>
              </div>

              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-300">03. Why Does It Matter?</div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {comparisonAnalysis.engineeringConclusion}
                </p>
              </div>

              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-amber-300">
                  04. What Should We Investigate Next?
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {comparisonAnalysis.whatToInvestigateNext ??
                    comparativeDecision?.sensitivityToChange ??
                    'Try changing one slider above (like noise strength, sample count, or window shape) and watch how the numbers change.'}
                </p>
              </div>

              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-teal-300">
                  05. What Should an Engineer Consider Doing?
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {comparisonAnalysis.whatEngineerShouldDo ??
                    (alerts && alerts.length > 0 && alerts[0].proposedAdjustment
                      ? `${alerts[0].proposedAdjustment.label}: ${alerts[0].proposedAdjustment.whyItHelps}`
                      : 'Keep the cleaner settings or try the Solve-It challenge in the workbench above to practice fixing an issue.')}
                </p>
              </div>

              <div className="bg-[#080D18] border border-slate-800 rounded-md p-4 space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">
                  Scope Limits (Keep in Mind)
                </div>
                <ul className="space-y-1 text-xs text-slate-400 list-disc pl-4 leading-relaxed">
                  {spec.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </>
      )}

      {showAnalysis && (
        <>
          <div id={`${spec.id}-outputs`} className="scroll-mt-16">
            <OutputExplanationsPanel outputs={intel.outputs} />
          </div>

          <div id={`${spec.id}-methods`} className="scroll-mt-16">
            <MethodComparisonGuide
              methods={intel.methods}
              comparativeDecision={comparativeDecision}
            />
          </div>

          <section
            id={`${spec.id}-theory`}
            className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 scroll-mt-16"
          >
            <EquationsGuideGrid
              equations={intel.equations}
              liveBindings={liveEquationBindings}
              theoreticalBackground={spec.theoreticalBackground}
            />
          </section>

          <TroubleshootingPanel items={intel.troubleshooting} />
        </>
      )}

      {/* Presenter Notes (Untouched spec.presenterNotes data) */}
      <section
        id={`${spec.id}-notes`}
        className="bg-[#0F1624] border border-slate-800 rounded-lg overflow-hidden scroll-mt-16"
      >
        <button
          type="button"
          onClick={() => setNotesOpen((v) => !v)}
          aria-expanded={notesOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-900/50 transition-colors"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Presenter Summary &amp; Speaking Notes ({investigatorName})
          </span>
          {notesOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {notesOpen && (
          <div className="px-5 pb-4 pt-2 border-t border-slate-800 space-y-2">
            <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-4 leading-relaxed">
              {spec.presenterNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};
