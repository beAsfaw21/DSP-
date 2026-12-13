import React, { useMemo } from 'react';
import { simulateMachineVibration, VibrationMode } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import { AcfNormalization, computeAutocorrelation, generateAR1Signal } from '../../dsp';
import { useExperimentState } from '../../hooks/useExperimentState';
import { downloadBlob } from '../../utils/mediaBrowser';
import { ExperimentControlBar, PendingResultsBanner } from '../ExperimentControlBar';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AutocorrelationStemPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

interface Inv3TheoryParams {
  corrA: number;
  thN: number;
  maxLag: number;
  normMode: AcfNormalization;
  steadyInit: boolean;
}

interface Inv3VibParams {
  vibModeA: VibrationMode;
  vibModeB: VibrationMode;
  rpm: number;
  periodicAmp: number;
  bgNoiseStd: number;
  vibCorrA: number;
}

const DEFAULT_INV3_THEORY: Inv3TheoryParams = {
  corrA: 0.8,
  thN: 1200,
  maxLag: 35,
  normMode: 'biased',
  steadyInit: true,
};

const DEFAULT_INV3_VIB: Inv3VibParams = {
  vibModeA: 'normal',
  vibModeB: 'periodic',
  rpm: 1800,
  periodicAmp: 1.2,
  bgNoiseStd: 0.6,
  vibCorrA: 0.45,
};

