import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, RotateCcw } from 'lucide-react';
import { simulateTemperatureMonitoring, TempRegime } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeNormalizedHistogram,
  computeSampleSizeConvergence,
  computeStatistics,
  generateRandomSignal,
  NoiseDistribution,
} from '../../dsp';
import {
  applyImageNoise,
  formatImageSnrDb,
  formatPsnrDb,
  generateSyntheticTestImage,
  ImageBufferData,
  ImageNoiseResult,
  SyntheticImagePreset,
} from '../../dsp/multimedia';
import { runImageNoiseAsync } from '../../dsp/multimediaClient';
import {
  canvasRgbaToPngBlob,
  decodeUploadedImageFile,
  downloadBlob,
  formatBytes,
} from '../../utils/mediaBrowser';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { ImageCanvasPair } from '../multimedia/ImageCanvasPair';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

type ApplicationMode = 'temperature' | 'image';
type ImageSourceMode = SyntheticImagePreset | 'uploaded';
type ImageComparisonMode = 'dist' | 'seed' | 'intensity';

interface UploadedImageMeta {
  image: ImageBufferData;
  originalWidth: number;
  originalHeight: number;
  resized: boolean;
  sizeBytes: number;
}

interface ImageSimulationBundle {
  width: number;
  height: number;
  condA: ImageNoiseResult;
  condB: ImageNoiseResult;
  labelA: string;
  labelB: string;
  distA: NoiseDistribution;
  distB: NoiseDistribution;
  stdA: number;
  stdB: number;
  seedA: number;
  seedB: number;
}

const REGIME_LABELS: Record<TempRegime, string> = {
  stable: 'Stable Operating Condition',
  gradual_drift: 'Gradual Temperature Drift (+4.5 °C)',
  step_change: 'Sudden Step Change (+4.0 °C)',
  unstable: 'Abnormal Thermal Instability (Cycling + Overheat)',
};

