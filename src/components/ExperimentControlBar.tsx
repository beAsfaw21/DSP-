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
    <div className="pt-3 border-t border-slate-800 space-y-2.5">
      {/* Status readout (never hue-only; includes explicit label & run counter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span
          role="status"
          aria-live="polite"
          className={`font-medium ${
            isRunning
              ? 'text-cyan-300'
              : status === 'pending'
                ? 'text-amber-300'
                : status === 'cancelled'
                  ? 'text-rose-300'
                  : 'text-emerald-300'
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

        <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoRun}
            onChange={(e) => onToggleAutoRun(e.target.checked)}
            className="rounded border-slate-600 bg-slate-900"
          />
          <span>Auto-run</span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-60 ${
            isDirty || isRunning
              ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              : 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/30'
          }`}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          {isRunning ? 'Running...' : runLabel}
        </button>

        {(canCancel || isRunning || isDirty) && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            title={isRunning ? 'Cancel active simulation' : 'Discard pending parameter changes'}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-amber-200 bg-[#080D18] border border-amber-500/40 rounded-md hover:border-amber-400 transition-colors whitespace-nowrap"
          >
            <Square className="w-3 h-3" aria-hidden="true" />
            {isRunning ? 'Cancel' : 'Revert'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRestoreDefaults}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          Restore Defaults
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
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
    className="flex flex-wrap items-center justify-between gap-3 bg-amber-950/35 border border-amber-500/40 rounded-lg px-3.5 py-2 text-xs text-amber-200"
  >
    <span>
      <strong className="font-semibold text-amber-300">Pending Parameter Changes:</strong>{' '}
      Visualizations and metrics reflect executed <span className="font-mono">Run #{runNumber}</span> until recalculated.
    </span>
    <div className="flex items-center gap-2 shrink-0">
      {onRevert && (
        <button
          type="button"
          onClick={onRevert}
          className="px-2.5 py-1 text-[11px] font-medium text-amber-200 border border-amber-500/40 rounded hover:border-amber-300 whitespace-nowrap"
        >
          Revert
        </button>
      )}
      <button
        type="button"
        onClick={onRun}
        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-cyan-400 text-slate-950 rounded hover:bg-cyan-300 whitespace-nowrap"
      >
        <Play className="w-3 h-3" aria-hidden="true" />
        Run Now
      </button>
    </div>
  </div>
);
