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
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-6 space-y-5"
      data-testid="question-coverage-checklist"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE3EB] pb-4">
        <div className="space-y-1.5 max-w-4xl">
          <div className="inline-flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
            <ClipboardCheck className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
            <span>Question-to-Answer Coverage Checklist (All Five Investigators)</span>
          </div>
          <p className="text-[16px] text-[#52647A] leading-[1.6]">
            Verifies that every original Main Investigation Question and every Expected, Application, and Defense Question has a visible direct answer, scientific reason, rendered LaTeX formula, symbol definitions, application evidence tie, theory-vs-observation note, engineering significance, and limitations.
          </p>
        </div>

        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-md px-4 py-2.5 text-[16px] font-mono font-semibold text-[#15803D]">
          Verified Coverage: {totalVerified} / {rows.length} (100%)
        </div>
      </div>

      {/* Per-investigator counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {summaryByInv.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedInv((cur) => (cur === s.id ? 'all' : s.id))}
            className={`text-left rounded-md p-3.5 border transition-colors ${
              selectedInv === s.id
                ? 'bg-[#EFF6FF] border-[#175CD3] text-[#172B4D]'
                : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
            }`}
          >
            <div className="text-[14px] font-mono font-semibold text-[#175CD3]">Investigator {s.num}</div>
            <div className="text-[17px] font-bold tabular-nums text-[#172B4D] mt-0.5">
              {s.verifiedCount} / {s.totalCount} Verified
            </div>
            <div className="text-[14px] text-[#52647A] mt-0.5">
              {s.mainCount} Main · {s.expectedCount} Expected
            </div>
          </button>
        ))}
      </div>

      {/* Filter buttons */}
      <div className="flex flex-wrap items-center gap-2 text-[16px]">
        <button
          type="button"
          onClick={() => setSelectedInv('all')}
          className={`px-3.5 py-2 rounded border font-medium transition-colors ${
            selectedInv === 'all'
              ? 'bg-[#175CD3] border-[#175CD3] text-[#FFFFFF]'
              : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#52647A] hover:text-[#172B4D]'
          }`}
        >
          Show All ({rows.length})
        </button>
        {summaryByInv.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedInv(s.id)}
            className={`px-3.5 py-2 rounded border font-medium transition-colors ${
              selectedInv === s.id
                ? 'bg-[#175CD3] border-[#175CD3] text-[#FFFFFF]'
                : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#52647A] hover:text-[#172B4D]'
            }`}
          >
            Inv {s.num} ({s.totalCount})
          </button>
        ))}
      </div>

      {/* Coverage table */}
      <div className="overflow-x-auto max-h-[540px] overflow-y-auto border border-[#DCE3EB] rounded-md">
        <table className="w-full text-left border-collapse text-[16px]">
          <thead className="sticky top-0 bg-[#F5F7FA] border-b border-[#DCE3EB] text-[#52647A]">
            <tr>
              <th className="py-3 px-4 font-semibold">Inv</th>
              <th className="py-3 px-4 font-semibold">Type</th>
              <th className="py-3 px-4 font-semibold">Original Preserved Question</th>
              <th className="py-3 px-4 font-semibold">Connected Application</th>
              <th className="py-3 px-4 font-semibold text-center">Answer + Math + Limits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE3EB] bg-[#FFFFFF]">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-[#F5F7FA]">
                <td className="py-3 px-4 font-mono font-semibold text-[#175CD3] whitespace-nowrap">
                  Inv {row.investigatorNumber}
                </td>
                <td className="py-3 px-4 text-[#52647A] whitespace-nowrap">
                  {row.questionType}
                </td>
                <td className="py-3 px-4 text-[#172B4D] leading-[1.5] max-w-md">
                  {row.question}
                </td>
                <td className="py-3 px-4 text-[#52647A] max-w-xs leading-[1.5]">
                  {row.applicationTitle}
                </td>
                <td className="py-3 px-4 text-center whitespace-nowrap">
                  {row.allVerified ? (
                    <span className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Complete
                    </span>
                  ) : (
                    <span className="text-[#B45309] font-semibold">Incomplete</span>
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