export const Investigator03: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const thCtrl = useExperimentState<Inv3TheoryParams>(DEFAULT_INV3_THEORY, false);
  const vibCtrl = useExperimentState<Inv3VibParams>(DEFAULT_INV3_VIB, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const vibDraft = vibCtrl.draft;
  const vibExec = vibCtrl.executed;

  const handleReset = () => {
    thCtrl.restoreDefaults();
    vibCtrl.restoreDefaults();
  };

  const theoretical = useMemo(() => {
    const white = generateAR1Signal({
      length: thExec.thN,
      a: 0,
      innovationVariance: 1.0,
      seed: 601,
      steadyStateInit: true,
    });
    const correlated = generateAR1Signal({
      length: thExec.thN,
      a: thExec.corrA,
      innovationVariance: 1.0,
      seed: 601,
      steadyStateInit: thExec.steadyInit,
    });
    const whiteAcf = computeAutocorrelation(white, thExec.maxLag, thExec.normMode, 0);
    const corrAcf = computeAutocorrelation(
      correlated,
      thExec.maxLag,
      thExec.normMode,
      thExec.corrA,
    );
    return { white, correlated, whiteAcf, corrAcf };
  }, [thExec]);

  const vibData = useMemo(() => {
    const fs = 600;
    const condA = simulateMachineVibration({
      mode: vibExec.vibModeA,
      rpm: vibExec.rpm,
      periodicAmplitude: vibExec.periodicAmp,
      correlationA: vibExec.vibCorrA,
      backgroundNoiseStd: vibExec.bgNoiseStd,
      fs,
      numSamples: 1200,
      maxLag: 60,
      normalization: thExec.normMode,
      seed: 707,
    });
    const condB = simulateMachineVibration({
      mode: vibExec.vibModeB,
      rpm: vibExec.rpm,
      periodicAmplitude: vibExec.periodicAmp,
      correlationA: vibExec.vibCorrA,
      backgroundNoiseStd: vibExec.bgNoiseStd,
      fs,
      numSamples: 1200,
      maxLag: 60,
      normalization: thExec.normMode,
      seed: 707,
    });
    return { condA, condB };
  }, [vibExec, thExec.normMode]);

  const handleExportTheoryJson = () => {
    downloadBlob(
      'inv03_ar1_autocorrelation_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 03 — Theoretical AR(1) Autocorrelation',
              runNumber: thCtrl.runNumber,
              parameters: thExec,
              results: {
                whiteLag1: theoretical.whiteAcf.lag1Correlation,
                ar1Lag1: theoretical.corrAcf.lag1Correlation,
                confidenceBound95: theoretical.whiteAcf.confidenceBound95,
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

  const handleExportVibJson = () => {
    downloadBlob(
      'inv03_machine_vibration_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 03 — Machine Vibration Autocorrelation',
              runNumber: vibCtrl.runNumber,
              parameters: { ...vibExec, normMode: thExec.normMode },
              results: {
                condA: {
                  rmsVibration: vibData.condA.rmsVibration,
                  lag1Correlation: vibData.condA.acf.lag1Correlation,
                  lag5Correlation: vibData.condA.acf.lag5Correlation,
                },
                condB: {
                  rmsVibration: vibData.condB.rmsVibration,
                  lag1Correlation: vibData.condB.acf.lag1Correlation,
                  lag5Correlation: vibData.condB.acf.lag5Correlation,
                  expectedPeriodSamples: vibData.condB.expectedPeriodSamples,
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
      metric: 'AR(1) Theoretical Lag-1 ACF (a)',
      theoretical: thExec.corrA.toFixed(3),
      conditionA: `White: ${theoretical.whiteAcf.lag1Correlation.toFixed(4)}`,
      conditionB: `AR(1): ${theoretical.corrAcf.lag1Correlation.toFixed(4)}`,
      unit: 'norm',
    },
    {
      metric: 'Machine Vibration Lag-1 ACF',
      theoretical: vibExec.vibCorrA.toFixed(3),
      conditionA: vibData.condA.acf.lag1Correlation.toFixed(4),
      conditionB: vibData.condB.acf.lag1Correlation.toFixed(4),
      unit: 'norm',
    },
    {
      metric: 'Machine Vibration Lag-5 ACF',
      theoretical: Math.pow(vibExec.vibCorrA, 5).toFixed(4),
      conditionA: vibData.condA.acf.lag5Correlation.toFixed(4),
      conditionB: vibData.condB.acf.lag5Correlation.toFixed(4),
      unit: 'norm',
    },
    {
      metric: 'Vibration RMS Amplitude',
      theoretical: '—',
      conditionA: vibData.condA.rmsVibration.toFixed(4),
      conditionB: vibData.condB.rmsVibration.toFixed(4),
      unit: 'mm/s',
    },
    {
      metric: '95% White-Noise Confidence Bound',
      theoretical: `+/- ${vibData.condA.acf.confidenceBound95.toFixed(4)}`,
      conditionA: `+/- ${vibData.condA.acf.confidenceBound95.toFixed(4)}`,
      conditionB: `+/- ${vibData.condB.acf.confidenceBound95.toFixed(4)}`,
      unit: 'norm',
    },
  ];

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv3-a" className="text-slate-300">
            AR(1) Parameter (a)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.corrA.toFixed(2)}</span>
        </div>
        <input
          id="inv3-a"
          type="range"
          min={-0.95}
          max={0.95}
          step={0.05}
          value={thDraft.corrA}
          onChange={(e) => thCtrl.updateDraft({ corrA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Estimator Normalization</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['biased', 'unbiased'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => thCtrl.updateDraft({ normMode: m })}
              className={`py-1.5 rounded text-xs font-medium capitalize transition-colors ${
                thDraft.normMode === m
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
          <label htmlFor="inv3-n" className="text-slate-300">
            Sequence Length (N)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.thN}</span>
        </div>
        <input
          id="inv3-n"
          type="range"
          min={300}
          max={4000}
          step={100}
          value={thDraft.thN}
          onChange={(e) => thCtrl.updateDraft({ thN: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv3-lag" className="text-slate-300">
            Max Lag (k_max)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.maxLag}</span>
        </div>
        <input
          id="inv3-lag"
          type="range"
          min={15}
          max={60}
          step={5}
          value={thDraft.maxLag}
          onChange={(e) => thCtrl.updateDraft({ maxLag: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={thDraft.steadyInit}
          onChange={(e) => thCtrl.updateDraft({ steadyInit: e.target.checked })}
          className="rounded border-slate-600 bg-slate-900"
        />
        <span>Steady-state initialization x[-1] ~ N(0, sigma_x^2)</span>
      </label>

      <ExperimentControlBar
        status={thCtrl.status}
        runNumber={thCtrl.runNumber}
        isDirty={thCtrl.isDirty}
        autoRun={thCtrl.autoRun}
        onToggleAutoRun={thCtrl.setAutoRun}
        onRun={thCtrl.runExperiment}
        onCancel={thCtrl.cancelOrRevert}
        onRestoreDefaults={thCtrl.restoreDefaults}
        onExportJson={handleExportTheoryJson}
      />
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`White Noise (a = 0) vs AR(1) Correlated Process (a = ${thExec.corrA.toFixed(2)})`}
        xLabel="Sample Index n"
        yLabel="Amplitude x[n]"
        series={[
          {
            id: 'ar1',
            label: `AR(1) a = ${thExec.corrA.toFixed(2)}`,
            color: '#06B6D4',
            points: theoretical.correlated.slice(0, 150).map((y, x) => ({ x, y })),
          },
          {
            id: 'white',
            label: 'White Noise (a = 0)',
            color: '#F59E0B',
            points: theoretical.white.slice(0, 150).map((y, x) => ({ x, y })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`Correlated AR(1) ACF (${thExec.normMode})`}
          lags={theoretical.corrAcf.lags}
          normalized={theoretical.corrAcf.normalized}
          theoreticalNormalized={theoretical.corrAcf.theoreticalNormalized}
          confidenceBound95={theoretical.corrAcf.confidenceBound95}
          testId="inv3-acf-ar1"
        />
        <AutocorrelationStemPlot
          title={`White Noise ACF (${thExec.normMode}, nonzero lag fluctuations)`}
          lags={theoretical.whiteAcf.lags}
          normalized={theoretical.whiteAcf.normalized}
          theoreticalNormalized={theoretical.whiteAcf.theoreticalNormalized}
          confidenceBound95={theoretical.whiteAcf.confidenceBound95}
        />
      </div>
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label htmlFor="vib-a" className="block text-slate-300">
            Scenario A
          </label>
          <select
            id="vib-a"
            value={vibDraft.vibModeA}
            onChange={(e) => vibCtrl.updateDraft({ vibModeA: e.target.value as VibrationMode })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="vib-b" className="block text-slate-300">
            Scenario B
          </label>
          <select
            id="vib-b"
            value={vibDraft.vibModeB}
            onChange={(e) => vibCtrl.updateDraft({ vibModeB: e.target.value as VibrationMode })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-rpm" className="text-slate-300">
            Machine Speed (RPM)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {vibDraft.rpm} RPM ({(vibDraft.rpm / 60).toFixed(1)} Hz)
          </span>
        </div>
        <input
          id="vib-rpm"
          type="range"
          min={600}
          max={3600}
          step={150}
          value={vibDraft.rpm}
          onChange={(e) => vibCtrl.updateDraft({ rpm: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-corr" className="text-slate-300">
            Background Correlation (a)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {vibDraft.vibCorrA.toFixed(2)}
          </span>
        </div>
        <input
          id="vib-corr"
          type="range"
          min={-0.8}
          max={0.9}
          step={0.05}
          value={vibDraft.vibCorrA}
          onChange={(e) => vibCtrl.updateDraft({ vibCorrA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-pamp" className="text-slate-300">
            Periodic Amplitude
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {vibDraft.periodicAmp.toFixed(2)} mm/s
          </span>
        </div>
        <input
          id="vib-pamp"
          type="range"
          min={0.2}
          max={2.5}
          step={0.1}
          value={vibDraft.periodicAmp}
          onChange={(e) => vibCtrl.updateDraft({ periodicAmp: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-bg" className="text-slate-300">
            Background Noise (sigma)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {vibDraft.bgNoiseStd.toFixed(2)} mm/s
          </span>
        </div>
        <input
          id="vib-bg"
          type="range"
          min={0.1}
          max={1.5}
          step={0.05}
          value={vibDraft.bgNoiseStd}
          onChange={(e) => vibCtrl.updateDraft({ bgNoiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <ExperimentControlBar
        status={vibCtrl.status}
        runNumber={vibCtrl.runNumber}
        isDirty={vibCtrl.isDirty}
        autoRun={vibCtrl.autoRun}
        onToggleAutoRun={vibCtrl.setAutoRun}
        onRun={vibCtrl.runExperiment}
        onCancel={vibCtrl.cancelOrRevert}
        onRestoreDefaults={vibCtrl.restoreDefaults}
        onExportJson={handleExportVibJson}
      />
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Machine Vibration Waveform (fs = 600 Hz)"
        xLabel="Time (s)"
        yLabel="Velocity (mm/s)"
        series={[
          {
            id: 'vibA',
            label: `Scenario A (${vibExec.vibModeA})`,
            color: '#06B6D4',
            points: vibData.condA.time.slice(0, 220).map((x, i) => ({
              x,
              y: vibData.condA.waveform[i],
            })),
          },
          {
            id: 'vibB',
            label: `Scenario B (${vibExec.vibModeB})`,
            color: '#F59E0B',
            points: vibData.condB.time.slice(0, 220).map((x, i) => ({
              x,
              y: vibData.condB.waveform[i],
            })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`Scenario A (${vibExec.vibModeA}) ACF`}
          lags={vibData.condA.acf.lags}
          normalized={vibData.condA.acf.normalized}
          theoreticalNormalized={vibData.condA.acf.theoreticalNormalized}
          confidenceBound95={vibData.condA.acf.confidenceBound95}
        />
        <AutocorrelationStemPlot
          title={`Scenario B (${vibExec.vibModeB}) ACF (Period ~ ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples)`}
          lags={vibData.condB.acf.lags}
          normalized={vibData.condB.acf.normalized}
          theoreticalNormalized={vibData.condB.acf.theoreticalNormalized}
          confidenceBound95={vibData.condB.acf.confidenceBound95}
        />
      </div>
    </div>
  );

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      disclaimer="Autocorrelation reveals temporal dependence and periodic repetition periods in vibration signals, but autocorrelation alone does not diagnose specific mechanical faults without spectral and physical inspection."
      theoreticalControls={theoreticalControls}
      theoreticalBanner={
        thCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={thCtrl.runNumber}
            onRun={thCtrl.runExperiment}
            onRevert={thCtrl.cancelOrRevert}
          />
        ) : undefined
      }
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationBanner={
        vibCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={vibCtrl.runNumber}
            onRun={vibCtrl.runExperiment}
            onRevert={vibCtrl.cancelOrRevert}
          />
        ) : undefined
      }
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={`Scenario A (${vibExec.vibModeA})`}
      conditionBLabel={`Scenario B (${vibExec.vibModeB})`}
      comparisonAnalysis={{
        whatChanged: `Scenario A simulates ${vibExec.vibModeA} machine vibration (RMS = ${vibData.condA.rmsVibration.toFixed(3)} mm/s) while Scenario B simulates ${vibExec.vibModeB} vibration at ${vibExec.rpm} RPM (${(vibExec.rpm / 60).toFixed(1)} Hz, RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s).`,
        whyItChanged:
          'Random background correlation decays monotonically across lags, whereas periodic machine motion preserves phase-locked similarity every T = fs / f0 samples, producing recurring ACF peaks even amid noise.',
        mathProperty:
          'AR(1) autocorrelation decays exponentially as rho[k] = a^|k|, while additive periodic components contribute cosine terms cos(2*pi*f0*k/fs) that do not decay to zero at large lags.',
        engineeringConclusion:
          'Autocorrelation separates uncorrelated noise from persistent temporal memory and extracts hidden shaft repetition periods without requiring prior phase alignment.',
      }}
      interpretationText={`In the theoretical AR(1) simulation (a = ${thExec.corrA.toFixed(2)}), the estimated lag-1 autocorrelation is ${theoretical.corrAcf.lag1Correlation.toFixed(4)} (matching theoretical ${thExec.corrA.toFixed(2)}), whereas white noise (a = 0) yields lag-1 = ${theoretical.whiteAcf.lag1Correlation.toFixed(4)} inside the 95% confidence bound +/- ${theoretical.whiteAcf.confidenceBound95.toFixed(4)}. In the machine simulator at ${vibExec.rpm} RPM, periodic vibration produces repeating ACF peaks near multiples of ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples.`}
      directAnswerText={`The correlation parameter a directly governs how strongly past samples influence future samples: for x[n] = a*x[n-1] + w[n] (|a| < 1), normalized autocorrelation follows rho[k] = a^|k|. Larger |a| extends temporal memory across many lags (measured lag-1 = ${theoretical.corrAcf.lag1Correlation.toFixed(3)} at a = ${thExec.corrA.toFixed(2)}), positive a creates smooth slow trends, negative a creates alternating oscillations, and a = 0 reduces to white noise whose finite-sample lags fluctuate within +/- 1.96/sqrt(N).`}
    />
  );
};
