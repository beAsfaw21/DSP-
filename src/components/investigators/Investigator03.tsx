import React, { useMemo, useState } from 'react';
import { simulateMachineVibration, VibrationMode } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import { AcfNormalization, computeAutocorrelation, generateAR1Signal } from '../../dsp';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AutocorrelationStemPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

export const Investigator03: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  // Theoretical AR(1) experiment
  const [corrA, setCorrA] = useState(0.8);
  const [thN, setThN] = useState(1200);
  const [maxLag, setMaxLag] = useState(35);
  const [normMode, setNormMode] = useState<AcfNormalization>('biased');
  const [steadyInit, setSteadyInit] = useState(true);

  // Machine Vibration Simulator
  const [vibModeA, setVibModeA] = useState<VibrationMode>('normal');
  const [vibModeB, setVibModeB] = useState<VibrationMode>('periodic');
  const [rpm, setRpm] = useState(1800);
  const [periodicAmp, setPeriodicAmp] = useState(1.2);
  const [bgNoiseStd, setBgNoiseStd] = useState(0.6);
  const [vibCorrA, setVibCorrA] = useState(0.45);

  const handleReset = () => {
    setCorrA(0.8);
    setThN(1200);
    setMaxLag(35);
    setNormMode('biased');
    setSteadyInit(true);
    setVibModeA('normal');
    setVibModeB('periodic');
    setRpm(1800);
    setPeriodicAmp(1.2);
    setBgNoiseStd(0.6);
    setVibCorrA(0.45);
  };

  const theoretical = useMemo(() => {
    const white = generateAR1Signal({
      length: thN,
      a: 0,
      innovationVariance: 1.0,
      seed: 601,
      steadyStateInit: true,
    });
    const correlated = generateAR1Signal({
      length: thN,
      a: corrA,
      innovationVariance: 1.0,
      seed: 601,
      steadyStateInit: steadyInit,
    });
    const whiteAcf = computeAutocorrelation(white, maxLag, normMode, 0);
    const corrAcf = computeAutocorrelation(correlated, maxLag, normMode, corrA);
    return { white, correlated, whiteAcf, corrAcf };
  }, [thN, corrA, maxLag, normMode, steadyInit]);

  const vibData = useMemo(() => {
    const fs = 600;
    const condA = simulateMachineVibration({
      mode: vibModeA,
      rpm,
      periodicAmplitude: periodicAmp,
      correlationA: vibCorrA,
      backgroundNoiseStd: bgNoiseStd,
      fs,
      numSamples: 1200,
      maxLag: 60,
      normalization: normMode,
      seed: 707,
    });
    const condB = simulateMachineVibration({
      mode: vibModeB,
      rpm,
      periodicAmplitude: periodicAmp,
      correlationA: vibCorrA,
      backgroundNoiseStd: bgNoiseStd,
      fs,
      numSamples: 1200,
      maxLag: 60,
      normalization: normMode,
      seed: 707,
    });
    return { condA, condB };
  }, [vibModeA, vibModeB, rpm, periodicAmp, vibCorrA, bgNoiseStd, normMode]);

  const numericalRows: NumericalRow[] = [
    {
      metric: 'AR(1) Theoretical Lag-1 ACF (a)',
      theoretical: corrA.toFixed(3),
      conditionA: `White: ${theoretical.whiteAcf.lag1Correlation.toFixed(4)}`,
      conditionB: `AR(1): ${theoretical.corrAcf.lag1Correlation.toFixed(4)}`,
      unit: 'norm',
    },
    {
      metric: 'Machine Vibration Lag-1 ACF',
      theoretical: vibCorrA.toFixed(3),
      conditionA: vibData.condA.acf.lag1Correlation.toFixed(4),
      conditionB: vibData.condB.acf.lag1Correlation.toFixed(4),
      unit: 'norm',
    },
    {
      metric: 'Machine Vibration Lag-5 ACF',
      theoretical: Math.pow(vibCorrA, 5).toFixed(4),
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
          <label htmlFor="inv3-a" className="text-slate-300">AR(1) Parameter (a)</label>
          <span className="font-mono tabular-nums text-cyan-300">{corrA.toFixed(2)}</span>
        </div>
        <input
          id="inv3-a"
          type="range"
          min={-0.95}
          max={0.95}
          step={0.05}
          value={corrA}
          onChange={(e) => setCorrA(Number(e.target.value))}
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
              onClick={() => setNormMode(m)}
              className={`py-1.5 rounded text-xs font-medium capitalize transition-colors ${
                normMode === m ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv3-n" className="text-slate-300">Sequence Length (N)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thN}</span>
        </div>
        <input
          id="inv3-n"
          type="range"
          min={300}
          max={4000}
          step={100}
          value={thN}
          onChange={(e) => setThN(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv3-lag" className="text-slate-300">Max Lag (k_max)</label>
          <span className="font-mono tabular-nums text-cyan-300">{maxLag}</span>
        </div>
        <input
          id="inv3-lag"
          type="range"
          min={15}
          max={60}
          step={5}
          value={maxLag}
          onChange={(e) => setMaxLag(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={steadyInit}
          onChange={(e) => setSteadyInit(e.target.checked)}
          className="rounded border-slate-600 bg-slate-900"
        />
        <span>Steady-state initialization x[-1] ~ N(0, sigma_x^2)</span>
      </label>
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`White Noise (a = 0) vs AR(1) Correlated Process (a = ${corrA.toFixed(2)})`}
        xLabel="Sample Index n"
        yLabel="Amplitude x[n]"
        series={[
          {
            id: 'ar1',
            label: `AR(1) a = ${corrA.toFixed(2)}`,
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
          title={`Correlated AR(1) ACF (${normMode})`}
          lags={theoretical.corrAcf.lags}
          normalized={theoretical.corrAcf.normalized}
          theoreticalNormalized={theoretical.corrAcf.theoreticalNormalized}
          confidenceBound95={theoretical.corrAcf.confidenceBound95}
          testId="inv3-acf-ar1"
        />
        <AutocorrelationStemPlot
          title={`White Noise ACF (${normMode}, nonzero lag fluctuations)`}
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
          <label htmlFor="vib-a" className="block text-slate-300">Scenario A</label>
          <select
            id="vib-a"
            value={vibModeA}
            onChange={(e) => setVibModeA(e.target.value as VibrationMode)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="vib-b" className="block text-slate-300">Scenario B</label>
          <select
            id="vib-b"
            value={vibModeB}
            onChange={(e) => setVibModeB(e.target.value as VibrationMode)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-rpm" className="text-slate-300">Machine Speed (RPM)</label>
          <span className="font-mono tabular-nums text-cyan-300">
            {rpm} RPM ({(rpm / 60).toFixed(1)} Hz)
          </span>
        </div>
        <input
          id="vib-rpm"
          type="range"
          min={600}
          max={3600}
          step={150}
          value={rpm}
          onChange={(e) => setRpm(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-corr" className="text-slate-300">Background Correlation (a)</label>
          <span className="font-mono tabular-nums text-cyan-300">{vibCorrA.toFixed(2)}</span>
        </div>
        <input
          id="vib-corr"
          type="range"
          min={-0.8}
          max={0.9}
          step={0.05}
          value={vibCorrA}
          onChange={(e) => setVibCorrA(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-pamp" className="text-slate-300">Periodic Amplitude</label>
          <span className="font-mono tabular-nums text-cyan-300">{periodicAmp.toFixed(2)} mm/s</span>
        </div>
        <input
          id="vib-pamp"
          type="range"
          min={0.2}
          max={2.5}
          step={0.1}
          value={periodicAmp}
          onChange={(e) => setPeriodicAmp(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="vib-bg" className="text-slate-300">Background Noise (sigma)</label>
          <span className="font-mono tabular-nums text-cyan-300">{bgNoiseStd.toFixed(2)} mm/s</span>
        </div>
        <input
          id="vib-bg"
          type="range"
          min={0.1}
          max={1.5}
          step={0.05}
          value={bgNoiseStd}
          onChange={(e) => setBgNoiseStd(Number(e.target.value))}
          className="w-full"
        />
      </div>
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
            label: `Scenario A (${vibModeA})`,
            color: '#06B6D4',
            points: vibData.condA.time.slice(0, 220).map((x, i) => ({ x, y: vibData.condA.waveform[i] })),
          },
          {
            id: 'vibB',
            label: `Scenario B (${vibModeB})`,
            color: '#F59E0B',
            points: vibData.condB.time.slice(0, 220).map((x, i) => ({ x, y: vibData.condB.waveform[i] })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`Scenario A (${vibModeA}) ACF`}
          lags={vibData.condA.acf.lags}
          normalized={vibData.condA.acf.normalized}
          theoreticalNormalized={vibData.condA.acf.theoreticalNormalized}
          confidenceBound95={vibData.condA.acf.confidenceBound95}
        />
        <AutocorrelationStemPlot
          title={`Scenario B (${vibModeB}) ACF (Period ~ ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples)`}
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
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={`Scenario A (${vibModeA})`}
      conditionBLabel={`Scenario B (${vibModeB})`}
      comparisonAnalysis={{
        whatChanged: `Scenario A simulates ${vibModeA} machine vibration (RMS = ${vibData.condA.rmsVibration.toFixed(3)} mm/s) while Scenario B simulates ${vibModeB} vibration at ${rpm} RPM (${(rpm / 60).toFixed(1)} Hz, RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s).`,
        whyItChanged:
          'Random background correlation decays monotonically across lags, whereas periodic machine motion preserves phase-locked similarity every T = fs / f0 samples, producing recurring ACF peaks even amid noise.',
        mathProperty:
          'AR(1) autocorrelation decays exponentially as rho[k] = a^|k|, while additive periodic components contribute cosine terms cos(2*pi*f0*k/fs) that do not decay to zero at large lags.',
        engineeringConclusion:
          'Autocorrelation separates uncorrelated noise from persistent temporal memory and extracts hidden shaft repetition periods without requiring prior phase alignment.',
      }}
      interpretationText={`In the theoretical AR(1) simulation (a = ${corrA.toFixed(2)}), the estimated lag-1 autocorrelation is ${theoretical.corrAcf.lag1Correlation.toFixed(4)} (matching theoretical ${corrA.toFixed(2)}), whereas white noise (a = 0) yields lag-1 = ${theoretical.whiteAcf.lag1Correlation.toFixed(4)} inside the 95% confidence bound +/- ${theoretical.whiteAcf.confidenceBound95.toFixed(4)}. In the machine simulator at ${rpm} RPM, periodic vibration produces repeating ACF peaks near multiples of ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples.`}
      directAnswerText={`The correlation parameter a directly governs how strongly past samples influence future samples: for x[n] = a*x[n-1] + w[n] (|a| < 1), normalized autocorrelation follows rho[k] = a^|k|. Larger |a| extends temporal memory across many lags (measured lag-1 = ${theoretical.corrAcf.lag1Correlation.toFixed(3)} at a = ${corrA.toFixed(2)}), positive a creates smooth slow trends, negative a creates alternating oscillations, and a = 0 reduces to white noise whose finite-sample lags fluctuate within +/- 1.96/sqrt(N).`}
    />
  );
};
