import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Presentation, RotateCcw } from 'lucide-react';
import { InvestigatorSpec } from '../data/investigators';
import { INVESTIGATOR_INTELLIGENCE } from '../data/investigatorIntelligence';
import {
  ComparativeDecision,
  EngineeringAlert,
  ProposedAdjustment,
} from '../dsp/engineeringIntelligence';
import { ApplicationBriefCard } from './engineering/ApplicationBriefCard';
import { EngineeringAlertsPanel } from './engineering/EngineeringAlertsPanel';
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
}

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

  const intel = INVESTIGATOR_INTELLIGENCE[spec.id];
  const briefEntries = Object.values(intel.applicationBriefs);
  const activeBrief =
    (activeAppBriefKey && intel.applicationBriefs[activeAppBriefKey]) || briefEntries[0];

  return (
    <div className="space-y-8 pb-12">
      {/* 1 & 2. Investigation Title, Investigator Name & Quick Section Jumps */}
      <header className="border-b border-slate-800 pb-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="space-y-2 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono text-cyan-400">Investigation {spec.number}</span>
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
                  className="text-slate-300 hover:text-cyan-300 underline decoration-slate-700 underline-offset-4 transition-colors"
                  title="Click to edit investigator name"
                >
                  {investigatorName}
                </button>
              )}
              <span aria-hidden="true">·</span>
              <span>{applicationTitleOverride ?? spec.applicationTitle}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
              {spec.title}
            </h1>
            <p className="text-sm sm:text-base text-cyan-200/95 leading-snug">
              {spec.investigationQuestion}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReset}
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

        {/* Concise Problem / Objectives / Hypothesis Strip + Quick Jump Links */}
        <div className="bg-[#0F1624] border border-slate-800 rounded-lg px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
              <strong className="text-slate-100 font-semibold">Problem Scope: </strong>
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

          <nav
            aria-label="Investigation sections"
            className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400"
          >
            <span className="text-slate-500 font-medium">Jump to:</span>
            <a href={`#${spec.id}-workbench`} className="hover:text-cyan-300 transition-colors">
              Theoretical Lab
            </a>
            <a href={`#${spec.id}-application`} className="hover:text-cyan-300 transition-colors">
              Engineering Application
            </a>
            <a href={`#${spec.id}-diagnostics`} className="hover:text-cyan-300 transition-colors">
              Diagnostics &amp; Alerts
            </a>
            <a href={`#${spec.id}-metrics`} className="hover:text-cyan-300 transition-colors">
              Numerical Results
            </a>
            <a href={`#${spec.id}-outputs`} className="hover:text-cyan-300 transition-colors">
              Output Guide
            </a>
            <a href={`#${spec.id}-methods`} className="hover:text-cyan-300 transition-colors">
              Methods &amp; Decision
            </a>
            <a href={`#${spec.id}-theory`} className="hover:text-cyan-300 transition-colors">
              Equations
            </a>
            <a href={`#${spec.id}-notes`} className="hover:text-cyan-300 transition-colors">
              Presenter Notes
            </a>
          </nav>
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

      {/* 9 & 10. Interactive Theoretical Experiment */}
      <section id={`${spec.id}-workbench`} className="space-y-4 scroll-mt-16">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2.5">
          <h2 className="text-lg font-semibold text-slate-100">
            Theoretical Simulation Workbench
          </h2>
          <span className="text-xs text-slate-400">
            Deterministic seeded computation · Drag-to-zoom &amp; CSV/PNG export on plots
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Theoretical Parameters
            </h3>
            {theoreticalControls}
          </aside>
          <div className="lg:col-span-8 space-y-4">
            {theoreticalBanner}
            {theoreticalPlots}
          </div>
        </div>
      </section>

      {/* 11, 13, 14. Interactive Real-World Application & Scenario Comparison */}
      <section id={`${spec.id}-application`} className="space-y-4 scroll-mt-16">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2.5">
          <h2 className="text-lg font-semibold text-slate-100">
            Real-World Application: {applicationTitleOverride ?? spec.applicationTitle}
          </h2>
          <span className="text-xs text-slate-400">
            Side-by-side Condition A vs. Condition B comparison
          </span>
        </div>

        {applicationHeaderSlot}

        {activeBrief && <ApplicationBriefCard brief={activeBrief} />}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Operating Conditions &amp; Controls
            </h3>
            {applicationControls}
          </aside>
          <div className="lg:col-span-8 space-y-4">
            {applicationBanner}
            {applicationPlots}
          </div>
        </div>
      </section>

      {/* Part 5. Engineering Warnings & Recommendations Engine */}
      {alerts && (
        <div id={`${spec.id}-diagnostics`} className="scroll-mt-16">
          <EngineeringAlertsPanel alerts={alerts} onApplyAdjustment={onApplyAdjustment} />
        </div>
      )}

      {/* 12. Numerical Results Comparison Table */}
      <section
        id={`${spec.id}-metrics`}
        className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3 scroll-mt-16"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Computed Numerical Results
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs">
                <th className="py-2.5 pr-4 font-semibold">Metric</th>
                <th className="py-2.5 px-4 font-semibold">Theoretical / Reference</th>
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

      {/* 14, 15, 16, 17. Scenario Comparison Breakdown, Interpretation, Direct Answer & Limitations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Scenario Comparison Analysis
          </h2>
          <dl className="divide-y divide-slate-800/80 text-sm">
            <div className="pb-3">
              <dt className="text-xs font-semibold text-cyan-300">What Changed</dt>
              <dd className="text-slate-200 mt-1 leading-relaxed">
                {comparisonAnalysis.whatChanged}
              </dd>
            </div>
            <div className="py-3">
              <dt className="text-xs font-semibold text-cyan-300">Why It Changed</dt>
              <dd className="text-slate-200 mt-1 leading-relaxed">
                {comparisonAnalysis.whyItChanged}
              </dd>
            </div>
            <div className="py-3">
              <dt className="text-xs font-semibold text-amber-300">Governing Mathematical Property</dt>
              <dd className="text-slate-200 mt-1 leading-relaxed">
                {comparisonAnalysis.mathProperty}
              </dd>
            </div>
            <div className="pt-3">
              <dt className="text-xs font-semibold text-emerald-300">Engineering Conclusion</dt>
              <dd className="text-slate-200 mt-1 leading-relaxed">
                {comparisonAnalysis.engineeringConclusion}
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 divide-y divide-slate-800/80 space-y-4">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Dynamic Interpretation of Observations
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">{interpretationText}</p>
          </div>

          <div className="pt-4 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
              Direct Answer to Investigation Question
            </h2>
            <p className="text-sm text-slate-50 font-medium leading-relaxed">{directAnswerText}</p>
          </div>

          <div className="pt-4 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Model Limitations &amp; Assumptions
            </h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300 list-disc pl-4 leading-relaxed">
              {spec.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Part 2. Detailed Output Explanations */}
      <div id={`${spec.id}-outputs`} className="scroll-mt-16">
        <OutputExplanationsPanel outputs={intel.outputs} />
      </div>

      {/* Part 3 & Part 7. Method Selection, Alternatives & Comparative Engineering Decision */}
      <div id={`${spec.id}-methods`} className="scroll-mt-16">
        <MethodComparisonGuide
          methods={intel.methods}
          comparativeDecision={comparativeDecision}
        />
      </div>

      {/* Part 1. Rich Mathematical Equations & Live Values */}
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

      {/* Part 6. Engineering Troubleshooting & Method Improvement */}
      <TroubleshootingPanel items={intel.troubleshooting} />

      {/* 18. Presenter Summary & Speaking Notes (Untouched presenterNotes data) */}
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
