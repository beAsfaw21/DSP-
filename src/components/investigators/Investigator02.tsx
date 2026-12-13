import React, { useMemo, useState } from 'react';
import { simulateTemperatureMonitoring, TempRegime } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeNormalizedHistogram,
  computeSampleSizeConvergence,
  computeStatistics,
  generateRandomSignal,
  NoiseDistribution,
} from '../../dsp';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

export const Investigator02: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  // Theoretical experiment
  const [thDist, setThDist] = useState<NoiseDistribution>('gaussian');
  const [thMean, setThMean] = useState(10.0);
  const [thVariance, setThVariance] = useState(2.0);
  const [thN, setThN] = useState(1000);
  const [thSeed, setThSeed] = useState(303);

  // Industrial Temperature Monitoring Simulator
  const [regimeA, setRegimeA] = useState<TempRegime>('stable');
  const [regimeB, setRegimeB] = useState<TempRegime>('step_change');
  const [nominalTempC, setNominalTempC] = useState(75.0);
  const [noiseStd, setNoiseStd] = useState(0.75);
  const [sensorOffset, setSensorOffset] = useState(0.0);
  const [shortWindowN, setShortWindowN] = useState(100);
  const [longWindowN, setLongWindowN] = useState(1000);
  const [compareMode, setCompareMode] = useState<'regime' | 'window'>('regime');

  const handleReset = () => {
    setThDist('gaussian');
    setThMean(10.0);
    setThVariance(2.0);
    setThN(1000);
    setThSeed(303);
    setRegimeA('stable');
    setRegimeB('step_change');
    setNominalTempC(75.0);
    setNoiseStd(0.75);
    setSensorOffset(0.0);
    setShortWindowN(100);
    setLongWindowN(1000);
    setCompareMode('regime');
  };

  const theoretical = useMemo(() => {
    const samples = generateRandomSignal({
      distribution: thDist,
      length: thN,
      mean: thMean,
      variance: thVariance,
      seed: thSeed,
    });
    const stats = computeStatistics(samples);
    const hist = computeNormalizedHistogram(samples, 28, thDist, thMean, thVariance);
    const convergence = computeSampleSizeConvergence(thDist, thMean, thVariance, thSeed, [
      100,
      1000,
      10000,
    ]);
    return { samples, stats, hist, convergence };
  }, [thDist, thN, thMean, thVariance, thSeed]);

  const tempData = useMemo(() => {
    const condA = simulateTemperatureMonitoring({
      regime: regimeA,
      nominalTempC,
      noiseStd,
      sensorOffset,
      numObservations: compareMode === 'window' ? shortWindowN : longWindowN,
      seed: 404,
    });
    const condB = simulateTemperatureMonitoring({
      regime: compareMode === 'window' ? regimeA : regimeB,
      nominalTempC,
      noiseStd,
      sensorOffset,
      numObservations: longWindowN,
      seed: 505,
    });

    return {
      condA,
      condB,
      labelA:
        compareMode === 'window'
          ? `Short Window (N=${shortWindowN})`
          : `Regime A (${regimeA.replace('_', ' ')})`,
      labelB:
        compareMode === 'window'
          ? `Long Window (N=${longWindowN})`
          : `Regime B (${regimeB.replace('_', ' ')})`,
    };
  }, [regimeA, regimeB, nominalTempC, noiseStd, sensorOffset, shortWindowN, longWindowN, compareMode]);

  const numericalRows: NumericalRow[] = [
    {
      metric: 'Sample Mean Temperature',
      theoretical: tempData.condA.theoreticalMean.toFixed(3),
      conditionA: tempData.condA.stats.sampleMean.toFixed(3),
      conditionB: tempData.condB.stats.sampleMean.toFixed(3),
      unit: '°C',
    },
    {
      metric: 'Unbiased Sample Variance (s^2)',
      theoretical: (noiseStd * noiseStd).toFixed(4),
      conditionA: tempData.condA.stats.unbiasedVariance.toFixed(4),
      conditionB: tempData.condB.stats.unbiasedVariance.toFixed(4),
      unit: '°C^2',
    },
    {
      metric: 'Sample Standard Deviation (s)',
      theoretical: noiseStd.toFixed(4),
      conditionA: tempData.condA.stats.sampleStd.toFixed(4),
      conditionB: tempData.condB.stats.sampleStd.toFixed(4),
      unit: '°C',
    },
    {
      metric: 'Standard Error of Mean (s / sqrt(N))',
      theoretical: (noiseStd / Math.sqrt(tempData.condB.stats.n)).toFixed(4),
      conditionA: tempData.condA.stats.standardErrorOfMean.toFixed(4),
      conditionB: tempData.condB.stats.standardErrorOfMean.toFixed(4),
      unit: '°C',
    },
    {
      metric: `Threshold Exceedances (> ${(nominalTempC + 3).toFixed(1)} °C)`,
      theoretical: '—',
      conditionA: String(tempData.condA.exceedanceCount),
      conditionB: String(tempData.condB.exceedanceCount),
      unit: 'samples',
    },
  ];

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Distribution</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['gaussian', 'uniform'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setThDist(d)}
              className={`py-1.5 rounded text-xs font-medium capitalize transition-colors ${
                thDist === d ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Sample Size Preset (N)</label>
        <div className="grid grid-cols-3 gap-1.5">
          {[100, 1000, 10000].map((nVal) => (
            <button
              key={nVal}
              type="button"
              onClick={() => setThN(nVal)}
              className={`py-1.5 rounded font-mono text-xs border transition-colors ${
                thN === nVal
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                  : 'bg-[#080D18] text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {nVal.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv2-mean" className="text-slate-300">Population Mean (mu)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thMean.toFixed(1)}</span>
        </div>
        <input
          id="inv2-mean"
          type="range"
          min={-5}
          max={20}
          step={0.5}
          value={thMean}
          onChange={(e) => setThMean(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv2-var" className="text-slate-300">Population Variance (sigma^2)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thVariance.toFixed(2)}</span>
        </div>
        <input
          id="inv2-var"
          type="range"
          min={0.5}
          max={6.0}
          step={0.25}
          value={thVariance}
          onChange={(e) => setThVariance(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-300">
          Multi-Decade Convergence (Seed {thSeed})
        </div>
        {theoretical.convergence.map((pt) => (
          <div key={pt.n} className="flex justify-between text-[11px] font-mono tabular-nums">
            <span className="text-slate-400">N={pt.n}:</span>
            <span className="text-slate-200">
              |err_mu|={pt.meanAbsError.toFixed(3)} · s^2={pt.unbiasedVariance.toFixed(3)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <HistogramPdfPlot
        title={`Normalized Histogram vs Theoretical PDF (N = ${thN.toLocaleString()})`}
        xLabel="Random Variable Value x"
        bins={theoretical.hist.bins}
        pdfCurve={theoretical.hist.pdfCurve}
        sampleMean={theoretical.stats.sampleMean}
        theoreticalMean={thMean}
        testId="inv2-theoretical-hist"
      />
      <LineSeriesPlot
        title="Standard Error & Mean Estimation Error vs Sample Size N"
        xLabel="Sample Size Index (100, 1000, 10000)"
        yLabel="Error Magnitude"
        series={[
          {
            id: 'se',
            label: 'Theoretical SE (sigma / sqrt(N))',
            color: '#F59E0B',
            points: theoretical.convergence.map((c) => ({ x: Math.log10(c.n), y: c.theoreticalSE })),
          },
          {
            id: 'obsErr',
            label: 'Observed |x_bar - mu|',
            color: '#06B6D4',
            points: theoretical.convergence.map((c) => ({ x: Math.log10(c.n), y: c.meanAbsError })),
          },
        ]}
      />
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Comparison Focus</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => setCompareMode('regime')}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              compareMode === 'regime' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Operating Regimes
          </button>
          <button
            type="button"
            onClick={() => setCompareMode('window')}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              compareMode === 'window' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Short vs Long N
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="temp-regime-a" className="block text-slate-300">Condition A Regime</label>
        <select
          id="temp-regime-a"
          value={regimeA}
          onChange={(e) => setRegimeA(e.target.value as TempRegime)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="stable">Stable Operating Condition</option>
          <option value="gradual_drift">Gradual Temperature Drift (+4.5 °C)</option>
          <option value="step_change">Sudden Step Change (+4.0 °C)</option>
        </select>
      </div>

      {compareMode === 'regime' && (
        <div className="space-y-1">
          <label htmlFor="temp-regime-b" className="block text-slate-300">Condition B Regime</label>
          <select
            id="temp-regime-b"
            value={regimeB}
            onChange={(e) => setRegimeB(e.target.value as TempRegime)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          >
            <option value="stable">Stable Operating Condition</option>
            <option value="gradual_drift">Gradual Temperature Drift (+4.5 °C)</option>
            <option value="step_change">Sudden Step Change (+4.0 °C)</option>
          </select>
        </div>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-noise" className="text-slate-300">Measurement Noise (sigma)</label>
          <span className="font-mono tabular-nums text-cyan-300">{noiseStd.toFixed(2)} °C</span>
        </div>
        <input
          id="temp-noise"
          type="range"
          min={0.1}
          max={2.5}
          step={0.05}
          value={noiseStd}
          onChange={(e) => setNoiseStd(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-offset" className="text-slate-300">Sensor Calibration Offset</label>
          <span className="font-mono tabular-nums text-cyan-300">{sensorOffset.toFixed(2)} °C</span>
        </div>
        <input
          id="temp-offset"
          type="range"
          min={-2.0}
          max={2.0}
          step={0.1}
          value={sensorOffset}
          onChange={(e) => setSensorOffset(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-longn" className="text-slate-300">Observation Window N</label>
          <span className="font-mono tabular-nums text-cyan-300">{longWindowN}</span>
        </div>
        <input
          id="temp-longn"
          type="range"
          min={200}
          max={5000}
          step={200}
          value={longWindowN}
          onChange={(e) => setLongWindowN(Number(e.target.value))}
          className="w-full"
        />
      </div>

      {compareMode === 'window' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="temp-shortn" className="text-slate-300">Short Window N_A</label>
            <span className="font-mono tabular-nums text-amber-300">{shortWindowN}</span>
          </div>
          <input
            id="temp-shortn"
            type="range"
            min={30}
            max={250}
            step={10}
            value={shortWindowN}
            onChange={(e) => setShortWindowN(Number(e.target.value))}
            className="w-full"
          />
        </div>
      )}
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Industrial Temperature Sensor Readings Over Time"
        xLabel="Observation Index k"
        yLabel="Temperature (°C)"
        referenceHorizontal={{ y: nominalTempC + 3.0, label: `Alarm ${(nominalTempC + 3).toFixed(1)} °C` }}
        series={[
          {
            id: 'condA',
            label: tempData.labelA,
            color: '#06B6D4',
            points: tempData.condA.index.map((x, i) => ({ x, y: tempData.condA.readings[i] })),
          },
          {
            id: 'condB',
            label: tempData.labelB,
            color: '#F59E0B',
            points: tempData.condB.index.map((x, i) => ({ x, y: tempData.condB.readings[i] })),
          },
        ]}
        testId="inv2-temp-timeseries"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${tempData.labelA} Distribution`}
          xLabel="Temperature (°C)"
          bins={tempData.condA.histogram.bins}
          pdfCurve={tempData.condA.histogram.pdfCurve}
          sampleMean={tempData.condA.stats.sampleMean}
          theoreticalMean={tempData.condA.theoreticalMean}
        />
        <HistogramPdfPlot
          title={`${tempData.labelB} Distribution`}
          xLabel="Temperature (°C)"
          bins={tempData.condB.histogram.bins}
          pdfCurve={tempData.condB.histogram.pdfCurve}
          sampleMean={tempData.condB.stats.sampleMean}
          theoreticalMean={tempData.condB.theoreticalMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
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
      theoreticalControls={theoreticalControls}
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={tempData.labelA}
      conditionBLabel={tempData.labelB}
      comparisonAnalysis={{
        whatChanged:
          compareMode === 'window'
            ? `Observation length increased from N = ${shortWindowN} (Condition A) to N = ${longWindowN} (Condition B) under the ${regimeA.replace('_', ' ')} regime.`
            : `Operating regime changed from ${regimeA.replace('_', ' ')} to ${regimeB.replace('_', ' ')} at N = ${longWindowN} samples.`,
        whyItChanged:
          compareMode === 'window'
            ? 'Longer observation windows average out zero-mean random noise, tightening the standard error of the sample mean by sqrt(N_B / N_A).'
            : 'Non-stationary thermal drift or step shifts inject deterministic variance on top of random sensor noise, inflating s^2 and creating skewed or bimodal histograms.',
        mathProperty:
          'Law of Large Numbers & Standard Error SE(x_bar) = sigma / sqrt(N); under non-stationarity, total sample variance decomposes into random noise variance plus deterministic trend variance.',
        engineeringConclusion:
          'Industrial plants should use large stationary windows to calibrate sensor uncertainty, but must track sliding short windows or trend residuals to detect thermal faults promptly.',
      }}
      interpretationText={`In the theoretical convergence experiment, moving from N = 100 to N = 10,000 reduced the theoretical standard error from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} (a 10x reduction). In the industrial simulator, ${tempData.labelA} measured mean = ${tempData.condA.stats.sampleMean.toFixed(3)} °C and s^2 = ${tempData.condA.stats.unbiasedVariance.toFixed(4)} °C^2, whereas ${tempData.labelB} measured mean = ${tempData.condB.stats.sampleMean.toFixed(3)} °C and s^2 = ${tempData.condB.stats.unbiasedVariance.toFixed(4)} °C^2 with ${tempData.condB.exceedanceCount} alarm threshold exceedances.`}
      directAnswerText={`Increasing the number of samples N improves estimation accuracy predictably: sample mean standard error decays as sigma / sqrt(N) (falling from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} at N=100 to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} at N=10,000), unbiased sample variance s^2 converges smoothly toward sigma^2 (${thVariance.toFixed(2)}), and normalized histograms align closely with the true analytical PDF as bin count fluctuations vanish.`}
    />
  );
};
