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
import { INVESTIGATORS, InvestigatorId, InvestigatorSpec } from '../data/investigators';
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
    accentText: 'text-[#175CD3]',
    accentBorder: 'border-[#175CD3]/35',
    domainTag: 'Audio, Electronic & Sensor Noise Generation',
    primaryAppTitle: 'Generate Noise and Listen to It',
  },
  inv02: {
    accentText: 'text-[#15803D]',
    accentBorder: 'border-[#15803D]/35',
    domainTag: 'Image Noise, Camera Sensors & Sample Convergence',
    primaryAppTitle: 'Add Noise to a Photograph',
  },
  inv03: {
    accentText: 'text-[#175CD3]',
    accentBorder: 'border-[#175CD3]/35',
    domainTag: 'Audio Pitch, Speech, Vibration & Video Periodicity',
    primaryAppTitle: 'Detect Musical Pitch Using Autocorrelation',
  },
  inv04: {
    accentText: 'text-[#175CD3]',
    accentBorder: 'border-[#175CD3]/35',
    domainTag: 'Audio Spectra, Interference & Frequency Analysis',
    primaryAppTitle: 'Identify Unwanted Sound Frequencies Using PSD',
  },
  inv05: {
    accentText: 'text-[#175CD3]',
    accentBorder: 'border-[#175CD3]/35',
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
  executedSettingsSummary?: string;
  limitationsExtra?: string[];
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
  executedSettingsSummary,
  limitationsExtra,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('application');
  const [qaScopeInv, setQaScopeInv] = useState<'all' | InvestigatorId>(spec.id);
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

  // Always default to Application tab and active investigator Q&A when switching investigators
  useEffect(() => {
    setActiveTab('application');
    setQaScopeInv(spec.id);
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
    <div className="space-y-6 pb-12">
      {/* Compact Investigator Header */}
      <header className="border-b border-[#DCE3EB] pb-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 max-w-4xl min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 text-[16px] text-[#52647A]">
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
                  className="inline-flex items-center gap-2"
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
                    className="bg-[#FFFFFF] border border-[#175CD3] rounded px-2.5 py-1 text-[16px] text-[#172B4D] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="text-[16px] text-[#175CD3] hover:underline font-semibold px-1.5 py-0.5"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="text-[#172B4D] font-medium hover:text-[#175CD3] underline decoration-[#DCE3EB] underline-offset-4 transition-colors"
                  title="Click to edit investigator name"
                >
                  {investigatorName}
                </button>
              )}
              <span aria-hidden="true">·</span>
              <span>{theme.domainTag}</span>
            </div>

            <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#172B4D] leading-tight">
              {spec.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBaselineSnapshot(null);
                onReset();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-[16px] sm:text-[17px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset
            </button>
            {onOpenUnifiedPresentation && (
              <button
                type="button"
                onClick={onOpenUnifiedPresentation}
                className="inline-flex items-center gap-2 px-4 py-2 text-[16px] sm:text-[17px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-[#15803D]/35 rounded-md hover:bg-[#DCFCE7] transition-colors whitespace-nowrap shrink-0"
              >
                <Presentation className="w-4 h-4" aria-hidden="true" />
                Present Unified Project (All 5)
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPresentation}
              className="inline-flex items-center gap-2 px-4 py-2 text-[16px] sm:text-[17px] font-semibold text-white bg-[#175CD3] rounded-md hover:bg-[#144EB8] shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-4 h-4" aria-hidden="true" />
              Present Investigation
            </button>
          </div>
        </div>

        {/* Standard 5-Tab Workspace Navigation (Application Selected by Default) */}
        <div
          role="tablist"
          aria-label={`Investigator ${spec.number} Workspace Tabs`}
          className="flex items-center gap-1.5 overflow-x-auto bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-1.5"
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
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-[16px] sm:text-[17px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
                  selected
                    ? 'bg-[#175CD3] text-white shadow-xs'
                    : 'text-[#172B4D] hover:bg-[#FFFFFF] hover:text-[#175CD3]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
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
        className={activeTab === 'application' ? 'space-y-6' : 'hidden'}
      >
        {/* Prominent Application Banner + Secondary Application Domain Switcher */}
        <section className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[16px] font-mono font-semibold text-[#175CD3]">
                <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Interactive Application</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#52647A] font-sans font-medium">
                  {conditionALabel} vs. {conditionBLabel}
                </span>
              </div>
              <h2 className="text-[23px] sm:text-[26px] font-semibold text-[#172B4D] leading-snug">
                {activeAppTitle}
              </h2>
              <p className="text-[17px] sm:text-[18px] text-[#52647A] leading-[1.6] max-w-4xl">
                {activeAppPurpose}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('qa')}
              className="inline-flex items-center gap-2 px-4 py-2 text-[16px] font-semibold text-[#175CD3] bg-[#F5F7FA] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#EFF6FF] transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
            >
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
              View Investigation Q&amp;A
            </button>
          </div>

          {applicationHeaderSlot}
        </section>

        {/* Main Split Simulation Cockpit: Large Central Visual Stage + Clear Controls */}
        <section
          id={`${spec.id}-demo`}
          aria-label="Interactive Application Demonstration and Experimental Controls"
          className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 sm:p-6 space-y-6 shadow-xs"
        >
          {/* Interactive Application Rig / Workbench */}
          {applicationWorkbench}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Parameter Controls Sidebar */}
            <aside className="lg:col-span-4 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-4 lg:sticky lg:top-20">
              <div className="flex items-center justify-between gap-2 border-b border-[#DCE3EB] pb-3">
                <div className="flex items-center gap-2 text-[16px] font-semibold uppercase tracking-wider text-[#172B4D]">
                  <Sliders className="w-4 h-4 text-[#175CD3] shrink-0" aria-hidden="true" />
                  <span>Application Controls</span>
                </div>
                <span className="text-[15px] font-mono text-[#52647A]">
                  {conditionALabel.split(' ')[0]} / {conditionBLabel.split(' ')[0]}
                </span>
              </div>
              {applicationControls}
            </aside>

            {/* Primary Media, Graphs, Plots & Live Outputs */}
            <div className="lg:col-span-8 space-y-5 min-w-0">
              {executedSettingsSummary && (
                <div
                  data-testid={`executed-settings-${spec.id}`}
                  className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg px-4 py-2.5 text-[15px] text-[#172B4D] flex flex-wrap items-center gap-x-2 gap-y-1"
                >
                  <span className="font-semibold text-[#175CD3] uppercase tracking-wider text-[13px]">
                    Active Executed Settings:
                  </span>
                  <span className="font-mono text-[14px] text-[#172B4D]">{executedSettingsSummary}</span>
                </div>
              )}
              {applicationBanner}
              {applicationPlots}
            </div>
          </div>
        </section>

        {/* Live Telemetry & Plain-English Metric Explanations right below visualization */}
        <section
          aria-label="Live Results Summary and Metric Meanings"
          className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3EB] pb-3">
            <h3 className="text-[20px] sm:text-[22px] font-semibold text-[#172B4D]">
              Live Measured Outputs &amp; What They Show
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              className="text-[16px] font-semibold text-[#175CD3] hover:underline transition-colors"
            >
              Open Full Results &amp; Limitations →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {headlineMetrics.map((m) => (
              <div
                key={m.metric}
                className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3.5 space-y-2 min-w-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[16px] font-semibold text-[#172B4D] truncate">{m.metric}</span>
                  <span className="text-[15px] font-mono text-[#52647A] shrink-0">{m.unit}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1 font-mono tabular-nums">
                  <div className="min-w-0">
                    <div className="text-[14px] text-[#175CD3] font-sans font-semibold truncate">
                      {conditionALabel}
                    </div>
                    <div className="text-[18px] font-bold text-[#172B4D] truncate">{m.conditionA}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] text-[#B45309] font-sans font-semibold truncate">
                      {conditionBLabel}
                    </div>
                    <div className="text-[18px] font-bold text-[#B45309] truncate">{m.conditionB}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-[17px] leading-[1.6]">
            {(resultsEvidence?.items ?? []).slice(0, 3).map((item) => (
              <div
                key={item.metric}
                className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2"
              >
                <div className="font-semibold text-[#175CD3] text-[18px]">{item.metric}</div>
                <div className="font-mono tabular-nums text-[16px] font-semibold text-[#172B4D]">
                  {item.measuredValue}
                </div>
                <p className="text-[#52647A]">
                  <FormattedMathText text={item.engineeringMeaning} />
                </p>
              </div>
            ))}
          </div>

          {disclaimer && (
            <div
              role="note"
              className="bg-[#FFFBEB] border border-[#B45309]/30 rounded-lg px-4 py-3 text-[17px] text-[#172B4D] leading-[1.6]"
            >
              <strong className="font-semibold text-[#B45309]">Scope Notice: </strong>
              {disclaimer}
            </div>
          )}
        </section>

        {/* Prominent Visible Limitations & Conditions right on Tab 1 */}
        <section
          id={`${spec.id}-limitations-conditions`}
          aria-label="Limitations and Conditions"
          data-testid={`limitations-conditions-${spec.id}`}
          className="bg-[#FFFBEB] border border-[#B45309]/35 rounded-xl p-5 sm:p-6 space-y-3 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B45309]/20 pb-2.5">
            <h3 className="text-[19px] sm:text-[21px] font-semibold text-[#B45309]">
              Limitations and Conditions ({activeAppTitle})
            </h3>
            <span className="text-[15px] font-mono text-[#52647A]">
              Investigator {spec.number} · Conditions &amp; Method Assumptions
            </span>
          </div>
          <ul className="space-y-1.5 text-[16px] sm:text-[17px] text-[#172B4D] list-disc pl-5 leading-[1.6]">
            {spec.limitations.map((lim, i) => (
              <li key={`spec-${i}`}>{lim}</li>
            ))}
            {activeBrief && <li key="brief-lim">{activeBrief.limitations}</li>}
            {(limitationsExtra ?? []).map((extra, i) => (
              <li key={`extra-${i}`} className="font-medium">
                {extra}
              </li>
            ))}
          </ul>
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
            <div className="bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[17px]">
              <span className="text-[#172B4D]">
                <strong className="text-[#15803D]">Unified 5th-Presenter Synthesis:</strong>{' '}
                Present all five investigations and real-world applications together from one slide deck.
              </span>
              <button
                type="button"
                onClick={onOpenUnifiedPresentation}
                className="inline-flex items-center gap-2 px-4 py-2 text-[16px] font-semibold text-[#15803D] bg-[#FFFFFF] border border-[#15803D]/40 rounded-md hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
              >
                <Presentation className="w-4 h-4" aria-hidden="true" />
                Present Unified Project (All 5)
              </button>
            </div>
          )}

          {spec.id === 'inv05' && (
            <div
              data-testid="inv05-all-qa-switcher"
              className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
            >
              <div className="space-y-0.5">
                <div className="text-[17px] font-semibold text-[#172B4D]">
                  Investigator 05 &amp; Unified All-Five Q&amp;A Scope
                </div>
                <p className="text-[15px] text-[#52647A]">
                  Browse Investigator 05&apos;s live Q&amp;A or inspect complete Q&amp;As for Investigators 01–04 directly here.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[15px]">
                {INVESTIGATORS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setQaScopeInv(item.id)}
                    className={`px-3 py-1.5 rounded-md border font-semibold transition-colors ${
                      qaScopeInv === item.id
                        ? 'bg-[#175CD3] border-[#175CD3] text-white'
                        : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                    }`}
                  >
                    {item.id === 'inv05' ? 'Inv 05 (Live)' : `Inv ${item.number}`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setQaScopeInv('all')}
                  className={`px-3 py-1.5 rounded-md border font-semibold transition-colors ${
                    qaScopeInv === 'all'
                      ? 'bg-[#15803D] border-[#15803D] text-white'
                      : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#15803D]'
                  }`}
                >
                  All 5 (01–05)
                </button>
              </div>
            </div>
          )}

          {(qaScopeInv === 'all'
            ? INVESTIGATORS.map((item) => item.id)
            : [spec.id === 'inv05' ? qaScopeInv : spec.id]
          ).map((targetInvId) => {
            const isCurrentLive = targetInvId === spec.id;
            const targetSpec = INVESTIGATORS.find((item) => item.id === targetInvId)!;
            const targetQa = INVESTIGATION_QA[targetInvId];
            return (
              <div key={targetInvId} className="space-y-4">
                {!isCurrentLive && (
                  <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg px-4 py-3 text-[16px] text-[#172B4D] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-[#175CD3]">Investigator {targetSpec.number}:</strong>{' '}
                      {targetSpec.title}
                    </span>
                    <span className="text-[14px] font-mono text-[#52647A]">
                      1 Main + {targetQa.expectedQuestions.length} Expected Questions
                    </span>
                  </div>
                )}
                <MainAndExpectedQaPanel
                  investigatorId={targetInvId}
                  activeAppBriefKey={isCurrentLive ? activeAppBriefKey : undefined}
                  onSelectAppBriefKey={isCurrentLive ? handleJumpToAppExperiment : undefined}
                  conditionALabel={isCurrentLive ? conditionALabel : 'Theoretical Model'}
                  conditionBLabel={isCurrentLive ? conditionBLabel : 'Simulation Evidence'}
                  numericalRows={isCurrentLive ? numericalRows : []}
                  directAnswerText={isCurrentLive ? directAnswerText : targetQa.main.directAnswer}
                  comparisonAnalysis={
                    isCurrentLive
                      ? comparisonAnalysis
                      : {
                          whatChanged: targetQa.main.theoryVsObservation,
                          whyItChanged: targetQa.main.scientificReason,
                          mathProperty: targetQa.main.formulaCaption,
                          engineeringConclusion: targetQa.finalConclusion,
                        }
                  }
                  alerts={isCurrentLive ? alerts : undefined}
                  onApplyAdjustment={
                    isCurrentLive && onApplyAdjustment ? handleApplyWithBaseline : undefined
                  }
                />
              </div>
            );
          })}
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
          <section className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 shadow-xs">
            <EquationsGuideGrid
              equations={intel.equations}
              liveBindings={liveEquationBindings}
              theoreticalBackground={spec.theoreticalBackground}
            />
          </section>

          <section
            id={`${spec.id}-workbench`}
            aria-label="Theoretical Benchmark Simulation"
            className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3EB] pb-3">
              <div className="inline-flex items-center gap-2 text-[22px] font-semibold text-[#172B4D]">
                <FlaskConical className={`w-5 h-5 ${theme.accentText} shrink-0`} aria-hidden="true" />
                <span>Ideal Process &amp; Distribution Verification Sandbox</span>
              </div>
              <span className="text-[16px] text-[#52647A]">
                Compare empirical estimates against closed-form mathematical laws
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <aside className="lg:col-span-4 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-5 space-y-4">
                <h3 className="text-[18px] font-semibold uppercase tracking-wider text-[#172B4D]">
                  Theoretical Parameters
                </h3>
                {theoreticalControls}
              </aside>
              <div className="lg:col-span-8 space-y-5 min-w-0">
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
            className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
                Experimental Results &amp; Theoretical Targets ({activeAppTitle})
              </h2>
              <span className="text-[16px] font-mono text-[#52647A]">
                Calculated directly from active simulation
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[17px]">
                <thead>
                  <tr className="border-b border-[#DCE3EB] text-[#52647A] text-[16px]">
                    <th className="py-3 pr-4 font-semibold">Measurement</th>
                    <th className="py-3 px-4 font-semibold">Target / Expected</th>
                    <th className="py-3 px-4 font-semibold text-[#175CD3]">{conditionALabel}</th>
                    <th className="py-3 px-4 font-semibold text-[#B45309]">{conditionBLabel}</th>
                    <th className="py-3 pl-4 font-semibold">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EB]">
                  {numericalRows.map((row) => (
                    <tr key={row.metric} className="hover:bg-[#F5F7FA]">
                      <td className="py-3 pr-4 font-medium text-[#172B4D]">{row.metric}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#52647A]">
                        {row.theoretical}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold tabular-nums text-[#175CD3]">
                        {row.conditionA}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold tabular-nums text-[#B45309]">
                        {row.conditionB}
                      </td>
                      <td className="py-3 pl-4 text-[#52647A] font-mono text-[16px]">{row.unit}</td>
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
            className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
          >
            <h2 className="text-[22px] sm:text-[24px] font-semibold text-[#172B4D]">
              Engineering Interpretation &amp; Practical Significance
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-[17px] sm:text-[18px] leading-[1.65]">
              <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-5 space-y-2">
                <div className="font-semibold text-[#175CD3] text-[16px] uppercase tracking-wider">
                  Engineering Interpretation
                </div>
                <p className="text-[#172B4D]">
                  <FormattedMathText text={qaSpec.engineeringInterpretation} />
                </p>
              </div>
              <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-5 space-y-2">
                <div className="font-semibold text-[#15803D] text-[16px] uppercase tracking-wider">
                  Practical Real-World Significance
                </div>
                <p className="text-[#172B4D]">
                  <FormattedMathText text={qaSpec.practicalSignificance} />
                </p>
              </div>
            </div>

            {comparativeDecision && (
              <div
                className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-5 space-y-2.5"
                data-testid="comparative-engineering-decision"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[19px] font-semibold text-[#175CD3]">
                    Active Comparison Verdict
                  </h3>
                  <span className="text-[16px] font-mono font-semibold text-[#B45309]">
                    Goal: {comparativeDecision.objective}
                  </span>
                </div>
                <p className="text-[18px] text-[#172B4D] font-semibold leading-[1.6]">
                  {comparativeDecision.winnerLabel}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#175CD3]/20 text-[17px] text-[#52647A]">
                  <div>
                    <strong className="text-[#172B4D]">Supporting Numbers: </strong>
                    <span className="font-mono tabular-nums text-[#172B4D]">
                      {comparativeDecision.supportingMetrics}
                    </span>
                  </div>
                  <div>
                    <strong className="text-[#172B4D]">Parameter Sensitivity: </strong>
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
            className="space-y-6"
          >
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3EB] pb-3">
                <div className="inline-flex items-center gap-2 text-[22px] font-semibold text-[#15803D]">
                  <Scale className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Method Selection, Trade-Offs &amp; Limitations</span>
                </div>
                {activeBrief && (
                  <span className="text-[16px] text-[#52647A]">Active Application: {activeAppTitle}</span>
                )}
              </div>

              {activeBrief && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[17px] leading-[1.6]">
                  <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                    <div className="font-semibold text-[#172B4D] text-[18px]">
                      Selected Technique &amp; Why Chosen
                    </div>
                    <p className="text-[#175CD3] font-semibold">{activeBrief.selectedTechnique}</p>
                    <p className="text-[#52647A]">{activeBrief.techniqueRationale}</p>
                  </div>
                  <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                    <div className="font-semibold text-[#B45309] text-[18px]">
                      Why Not Alternatives First?
                    </div>
                    <p className="text-[#52647A]">{activeBrief.whyNotAlternatives}</p>
                    <p className="text-[#15803D] pt-1">
                      <strong>When another method wins: </strong>
                      <span className="text-[#172B4D]">{activeBrief.whenAlternativesBetter}</span>
                    </p>
                  </div>
                </div>
              )}

              {activeBrief && activeBrief.solutionComparison.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[17px] leading-[1.6]">
                  {activeBrief.solutionComparison.map((sol) => (
                    <article
                      key={sol.option}
                      className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-2.5"
                    >
                      <h3 className="text-[19px] font-semibold text-[#175CD3]">{sol.option}</h3>
                      <div>
                        <strong className="text-[#15803D] block mb-0.5">Pros:</strong>
                        <p className="text-[#172B4D]">
                          <FormattedMathText text={sol.pros} />
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[#DCE3EB]">
                        <strong className="text-[#B45309] block mb-0.5">Cons:</strong>
                        <p className="text-[#52647A]">
                          <FormattedMathText text={sol.cons} />
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <div className="bg-[#FFFBEB] border border-[#B45309]/30 rounded-lg p-5 space-y-2 text-[17px]">
                <div className="font-semibold text-[#B45309] uppercase tracking-wider text-[16px]">
                  Method &amp; Model Limitations
                </div>
                <ul className="space-y-1.5 text-[#172B4D] list-disc pl-5 leading-[1.6]">
                  {spec.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                  {activeBrief && <li>{activeBrief.limitations}</li>}
                  {(limitationsExtra ?? []).map((extra, i) => (
                    <li key={`extra-${i}`}>{extra}</li>
                  ))}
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
            className="bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl p-6 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#15803D]/25 pb-3">
              <div className="inline-flex items-center gap-2 text-[22px] font-semibold text-[#15803D]">
                <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Investigation Conclusion (Investigator {spec.number})</span>
              </div>
              <span className="text-[16px] font-mono text-[#52647A]">
                Verified against live run &amp; governing theory
              </span>
            </div>

            <p className="text-[18px] text-[#172B4D] leading-[1.65] font-medium">
              <FormattedMathText text={qaSpec.finalConclusion} />
            </p>

            {resolvedFinalAnswer.supportingFormulaLatex && (
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[#172B4D] overflow-x-auto">
                  <MathFormula
                    tex={resolvedFinalAnswer.supportingFormulaLatex}
                    ariaLabel={resolvedFinalAnswer.supportingFormulaCaption}
                  />
                </div>
                {resolvedFinalAnswer.supportingFormulaCaption && (
                  <p className="text-[16px] text-[#52647A] sm:text-right max-w-md">
                    {resolvedFinalAnswer.supportingFormulaCaption}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[17px] leading-[1.6]">
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                <div className="font-semibold text-[#175CD3] text-[18px]">What Active Run Observed</div>
                <p className="text-[#172B4D]">
                  <FormattedMathText text={resolvedFinalAnswer.whatWeObserved} />
                </p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                <div className="font-semibold text-[#15803D] text-[18px]">Engineering Recommendation</div>
                <p className="text-[#172B4D]">
                  <FormattedMathText text={resolvedFinalAnswer.recommendation} />
                </p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
                <div className="font-semibold text-[#172B4D] text-[18px]">Live Takeaway</div>
                <p className="text-[#52647A]">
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
