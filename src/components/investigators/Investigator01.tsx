import React, { useMemo, useState } from 'react';
import { simulateMedicalSensor } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeNormalizedHistogram,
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

export const Investigator01: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  // Theoretical experiment state
  const [thMean, setThMean] = useState(0);
  const [thVariance, setThVariance] = useState(1.0);
  const [thLength, setThLength] = useState(400);
  const [seedA, setSeedA] = useState(101);
  const [seedB, setSeedB] = useState(202);
  const [thDist, setThDist] = useState<NoiseDistribution>('gaussian');

  // Real-world Medical Sensor Simulator state (Condition A vs Condition B)
  const [medSamples, setMedSamples] = useState(300);
  const [medNoiseStd, setMedNoiseStd] = useState(0.18);
  const [medOffset, setMedOffset] = useState(0.0);
  const [medCorrelated, setMedCorrelated] = useState(false);
  const [medComparisonMode, setMedComparisonMode] = useState<'dist' | 'realization'>('dist');
  const [medDistA, setMedDistA] = useState<NoiseDistribution>('gaussian');

  const handleReset = () => {
    setThMean(0);
    setThVariance(1.0);
    setThLength(400);
    setSeedA(101);
    setSeedB(202);
    setThDist('gaussian');
    setMedSamples(300);
    setMedNoiseStd(0.18);
    setMedOffset(0.0);
    setMedCorrelated(false);
    setMedComparisonMode('dist');
    setMedDistA('gaussian');
  };

  // Theoretical computations
  const theoreticalData = useMemo(() => {
    const gSig = generateRandomSignal({
      distribution: 'gaussian',
      length: thLength,
      mean: thMean,
      variance: thVariance,
      seed: seedA,
    });
    const uSig = generateRandomSignal({
      distribution: 'uniform',
      length: thLength,
      mean: thMean,
      variance: thVariance,
      seed: seedA,
    });
    const r2Sig = generateRandomSignal({
      distribution: thDist,
      length: thLength,
      mean: thMean,
      variance: thVariance,
      seed: seedB,
    });
    const primarySig = thDist === 'gaussian' ? gSig : uSig;
    const primaryStats = computeStatistics(primarySig);
    const secondStats = computeStatistics(r2Sig);
    const histPrimary = computeNormalizedHistogram(primarySig, 24, thDist, thMean, thVariance);
    const histAlt = computeNormalizedHistogram(
      thDist === 'gaussian' ? uSig : gSig,
      24,
      thDist === 'gaussian' ? 'uniform' : 'gaussian',
      thMean,
      thVariance,
    );

    // Sample-by-sample RMS difference between two realizations from same distribution
    let diffSq = 0;
    for (let i = 0; i < thLength; i++) {
      const d = primarySig[i] - r2Sig[i];
      diffSq += d * d;
    }
    const realizationRmsDiff = Math.sqrt(diffSq / thLength);

    return { gSig, uSig, primarySig, r2Sig, primaryStats, secondStats, histPrimary, histAlt, realizationRmsDiff };
  }, [thLength, thMean, thVariance, seedA, seedB, thDist]);

  // Real-world Medical Sensor A vs B
  const medicalData = useMemo(() => {
    const condA = simulateMedicalSensor({
      noiseType: medDistA,
      noiseStd: medNoiseStd,
      dcOffset: medOffset,
      numSamples: medSamples,
      correlatedNoise: medCorrelated,
      correlationA: 0.78,
      seed: seedA,
    });
    const distB: NoiseDistribution =
      medComparisonMode === 'dist' ? (medDistA === 'gaussian' ? 'uniform' : 'gaussian') : medDistA;
    const seedForB = medComparisonMode === 'dist' ? seedA : seedB;

    const condB = simulateMedicalSensor({
      noiseType: distB,
      noiseStd: medNoiseStd,
      dcOffset: medOffset,
      numSamples: medSamples,
      correlatedNoise: medCorrelated,
      correlationA: 0.78,
      seed: seedForB,
    });

    let diffSq = 0;
    for (let i = 0; i < medSamples; i++) {
      const d = condA.measured[i] - condB.measured[i];
      diffSq += d * d;
    }
    const interRunRms = Math.sqrt(diffSq / medSamples);

    return {
      condA,
      condB,
      labelA: medComparisonMode === 'dist' ? `Cond A (${medDistA === 'gaussian' ? 'Gaussian' : 'Uniform'})` : `Realization A (Seed ${seedA})`,
      labelB: medComparisonMode === 'dist' ? `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})` : `Realization B (Seed ${seedB})`,
      interRunRms,
    };
  }, [medDistA, medNoiseStd, medOffset, medSamples, medCorrelated, medComparisonMode, seedA, seedB]);

  const numericalRows: NumericalRow[] = [
    {
      metric: 'Noise Sample Mean',
      theoretical: '0.000',
      conditionA: medicalData.condA.noiseStats.sampleMean.toFixed(4),
      conditionB: medicalData.condB.noiseStats.sampleMean.toFixed(4),
      unit: 'mV',
    },
    {
      metric: 'Noise Unbiased Variance',
      theoretical: (medNoiseStd * medNoiseStd).toFixed(4),
      conditionA: medicalData.condA.noiseStats.unbiasedVariance.toFixed(4),
      conditionB: medicalData.condB.noiseStats.unbiasedVariance.toFixed(4),
      unit: 'mV^2',
    },
    {
      metric: 'Total Sensor RMSE (vs Ref)',
      theoretical: Math.hypot(medNoiseStd, medOffset).toFixed(4),
      conditionA: medicalData.condA.rmse.toFixed(4),
      conditionB: medicalData.condB.rmse.toFixed(4),
      unit: 'mV',
    },
    {
      metric: 'Measured Peak Deviation (Max |Noise|)',
      theoretical: medDistA === 'uniform' ? (Math.sqrt(3) * medNoiseStd).toFixed(4) : `~${(3 * medNoiseStd).toFixed(4)}`,
      conditionA: Math.max(Math.abs(medicalData.condA.noiseStats.min), Math.abs(medicalData.condA.noiseStats.max)).toFixed(4),
      conditionB: Math.max(Math.abs(medicalData.condB.noiseStats.min), Math.abs(medicalData.condB.noiseStats.max)).toFixed(4),
      unit: 'mV',
    },
    {
      metric: 'Sensor SNR',
      theoretical: '—',
      conditionA: medicalData.condA.snrDb.toFixed(2),
      conditionB: medicalData.condB.snrDb.toFixed(2),
      unit: 'dB',
    },
  ];

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Primary Distribution</label>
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

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-mean" className="text-slate-300">Target Mean (mu)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thMean.toFixed(2)}</span>
        </div>
        <input
          id="inv1-mean"
          type="range"
          min={-3}
          max={3}
          step={0.25}
          value={thMean}
          onChange={(e) => setThMean(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-var" className="text-slate-300">Target Variance (sigma^2)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thVariance.toFixed(2)}</span>
        </div>
        <input
          id="inv1-var"
          type="range"
          min={0.25}
          max={4.0}
          step={0.25}
          value={thVariance}
          onChange={(e) => setThVariance(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-len" className="text-slate-300">Sample Length (N)</label>
          <span className="font-mono tabular-nums text-cyan-300">{thLength}</span>
        </div>
        <input
          id="inv1-len"
          type="range"
          min={100}
          max={2000}
          step={100}
          value={thLength}
          onChange={(e) => setThLength(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="space-y-1">
          <label htmlFor="inv1-seeda" className="block text-slate-300">Seed A</label>
          <input
            id="inv1-seeda"
            type="number"
            value={seedA}
            onChange={(e) => setSeedA(Number(e.target.value) || 1)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="inv1-seedb" className="block text-slate-300">Seed B</label>
          <input
            id="inv1-seedb"
            type="number"
            value={seedB}
            onChange={(e) => setSeedB(Number(e.target.value) || 2)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-400">
        <div className="flex justify-between">
          <span>Seed A Mean / Var:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoreticalData.primaryStats.sampleMean.toFixed(3)} / {theoreticalData.primaryStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Seed B Mean / Var:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoreticalData.secondStats.sampleMean.toFixed(3)} / {theoreticalData.secondStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>RMS(Seed A - Seed B):</span>
          <span className="font-mono tabular-nums text-amber-300">
            {theoreticalData.realizationRmsDiff.toFixed(3)}
          </span>
        </div>
      </div>
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`Two Independent ${thDist === 'gaussian' ? 'Gaussian' : 'Uniform'} Realizations (Seed ${seedA} vs Seed ${seedB})`}
        xLabel="Sample Index n"
        yLabel="Amplitude x[n]"
        series={[
          {
            id: 'seedA',
            label: `Realization A (Seed ${seedA})`,
            color: '#06B6D4',
            points: theoreticalData.primarySig.slice(0, 160).map((y, x) => ({ x, y })),
          },
          {
            id: 'seedB',
            label: `Realization B (Seed ${seedB})`,
            color: '#F59E0B',
            points: theoreticalData.r2Sig.slice(0, 160).map((y, x) => ({ x, y })),
          },
        ]}
        testId="inv1-theoretical-waveforms"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`Primary (${thDist === 'gaussian' ? 'Gaussian' : 'Uniform'}) Density`}
          xLabel="Value x"
          bins={theoreticalData.histPrimary.bins}
          pdfCurve={theoreticalData.histPrimary.pdfCurve}
          sampleMean={theoreticalData.primaryStats.sampleMean}
          theoreticalMean={thMean}
        />
        <HistogramPdfPlot
          title={`Matched-Variance ${thDist === 'gaussian' ? 'Uniform' : 'Gaussian'} Density`}
          xLabel="Value x"
          bins={theoreticalData.histAlt.bins}
          pdfCurve={theoreticalData.histAlt.pdfCurve}
          sampleMean={computeStatistics(thDist === 'gaussian' ? theoreticalData.uSig : theoreticalData.gSig).sampleMean}
          theoreticalMean={thMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
        />
      </div>
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => setMedComparisonMode('dist')}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medComparisonMode === 'dist' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Gaussian vs Uniform
          </button>
          <button
            type="button"
            onClick={() => setMedComparisonMode('realization')}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medComparisonMode === 'realization' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Seed A vs Seed B
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="med-dist-select" className="block text-slate-300">Condition A Noise Model</label>
        <select
          id="med-dist-select"
          value={medDistA}
          onChange={(e) => setMedDistA(e.target.value as NoiseDistribution)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian Measurement Noise</option>
          <option value="uniform">Uniform Quantization-like Noise</option>
        </select>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-std" className="text-slate-300">Noise Intensity (sigma)</label>
          <span className="font-mono tabular-nums text-cyan-300">{medNoiseStd.toFixed(2)} mV</span>
        </div>
        <input
          id="med-std"
          type="range"
          min={0.02}
          max={0.6}
          step={0.02}
          value={medNoiseStd}
          onChange={(e) => setMedNoiseStd(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-offset" className="text-slate-300">Calibration DC Offset</label>
          <span className="font-mono tabular-nums text-cyan-300">{medOffset.toFixed(2)} mV</span>
        </div>
        <input
          id="med-offset"
          type="range"
          min={-0.5}
          max={0.5}
          step={0.05}
          value={medOffset}
          onChange={(e) => setMedOffset(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-samples" className="text-slate-300">Sample Count (N)</label>
          <span className="font-mono tabular-nums text-cyan-300">{medSamples}</span>
        </div>
        <input
          id="med-samples"
          type="range"
          min={100}
          max={1000}
          step={50}
          value={medSamples}
          onChange={(e) => setMedSamples(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <label className="flex items-center gap-2.5 pt-1 text-slate-200 cursor-pointer">
        <input
          type="checkbox"
          checked={medCorrelated}
          onChange={(e) => setMedCorrelated(e.target.checked)}
          className="rounded border-slate-600 bg-slate-900"
        />
        <span>Use temporally correlated AR(1) sensor noise (a = 0.78)</span>
      </label>
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Synthetic Sensor Reference vs. Noisy Measurements (Condition A & B)"
        xLabel="Time (s)"
        yLabel="Amplitude (mV)"
        series={[
          {
            id: 'ref',
            label: 'Clean Reference Signal',
            color: '#10B981',
            strokeWidth: 2,
            points: medicalData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condA.reference[i],
            })),
          },
          {
            id: 'condA',
            label: medicalData.labelA,
            color: '#06B6D4',
            points: medicalData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condA.measured[i],
            })),
          },
          {
            id: 'condB',
            label: medicalData.labelB,
            color: '#F59E0B',
            dashed: true,
            points: medicalData.condB.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condB.measured[i],
            })),
          },
        ]}
        testId="inv1-medical-waveform"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${medicalData.labelA} Noise Histogram`}
          xLabel="Noise Error (mV)"
          bins={medicalData.condA.histogram.bins}
          pdfCurve={medicalData.condA.histogram.pdfCurve}
          sampleMean={medicalData.condA.noiseStats.sampleMean}
          theoreticalMean={0}
        />
        <HistogramPdfPlot
          title={`${medicalData.labelB} Noise Histogram`}
          xLabel="Noise Error (mV)"
          bins={medicalData.condB.histogram.bins}
          pdfCurve={medicalData.condB.histogram.pdfCurve}
          sampleMean={medicalData.condB.noiseStats.sampleMean}
          theoreticalMean={0}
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
      disclaimer="Non-clinical engineering simulation only. The reference curve is a synthetic test waveform used to quantify sensor measurement uncertainty—never actual patient telemetry or medical diagnosis."
      theoreticalControls={theoreticalControls}
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={medicalData.labelA}
      conditionBLabel={medicalData.labelB}
      comparisonAnalysis={{
        whatChanged:
          medComparisonMode === 'dist'
            ? `Condition A applies ${medDistA} noise (sigma = ${medNoiseStd.toFixed(2)} mV) while Condition B applies ${medDistA === 'gaussian' ? 'uniform' : 'gaussian'} noise at identical variance (${(medNoiseStd * medNoiseStd).toFixed(4)} mV^2).`
            : `Both conditions draw from ${medDistA} noise with identical mean and variance, changing only the random seed (${seedA} vs ${seedB}).`,
        whyItChanged:
          medComparisonMode === 'dist'
            ? 'Gaussian noise allows unbounded tail spikes whereas Uniform noise caps amplitude strictly at +/- sqrt(3)*sigma.'
            : 'Each seed initializes an independent pseudorandom trajectory, producing an inter-realization RMS difference of ' +
              medicalData.interRunRms.toFixed(4) +
              ' mV even though both belong to the same stochastic process.',
        mathProperty:
          'First and second moments (mu, sigma^2) alone do not uniquely specify waveform bounds or sample paths; the full probability density function f_X(x) and ensemble realization index govern instantaneous values.',
        engineeringConclusion:
          'Sensor uncertainty budgets must separate systematic DC bias (which shifts every sample equally and dominates RMSE when large) from random noise variance and distribution tail behavior.',
      }}
      interpretationText={`With N = ${medSamples} samples and sigma = ${medNoiseStd.toFixed(2)} mV, Condition A measured noise variance = ${medicalData.condA.noiseStats.unbiasedVariance.toFixed(4)} mV^2 (RMSE = ${medicalData.condA.rmse.toFixed(4)} mV, SNR = ${medicalData.condA.snrDb.toFixed(2)} dB), while Condition B measured variance = ${medicalData.condB.noiseStats.unbiasedVariance.toFixed(4)} mV^2 (RMSE = ${medicalData.condB.rmse.toFixed(4)} mV). Notice that the observed peak noise deviation in Gaussian mode routinely exceeds the Uniform cap of +/- ${(Math.sqrt(3) * medNoiseStd).toFixed(3)} mV.`}
      directAnswerText={`Gaussian and uniform signals with matched mean (${thMean.toFixed(2)}) and variance (${thVariance.toFixed(2)}) differ in probability density shape and tail support: Gaussian noise concentrates near the mean with unbounded tails, while Uniform noise spreads density flatly over [mu - sqrt(3)*sigma, mu + sqrt(3)*sigma]. Two realizations from the same distribution produce distinct waveforms (measured sample-by-sample RMS difference = ${theoreticalData.realizationRmsDiff.toFixed(3)}) because a distribution specifies the ensemble probability law rather than a deterministic sample sequence.`}
    />
  );
};
