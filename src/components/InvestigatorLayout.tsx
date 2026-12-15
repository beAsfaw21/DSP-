import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Cpu,
  FlaskConical,
  HelpCircle,
  MessageSquareMore,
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

export type WorkspaceTabId =
  | 'application'
  | 'qa'
  | 'theory'
  | 'results'
  | 'additional';

const WORKSPACE_TABS: {
  id: WorkspaceTabId;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  { id: 'application', label: 'Application', icon: Cpu },
  { id: 'qa', label: 'Questions & Answers', icon: HelpCircle },
  { id: 'theory', label: 'Theory', icon: BookOpen },
  { id: 'results', label: 'Results & Analysis', icon: BarChart3 },
  { id: 'additional', label: 'Additional Questions', icon: MessageSquareMore },
];

const INVESTIGATOR_THEMES: Record<
  InvestigatorId,
  { accentText: string; accentBorder: string; domainTag: string; primaryAppTitle: string }
> = {
  inv01: {
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-500/40',
    domainTag: 'Audio, Electronic & Sensor Noise Generation',
    primaryAppTitle: 'Generate Noise and Listen to It',
  },
  inv02: {
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-500/40',
    domainTag: 'Image Noise, Camera Sensors & Sample Convergence',
    primaryAppTitle: 'Add Noise to a Photograph',
  },
  inv03: {
    accentText: 'text-teal-300',
    accentBorder: 'border-teal-500/40',
    domainTag: 'Audio Pitch, Speech, Vibration & Video Periodicity',
    primaryAppTitle: 'Detect Musical Pitch Using Autocorrelation',
  },
  inv04: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    domainTag: 'Audio Spectra, Interference & Frequency Analysis',
    primaryAppTitle: 'Identify Unwanted Sound Frequencies Using PSD',
  },
  inv05: {
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/40',
    domainTag: 'Image, Video, Audio & Wireless Digital Communication',
    primaryAppTitle: 'Send and Reconstruct an Image Through a Noisy Channel',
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
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('application');
  const [editingName, setEditingName] = useState(false);
  const [baselineSnapshot, setBaselineSnapshot] = useState<{
    adjustmentLabel: string;
    rows: NumericalRow[];
  } | null>(null);

  const tabRefs = useRef<Record<WorkspaceTabId, HTMLButtonElement | null>>({
    application: null,
    qa: null,
    theory: null,
    results: null,
    additional: null,
  });

  // Always default to Application tab when switching between investigators
  useEffect(() => {
    setActiveTab('application');
    setBaselineSnapshot(null);
  }, [spec.id]);

  const theme = INVESTIGATOR_THEMES[spec.id];
  const intel = INVESTIGATOR_INTELLIGENCE[spec.id];
  const qaSpec = INVESTIGATION_QA[spec.id];
  const briefEntries = Object.values(intel.applicationBriefs);
  const activeBrief =
    (activeAppBriefKey && intel.applicationBriefs[activeAppBriefKey]) || briefEntries[0];

  const headlineMetrics = useMemo(() => numericalRows.slice(0, 4), [numericalRows]);
  const activeAppTitle = applicationTitleOverride ?? activeBrief?.title ?? theme.primaryAppTitle;
  const activeAppPurpose = activeBrief?.practicalQuestion ?? spec.investigationQuestion;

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
        whatWeDid: `Compared ${conditionALabel} against ${conditionBLabel} inside ${activeAppTitle}.`,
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
      activeAppTitle,
      directAnswerText,
      comparisonAnalysis,
      interpretationText,
    ],
  );

  const handleWorkspaceTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % WORKSPACE_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = WORKSPACE_TABS.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = WORKSPACE_TABS[nextIdx].id;
      setActiveTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    }
  };

  const handleJumpToAppExperiment = (appKey: string) => {
    onSelectAppBriefKey?.(appKey);
    setActiveTab('application');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Compact Investigator Header */}
      <header className="border-b border-slate-800 pb-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1.5 max-w-4xl min-w-0">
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

            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
              {spec.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBaselineSnapshot(null);
                onReset();
              }}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#0F172A] border border-slate-700 rounded-md hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
              Present Investigation
            </button>
          </div>
        </div>

        {/* Standard 5-Tab Workspace Navigation (Application Selected by Default) */}
        <div
          role="tablist"
          aria-label={`Investigator ${spec.number} Workspace Tabs`}
          className="flex items-center gap-1.5 overflow-x-auto bg-[#0B1220] border border-slate-800 rounded-lg p-1.5"
        >
          {WORKSPACE_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`${spec.id}-workspace-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${spec.id}-workspace-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleWorkspaceTabKeyDown(e, idx)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  selected
                    ? 'bg-cyan-400 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* =====================================================================
          TAB 1 — APPLICATION (DEFAULT ACTIVE TAB; KEPT MOUNTED TO PRESERVE STATE)
         ===================================================================== */}
      <div
        id={`${spec.id}-workspace-panel-application`}
        role="tabpanel"
        aria-labelledby={`${spec.id}-workspace-tab-application`}
        data-testid={`workspace-panel-${spec.id}-application`}
        hidden={activeTab !== 'application'}
        className={activeTab === 'application' ? 'space-y-5' : 'hidden'}
      >
        {/* Prominent Application Banner + Secondary Application Domain Switcher */}
        <section className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-cyan-300">
                <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Interactive Application</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">
                  {conditionALabel} vs. {conditionBLabel}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-semibold text-slate-50 leading-snug">
                {activeAppTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
                {activeAppPurpose}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('qa')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 bg-[#080D18] border border-slate-700 rounded-md hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              View Investigation Q&amp;A
            </button>
          </div>

          {applicationHeaderSlot}
        </section>

        {/* Main Split Simulation Cockpit: Large Central Visual Stage + Clear Controls */}
        <section
          id={`${spec.id}-demo`}
          aria-label="Interactive Application Demonstration and Experimental Controls"
          className="bg-[#0A101D] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-5"
        >
          {/* Interactive Application Rig / Workbench */}
          {applicationWorkbench}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Parameter Controls Sidebar */}
            <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4 lg:sticky lg:top-18">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span>Application Controls</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {conditionALabel.split(' ')[0]} / {conditionBLabel.split(' ')[0]}
                </span>
              </div>
              {applicationControls}
            </aside>

            {/* Primary Media, Graphs, Plots & Live Outputs */}
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {applicationBanner}
              {applicationPlots}
            </div>
          </div>
        </section>

        {/* Live Telemetry & Plain-English Metric Explanations right below visualization */}
        <section
          aria-label="Live Results Summary and Metric Meanings"
          className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-semibold text-slate-100">
              Live Measured Outputs &amp; What They Show
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
            >
              Open Full Results &amp; Limitations →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {headlineMetrics.map((m) => (
              <div
                key={m.metric}
                className="bg-[#070B14] border border-slate-800 rounded-lg px-3.5 py-3 space-y-1.5 min-w-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-400 truncate">{m.metric}</span>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">{m.unit}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-0.5 font-mono tabular-nums">
                  <div className="min-w-0">
                    <div className="text-[10px] text-cyan-400 truncate">{conditionALabel}</div>
                    <div className="text-sm font-bold text-slate-100 truncate">{m.conditionA}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] text-amber-400 truncate">{conditionBLabel}</div>
                    <div className="text-sm font-bold text-amber-100 truncate">{m.conditionB}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs leading-relaxed">
            {(resultsEvidence?.items ?? []).slice(0, 3).map((item) => (
              <div
                key={item.metric}
                className="bg-[#080D18] border border-slate-800 rounded-md p-3.5 space-y-1.5"
              >
                <div className="font-semibold text-cyan-300">{item.metric}</div>
                <div className="font-mono tabular-nums text-[11px] text-slate-200">
                  {item.measuredValue}
                </div>
                <p className="text-slate-300">
                  <FormattedMathText text={item.engineeringMeaning} />
                </p>
              </div>
            ))}
          </div>

          {disclaimer && (
            <div
              role="note"
              className="bg-amber-950/20 border border-amber-500/30 rounded-md px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed"
            >
              <strong className="font-semibold text-amber-300">Scope Notice: </strong>
              {disclaimer}
            </div>
          )}
        </section>
      </div>

      {/* =====================================================================
          TAB 2 — QUESTIONS & ANSWERS
         ===================================================================== */}
      {activeTab === 'qa' && (
        <div
          id={`${spec.id}-workspace-panel-qa`}
          role="tabpanel"
          aria-labelledby={`${spec.id}-workspace-tab-qa`}
          data-testid={`workspace-panel-${spec.id}-qa`}
          className="space-y-6"
        >
          {onOpenUnifiedPresentation && (
            <div className="bg-[#0B1220] border border-emerald-500/40 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-200">
                <strong className="text-emerald-300">Unified 5th-Presenter Synthesis:</strong>{' '}
                Present all five investigations and real-world applications together from one slide deck.
              </span>
              <button
                type="button"
                onClick={onOpenUnifiedPresentation}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/50 rounded-md hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                Present Unified Project (All 5)
              </button>
            </div>
          )}

          <MainAndExpectedQaPanel
            investigatorId={spec.id}
            activeAppBriefKey={activeAppBriefKey}
            onSelectAppBriefKey={handleJumpToAppExperiment}
            conditionALabel={conditionALabel}
            conditionBLabel={conditionBLabel}
            numericalRows={numericalRows}
            directAnswerText={directAnswerText}
            comparisonAnalysis={comparisonAnalysis}
            alerts={alerts}
            onApplyAdjustment={onApplyAdjustment ? handleApplyWithBaseline : undefined}
          />
        </div>
      )}

      {/* =====================================================================
          TAB 3 — THEORY (NECESSARY CONCEPTS, LATEX EQUATIONS & MATH BENCHMARK)
         ===================================================================== */}
      {activeTab === 'theory' && (
        <div
          id={`${spec.id}-workspace-panel-theory`}
          role="tabpanel"
          aria-labelledby={`${spec.id}-workspace-tab-theory`}
          data-testid={`workspace-panel-${spec.id}-theory`}
          className="space-y-6"
        >
          <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5">
            <EquationsGuideGrid
              equations={intel.equations}
              liveBindings={liveEquationBindings}
              theoreticalBackground={spec.theoreticalBackground}
            />
          </section>

          <section
            id={`${spec.id}-workbench`}
            aria-label="Theoretical Benchmark Simulation"
            className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-100">
                <FlaskConical className={`w-4 h-4 ${theme.accentText} shrink-0`} aria-hidden="true" />
                <span>Ideal Process &amp; Distribution Verification Sandbox</span>
              </div>
              <span className="text-xs text-slate-400">
                Compare empirical estimates against closed-form mathematical laws
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Theoretical Parameters
                </h3>
                {theoreticalControls}
              </aside>
              <div className="lg:col-span-8 space-y-4 min-w-0">
                {theoreticalBanner}
                {theoreticalPlots}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 4 — RESULTS & ANALYSIS
         ===================================================================== */}
      {activeTab === 'results' && (
        <div
          id={`${spec.id}-workspace-panel-results`}
          role="tabpanel"
          aria-labelledby={`${spec.id}-workspace-tab-results`}
          data-testid={`workspace-panel-${spec.id}-results`}
          className="space-y-6"
        >
          {/* Full Numerical Comparison Table */}
          <section
            id={`${spec.id}-metrics`}
            aria-label="Live Results and Measurable Evidence"
            className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Experimental Results &amp; Theoretical Targets ({activeAppTitle})
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Calculated directly from active simulation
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

          <OutputExplanationsPanel outputs={intel.outputs} />

          {/* Engineering Interpretation & Practical Significance */}
          <section
            id={`${spec.id}-significance`}
            aria-label="Engineering Interpretation and Practical Significance"
            className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
              Engineering Interpretation &amp; Practical Significance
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

          {/* Method Selection, Trade-Offs & Limitations */}
          <section
            id={`${spec.id}-methods`}
            aria-label="Method Selection, Alternatives, and Limitations"
            className="space-y-5"
          >
            <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-emerald-300">
                  <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Method Selection, Trade-Offs &amp; Limitations</span>
                </div>
                {activeBrief && (
                  <span className="text-xs text-slate-400">Active Application: {activeAppTitle}</span>
                )}
              </div>

              {activeBrief && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-relaxed">
                  <div className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-1">
                    <div className="font-semibold text-slate-100">
                      Selected Technique &amp; Why Chosen
                    </div>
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

          {/* Concise Investigation Conclusion */}
          <section
            id={`${spec.id}-conclusion`}
            aria-label="Concise Investigation Conclusion"
            data-testid={`investigation-conclusion-${spec.id}`}
            className="bg-[#0F1624] border border-emerald-500/40 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Investigation Conclusion (Investigator {spec.number})</span>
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
      )}

      {/* =====================================================================
          TAB 5 — ADDITIONAL QUESTIONS (AUDIENCE & EXAMINER TECHNICAL DEFENSE)
         ===================================================================== */}
      {activeTab === 'additional' && (
        <div
          id={`${spec.id}-workspace-panel-additional`}
          role="tabpanel"
          aria-labelledby={`${spec.id}-workspace-tab-additional`}
          data-testid={`workspace-panel-${spec.id}-additional`}
        >
          <TechnicalDefensePanel investigatorId={spec.id} />
        </div>
      )}
    </div>
  );
};
