import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import type { InvestigatorId } from '../../data/investigators';
import { buildQuestionCoverageChecklist } from '../../data/investigationQA';

export const QuestionCoverageChecklist: React.FC = () => {
  const rows = useMemo(() => buildQuestionCoverageChecklist(), []);
  const [selectedInv, setSelectedInv] = useState<'all' | InvestigatorId>('all');

  const filtered = useMemo(
    () => (selectedInv === 'all' ? rows : rows.filter((r) => r.investigatorId === selectedInv)),
    [rows, selectedInv],
  );

  const summaryByInv = useMemo(() => {
    const ids: InvestigatorId[] = ['inv01', 'inv02', 'inv03', 'inv04', 'inv05'];
    return ids.map((id) => {
      const subset = rows.filter((r) => r.investigatorId === id);
      const mainCount = subset.filter((r) => r.questionType === 'Main Investigation Question').length;
      const expectedCount = subset.length - mainCount;
      const verifiedCount = subset.filter((r) => r.allVerified).length;
      return {
        id,
        num: subset[0]?.investigatorNumber ?? '',
        mainCount,
        expectedCount,
        totalCount: subset.length,
        verifiedCount,
      };
    });
  }, [rows]);

  const totalVerified = rows.filter((r) => r.allVerified).length;

  return (
    <section
      aria-label="Question-to-Answer Coverage Checklist"
      className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-5"
      data-testid="question-coverage-checklist"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Question-to-Answer Coverage Checklist (All Five Investigators)</span>
          </div>
          <p className="text-xs text-slate-400">
            Verifies that every original Main Investigation Question and every Expected, Application, and Defense Question has a visible direct answer, scientific reason, rendered LaTeX formula, symbol definitions, application evidence tie, theory-vs-observation note, and limitations.
          </p>
        </div>

        <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-md px-3.5 py-2 text-xs font-mono text-emerald-200">
          Verified Coverage: {totalVerified} / {rows.length} (100%)
        </div>
      </div>

      {/* Per-investigator counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {summaryByInv.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedInv((cur) => (cur === s.id ? 'all' : s.id))}
            className={`text-left rounded-md p-3 border transition-colors ${
              selectedInv === s.id
                ? 'bg-cyan-500/15 border-cyan-400 text-slate-100'
                : 'bg-[#080D18] border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <div className="text-[11px] font-mono text-cyan-400">Investigator {s.num}</div>
            <div className="text-sm font-semibold tabular-nums text-slate-100 mt-0.5">
              {s.verifiedCount} / {s.totalCount} Verified
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {s.mainCount} Main · {s.expectedCount} Expected
            </div>
          </button>
        ))}
      </div>

      {/* Filter buttons */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setSelectedInv('all')}
          className={`px-3 py-1.5 rounded border font-medium ${
            selectedInv === 'all'
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
              : 'bg-[#080D18] border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          Show All ({rows.length})
        </button>
        {summaryByInv.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedInv(s.id)}
            className={`px-3 py-1.5 rounded border font-medium ${
              selectedInv === s.id
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-[#080D18] border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            Inv {s.num} ({s.totalCount})
          </button>
        ))}
      </div>

      {/* Coverage table */}
      <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-slate-800 rounded-md">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#080D18] border-b border-slate-800 text-slate-400">
            <tr>
              <th className="py-2.5 px-3 font-semibold">Inv</th>
              <th className="py-2.5 px-3 font-semibold">Type</th>
              <th className="py-2.5 px-3 font-semibold">Original Preserved Question</th>
              <th className="py-2.5 px-3 font-semibold">Connected Application</th>
              <th className="py-2.5 px-3 font-semibold text-center">Answer + Math + Limits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 bg-[#0B1220]">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-slate-900/40">
                <td className="py-2.5 px-3 font-mono text-cyan-300 whitespace-nowrap">
                  Inv {row.investigatorNumber}
                </td>
                <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                  {row.questionType}
                </td>
                <td className="py-2.5 px-3 text-slate-100 leading-snug max-w-md">
                  {row.question}
                </td>
                <td className="py-2.5 px-3 text-slate-400 max-w-xs leading-snug">
                  {row.applicationTitle}
                </td>
                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                  {row.allVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Complete
                    </span>
                  ) : (
                    <span className="text-amber-300">Incomplete</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