export const Investigator02: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const [appMode, setAppMode] = useState<ApplicationMode>('temperature');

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

  // Image Noise Laboratory state
  const [imgSourceMode, setImgSourceMode] = useState<ImageSourceMode>('calibration_chart');
  const [uploadedMeta, setUploadedMeta] = useState<UploadedImageMeta | null>(null);
  const [imgUploadLoading, setImgUploadLoading] = useState(false);
  const [imgUploadError, setImgUploadError] = useState<string | null>(null);
  const [imgUploadNotice, setImgUploadNotice] = useState<string | null>(null);

  const [imgCompareMode, setImgCompareMode] = useState<ImageComparisonMode>('dist');
  const [imgDistA, setImgDistA] = useState<NoiseDistribution>('gaussian');
  const [imgNoiseStdA, setImgNoiseStdA] = useState(18);
  const [imgNoiseStdB, setImgNoiseStdB] = useState(36);
  const [imgNoiseMean, setImgNoiseMean] = useState(0);
  const [imgSeedA, setImgSeedA] = useState(404);
  const [imgSeedB, setImgSeedB] = useState(505);
  const [imgProcessing, setImgProcessing] = useState(false);
  const [imgWorkerError, setImgWorkerError] = useState<string | null>(null);

  // Active immutable source image
  const activeImageSource = useMemo<ImageBufferData>(() => {
    if (imgSourceMode === 'uploaded' && uploadedMeta) {
      return uploadedMeta.image;
    }
    const preset: SyntheticImagePreset =
      imgSourceMode === 'uploaded' ? 'calibration_chart' : imgSourceMode;
    const size = preset === 'constant_gray' ? 128 : 256;
    return generateSyntheticTestImage(size, size, preset);
  }, [imgSourceMode, uploadedMeta]);

  const [imgBundle, setImgBundle] = useState<ImageSimulationBundle>(() => {
    const initImg = generateSyntheticTestImage(256, 256, 'calibration_chart');
    const condA = applyImageNoise(initImg, 'gaussian', 18, 404, 0);
    const condB = applyImageNoise(initImg, 'uniform', 18, 404, 0);
    return {
      width: initImg.width,
      height: initImg.height,
      condA,
      condB,
      labelA: 'Cond A (Gaussian)',
      labelB: 'Cond B (Uniform)',
      distA: 'gaussian',
      distB: 'uniform',
      stdA: 18,
      stdB: 18,
      seedA: 404,
      seedB: 404,
    };
  });

  const runSeqRef = useRef(0);

  const executeImageSimulation = useCallback(async () => {
    const reqId = ++runSeqRef.current;
    setImgProcessing(true);
    setImgWorkerError(null);

    let distA: NoiseDistribution = imgDistA;
    let distB: NoiseDistribution = imgDistA;
    let stdA = imgNoiseStdA;
    let stdB = imgNoiseStdA;
    let seedA = imgSeedA;
    let seedB = imgSeedA;
    let labelA = '';
    let labelB = '';

    if (imgCompareMode === 'dist') {
      distB = imgDistA === 'gaussian' ? 'uniform' : 'gaussian';
      labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
    } else if (imgCompareMode === 'seed') {
      seedB = imgSeedB;
      labelA = `Cond A (Seed ${seedA})`;
      labelB = `Cond B (Seed ${seedB})`;
    } else {
      stdB = imgNoiseStdB;
      labelA = `Cond A (sigma=${stdA})`;
      labelB = `Cond B (sigma=${stdB})`;
    }

    const sourceSnapshot = activeImageSource;
    try {
      const [condA, condB] = await Promise.all([
        runImageNoiseAsync(sourceSnapshot, distA, stdA, seedA, imgNoiseMean),
        runImageNoiseAsync(sourceSnapshot, distB, stdB, seedB, imgNoiseMean),
      ]);
      if (runSeqRef.current !== reqId) return;
      setImgBundle({
        width: sourceSnapshot.width,
        height: sourceSnapshot.height,
        condA,
        condB,
        labelA,
        labelB,
        distA,
        distB,
        stdA,
        stdB,
        seedA,
        seedB,
      });
    } catch (err) {
      if (runSeqRef.current !== reqId) return;
      setImgWorkerError(
        err instanceof Error ? err.message : 'Spatial image noise processing failed.',
      );
    } finally {
      if (runSeqRef.current === reqId) {
        setImgProcessing(false);
      }
    }
  }, [
    activeImageSource,
    imgCompareMode,
    imgDistA,
    imgNoiseMean,
    imgNoiseStdA,
    imgNoiseStdB,
    imgSeedA,
    imgSeedB,
  ]);

  useEffect(() => {
    if (appMode !== 'image') return;
    void executeImageSimulation();
  }, [appMode, executeImageSimulation]);

  const handleImageFileSelected = async (file: File) => {
    setImgUploadLoading(true);
    setImgUploadError(null);
    setImgUploadNotice(null);
    try {
      const decoded = await decodeUploadedImageFile(file);
      setUploadedMeta({
        image: decoded.image,
        originalWidth: decoded.originalWidth,
        originalHeight: decoded.originalHeight,
        resized: decoded.resized,
        sizeBytes: file.size,
      });
      setImgSourceMode('uploaded');
      const baseSummary = `Loaded "${file.name}" (${decoded.image.width}×${decoded.image.height} px · ${formatBytes(file.size)}).`;
      setImgUploadNotice(decoded.notice ? `${baseSummary} ${decoded.notice}` : baseSummary);
    } catch (err) {
      setImgUploadError(
        err instanceof Error ? err.message : 'Unable to decode the selected image file.',
      );
    } finally {
      setImgUploadLoading(false);
    }
  };

  const handleExportPng = async (rgba: Uint8ClampedArray, filename: string) => {
    const blob = await canvasRgbaToPngBlob(rgba, imgBundle.width, imgBundle.height);
    if (blob) {
      downloadBlob(filename, blob);
    }
  };

  const handleExportImageJson = () => {
    const payload = {
      investigation: 'Investigator 02 — Spatial Image Noise Laboratory',
      domain: '2D spatial RGB pixel noise (independent across R, G, B; alpha preserved)',
      sourceImage: {
        label: activeImageSource.label,
        processingWidth: activeImageSource.width,
        processingHeight: activeImageSource.height,
        totalPixels: activeImageSource.width * activeImageSource.height,
        totalRgbChannels: imgBundle.condA.totalChannels,
        originalUploadDimensions:
          imgSourceMode === 'uploaded' && uploadedMeta
            ? {
                width: uploadedMeta.originalWidth,
                height: uploadedMeta.originalHeight,
                resized: uploadedMeta.resized,
              }
            : null,
      },
      parameters: {
        comparisonMode: imgCompareMode,
        targetMean: imgNoiseMean,
        conditionA: {
          distribution: imgBundle.distA,
          targetStd: imgBundle.stdA,
          targetVariance: imgBundle.stdA * imgBundle.stdA,
          seed: imgBundle.seedA,
        },
        conditionB: {
          distribution: imgBundle.distB,
          targetStd: imgBundle.stdB,
          targetVariance: imgBundle.stdB * imgBundle.stdB,
          seed: imgBundle.seedB,
        },
      },
      results: {
        originalLuminanceStats: imgBundle.condA.originalLumaStats,
        conditionA: {
          label: imgBundle.labelA,
          noisyLuminanceStats: imgBundle.condA.noisyLumaStats,
          intendedNoiseStats: imgBundle.condA.intendedNoiseStats,
          realizedNoiseStats: imgBundle.condA.measuredNoiseStats,
          clippedChannelCount: imgBundle.condA.clippedChannelCount,
          clippedPercent:
            (100 * imgBundle.condA.clippedChannelCount) /
            Math.max(1, imgBundle.condA.totalChannels),
          qualityMetrics: imgBundle.condA.quality,
        },
        conditionB: {
          label: imgBundle.labelB,
          noisyLuminanceStats: imgBundle.condB.noisyLumaStats,
          intendedNoiseStats: imgBundle.condB.intendedNoiseStats,
          realizedNoiseStats: imgBundle.condB.measuredNoiseStats,
          clippedChannelCount: imgBundle.condB.clippedChannelCount,
          clippedPercent:
            (100 * imgBundle.condB.clippedChannelCount) /
            Math.max(1, imgBundle.condB.totalChannels),
          qualityMetrics: imgBundle.condB.quality,
        },
      },
    };
    downloadBlob(
      'inv02_image_noise_results.json',
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
  };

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

    setImgSourceMode('calibration_chart');
    setUploadedMeta(null);
    setImgUploadError(null);
    setImgUploadNotice(null);
    setImgCompareMode('dist');
    setImgDistA('gaussian');
    setImgNoiseStdA(18);
    setImgNoiseStdB(36);
    setImgNoiseMean(0);
    setImgSeedA(404);
    setImgSeedB(505);
    setImgWorkerError(null);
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
  }, [
    regimeA,
    regimeB,
    nominalTempC,
    noiseStd,
    sensorOffset,
    shortWindowN,
    longWindowN,
    compareMode,
  ]);

  const tempNumericalRows: NumericalRow[] = [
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

  const imageNumericalRows: NumericalRow[] = [
    {
      metric: 'Mean Luminance Y (BT.601)',
      theoretical: `${imgBundle.condA.originalLumaStats.sampleMean.toFixed(2)} (Orig)`,
      conditionA: imgBundle.condA.noisyLumaStats.sampleMean.toFixed(2),
      conditionB: imgBundle.condB.noisyLumaStats.sampleMean.toFixed(2),
      unit: '0..255',
    },
    {
      metric: 'Luminance Variance (s^2)',
      theoretical: `${imgBundle.condA.originalLumaStats.unbiasedVariance.toFixed(2)} (Orig)`,
      conditionA: imgBundle.condA.noisyLumaStats.unbiasedVariance.toFixed(2),
      conditionB: imgBundle.condB.noisyLumaStats.unbiasedVariance.toFixed(2),
      unit: 'lv^2',
    },
    {
      metric: 'Luminance Std Dev (s)',
      theoretical: `${imgBundle.condA.originalLumaStats.sampleStd.toFixed(2)} (Orig)`,
      conditionA: imgBundle.condA.noisyLumaStats.sampleStd.toFixed(2),
      conditionB: imgBundle.condB.noisyLumaStats.sampleStd.toFixed(2),
      unit: 'levels',
    },
    {
      metric: 'Realized Noise Mean (Post-Clip vs mu)',
      theoretical: imgNoiseMean.toFixed(3),
      conditionA: imgBundle.condA.measuredNoiseStats.sampleMean.toFixed(3),
      conditionB: imgBundle.condB.measuredNoiseStats.sampleMean.toFixed(3),
      unit: 'levels',
    },
    {
      metric: 'Realized Noise Variance (Post-Clip vs sigma^2)',
      theoretical:
        imgBundle.stdA === imgBundle.stdB
          ? (imgBundle.stdA * imgBundle.stdA).toFixed(2)
          : `${(imgBundle.stdA * imgBundle.stdA).toFixed(1)} / ${(imgBundle.stdB * imgBundle.stdB).toFixed(1)}`,
      conditionA: imgBundle.condA.measuredNoiseStats.unbiasedVariance.toFixed(2),
      conditionB: imgBundle.condB.measuredNoiseStats.unbiasedVariance.toFixed(2),
      unit: 'lv^2',
    },
    {
      metric: 'Mean Squared Error (MSE)',
      theoretical: '0.00 (Identical)',
      conditionA: imgBundle.condA.quality.mse.toFixed(2),
      conditionB: imgBundle.condB.quality.mse.toFixed(2),
      unit: 'lv^2',
    },
    {
      metric: 'Root Mean Squared Error (RMSE)',
      theoretical: '0.00 (Identical)',
      conditionA: imgBundle.condA.quality.rmse.toFixed(2),
      conditionB: imgBundle.condB.quality.rmse.toFixed(2),
      unit: 'levels',
    },
    {
      metric: 'Peak Signal-to-Noise Ratio (PSNR)',
      theoretical: '+Inf (Identical)',
      conditionA: formatPsnrDb(imgBundle.condA.quality.psnrDb),
      conditionB: formatPsnrDb(imgBundle.condB.quality.psnrDb),
      unit: 'dB',
    },
    {
      metric: 'Signal-to-Noise Ratio (SNR)',
      theoretical: '+Inf (Zero Noise)',
      conditionA: formatImageSnrDb(imgBundle.condA.quality.snrDb),
      conditionB: formatImageSnrDb(imgBundle.condB.quality.snrDb),
      unit: 'dB',
    },
    {
      metric: 'Clipped RGB Channels (0 or 255)',
      theoretical: `0 / ${imgBundle.condA.totalChannels.toLocaleString()}`,
      conditionA: `${imgBundle.condA.clippedChannelCount.toLocaleString()} (${((100 * imgBundle.condA.clippedChannelCount) / Math.max(1, imgBundle.condA.totalChannels)).toFixed(1)}%)`,
      conditionB: `${imgBundle.condB.clippedChannelCount.toLocaleString()} (${((100 * imgBundle.condB.clippedChannelCount) / Math.max(1, imgBundle.condB.totalChannels)).toFixed(1)}%)`,
      unit: 'ch (%)',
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
                thDist === d
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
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
          <label htmlFor="inv2-mean" className="text-slate-300">
            Population Mean (mu)
          </label>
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
          <label htmlFor="inv2-var" className="text-slate-300">
            Population Variance (sigma^2)
          </label>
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
            points: theoretical.convergence.map((c) => ({
              x: Math.log10(c.n),
              y: c.theoreticalSE,
            })),
          },
          {
            id: 'obsErr',
            label: 'Observed |x_bar - mu|',
            color: '#06B6D4',
            points: theoretical.convergence.map((c) => ({
              x: Math.log10(c.n),
              y: c.meanAbsError,
            })),
          },
        ]}
      />
    </div>
  );

  const tempApplicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Comparison Focus</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => setCompareMode('regime')}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              compareMode === 'regime'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Operating Regimes
          </button>
          <button
            type="button"
            onClick={() => setCompareMode('window')}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              compareMode === 'window'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Short vs Long N
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="temp-regime-a" className="block text-slate-300">
          Condition A Regime
        </label>
        <select
          id="temp-regime-a"
          value={regimeA}
          onChange={(e) => setRegimeA(e.target.value as TempRegime)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          {(Object.keys(REGIME_LABELS) as TempRegime[]).map((r) => (
            <option key={r} value={r}>
              {REGIME_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {compareMode === 'regime' && (
        <div className="space-y-1">
          <label htmlFor="temp-regime-b" className="block text-slate-300">
            Condition B Regime
          </label>
          <select
            id="temp-regime-b"
            value={regimeB}
            onChange={(e) => setRegimeB(e.target.value as TempRegime)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          >
            {(Object.keys(REGIME_LABELS) as TempRegime[]).map((r) => (
              <option key={r} value={r}>
                {REGIME_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
      )}

      {(regimeA === 'unstable' || (compareMode === 'regime' && regimeB === 'unstable')) && (
        <div className="bg-[#080D18] border border-amber-500/30 rounded p-2.5 text-[11px] text-amber-200/90 leading-relaxed">
          <strong className="text-amber-300">Simulated Unstable Regime: </strong>
          Models control-loop hunting plus overheating ramp:
          <span className="block font-mono text-[10px] text-slate-300 mt-1">
            T_true[k] = T_nom + 2.5*sin(7*pi*p) + 3.2*p^2
          </span>
        </div>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-noise" className="text-slate-300">
            Measurement Noise (sigma)
          </label>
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
          <label htmlFor="temp-offset" className="text-slate-300">
            Sensor Calibration Offset
          </label>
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
          <label htmlFor="temp-longn" className="text-slate-300">
            Observation Window N
          </label>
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
            <label htmlFor="temp-shortn" className="text-slate-300">
              Short Window N_A
            </label>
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

  const tempApplicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Industrial Temperature Sensor Readings Over Time"
        xLabel="Observation Index k"
        yLabel="Temperature (°C)"
        referenceHorizontal={{
          y: nominalTempC + 3.0,
          label: `Alarm ${(nominalTempC + 3).toFixed(1)} °C`,
        }}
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

  const imageApplicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label htmlFor="image-source-select" className="block text-slate-300 font-medium">
          2D Image Source
        </label>
        <select
          id="image-source-select"
          value={imgSourceMode}
          onChange={(e) => setImgSourceMode(e.target.value as ImageSourceMode)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="calibration_chart">Built-in Calibration Chart (256×256)</option>
          <option value="step_wedge">Built-in Luminance Step Wedge (256×256)</option>
          <option value="zone_plate">Built-in 2D Spatial Zone Plate (256×256)</option>
          <option value="constant_gray">Built-in Constant Mid-Gray 128 (128×128)</option>
          {uploadedMeta && (
            <option value="uploaded">Uploaded: {uploadedMeta.image.label}</option>
          )}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload Image File (PNG, JPEG, WebP)"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        hint="Max 10 MB · processing canvas capped at 1024×1024 px"
        loading={imgUploadLoading}
        error={imgUploadError}
        notice={imgUploadNotice}
        onFileSelected={handleImageFileSelected}
      />

      {/* Image processing metadata box */}
      <div className="bg-[#080D18] border border-slate-800 rounded-md p-2.5 space-y-1 text-[11px] text-slate-300">
        <div className="flex justify-between">
          <span className="text-slate-400">Processing Canvas:</span>
          <span className="font-mono tabular-nums text-cyan-300">
            {activeImageSource.width} × {activeImageSource.height} px
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Sampled RGB Channels:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {imgBundle.condA.totalChannels.toLocaleString()}
          </span>
        </div>
        {imgSourceMode === 'uploaded' && uploadedMeta && (
          <div className="flex justify-between">
            <span className="text-slate-400">Uploaded Original:</span>
            <span className="font-mono tabular-nums text-slate-200">
              {uploadedMeta.originalWidth} × {uploadedMeta.originalHeight} px
              {uploadedMeta.resized ? ' (resized)' : ''}
            </span>
          </div>
        )}
        <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
          2D spatial noise per RGB channel [0..255]; alpha preserved, source buffer immutable.
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-3 gap-1 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(
            [
              { id: 'dist', label: 'Gauss vs Unif' },
              { id: 'seed', label: 'Seed A vs B' },
              { id: 'intensity', label: 'sigma A vs B' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setImgCompareMode(mode.id)}
              className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                imgCompareMode === mode.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="img-dist-a" className="block text-slate-300">
          Condition A Spatial Noise Model
        </label>
        <select
          id="img-dist-a"
          value={imgDistA}
          onChange={(e) => setImgDistA(e.target.value as NoiseDistribution)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian 2D Spatial Noise</option>
          <option value="uniform">Uniform 2D Spatial Noise</option>
        </select>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="img-std-a" className="text-slate-300">
            {imgCompareMode === 'intensity'
              ? 'Condition A Intensity (sigma_A)'
              : 'Noise Intensity (sigma)'}
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{imgNoiseStdA} lv</span>
        </div>
        <input
          id="img-std-a"
          type="range"
          min={0}
          max={65}
          step={1}
          value={imgNoiseStdA}
          onChange={(e) => setImgNoiseStdA(Number(e.target.value))}
          className="w-full"
        />
      </div>

      {imgCompareMode === 'intensity' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="img-std-b" className="text-slate-300">
              Condition B Intensity (sigma_B)
            </label>
            <span className="font-mono tabular-nums text-amber-300">{imgNoiseStdB} lv</span>
          </div>
          <input
            id="img-std-b"
            type="range"
            min={0}
            max={65}
            step={1}
            value={imgNoiseStdB}
            onChange={(e) => setImgNoiseStdB(Number(e.target.value))}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="img-mean" className="text-slate-300">
            Additive Brightness Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{imgNoiseMean} lv</span>
        </div>
        <input
          id="img-mean"
          type="range"
          min={-30}
          max={30}
          step={2}
          value={imgNoiseMean}
          onChange={(e) => setImgNoiseMean(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div className="space-y-1">
          <label htmlFor="img-seeda" className="block text-slate-300">
            Seed A
          </label>
          <input
            id="img-seeda"
            type="number"
            value={imgSeedA}
            onChange={(e) => setImgSeedA(Number(e.target.value) || 1)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="img-seedb" className="block text-slate-300">
            Seed B
          </label>
          <input
            id="img-seedb"
            type="number"
            value={imgSeedB}
            onChange={(e) => setImgSeedB(Number(e.target.value) || 2)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => void executeImageSimulation()}
          disabled={imgProcessing}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          {imgProcessing ? 'Processing...' : 'Run Simulation'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condA.noisyRgba, 'inv02_condition_a_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-cyan-200 bg-[#080D18] border border-slate-700 rounded hover:border-cyan-500/50 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          PNG A
        </button>
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condB.noisyRgba, 'inv02_condition_b_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-amber-200 bg-[#080D18] border border-slate-700 rounded hover:border-amber-500/50 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          PNG B
        </button>
        <button
          type="button"
          onClick={handleExportImageJson}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded hover:border-slate-500 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          JSON
        </button>
      </div>

      {imgWorkerError && (
        <div
          role="alert"
          className="bg-rose-950/40 border border-rose-500/40 rounded px-3 py-2 text-xs text-rose-200"
        >
          {imgWorkerError}
        </div>
      )}
    </div>
  );

  const bundleMatchesActiveSource =
    imgBundle.width === activeImageSource.width &&
    imgBundle.height === activeImageSource.height &&
    imgBundle.condA.noisyRgba.length === activeImageSource.rgba.length;

  const imageApplicationPlots = (
    <div className="space-y-4">
      <ImageCanvasPair
        testId="inv2-image-canvas-pair"
        originalTitle="Original Image"
        originalRgba={activeImageSource.rgba}
        processedTitle={imgBundle.labelA}
        processedRgba={bundleMatchesActiveSource ? imgBundle.condA.noisyRgba : activeImageSource.rgba}
        processedDownloadName="inv02_condition_a_noisy.png"
        comparisonTitle={imgBundle.labelB}
        comparisonRgba={bundleMatchesActiveSource ? imgBundle.condB.noisyRgba : activeImageSource.rgba}
        comparisonDownloadName="inv02_condition_b_noisy.png"
        width={activeImageSource.width}
        height={activeImageSource.height}
      />

      {/* Metric summary strip right under canvases */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="bg-[#080D18] border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="font-semibold text-cyan-300">{imgBundle.labelA} Quality &amp; Noise</div>
          <div className="font-mono tabular-nums text-[11px] text-slate-300">
            MSE={imgBundle.condA.quality.mse.toFixed(2)} · RMSE=
            {imgBundle.condA.quality.rmse.toFixed(2)} · PSNR=
            {formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB · SNR=
            {formatImageSnrDb(imgBundle.condA.quality.snrDb)} dB
          </div>
          <div className="font-mono tabular-nums text-[11px] text-slate-400">
            Noise mean={imgBundle.condA.measuredNoiseStats.sampleMean.toFixed(2)} · var=
            {imgBundle.condA.measuredNoiseStats.unbiasedVariance.toFixed(2)} · clipped=
            {imgBundle.condA.clippedChannelCount.toLocaleString()} ch
          </div>
        </div>
        <div className="bg-[#080D18] border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="font-semibold text-amber-300">{imgBundle.labelB} Quality &amp; Noise</div>
          <div className="font-mono tabular-nums text-[11px] text-slate-300">
            MSE={imgBundle.condB.quality.mse.toFixed(2)} · RMSE=
            {imgBundle.condB.quality.rmse.toFixed(2)} · PSNR=
            {formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB · SNR=
            {formatImageSnrDb(imgBundle.condB.quality.snrDb)} dB
          </div>
          <div className="font-mono tabular-nums text-[11px] text-slate-400">
            Noise mean={imgBundle.condB.measuredNoiseStats.sampleMean.toFixed(2)} · var=
            {imgBundle.condB.measuredNoiseStats.unbiasedVariance.toFixed(2)} · clipped=
            {imgBundle.condB.clippedChannelCount.toLocaleString()} ch
          </div>
        </div>
      </div>

      {/* Original Luminance Histogram */}
      <HistogramPdfPlot
        title={`Original Image Luminance Histogram (${activeImageSource.width}×${activeImageSource.height} px)`}
        xLabel="Luminance Y [0..255]"
        bins={imgBundle.condA.originalLumaHistogram.bins}
        pdfCurve={imgBundle.condA.originalLumaHistogram.pdfCurve}
        sampleMean={imgBundle.condA.originalLumaStats.sampleMean}
        theoreticalMean={imgBundle.condA.originalLumaStats.sampleMean}
        barColor="#10B981"
        curveColor="#94A3B8"
        height={210}
        testId="inv2-image-orig-luma-hist"
      />

      {/* Condition A vs Condition B Noisy Luminance Histograms */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${imgBundle.labelA} Luminance Histogram`}
          xLabel="Noisy Luminance Y [0..255]"
          bins={imgBundle.condA.lumaHistogram.bins}
          pdfCurve={imgBundle.condA.lumaHistogram.pdfCurve}
          sampleMean={imgBundle.condA.noisyLumaStats.sampleMean}
          theoreticalMean={imgBundle.condA.originalLumaStats.sampleMean + imgNoiseMean}
          testId="inv2-image-luma-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Luminance Histogram`}
          xLabel="Noisy Luminance Y [0..255]"
          bins={imgBundle.condB.lumaHistogram.bins}
          pdfCurve={imgBundle.condB.lumaHistogram.pdfCurve}
          sampleMean={imgBundle.condB.noisyLumaStats.sampleMean}
          theoreticalMean={imgBundle.condB.originalLumaStats.sampleMean + imgNoiseMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
          testId="inv2-image-luma-hist-b"
        />
      </div>

      {/* Realized Spatial Noise Histograms + Analytical PDF Overlays */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${imgBundle.labelA} Spatial Noise vs Analytical PDF`}
          xLabel="Realized Pixel Error (levels)"
          bins={imgBundle.condA.noiseHistogram.bins}
          pdfCurve={imgBundle.condA.noiseHistogram.pdfCurve}
          sampleMean={imgBundle.condA.measuredNoiseStats.sampleMean}
          theoreticalMean={imgNoiseMean}
          testId="inv2-image-noise-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Spatial Noise vs Analytical PDF`}
          xLabel="Realized Pixel Error (levels)"
          bins={imgBundle.condB.noiseHistogram.bins}
          pdfCurve={imgBundle.condB.noiseHistogram.pdfCurve}
          sampleMean={imgBundle.condB.measuredNoiseStats.sampleMean}
          theoreticalMean={imgNoiseMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
          testId="inv2-image-noise-hist-b"
        />
      </div>
    </div>
  );

  const switcherHeader = (
    <div
      role="tablist"
      aria-label="Investigator 02 Real-World Engineering Applications"
      className="flex flex-wrap items-center gap-2 bg-[#080D18] border border-slate-800 rounded-lg p-1.5"
    >
      <button
        id="inv2-tab-temperature"
        type="button"
        role="tab"
        aria-selected={appMode === 'temperature'}
        onClick={() => setAppMode('temperature')}
        className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          appMode === 'temperature'
            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        1. Industrial Temperature Monitoring
      </button>
      <button
        id="inv2-tab-image"
        type="button"
        role="tab"
        aria-selected={appMode === 'image'}
        onClick={() => setAppMode('image')}
        className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          appMode === 'image'
            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        2. Image Noise Laboratory
      </button>
      <span className="ml-auto text-[11px] text-slate-400 px-2 hidden sm:inline">
        {appMode === 'temperature'
          ? '1D time-series process monitoring & finite-window estimation'
          : '2D spatial RGB pixel noise, luminance histograms, MSE & PSNR'}
      </span>
    </div>
  );

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      disclaimer={
        appMode === 'temperature'
          ? 'Simulated industrial sensor logs (including the abnormal unstable cycling/overheat regime) are synthetic mathematical models for stochastic process evaluation—never live factory SCADA telemetry.'
          : '2D spatial RGB image noise is applied independently per RGB channel [0..255] without altering the immutable source image buffer. Spatial pixel noise differs fundamentally from 1D temporal audio noise.'
      }
      applicationTitleOverride={
        appMode === 'temperature' ? spec.applicationTitle : 'Image Noise Laboratory'
      }
      applicationHeaderSlot={switcherHeader}
      theoreticalControls={theoreticalControls}
      theoreticalPlots={theoreticalPlots}
      applicationControls={
        appMode === 'temperature' ? tempApplicationControls : imageApplicationControls
      }
      applicationPlots={appMode === 'temperature' ? tempApplicationPlots : imageApplicationPlots}
      numericalRows={appMode === 'temperature' ? tempNumericalRows : imageNumericalRows}
      conditionALabel={appMode === 'temperature' ? tempData.labelA : imgBundle.labelA}
      conditionBLabel={appMode === 'temperature' ? tempData.labelB : imgBundle.labelB}
      comparisonAnalysis={
        appMode === 'temperature'
          ? {
              whatChanged:
                compareMode === 'window'
                  ? `Observation length increased from N = ${shortWindowN} (Condition A) to N = ${longWindowN} (Condition B) under the ${regimeA.replace('_', ' ')} regime.`
                  : `Operating regime changed from ${regimeA.replace('_', ' ')} to ${regimeB.replace('_', ' ')} at N = ${longWindowN} samples.`,
              whyItChanged:
                compareMode === 'window'
                  ? 'Longer observation windows average out zero-mean random noise, tightening the standard error of the sample mean by sqrt(N_B / N_A).'
                  : 'Non-stationary thermal drift, step shifts, or unstable thermal cycling inject deterministic trend/oscillation variance on top of random sensor noise, inflating s^2 and creating skewed or multi-modal histograms.',
              mathProperty:
                'Law of Large Numbers & Standard Error SE(x_bar) = sigma / sqrt(N); under non-stationarity, total sample variance decomposes into random noise variance plus deterministic trend variance.',
              engineeringConclusion:
                'Industrial plants should use large stationary windows to calibrate sensor uncertainty, but must track sliding short windows or trend residuals to detect abnormal overheating or control instability promptly.',
            }
          : {
              whatChanged:
                imgCompareMode === 'dist'
                  ? `Condition A applies 2D ${imgBundle.distA} spatial noise (mu=${imgNoiseMean}, sigma=${imgBundle.stdA}) across RGB pixels while Condition B applies ${imgBundle.distB} noise at identical moments.`
                  : imgCompareMode === 'seed'
                    ? `Both conditions apply 2D ${imgBundle.distA} spatial noise (sigma=${imgBundle.stdA}) using distinct PRNG seeds (${imgBundle.seedA} vs ${imgBundle.seedB}).`
                    : `Condition A applies sigma_A=${imgBundle.stdA} spatial noise while Condition B increases/changes spatial noise intensity to sigma_B=${imgBundle.stdB} (${imgBundle.distA}).`,
              whyItChanged:
                imgCompareMode === 'dist'
                  ? 'Gaussian pixel noise creates occasional high-magnitude outlier speckles beyond +/- sqrt(3)*sigma, whereas Uniform noise caps additive error strictly within +/- sqrt(3)*sigma before [0, 255] quantization.'
                  : imgCompareMode === 'seed'
                    ? 'Independent spatial PRNG seeds place random pixel fluctuations at uncorrelated (x, y) coordinates while preserving nearly identical global MSE, PSNR, and luminance variance across N = ' +
                      `${activeImageSource.width * activeImageSource.height} pixels.`
                    : 'Doubling spatial noise std sigma quadruples MSE (~sigma^2) and lowers PSNR by ~6.02 dB (10*log10(4)), visibly smoothing luminance histogram sharp edges into broader Gaussian peaks.',
              mathProperty:
                'MSE = (1 / 3WH) sum (I_noisy - I_orig)^2, RMSE = sqrt(MSE), PSNR = 10*log10(255^2 / MSE), SNR = 10*log10(P_signal / MSE), with BT.601 luminance Y = 0.299R + 0.587G + 0.114B; clamping pixels to [0, 255] attenuates realized variance near black/white extremes.',
              engineeringConclusion:
                'Image sensors and transmission pipelines must balance spatial noise variance against dynamic range headroom: large sample counts (W×H pixels) yield tight noise statistics, while boundary clipping biases realized noise variance downward in high-contrast regions.',
            }
      }
      interpretationText={
        appMode === 'temperature'
          ? `In the theoretical convergence experiment, moving from N = 100 to N = 10,000 reduced the theoretical standard error from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} (a 10x reduction). In the industrial simulator, ${tempData.labelA} measured mean = ${tempData.condA.stats.sampleMean.toFixed(3)} °C and s^2 = ${tempData.condA.stats.unbiasedVariance.toFixed(4)} °C^2, whereas ${tempData.labelB} measured mean = ${tempData.condB.stats.sampleMean.toFixed(3)} °C and s^2 = ${tempData.condB.stats.unbiasedVariance.toFixed(4)} °C^2 with ${tempData.condB.exceedanceCount} alarm threshold exceedances.`
          : `Processing "${activeImageSource.label}" (${activeImageSource.width}×${activeImageSource.height} px, ${imgBundle.condA.totalChannels.toLocaleString()} RGB channels): Original mean luminance = ${imgBundle.condA.originalLumaStats.sampleMean.toFixed(2)} (std = ${imgBundle.condA.originalLumaStats.sampleStd.toFixed(2)}). ${imgBundle.labelA} measured MSE = ${imgBundle.condA.quality.mse.toFixed(2)} (RMSE = ${imgBundle.condA.quality.rmse.toFixed(2)}, PSNR = ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB, clipped = ${imgBundle.condA.clippedChannelCount.toLocaleString()} ch), whereas ${imgBundle.labelB} measured MSE = ${imgBundle.condB.quality.mse.toFixed(2)} (PSNR = ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB, clipped = ${imgBundle.condB.clippedChannelCount.toLocaleString()} ch).`
      }
      directAnswerText={`Increasing the number of samples N improves estimation accuracy predictably: sample mean standard error decays as sigma / sqrt(N) (falling from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} at N=100 to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} at N=10,000), unbiased sample variance s^2 converges smoothly toward sigma^2 (${thVariance.toFixed(2)}), and normalized histograms align closely with the true analytical PDF as bin count fluctuations vanish.`}
    />
  );
};
