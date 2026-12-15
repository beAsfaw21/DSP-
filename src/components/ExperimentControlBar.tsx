import React from 'react';
import { Download, Play, RotateCcw, Square } from 'lucide-react';
import { ExperimentStatus } from '../hooks/useExperimentState';

interface ExperimentControlBarProps {
  status: ExperimentStatus;
  runNumber: number;
  isDirty: boolean;
  autoRun: boolean;
  onToggleAutoRun: (next: boolean) => void;
  onRun: () => void;
  onCancel?: () => void;
  onRestoreDefaults: () => void;
  onExportJson: () => void;
  canCancel?: boolean;
  runLabel?: string;
}

export const ExperimentControlBar: React.FC<ExperimentControlBarProps> = ({
  status,
  runNumber,
  isDirty,
  autoRun,
  onToggleAutoRun,
  onRun,
  onCancel,
  onRestoreDefaults,
  onExportJson,
  canCancel = false,
  runLabel = 'Run Experiment',
}) => {
  const isRunning = status === 'running';

  return (
    <div className="pt-4 border-t border-[#DCE3EB] space-y-3">
      {/* Status readout (never hue-only; includes explicit label & run counter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
        <span
          role="status"
          aria-live="polite"
          className={`font-semibold ${
            isRunning
              ? 'text-[#175CD3]'
              : status === 'pending'
                ? 'text-[#B45309]'
                : status === 'cancelled'
                  ? 'text-[#B42318]'
                  : 'text-[#15803D]'
          }`}
        >
          {isRunning
            ? `Running Run #${runNumber + 1}...`
            : status === 'pending'
              ? `Pending changes (showing Run #${runNumber})`
              : status === 'cancelled'
                ? `Run cancelled (showing Run #${runNumber})`
                : `Current · Run #${runNumber}`}
        </span>

        <label className="inline-flex items-center gap-2 text-[16px] text-[#172B4D] font-medium cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoRun}
            onChange={(e) => onToggleAutoRun(e.target.checked)}
            className="w-4 h-4 rounded border-[#DCE3EB] accent-[#175CD3]"
          />
          <span>Auto-run</span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning}
          className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[17px] font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-60 ${
            isDirty || isRunning
              ? 'bg-[#175CD3] text-white hover:bg-[#144EB8]'
              : 'bg-[#EFF6FF] text-[#175CD3] border border-[#175CD3]/35 hover:bg-[#DBEAFE]'
          }`}
        >
          <Play className="w-4 h-4" aria-hidden="true" />
          {isRunning ? 'Running...' : runLabel}
        </button>

        {(canCancel || isRunning || isDirty) && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            title={isRunning ? 'Cancel active simulation' : 'Discard pending parameter changes'}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-[16px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#B45309]/40 rounded-md hover:border-[#B45309] transition-colors whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            {isRunning ? 'Cancel' : 'Revert'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRestoreDefaults}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[16px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Restore Defaults
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[16px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Export JSON
        </button>
      </div>
    </div>
  );
};

export const PendingResultsBanner: React.FC<{
  runNumber: number;
  onRun: () => void;
  onRevert?: () => void;
}> = ({ runNumber, onRun, onRevert }) => (
  <div
    role="status"
    className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFBEB] border border-[#B45309]/35 rounded-lg px-4 py-3 text-[17px] text-[#172B4D]"
  >
    <span>
      <strong className="font-semibold text-[#B45309]">Pending Parameter Changes:</strong>{' '}
      Visualizations and metrics reflect executed <span className="font-mono font-semibold">Run #{runNumber}</span> until recalculated.
    </span>
    <div className="flex items-center gap-2 shrink-0">
      {onRevert && (
        <button
          type="button"
          onClick={onRevert}
          className="px-3.5 py-1.5 text-[16px] font-medium text-[#B45309] bg-[#FFFFFF] border border-[#B45309]/40 rounded-md hover:border-[#B45309] whitespace-nowrap"
        >
          Revert
        </button>
      )}
      <button
        type="button"
        onClick={onRun}
        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[16px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] whitespace-nowrap"
      >
        <Play className="w-4 h-4" aria-hidden="true" />
        Run Now
      </button>
    </div>
  </div>
);

export const RunningResultsBanner: React.FC<{
  runNumber: number;
  label?: string;
  onCancel?: () => void;
}> = ({ runNumber, label = 'Computing simulation in background Web Worker…', onCancel }) => (
  <div
    role="status"
    aria-live="polite"
    className="flex flex-wrap items-center justify-between gap-3 bg-[#EFF6FF] border border-[#175CD3]/35 rounded-lg px-4 py-3 text-[17px] text-[#172B4D]"
  >
    <span>
      <strong className="font-semibold text-[#175CD3]">Running Run #{runNumber + 1}:</strong>{' '}
      {label}
    </span>
    {onCancel && (
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[16px] font-medium text-[#B45309] bg-[#FFFFFF] border border-[#B45309]/40 rounded-md hover:border-[#B45309] whitespace-nowrap"
      >
        <Square className="w-3.5 h-3.5" aria-hidden="true" />
        Cancel
      </button>
    )}
  </div>
);
