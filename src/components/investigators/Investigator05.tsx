import React, { useMemo } from 'react';
import { simulateDigitalCommunication } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import { ModulationScheme, theoreticalBerAwgn } from '../../dsp';
import { useExperimentState } from '../../hooks/useExperimentState';
import { downloadBlob } from '../../utils/mediaBrowser';
import { ExperimentControlBar, PendingResultsBanner } from '../ExperimentControlBar';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { ConstellationPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

interface Inv5CommParams {
  modulationA: ModulationScheme;
  modulationB: ModulationScheme;
  snrA: number;
  snrB: number;
  numBits: number;
  customBitPrefix: string;
  seed: number;
}

const DEFAULT_INV5_PARAMS: Inv5CommParams = {
  modulationA: 'bpsk',
  modulationB: 'bpsk',
  snrA: 8.0,
  snrB: 2.0,
  numBits: 2000,
  customBitPrefix: '1011001011100101',
  seed: 505,
};

export const Investigator05: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const commCtrl = useExperimentState<Inv5CommParams>(DEFAULT_INV5_PARAMS, false);
  const draft = commCtrl.draft;
  const exec = commCtrl.executed;

  const handleReset = () => {
    commCtrl.restoreDefaults();
  };

  const simData = useMemo(() => {
    const condA = simulateDigitalCommunication({
      modulation: exec.modulationA,
      numBits: exec.numBits,
      snrDb: exec.snrA,
      seed: exec.seed,
      customBitPrefix: exec.customBitPrefix,
    });
    const condB = simulateDigitalCommunication({
      modulation: exec.modulationB,
      numBits: exec.numBits,
      snrDb: exec.snrB,
      seed: exec.seed,
      customBitPrefix: exec.customBitPrefix,
    });
    return { condA, condB };
  }, [exec]);

  const handleExportJson = () => {
    downloadBlob(
      'inv05_digital_comm_awgn_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 05 — Digital Communication over AWGN',
              runNumber: commCtrl.runNumber,
              parameters: exec,
              results: {
                condA: {
                  noiseVariancePerDim: simData.condA.noiseVariancePerDim,
                  bitErrors: simData.condA.bitErrors,
                  empiricalBer: simData.condA.empiricalBer,
                  theoreticalBer: simData.condA.theoreticalBer,
                },
                condB: {
                  noiseVariancePerDim: simData.condB.noiseVariancePerDim,
                  bitErrors: simData.condB.bitErrors,
                  empiricalBer: simData.condB.empiricalBer,
                  theoreticalBer: simData.condB.theoreticalBer,
                },
              },
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    );
  };

  const numericalRows: NumericalRow[] = [
    {
      metric: 'Eb / N0 (SNR)',
      theoretical: 'User Configured',
      conditionA: exec.snrA.toFixed(1),
      conditionB: exec.snrB.toFixed(1),
      unit: 'dB',
    },
    {
      metric: 'Noise Variance per Dimension (N0 / 2)',
      theoretical: '1 / (2 * Eb/N0)',
      conditionA: simData.condA.noiseVariancePerDim.toFixed(5),
      conditionB: simData.condB.noiseVariancePerDim.toFixed(5),
      unit: 'linear',
    },
    {
      metric: 'Transmitted Bits',
      theoretical: String(simData.condA.numBits),
      conditionA: String(simData.condA.numBits),
      conditionB: String(simData.condB.numBits),
      unit: 'bits',
    },
    {
      metric: 'Observed Bit Errors',
      theoretical: `${Math.round(simData.condA.theoreticalBer * simData.condA.numBits)} / ${Math.round(simData.condB.theoreticalBer * simData.condB.numBits)}`,
      conditionA: String(simData.condA.bitErrors),
      conditionB: String(simData.condB.bitErrors),
      unit: 'errors',
    },
    {
      metric: 'Empirical Bit Error Rate (BER)',
      theoretical: `A: ${theoreticalBerAwgn(exec.snrA).toExponential(2)} | B: ${theoreticalBerAwgn(exec.snrB).toExponential(2)}`,
      conditionA: simData.condA.empiricalBer.toExponential(3),
      conditionB: simData.condB.empiricalBer.toExponential(3),
      unit: 'ratio',
    },
  ];

  const bitPreviewCount = 24;

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Condition A Modulation</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => commCtrl.updateDraft({ modulationA: m })}
              className={`py-1.5 rounded text-xs font-medium uppercase transition-colors ${
                draft.modulationA === m
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-snra" className="text-slate-300">
            Condition A SNR (Eb/N0)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{draft.snrA.toFixed(1)} dB</span>
        </div>
        <input
          id="inv5-snra"
          type="range"
          min={0}
          max={12}
          step={0.5}
          value={draft.snrA}
          onChange={(e) => commCtrl.updateDraft({ snrA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-bits" className="text-slate-300">
            Transmitted Bit Count
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{draft.numBits}</span>
        </div>
        <input
          id="inv5-bits"
          type="range"
          min={500}
          max={10000}
          step={500}
          value={draft.numBits}
          onChange={(e) => commCtrl.updateDraft({ numBits: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="inv5-prefix" className="block text-slate-300">
          Custom Binary Prefix (0/1)
        </label>
        <input
          id="inv5-prefix"
          type="text"
          value={draft.customBitPrefix}
          onChange={(e) =>
            commCtrl.updateDraft({
              customBitPrefix: e.target.value.replace(/[^01]/g, '').slice(0, 32),
            })
          }
          placeholder="e.g. 10110010"
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        />
      </div>

      <ExperimentControlBar
        status={commCtrl.status}
        runNumber={commCtrl.runNumber}
        isDirty={commCtrl.isDirty}
        autoRun={commCtrl.autoRun}
        onToggleAutoRun={commCtrl.setAutoRun}
        onRun={commCtrl.runExperiment}
        onCancel={commCtrl.cancelOrRevert}
        onRestoreDefaults={commCtrl.restoreDefaults}
        onExportJson={handleExportJson}
      />
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="AWGN Channel BER Waterfall Curve: Empirical vs Theoretical Q(sqrt(2*Eb/N0))"
        xLabel="Eb / N0 (dB)"
        yLabel="Bit Error Rate (log10 scale)"
        logY
        yDomain={[1e-5, 0.25]}
        series={[
          {
            id: 'berTheory',
            label: 'Theoretical Q(sqrt(2*Eb/N0))',
            color: '#10B981',
            dashed: true,
            points: simData.condA.snrSweep.map((p) => ({
              x: p.snrDb,
              y: Math.max(p.theoreticalBer, 1e-6),
            })),
          },
          {
            id: 'berEmp',
            label: `Empirical ${exec.modulationA.toUpperCase()} Simulation`,
            color: '#06B6D4',
            points: simData.condA.snrSweep.map((p) => ({
              x: p.snrDb,
              y: Math.max(p.empiricalBer, 1e-6),
            })),
          },
        ]}
        testId="inv5-ber-waterfall"
      />
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Condition B Modulation</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => commCtrl.updateDraft({ modulationB: m })}
              className={`py-1.5 rounded text-xs font-medium uppercase transition-colors ${
                draft.modulationB === m
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-snrb" className="text-slate-300">
            Condition B SNR (Eb/N0)
          </label>
          <span className="font-mono tabular-nums text-amber-300">{draft.snrB.toFixed(1)} dB</span>
        </div>
        <input
          id="inv5-snrb"
          type="range"
          min={0}
          max={12}
          step={0.5}
          value={draft.snrB}
          onChange={(e) => commCtrl.updateDraft({ snrB: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="inv5-seed" className="block text-slate-300">
          Channel Noise Seed
        </label>
        <input
          id="inv5-seed"
          type="number"
          value={draft.seed}
          onChange={(e) => commCtrl.updateDraft({ seed: Number(e.target.value) || 1 })}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        />
      </div>

      {/* Bit-by-Bit Verification Strip (always reads executed run) */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <div className="text-[11px] font-semibold text-slate-300">
          First {bitPreviewCount} Bits Verification (Cond B, {exec.snrB.toFixed(1)} dB)
        </div>
        <div className="bg-[#080D18] border border-slate-800 rounded p-2.5 font-mono text-[11px] space-y-1 overflow-x-auto">
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-slate-400 w-7">TX:</span>
            {simData.condB.txBits.slice(0, bitPreviewCount).map((b, i) => (
              <span key={i} className="w-4 text-center text-slate-200">
                {b}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-slate-400 w-7">RX:</span>
            {simData.condB.rxBits.slice(0, bitPreviewCount).map((b, i) => {
              const err = b !== simData.condB.txBits[i];
              return (
                <span
                  key={i}
                  className={`w-4 text-center rounded ${
                    err ? 'bg-rose-500/30 text-rose-300 font-bold' : 'text-cyan-300'
                  }`}
                >
                  {b}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <ExperimentControlBar
        status={commCtrl.status}
        runNumber={commCtrl.runNumber}
        isDirty={commCtrl.isDirty}
        autoRun={commCtrl.autoRun}
        onToggleAutoRun={commCtrl.setAutoRun}
        onRun={commCtrl.runExperiment}
        onCancel={commCtrl.cancelOrRevert}
        onRestoreDefaults={commCtrl.restoreDefaults}
        onExportJson={handleExportJson}
      />
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`Modulated Passband Carrier Snippet (Condition B: ${exec.modulationB.toUpperCase()} at ${exec.snrB.toFixed(1)} dB)`}
        xLabel="Bit Intervals"
        yLabel="Amplitude (V)"
        series={[
          {
            id: 'tx',
            label: 'Transmitted Signal',
            color: '#10B981',
            strokeWidth: 1.8,
            points: simData.condB.waveform.map((w) => ({ x: w.timeBit, y: w.txClean })),
          },
          {
            id: 'rx',
            label: 'Noisy Received Signal',
            color: '#F59E0B',
            points: simData.condB.waveform.map((w) => ({ x: w.timeBit, y: w.rxNoisy })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Condition A: ${exec.modulationA.toUpperCase()} @ ${exec.snrA.toFixed(1)} dB (BER = ${(simData.condA.empiricalBer * 100).toFixed(2)}%)`}
          points={simData.condA.constellation}
          modulation={exec.modulationA}
          testId="inv5-constellation-a"
        />
        <ConstellationPlot
          title={`Condition B: ${exec.modulationB.toUpperCase()} @ ${exec.snrB.toFixed(1)} dB (BER = ${(simData.condB.empiricalBer * 100).toFixed(2)}%)`}
          points={simData.condB.constellation}
          modulation={exec.modulationB}
          testId="inv5-constellation-b"
        />
      </div>
    </div>
  );

  const pendingBanner = commCtrl.isDirty ? (
    <PendingResultsBanner
      runNumber={commCtrl.runNumber}
      onRun={commCtrl.runExperiment}
      onRevert={commCtrl.cancelOrRevert}
    />
  ) : undefined;

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      theoreticalControls={theoreticalControls}
      theoreticalBanner={pendingBanner}
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationBanner={pendingBanner}
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={`Cond A (${exec.modulationA.toUpperCase()} ${exec.snrA.toFixed(1)} dB)`}
      conditionBLabel={`Cond B (${exec.modulationB.toUpperCase()} ${exec.snrB.toFixed(1)} dB)`}
      comparisonAnalysis={{
        whatChanged: `Condition A operates ${exec.modulationA.toUpperCase()} at Eb/N0 = ${exec.snrA.toFixed(1)} dB (noise variance = ${simData.condA.noiseVariancePerDim.toFixed(5)}), while Condition B operates ${exec.modulationB.toUpperCase()} at Eb/N0 = ${exec.snrB.toFixed(1)} dB (noise variance = ${simData.condB.noiseVariancePerDim.toFixed(5)}).`,
        whyItChanged:
          'Lower Eb/N0 increases Gaussian channel noise variance N0/2 relative to symbol distance, scattering received constellation points across the zero-threshold decision boundaries and raising bit error counts.',
        mathProperty:
          'Coherent AWGN Bit Error Probability P_b = Q(sqrt(2*Eb/N0)) decays super-exponentially with SNR; Gray-coded QPSK matches BPSK BER per bit while carrying 2 bits per symbol.',
        engineeringConclusion:
          'Communication engineers size transmit power, modulation order, and forward error correction around the SNR-BER waterfall curve so operating Eb/N0 remains safely below target error budgets.',
      }}
      interpretationText={`Across ${simData.condA.numBits.toLocaleString()} transmitted bits, Condition A (${exec.modulationA.toUpperCase()}, ${exec.snrA.toFixed(1)} dB) recorded ${simData.condA.bitErrors} bit errors (empirical BER = ${simData.condA.empiricalBer.toExponential(3)}, theory = ${simData.condA.theoreticalBer.toExponential(3)}). Condition B (${exec.modulationB.toUpperCase()}, ${exec.snrB.toFixed(1)} dB) recorded ${simData.condB.bitErrors} bit errors (empirical BER = ${simData.condB.empiricalBer.toExponential(3)}, theory = ${simData.condB.theoreticalBer.toExponential(3)}).`}
      directAnswerText={`Random Gaussian channel noise degrades digital communication reliability exponentially as noise power rises relative to signal energy: dropping Eb/N0 from ${exec.snrA.toFixed(1)} dB to ${exec.snrB.toFixed(1)} dB increased noise variance from ${simData.condA.noiseVariancePerDim.toFixed(4)} to ${simData.condB.noiseVariancePerDim.toFixed(4)}, causing constellation boundary crossings and increasing observed BER from ${simData.condA.empiricalBer.toExponential(2)} to ${simData.condB.empiricalBer.toExponential(2)} in close agreement with P_b = Q(sqrt(2*Eb/N0)).`}
    />
  );
};
