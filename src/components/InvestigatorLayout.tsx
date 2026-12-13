import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Presentation, RotateCcw } from 'lucide-react';
import { InvestigatorSpec } from '../data/investigators';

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
  applicationControls: React.ReactNode;
  applicationPlots: React.ReactNode;
  numericalRows: NumericalRow[];
  conditionALabel: string;
  conditionBLabel: string;
  comparisonAnalysis: ComparisonAnalysis;
  interpretationText: string;
  directAnswerText: string;
  disclaimer?: string;
  applicationTitleOverride?: string;
  applicationHeaderSlot?: React.ReactNode;
}

export const InvestigatorLayout: React.FC<InvestigatorLayoutProps> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
  onReset,
  theoreticalControls,
  theoreticalPlots,
  applicationControls,
  applicationPlots,
  numericalRows,
  conditionALabel,
  conditionBLabel,
  comparisonAnalysis,
  interpretationText,
  directAnswerText,
  disclaimer,
  applicationTitleOverride,
  applicationHeaderSlot,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [notesOpen, setNotesOpen] = useState(true);

  return (
    <div className="space-y-8 pb-12">
      {/* 1 & 2. Investigation Title & Investigator Name */}
      <header className="border-b border-slate-800 pb-6 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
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
            <span>{spec.applicationTitle}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
            {spec.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#0F172A] border border-slate-700 rounded-md hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Parameters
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
      </header>

      {disclaimer && (
        <div
          role="note"
          className="bg-amber-950/30 border border-amber-500/30 rounded-lg px-4 py-3 text-xs text-amber-200 leading-relaxed"
        >
          <strong className="font-semibold text-amber-300">Engineering Scope Notice: </strong>
          {disclaimer}
        </div>
      )}

      {/* 3, 4, 5. Real-World Problem, Specific Investigation Question, Research Objectives */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-[#0F1624] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Real-World Engineering Problem
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">{spec.problemStatement}</p>
          </div>
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Specific Investigation Question
            </h2>
            <p className="text-base font-medium text-slate-50 leading-snug">
              {spec.investigationQuestion}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Research Objectives & Expected Behavior
          </h2>
          <ul className="space-y-2 text-sm text-slate-200">
            {spec.objectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-cyan-400 mt-0.5 tabular-nums">
                  0{idx + 1}.
                </span>
                <span>{obj}</span>
              </li>
            ))}
          </ul>
          <div className="pt-3 border-t border-slate-800 space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Hypothesis
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">{spec.hypothesis}</p>
          </div>
        </div>
      </section>

      {/* 6 & 7. Theoretical Background & Mathematical Equations */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Theoretical Background & Mathematical Equations
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed max-w-4xl">
            {spec.theoreticalBackground}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          {spec.equations.map((eq) => (
            <div
              key={eq.label}
              className="bg-[#080D18] border border-slate-800/90 rounded-md p-3.5 space-y-1.5"
            >
              <div className="text-xs font-semibold text-cyan-300">{eq.label}</div>
              <div className="text-xs font-mono text-slate-100 break-words leading-relaxed">
                {eq.formula}
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">{eq.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 9 & 10. Interactive Theoretical Experiment */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-slate-800 pb-2">
          <h2 className="text-base font-semibold text-slate-100">
            Theoretical Simulation Workbench
          </h2>
          <span className="text-xs text-slate-400">
            Deterministic seeded computation · Live mathematical verification
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Theoretical Parameters
            </h3>
            {theoreticalControls}
          </aside>
          <div className="lg:col-span-8 space-y-4">{theoreticalPlots}</div>
        </div>
      </section>

      {/* 11, 13, 14. Interactive Real-World Application & Scenario Comparison */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-800 pb-2">
          <h2 className="text-base font-semibold text-slate-100">
            Real-World Application: {applicationTitleOverride ?? spec.applicationTitle}
          </h2>
          <span className="text-xs text-slate-400">
            Side-by-side Condition A vs. Condition B comparison
          </span>
        </div>

        {applicationHeaderSlot}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Operating Conditions & Controls
            </h3>
            {applicationControls}
          </aside>
          <div className="lg:col-span-8 space-y-4">{applicationPlots}</div>
        </div>
      </section>

      {/* 12. Numerical Results Comparison Table */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Computed Numerical Results
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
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
                  <td className="py-2.5 pl-4 text-slate-400 font-mono">{row.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 14 & 15. Scenario Comparison Breakdown & Interpretation */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Scenario Comparison Analysis
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-semibold text-cyan-300">What Changed</dt>
              <dd className="text-slate-200 mt-0.5 leading-relaxed">
                {comparisonAnalysis.whatChanged}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-cyan-300">Why It Changed</dt>
              <dd className="text-slate-200 mt-0.5 leading-relaxed">
                {comparisonAnalysis.whyItChanged}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-amber-300">Governing Mathematical Property</dt>
              <dd className="text-slate-200 mt-0.5 leading-relaxed">
                {comparisonAnalysis.mathProperty}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-emerald-300">Engineering Conclusion</dt>
              <dd className="text-slate-200 mt-0.5 leading-relaxed">
                {comparisonAnalysis.engineeringConclusion}
              </dd>
            </div>
          </dl>
        </div>

        {/* 15, 16, 17. Interpretation, Limitations, Direct Answer */}
        <div className="space-y-5">
          <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Interpretation of Observations
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">{interpretationText}</p>
          </div>

          <div className="bg-[#0F1624] border border-cyan-500/40 rounded-lg p-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Direct Answer to Investigation Question
            </h2>
            <p className="text-sm text-slate-50 font-medium leading-relaxed">{directAnswerText}</p>
          </div>

          <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Model Limitations & Assumptions
            </h2>
            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              {spec.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 18. Presenter Summary & Speaking Notes */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setNotesOpen((v) => !v)}
          aria-expanded={notesOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-900/50 transition-colors"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Presenter Summary & Speaking Notes ({investigatorName})
          </span>
          {notesOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
          )}
        </button>
        {notesOpen && (
          <div className="px-5 pb-4 pt-1 border-t border-slate-800 space-y-2">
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
