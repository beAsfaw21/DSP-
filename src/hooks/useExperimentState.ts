import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type ExperimentStatus = 'current' | 'pending' | 'running' | 'cancelled';

function shallowOrJsonEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const va = (a as Record<string, unknown>)[k];
    const vb = (b as Record<string, unknown>)[k];
    if (!Object.is(va, vb)) return false;
  }
  return true;
}

export interface ExperimentController<T> {
  /** Current parameter values bound to UI controls (may differ from executed). */
  draft: T;
  /** Snapshot of parameters reflected in currently displayed plots & tables. */
  executed: T;
  /** True when draft differs from executed. */
  isDirty: boolean;
  /** Execution lifecycle status. */
  status: ExperimentStatus;
  /** Completed run counter (starts at 1 for initial calibrated run). */
  runNumber: number;
  /** Whether parameter edits auto-run immediately or stage as pending. */
  autoRun: boolean;
  setAutoRun: (v: boolean) => void;
  /** Update one or more draft fields. */
  updateDraft: (patch: Partial<T> | ((prev: T) => T)) => void;
  /** Execute current draft immediately (sync or async via optional worker). */
  runExperiment: () => void;
  /** Cancel an in-progress run or discard pending edits back to executed snapshot. */
  cancelOrRevert: () => void;
  /** Restore defaults and immediately run baseline calibration. */
  restoreDefaults: () => void;
  /** External async lifecycle hooks when backed by a Web Worker. */
  beginAsyncRun: () => number;
  finishAsyncRun: (reqId: number, snapshot: T) => void;
  cancelAsyncRun: () => void;
}

/**
 * Manages pending vs. executed experiment parameter snapshots so visualizations
 * never display stale outputs labeled with unexecuted control values.
 */
export function useExperimentState<T>(
  defaults: T,
  initialAutoRun = false,
): ExperimentController<T> {
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  const [draft, setDraft] = useState<T>(defaults);
  const [executed, setExecuted] = useState<T>(defaults);
  const [runNumber, setRunNumber] = useState(1);
  const [autoRun, setAutoRun] = useState(initialAutoRun);
  const [isRunning, setIsRunning] = useState(false);
  const [wasCancelled, setWasCancelled] = useState(false);
  const seqRef = useRef(0);

  const isDirty = useMemo(() => !shallowOrJsonEqual(draft, executed), [draft, executed]);

  const status: ExperimentStatus = isRunning
    ? 'running'
    : wasCancelled && isDirty
      ? 'cancelled'
      : isDirty
        ? 'pending'
        : 'current';

  const updateDraft = useCallback(
    (patch: Partial<T> | ((prev: T) => T)) => {
      setWasCancelled(false);
      setDraft((prev) => {
        const next =
          typeof patch === 'function' ? (patch as (p: T) => T)(prev) : { ...prev, ...patch };
        if (autoRun) {
          setExecuted(next);
          setRunNumber((n) => n + 1);
        }
        return next;
      });
    },
    [autoRun],
  );

  // If user turns on autoRun while pending changes exist, flush them immediately
  useEffect(() => {
    if (autoRun && !shallowOrJsonEqual(draft, executed)) {
      setExecuted(draft);
      setRunNumber((n) => n + 1);
      setWasCancelled(false);
    }
  }, [autoRun, draft, executed]);

  const runExperiment = useCallback(() => {
    setWasCancelled(false);
    setExecuted(draft);
    setRunNumber((n) => n + 1);
  }, [draft]);

  const cancelOrRevert = useCallback(() => {
    seqRef.current += 1;
    setIsRunning(false);
    setWasCancelled(true);
    setDraft(executed);
  }, [executed]);

  const restoreDefaults = useCallback(() => {
    seqRef.current += 1;
    setIsRunning(false);
    setWasCancelled(false);
    const base = defaultsRef.current;
    setDraft(base);
    setExecuted(base);
    setRunNumber((n) => n + 1);
  }, []);

  const beginAsyncRun = useCallback(() => {
    const id = ++seqRef.current;
    setIsRunning(true);
    setWasCancelled(false);
    return id;
  }, []);

  const finishAsyncRun = useCallback((reqId: number, snapshot: T) => {
    if (seqRef.current !== reqId) return;
    setIsRunning(false);
    setExecuted(snapshot);
    setRunNumber((n) => n + 1);
  }, []);

  const cancelAsyncRun = useCallback(() => {
    seqRef.current += 1;
    setIsRunning(false);
    setWasCancelled(true);
  }, []);

  return {
    draft,
    executed,
    isDirty,
    status,
    runNumber,
    autoRun,
    setAutoRun,
    updateDraft,
    runExperiment,
    cancelOrRevert,
    restoreDefaults,
    beginAsyncRun,
    finishAsyncRun,
    cancelAsyncRun,
  };
}
