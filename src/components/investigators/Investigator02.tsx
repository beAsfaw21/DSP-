import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { simulateTemperatureMonitoring, TempRegime } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  compareVarianceEstimators,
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
import { useExperimentState } from '../../hooks/useExperimentState';
import {
  canvasRgbaToPngBlob,
  decodeUploadedImageFile,
  downloadBlob,
  formatBytes,
} from '../../utils/mediaBrowser';
import {
  ComparativeDecision,
  evaluateInv2Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner } from '../ExperimentControlBar';
import { LiveEquationBinding } from '../engineering/EquationsGuideGrid';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { ImageCanvasPair } from '../multimedia/ImageCanvasPair';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';
import { ProcessConvergenceBench } from '../workbenches/ProcessConvergenceBench';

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

interface Inv2TheoryParams {
  thDist: NoiseDistribution;
  thMean: number;
  thVariance: number;
  thN: number;
  thSeed: number;
}

interface Inv2TempParams {
  regimeA: TempRegime;
  regimeB: TempRegime;
  nominalTempC: number;
  noiseStd: number;
  sensorOffset: number;
  shortWindowN: number;
  longWindowN: number;
  compareMode: 'regime' | 'window';
}

interface Inv2ImgParams {
  imgSourceMode: ImageSourceMode;
  imgCompareMode: ImageComparisonMode;
  imgDistA: NoiseDistribution;
  imgNoiseStdA: number;
  imgNoiseStdB: number;
  imgNoiseMean: number;
  imgSeedA: number;
  imgSeedB: number;
  uploadVersion: number;
}

interface ImageSimulationBundle {
  params: Inv2ImgParams;
  sourceLabel: string;
  origRgba: Uint8ClampedArray;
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
  uploadedMetaSnapshot: UploadedImageMeta | null;
}

const DEFAULT_INV2_THEORY: Inv2TheoryParams = {
  thDist: 'gaussian',
  thMean: 10.0,
  thVariance: 2.0,
  thN: 1000,
  thSeed: 303,
};

const DEFAULT_INV2_TEMP: Inv2TempParams = {
  regimeA: 'stable',
  regimeB: 'step_change',
  nominalTempC: 75.0,
  noiseStd: 0.75,
  sensorOffset: 0.0,
  shortWindowN: 100,
  longWindowN: 1000,
  compareMode: 'regime',
};

const DEFAULT_INV2_IMG: Inv2ImgParams = {
  imgSourceMode: 'calibration_chart',
  imgCompareMode: 'dist',
  imgDistA: 'gaussian',
  imgNoiseStdA: 18,
  imgNoiseStdB: 36,
  imgNoiseMean: 0,
  imgSeedA: 404,
  imgSeedB: 505,
  uploadVersion: 0,
};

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

  const thCtrl = useExperimentState<Inv2TheoryParams>(DEFAULT_INV2_THEORY, false);
  const tempCtrl = useExperimentState<Inv2TempParams>(DEFAULT_INV2_TEMP, false);
  const imgCtrl = useExperimentState<Inv2ImgParams>(DEFAULT_INV2_IMG, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const tempDraft = tempCtrl.draft;
  const tempExec = tempCtrl.executed;
  const imgDraft = imgCtrl.draft;

  // Image upload state
  const [uploadedMeta, setUploadedMeta] = useState<UploadedImageMeta | null>(null);
  const [imgUploadLoading, setImgUploadLoading] = useState(false);
  const [imgUploadError, setImgUploadError] = useState<string | null>(null);
  const [imgUploadNotice, setImgUploadNotice] = useState<string | null>(null);
  const [imgWorkerError, setImgWorkerError] = useState<string | null>(null);

  const resolveImageSource = useCallback(
    (params: Inv2ImgParams, metaOverride?: UploadedImageMeta | null): ImageBufferData => {
      const meta = metaOverride !== undefined ? metaOverride : uploadedMeta;
      if (params.imgSourceMode === 'uploaded' && meta) {
        return meta.image;
      }
      const preset: SyntheticImagePreset =
        params.imgSourceMode === 'uploaded' ? 'calibration_chart' : params.imgSourceMode;
      const size = preset === 'constant_gray' ? 128 : 256;
      return generateSyntheticTestImage(size, size, preset);
    },
    [uploadedMeta],
  );

  // Active draft source preview metadata (for control panel display)
  const draftImageSource = useMemo(
    () => resolveImageSource(imgDraft),
    [imgDraft, resolveImageSource],
  );

  const [imgBundle, setImgBundle] = useState<ImageSimulationBundle>(() => {
    const initImg = generateSyntheticTestImage(256, 256, 'calibration_chart');
    const condA = applyImageNoise(initImg, 'gaussian', 18, 404, 0);
    const condB = applyImageNoise(initImg, 'uniform', 18, 404, 0);
    return {
      params: DEFAULT_INV2_IMG,
      sourceLabel: initImg.label,
      origRgba: initImg.rgba,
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
      uploadedMetaSnapshot: null,
    };
  });

  const runSeqRef = useRef(0);

  const executeImageSimulation = useCallback(
    async (targetParams: Inv2ImgParams, metaOverride?: UploadedImageMeta | null) => {
      const reqId = ++runSeqRef.current;
      const asyncToken = imgCtrl.beginAsyncRun();
      setImgWorkerError(null);

      let distA: NoiseDistribution = targetParams.imgDistA;
      let distB: NoiseDistribution = targetParams.imgDistA;
      const stdA = targetParams.imgNoiseStdA;
      let stdB = targetParams.imgNoiseStdA;
      const seedA = targetParams.imgSeedA;
      let seedB = targetParams.imgSeedA;
      let labelA = '';
      let labelB = '';

      if (targetParams.imgCompareMode === 'dist') {
        distB = targetParams.imgDistA === 'gaussian' ? 'uniform' : 'gaussian';
        labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      } else if (targetParams.imgCompareMode === 'seed') {
        seedB = targetParams.imgSeedB;
        labelA = `Cond A (Seed ${seedA})`;
        labelB = `Cond B (Seed ${seedB})`;
      } else {
        stdB = targetParams.imgNoiseStdB;
        labelA = `Cond A (sigma=${stdA})`;
        labelB = `Cond B (sigma=${stdB})`;
      }

      const metaSnapshot = metaOverride !== undefined ? metaOverride : uploadedMeta;
      const sourceSnapshot = resolveImageSource(targetParams, metaSnapshot);

      try {
        const [condA, condB] = await Promise.all([
          runImageNoiseAsync(sourceSnapshot, distA, stdA, seedA, targetParams.imgNoiseMean),
          runImageNoiseAsync(sourceSnapshot, distB, stdB, seedB, targetParams.imgNoiseMean),
        ]);
        if (runSeqRef.current !== reqId) return;
        setImgBundle({
          params: targetParams,
          sourceLabel: sourceSnapshot.label,
          origRgba: sourceSnapshot.rgba,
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
          uploadedMetaSnapshot:
            targetParams.imgSourceMode === 'uploaded' ? metaSnapshot : null,
        });
        imgCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (runSeqRef.current !== reqId) return;
        imgCtrl.cancelAsyncRun();
        setImgWorkerError(
          err instanceof Error ? err.message : 'Spatial image noise processing failed.',
        );
      }
    },
    [imgCtrl, resolveImageSource, uploadedMeta],
  );

  // Auto-run when Image tab active and Auto-run toggle is enabled
  useEffect(() => {
    if (appMode !== 'image' || !imgCtrl.autoRun) return;
    if (imgCtrl.executed === imgCtrl.draft) return;
    void executeImageSimulation(imgCtrl.draft);
  }, [appMode, imgCtrl.autoRun, imgCtrl.draft, imgCtrl.executed, executeImageSimulation]);

  const handleImageFileSelected = async (file: File) => {
    setImgUploadLoading(true);
    setImgUploadError(null);
    setImgUploadNotice(null);
    try {
      const decoded = await decodeUploadedImageFile(file);
      const nextMeta: UploadedImageMeta = {
        image: decoded.image,
        originalWidth: decoded.originalWidth,
        originalHeight: decoded.originalHeight,
        resized: decoded.resized,
        sizeBytes: file.size,
      };
      setUploadedMeta(nextMeta);
      const nextParams: Inv2ImgParams = {
        ...imgDraft,
        imgSourceMode: 'uploaded',
        uploadVersion: imgDraft.uploadVersion + 1,
      };
      imgCtrl.updateDraft(nextParams);
      const baseSummary = `Loaded "${file.name}" (${decoded.image.width}×${decoded.image.height} px · ${formatBytes(file.size)}).`;
      setImgUploadNotice(decoded.notice ? `${baseSummary} ${decoded.notice}` : baseSummary);
      await executeImageSimulation(nextParams, nextMeta);
    } catch (err) {
      setImgUploadError(
        err instanceof Error ? err.message : 'Unable to decode the selected image file.',
      );
    } finally {
      setImgUploadLoading(false);
    }
  };

  const handleCancelOrRevertImg = () => {
    if (imgCtrl.status === 'running') {
      runSeqRef.current += 1;
      imgCtrl.cancelAsyncRun();
    } else {
      imgCtrl.cancelOrRevert();
    }
  };

  const handleRestoreImageDefaults = () => {
    setUploadedMeta(null);
    setImgUploadError(null);
    setImgUploadNotice(null);
    setImgWorkerError(null);
    imgCtrl.restoreDefaults();
    void executeImageSimulation(DEFAULT_INV2_IMG, null);
  };

  const handleReset = () => {
    thCtrl.restoreDefaults();
    tempCtrl.restoreDefaults();
    handleRestoreImageDefaults();
  };

  const handleExportPng = async (rgba: Uint8ClampedArray, filename: string) => {
    const blob = await canvasRgbaToPngBlob(rgba, imgBundle.width, imgBundle.height);
    if (blob) {
      downloadBlob(filename, blob);
    }
  };

  const handleExportTheoryJson = () => {
    downloadBlob(
      'inv02_probability_convergence_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 02 — Theoretical Distribution & Sample Convergence',
              runNumber: thCtrl.runNumber,
              parameters: thExec,
              results: {
                stats: theoretical.stats,
                convergence: theoretical.convergence,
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

  const handleExportTempJson = () => {
    downloadBlob(
      'inv02_temperature_monitoring_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 02 — Industrial Temperature Monitoring',
              runNumber: tempCtrl.runNumber,
              parameters: tempExec,
              results: {
                condA: {
                  label: tempData.labelA,
                  stats: tempData.condA.stats,
                  exceedanceCount: tempData.condA.exceedanceCount,
                },
                condB: {
                  label: tempData.labelB,
                  stats: tempData.condB.stats,
                  exceedanceCount: tempData.condB.exceedanceCount,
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

  const handleExportImageJson = () => {
    const imgExec = imgBundle.params;
    const payload = {
      investigation: 'Investigator 02 — Spatial Image Noise Laboratory',
      runNumber: imgCtrl.runNumber,
      domain: '2D spatial RGB pixel noise (independent across R, G, B; alpha preserved)',
      sourceImage: {
        label: imgBundle.sourceLabel,
        processingWidth: imgBundle.width,
        processingHeight: imgBundle.height,
        totalPixels: imgBundle.width * imgBundle.height,
        totalRgbChannels: imgBundle.condA.totalChannels,
        originalUploadDimensions: imgBundle.uploadedMetaSnapshot
          ? {
              width: imgBundle.uploadedMetaSnapshot.originalWidth,
              height: imgBundle.uploadedMetaSnapshot.originalHeight,
              resized: imgBundle.uploadedMetaSnapshot.resized,
            }
          : null,
      },
      parameters: {
        comparisonMode: imgExec.imgCompareMode,
        targetMean: imgExec.imgNoiseMean,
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

  // Theoretical computations (strictly from thExec)
  const theoretical = useMemo(() => {
    const samples = generateRandomSignal({
      distribution: thExec.thDist,
      length: thExec.thN,
      mean: thExec.thMean,
      variance: thExec.thVariance,
      seed: thExec.thSeed,
    });
    const stats = computeStatistics(samples);
    const hist = computeNormalizedHistogram(
      samples,
      28,
      thExec.thDist,
      thExec.thMean,
      thExec.thVariance,
    );
    const convergence = computeSampleSizeConvergence(
      thExec.thDist,
      thExec.thMean,
      thExec.thVariance,
      thExec.thSeed,
      [100, 1000, 10000],
    );
    const besselCheck = compareVarianceEstimators(samples);
    return { samples, stats, hist, convergence, besselCheck };
  }, [thExec]);

  // Temperature monitoring computations (strictly from tempExec)
  const tempData = useMemo(() => {
    const condA = simulateTemperatureMonitoring({
      regime: tempExec.regimeA,
      nominalTempC: tempExec.nominalTempC,
      noiseStd: tempExec.noiseStd,
      sensorOffset: tempExec.sensorOffset,
      numObservations:
        tempExec.compareMode === 'window' ? tempExec.shortWindowN : tempExec.longWindowN,
      seed: 404,
    });
    const condB = simulateTemperatureMonitoring({
      regime: tempExec.compareMode === 'window' ? tempExec.regimeA : tempExec.regimeB,
      nominalTempC: tempExec.nominalTempC,
      noiseStd: tempExec.noiseStd,
      sensorOffset: tempExec.sensorOffset,
      numObservations: tempExec.longWindowN,
      seed: 505,
    });

    return {
      condA,
      condB,
      labelA:
        tempExec.compareMode === 'window'
          ? `Short Window (N=${tempExec.shortWindowN})`
          : `Regime A (${tempExec.regimeA.replace('_', ' ')})`,
      labelB:
        tempExec.compareMode === 'window'
          ? `Long Window (N=${tempExec.longWindowN})`
          : `Regime B (${tempExec.regimeB.replace('_', ' ')})`,
    };
  }, [tempExec]);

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
      theoretical: (tempExec.noiseStd * tempExec.noiseStd).toFixed(4),
      conditionA: tempData.condA.stats.unbiasedVariance.toFixed(4),
      conditionB: tempData.condB.stats.unbiasedVariance.toFixed(4),
      unit: '°C^2',
    },
    {
      metric: 'Sample Standard Deviation (s)',
      theoretical: tempExec.noiseStd.toFixed(4),
      conditionA: tempData.condA.stats.sampleStd.toFixed(4),
      conditionB: tempData.condB.stats.sampleStd.toFixed(4),
      unit: '°C',
    },
    {
      metric: 'Standard Error of Mean (s / sqrt(N))',
      theoretical: (tempExec.noiseStd / Math.sqrt(tempData.condB.stats.n)).toFixed(4),
      conditionA: tempData.condA.stats.standardErrorOfMean.toFixed(4),
      conditionB: tempData.condB.stats.standardErrorOfMean.toFixed(4),
      unit: '°C',
    },
    {
      metric: `Threshold Exceedances (> ${(tempExec.nominalTempC + 3).toFixed(1)} °C)`,
      theoretical: '—',
      conditionA: String(tempData.condA.exceedanceCount),
      conditionB: String(tempData.condB.exceedanceCount),
      unit: 'samples',
    },
  ];

  const imgExec = imgBundle.params;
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
      theoretical: imgExec.imgNoiseMean.toFixed(3),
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
              onClick={() => thCtrl.updateDraft({ thDist: d })}
              className={`py-1.5 rounded text-xs font-medium capitalize transition-colors ${
                thDraft.thDist === d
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
              onClick={() => thCtrl.updateDraft({ thN: nVal })}
              className={`py-1.5 rounded font-mono text-xs border transition-colors ${
                thDraft.thN === nVal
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
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.thMean.toFixed(1)}</span>
        </div>
        <input
          id="inv2-mean"
          type="range"
          min={-5}
          max={20}
          step={0.5}
          value={thDraft.thMean}
          onChange={(e) => thCtrl.updateDraft({ thMean: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv2-var" className="text-slate-300">
            Population Variance (sigma^2)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {thDraft.thVariance.toFixed(2)}
          </span>
        </div>
        <input
          id="inv2-var"
          type="range"
          min={0.5}
          max={6.0}
          step={0.25}
          value={thDraft.thVariance}
          onChange={(e) => thCtrl.updateDraft({ thVariance: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-300">
          Multi-Decade Convergence (Seed {thExec.thSeed})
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
      <HistogramPdfPlot
        title={`Normalized Histogram vs Theoretical PDF (N = ${thExec.thN.toLocaleString()})`}
        xLabel="Random Variable Value x"
        bins={theoretical.hist.bins}
        pdfCurve={theoretical.hist.pdfCurve}
        sampleMean={theoretical.stats.sampleMean}
        theoreticalMean={thExec.thMean}
        testId="inv2-theoretical-hist"
      />
      <LineSeriesPlot
        title="Standard Error & Mean Estimation Error vs Sample Size N"
        xLabel="Sample Size Index (log10 N: 2=100, 3=1000, 4=10000)"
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
        <span className="block text-slate-300 font-medium">Interactive Thermal Scenarios</span>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            {
              id: 'stable-vs-drift',
              label: 'A. Gradual Drift',
              patch: { compareMode: 'regime' as const, regimeA: 'stable' as TempRegime, regimeB: 'gradual_drift' as TempRegime, noiseStd: 0.75 },
            },
            {
              id: 'stable-vs-step',
              label: 'B. Step Change',
              patch: { compareMode: 'regime' as const, regimeA: 'stable' as TempRegime, regimeB: 'step_change' as TempRegime, noiseStd: 0.75 },
            },
            {
              id: 'high-var',
              label: 'C. High Variability',
              patch: { compareMode: 'regime' as const, regimeA: 'stable' as TempRegime, regimeB: 'unstable' as TempRegime, noiseStd: 1.8 },
            },
            {
              id: 'window-conv',
              label: 'D. N=100 vs 1,000',
              patch: { compareMode: 'window' as const, regimeA: 'stable' as TempRegime, shortWindowN: 100, longWindowN: 1000, noiseStd: 0.9 },
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => tempCtrl.updateDraft(preset.patch)}
              className="py-1.5 px-2 rounded text-xs font-medium bg-[#080D18] border border-slate-700/80 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors text-left"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Comparison Focus</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => tempCtrl.updateDraft({ compareMode: 'regime' })}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              tempDraft.compareMode === 'regime'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Operating Regimes
          </button>
          <button
            type="button"
            onClick={() => tempCtrl.updateDraft({ compareMode: 'window' })}
            className={`py-1.5 rounded text-xs font-medium transition-colors ${
              tempDraft.compareMode === 'window'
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
          value={tempDraft.regimeA}
          onChange={(e) => tempCtrl.updateDraft({ regimeA: e.target.value as TempRegime })}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          {(Object.keys(REGIME_LABELS) as TempRegime[]).map((r) => (
            <option key={r} value={r}>
              {REGIME_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {tempDraft.compareMode === 'regime' && (
        <div className="space-y-1">
          <label htmlFor="temp-regime-b" className="block text-slate-300">
            Condition B Regime
          </label>
          <select
            id="temp-regime-b"
            value={tempDraft.regimeB}
            onChange={(e) => tempCtrl.updateDraft({ regimeB: e.target.value as TempRegime })}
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

      {(tempDraft.regimeA === 'unstable' ||
        (tempDraft.compareMode === 'regime' && tempDraft.regimeB === 'unstable')) && (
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
          <span className="font-mono tabular-nums text-cyan-300">
            {tempDraft.noiseStd.toFixed(2)} °C
          </span>
        </div>
        <input
          id="temp-noise"
          type="range"
          min={0.1}
          max={2.5}
          step={0.05}
          value={tempDraft.noiseStd}
          onChange={(e) => tempCtrl.updateDraft({ noiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-offset" className="text-slate-300">
            Sensor Calibration Offset
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {tempDraft.sensorOffset.toFixed(2)} °C
          </span>
        </div>
        <input
          id="temp-offset"
          type="range"
          min={-2.0}
          max={2.0}
          step={0.1}
          value={tempDraft.sensorOffset}
          onChange={(e) => tempCtrl.updateDraft({ sensorOffset: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="temp-longn" className="text-slate-300">
            Observation Window N
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{tempDraft.longWindowN}</span>
        </div>
        <input
          id="temp-longn"
          type="range"
          min={200}
          max={5000}
          step={200}
          value={tempDraft.longWindowN}
          onChange={(e) => tempCtrl.updateDraft({ longWindowN: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      {tempDraft.compareMode === 'window' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="temp-shortn" className="text-slate-300">
              Short Window N_A
            </label>
            <span className="font-mono tabular-nums text-amber-300">
              {tempDraft.shortWindowN}
            </span>
          </div>
          <input
            id="temp-shortn"
            type="range"
            min={30}
            max={250}
            step={10}
            value={tempDraft.shortWindowN}
            onChange={(e) => tempCtrl.updateDraft({ shortWindowN: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <ExperimentControlBar
        status={tempCtrl.status}
        runNumber={tempCtrl.runNumber}
        isDirty={tempCtrl.isDirty}
        autoRun={tempCtrl.autoRun}
        onToggleAutoRun={tempCtrl.setAutoRun}
        onRun={tempCtrl.runExperiment}
        onCancel={tempCtrl.cancelOrRevert}
        onRestoreDefaults={tempCtrl.restoreDefaults}
        onExportJson={handleExportTempJson}
      />
    </div>
  );

  const tempApplicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Industrial Temperature Sensor Readings Over Time"
        xLabel="Observation Index k"
        yLabel="Temperature (°C)"
        referenceHorizontal={{
          y: tempExec.nominalTempC + 3.0,
          label: `Alarm ${(tempExec.nominalTempC + 3).toFixed(1)} °C`,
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
          value={imgDraft.imgSourceMode}
          onChange={(e) =>
            imgCtrl.updateDraft({ imgSourceMode: e.target.value as ImageSourceMode })
          }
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
          <span className="text-slate-400">Draft Canvas Size:</span>
          <span className="font-mono tabular-nums text-cyan-300">
            {draftImageSource.width} × {draftImageSource.height} px
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Executed RGB Channels:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {imgBundle.condA.totalChannels.toLocaleString()}
          </span>
        </div>
        {imgDraft.imgSourceMode === 'uploaded' && uploadedMeta && (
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
              onClick={() => imgCtrl.updateDraft({ imgCompareMode: mode.id })}
              className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                imgDraft.imgCompareMode === mode.id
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
          value={imgDraft.imgDistA}
          onChange={(e) =>
            imgCtrl.updateDraft({ imgDistA: e.target.value as NoiseDistribution })
          }
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian 2D Spatial Noise</option>
          <option value="uniform">Uniform 2D Spatial Noise</option>
        </select>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="img-std-a" className="text-slate-300">
            {imgDraft.imgCompareMode === 'intensity'
              ? 'Condition A Intensity (sigma_A)'
              : 'Noise Intensity (sigma)'}
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {imgDraft.imgNoiseStdA} lv
          </span>
        </div>
        <input
          id="img-std-a"
          type="range"
          min={0}
          max={65}
          step={1}
          value={imgDraft.imgNoiseStdA}
          onChange={(e) => imgCtrl.updateDraft({ imgNoiseStdA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      {imgDraft.imgCompareMode === 'intensity' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="img-std-b" className="text-slate-300">
              Condition B Intensity (sigma_B)
            </label>
            <span className="font-mono tabular-nums text-amber-300">
              {imgDraft.imgNoiseStdB} lv
            </span>
          </div>
          <input
            id="img-std-b"
            type="range"
            min={0}
            max={65}
            step={1}
            value={imgDraft.imgNoiseStdB}
            onChange={(e) => imgCtrl.updateDraft({ imgNoiseStdB: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="img-mean" className="text-slate-300">
            Additive Brightness Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {imgDraft.imgNoiseMean} lv
          </span>
        </div>
        <input
          id="img-mean"
          type="range"
          min={-30}
          max={30}
          step={2}
          value={imgDraft.imgNoiseMean}
          onChange={(e) => imgCtrl.updateDraft({ imgNoiseMean: Number(e.target.value) })}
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
            value={imgDraft.imgSeedA}
            onChange={(e) => imgCtrl.updateDraft({ imgSeedA: Number(e.target.value) || 1 })}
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
            value={imgDraft.imgSeedB}
            onChange={(e) => imgCtrl.updateDraft({ imgSeedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <ExperimentControlBar
        status={imgCtrl.status}
        runNumber={imgCtrl.runNumber}
        isDirty={imgCtrl.isDirty}
        autoRun={imgCtrl.autoRun}
        onToggleAutoRun={imgCtrl.setAutoRun}
        onRun={() => void executeImageSimulation(imgDraft)}
        onCancel={handleCancelOrRevertImg}
        onRestoreDefaults={handleRestoreImageDefaults}
        onExportJson={handleExportImageJson}
        canCancel={imgCtrl.status === 'running' || imgCtrl.isDirty}
        runLabel="Run Image Lab"
      />

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condA.noisyRgba, 'inv02_condition_a_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-cyan-200 bg-[#080D18] border border-slate-700 rounded hover:border-cyan-500/50 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          Download PNG A
        </button>
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condB.noisyRgba, 'inv02_condition_b_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-amber-200 bg-[#080D18] border border-slate-700 rounded hover:border-amber-500/50 whitespace-nowrap"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          Download PNG B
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

  // Image canvases & histograms ALWAYS match imgBundle's own executed source dimensions & buffers
  const imageApplicationPlots = (
    <div className="space-y-4">
      <ImageCanvasPair
        testId="inv2-image-canvas-pair"
        originalTitle={`Original (${imgBundle.sourceLabel})`}
        originalRgba={imgBundle.origRgba}
        processedTitle={imgBundle.labelA}
        processedRgba={imgBundle.condA.noisyRgba}
        processedDownloadName="inv02_condition_a_noisy.png"
        comparisonTitle={imgBundle.labelB}
        comparisonRgba={imgBundle.condB.noisyRgba}
        comparisonDownloadName="inv02_condition_b_noisy.png"
        width={imgBundle.width}
        height={imgBundle.height}
      />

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

      <HistogramPdfPlot
        title={`Original Image Luminance Histogram (${imgBundle.width}×${imgBundle.height} px)`}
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${imgBundle.labelA} Luminance Histogram`}
          xLabel="Noisy Luminance Y [0..255]"
          bins={imgBundle.condA.lumaHistogram.bins}
          pdfCurve={imgBundle.condA.lumaHistogram.pdfCurve}
          sampleMean={imgBundle.condA.noisyLumaStats.sampleMean}
          theoreticalMean={imgBundle.condA.originalLumaStats.sampleMean + imgExec.imgNoiseMean}
          testId="inv2-image-luma-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Luminance Histogram`}
          xLabel="Noisy Luminance Y [0..255]"
          bins={imgBundle.condB.lumaHistogram.bins}
          pdfCurve={imgBundle.condB.lumaHistogram.pdfCurve}
          sampleMean={imgBundle.condB.noisyLumaStats.sampleMean}
          theoreticalMean={imgBundle.condB.originalLumaStats.sampleMean + imgExec.imgNoiseMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
          testId="inv2-image-luma-hist-b"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${imgBundle.labelA} Spatial Noise vs Analytical PDF`}
          xLabel="Realized Pixel Error (levels)"
          bins={imgBundle.condA.noiseHistogram.bins}
          pdfCurve={imgBundle.condA.noiseHistogram.pdfCurve}
          sampleMean={imgBundle.condA.measuredNoiseStats.sampleMean}
          theoreticalMean={imgExec.imgNoiseMean}
          testId="inv2-image-noise-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Spatial Noise vs Analytical PDF`}
          xLabel="Realized Pixel Error (levels)"
          bins={imgBundle.condB.noiseHistogram.bins}
          pdfCurve={imgBundle.condB.noiseHistogram.pdfCurve}
          sampleMean={imgBundle.condB.measuredNoiseStats.sampleMean}
          theoreticalMean={imgExec.imgNoiseMean}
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

  const activeAppBanner =
    appMode === 'temperature'
      ? tempCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={tempCtrl.runNumber}
            onRun={tempCtrl.runExperiment}
            onRevert={tempCtrl.cancelOrRevert}
          />
        )
      : imgCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={imgCtrl.runNumber}
            onRun={() => void executeImageSimulation(imgDraft)}
            onRevert={handleCancelOrRevertImg}
          />
        );

  const stage7Alerts = useMemo(
    () =>
      evaluateInv2Alerts({
        mode: appMode,
        thN: thExec.thN,
        thVariance: thExec.thVariance,
        shortWindowN: tempExec.shortWindowN,
        longWindowN: tempExec.longWindowN,
        noiseStd: tempExec.noiseStd,
        regimeA: tempExec.regimeA,
        regimeB: tempExec.regimeB,
        compareMode: tempExec.compareMode,
        imgStdA: imgBundle.stdA,
        imgStdB: imgBundle.stdB,
        imgClippedA: imgBundle.condA.clippedChannelCount,
        imgClippedB: imgBundle.condB.clippedChannelCount,
        imgTotalChannels: imgBundle.condA.totalChannels,
        imgPsnrA: imgBundle.condA.quality.psnrDb,
        imgPsnrB: imgBundle.condB.quality.psnrDb,
      }),
    [appMode, thExec, tempExec, imgBundle],
  );

  const handleApplyAdjustment = useCallback(
    (adj: ProposedAdjustment) => {
      if (adj.scope === 'theory') {
        thCtrl.updateDraft(adj.patch as Partial<Inv2TheoryParams>);
        return;
      }
      if (appMode === 'temperature') {
        tempCtrl.updateDraft(adj.patch as Partial<Inv2TempParams>);
      } else {
        const next = { ...imgDraft, ...(adj.patch as Partial<Inv2ImgParams>) };
        imgCtrl.updateDraft(adj.patch as Partial<Inv2ImgParams>);
        void executeImageSimulation(next);
      }
    },
    [appMode, thCtrl, tempCtrl, imgDraft, imgCtrl, executeImageSimulation],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    const conv100 = theoretical.convergence[0];
    const conv10k = theoretical.convergence[2];
    return [
      {
        equationId: 'sample-mean-se',
        liveSummary: `Theory N=${thExec.thN}: x_bar=${theoretical.stats.sampleMean.toFixed(3)} (target ${thExec.thMean.toFixed(1)}), SE drops ${conv100.theoreticalSE.toFixed(4)} (N=100) -> ${conv10k.theoreticalSE.toFixed(4)} (N=10k)`,
      },
      {
        equationId: 'bessel-variance',
        liveSummary:
          appMode === 'temperature'
            ? `Temp Cond A s^2=${tempData.condA.stats.unbiasedVariance.toFixed(3)} °C^2 vs Cond B s^2=${tempData.condB.stats.unbiasedVariance.toFixed(3)} °C^2 (target sigma^2=${(tempExec.noiseStd * tempExec.noiseStd).toFixed(3)})`
            : `Theory N=${thExec.thN}: unbiased s^2=${theoretical.stats.unbiasedVariance.toFixed(4)} (target ${thExec.thVariance.toFixed(2)})`,
      },
      {
        equationId: 'image-psnr-luma',
        liveSummary: `Image Cond A: MSE=${imgBundle.condA.quality.mse.toFixed(2)}, PSNR=${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB | Cond B: MSE=${imgBundle.condB.quality.mse.toFixed(2)}, PSNR=${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB`,
      },
    ];
  }, [theoretical, thExec, appMode, tempData, tempExec, imgBundle]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'temperature') {
      const aBetter = tempData.condA.stats.unbiasedVariance <= tempData.condB.stats.unbiasedVariance &&
        tempData.condA.exceedanceCount <= tempData.condB.exceedanceCount;
      return {
        objective: 'Maintain stationary thermal stability and accurate sample-mean confidence',
        winnerLabel:
          tempExec.compareMode === 'window'
            ? `${tempData.labelB} (N=${tempExec.longWindowN}) reduced mean SE to ${tempData.condB.stats.standardErrorOfMean.toFixed(4)} °C vs ${tempData.condA.stats.standardErrorOfMean.toFixed(4)} °C in ${tempData.labelA}.`
            : `${aBetter ? tempData.labelA : tempData.labelB} exhibited tighter process control (s^2=${(aBetter ? tempData.condA : tempData.condB).stats.unbiasedVariance.toFixed(3)} °C^2, ${(aBetter ? tempData.condA : tempData.condB).exceedanceCount} alarm exceedances).`,
        supportingMetrics: `Cond A mean=${tempData.condA.stats.sampleMean.toFixed(2)} °C, s^2=${tempData.condA.stats.unbiasedVariance.toFixed(3)} | Cond B mean=${tempData.condB.stats.sampleMean.toFixed(2)} °C, s^2=${tempData.condB.stats.unbiasedVariance.toFixed(3)}`,
        limitations: 'Long stationary windows cut random SE by 1/sqrt(N) but react slowly when sudden step faults appear.',
        sensitivityToChange: 'Any non-stationary drift or step shift inflates global variance rapidly regardless of window length.',
      };
    }
    const aHigherPsnr = imgBundle.condA.quality.psnrDb >= imgBundle.condB.quality.psnrDb;
    return {
      objective: 'Maximize perceptual PSNR while avoiding [0, 255] dynamic-range clipping',
      winnerLabel: `${aHigherPsnr ? imgBundle.labelA : imgBundle.labelB} retained superior image fidelity (PSNR = ${formatPsnrDb(Math.max(imgBundle.condA.quality.psnrDb, imgBundle.condB.quality.psnrDb))} dB vs ${formatPsnrDb(Math.min(imgBundle.condA.quality.psnrDb, imgBundle.condB.quality.psnrDb))} dB).`,
      supportingMetrics: `Cond A MSE=${imgBundle.condA.quality.mse.toFixed(2)}, clipped=${imgBundle.condA.clippedChannelCount} ch | Cond B MSE=${imgBundle.condB.quality.mse.toFixed(2)}, clipped=${imgBundle.condB.clippedChannelCount} ch`,
      limitations: 'PSNR measures average pixel MSE uniformly and ignores localized spatial edge masking.',
      sensitivityToChange: 'Doubling spatial noise sigma quadruples MSE and lowers PSNR by ~6.02 dB until [0, 255] clamping flattens variance.',
    };
  }, [appMode, tempData, tempExec, imgBundle]);

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      activeAppBriefKey={appMode}
      alerts={stage7Alerts}
      onApplyAdjustment={handleApplyAdjustment}
      liveEquationBindings={liveEquationBindings}
      comparativeDecision={comparativeDecision}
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
      applicationControls={
        appMode === 'temperature' ? tempApplicationControls : imageApplicationControls
      }
      applicationBanner={activeAppBanner || undefined}
      applicationWorkbench={
        <ProcessConvergenceBench
          mode={appMode}
          convergence={theoretical.convergence}
          besselCheck={theoretical.besselCheck}
          nominalTempC={tempExec.nominalTempC}
          alarmThresholdC={tempData.condA.alarmThresholdC}
          meanA={tempData.condA.stats.sampleMean}
          meanB={tempData.condB.stats.sampleMean}
          exceedA={tempData.condA.exceedanceCount}
          exceedB={tempData.condB.exceedanceCount}
          condALabel={appMode === 'temperature' ? tempData.labelA : imgBundle.labelA}
          condBLabel={appMode === 'temperature' ? tempData.labelB : imgBundle.labelB}
          lumaMeanA={imgBundle.condA.noisyLumaStats.sampleMean}
          lumaMeanB={imgBundle.condB.noisyLumaStats.sampleMean}
          clippedA={imgBundle.condA.clippedChannelCount}
          clippedB={imgBundle.condB.clippedChannelCount}
          totalChannels={imgBundle.condA.totalChannels}
          psnrA={formatPsnrDb(imgBundle.condA.quality.psnrDb)}
          psnrB={formatPsnrDb(imgBundle.condB.quality.psnrDb)}
        />
      }
      applicationPlots={appMode === 'temperature' ? tempApplicationPlots : imageApplicationPlots}
      numericalRows={appMode === 'temperature' ? tempNumericalRows : imageNumericalRows}
      conditionALabel={appMode === 'temperature' ? tempData.labelA : imgBundle.labelA}
      conditionBLabel={appMode === 'temperature' ? tempData.labelB : imgBundle.labelB}
      comparisonAnalysis={
        appMode === 'temperature'
          ? {
              whatChanged:
                tempExec.compareMode === 'window'
                  ? `Observation length increased from N = ${tempExec.shortWindowN} (Condition A) to N = ${tempExec.longWindowN} (Condition B) under the ${tempExec.regimeA.replace('_', ' ')} regime.`
                  : `Operating regime changed from ${tempExec.regimeA.replace('_', ' ')} to ${tempExec.regimeB.replace('_', ' ')} at N = ${tempExec.longWindowN} samples.`,
              whyItChanged:
                tempExec.compareMode === 'window'
                  ? 'Longer observation windows average out zero-mean random noise, tightening the standard error of the sample mean by sqrt(N_B / N_A).'
                  : 'Non-stationary thermal drift, step shifts, or unstable thermal cycling inject deterministic trend/oscillation variance on top of random sensor noise, inflating s^2 and creating skewed or multi-modal histograms.',
              mathProperty:
                'Law of Large Numbers & Standard Error SE(x_bar) = sigma / sqrt(N); under non-stationarity, total sample variance decomposes into random noise variance plus deterministic trend variance.',
              engineeringConclusion:
                'Industrial plants should use large stationary windows to calibrate sensor uncertainty, but must track sliding short windows or trend residuals to detect abnormal overheating or control instability promptly.',
            }
          : {
              whatChanged:
                imgExec.imgCompareMode === 'dist'
                  ? `Condition A applies 2D ${imgBundle.distA} spatial noise (mu=${imgExec.imgNoiseMean}, sigma=${imgBundle.stdA}) across RGB pixels while Condition B applies ${imgBundle.distB} noise at identical moments.`
                  : imgExec.imgCompareMode === 'seed'
                    ? `Both conditions apply 2D ${imgBundle.distA} spatial noise (sigma=${imgBundle.stdA}) using distinct PRNG seeds (${imgBundle.seedA} vs ${imgBundle.seedB}).`
                    : `Condition A applies sigma_A=${imgBundle.stdA} spatial noise while Condition B increases/changes spatial noise intensity to sigma_B=${imgBundle.stdB} (${imgBundle.distA}).`,
              whyItChanged:
                imgExec.imgCompareMode === 'dist'
                  ? 'Gaussian pixel noise creates occasional high-magnitude outlier speckles beyond +/- sqrt(3)*sigma, whereas Uniform noise caps additive error strictly within +/- sqrt(3)*sigma before [0, 255] quantization.'
                  : imgExec.imgCompareMode === 'seed'
                    ? 'Independent spatial PRNG seeds place random pixel fluctuations at uncorrelated (x, y) coordinates while preserving nearly identical global MSE, PSNR, and luminance variance across N = ' +
                      `${imgBundle.width * imgBundle.height} pixels.`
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
          : `Processing "${imgBundle.sourceLabel}" (${imgBundle.width}×${imgBundle.height} px, ${imgBundle.condA.totalChannels.toLocaleString()} RGB channels): Original mean luminance = ${imgBundle.condA.originalLumaStats.sampleMean.toFixed(2)} (std = ${imgBundle.condA.originalLumaStats.sampleStd.toFixed(2)}). ${imgBundle.labelA} measured MSE = ${imgBundle.condA.quality.mse.toFixed(2)} (RMSE = ${imgBundle.condA.quality.rmse.toFixed(2)}, PSNR = ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB, clipped = ${imgBundle.condA.clippedChannelCount.toLocaleString()} ch), whereas ${imgBundle.labelB} measured MSE = ${imgBundle.condB.quality.mse.toFixed(2)} (PSNR = ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB, clipped = ${imgBundle.condB.clippedChannelCount.toLocaleString()} ch).`
      }
      directAnswerText={`Increasing the number of samples N improves estimation accuracy predictably: sample mean standard error decays as sigma / sqrt(N) (falling from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} at N=100 to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} at N=10,000), unbiased sample variance s^2 converges smoothly toward sigma^2 (${thExec.thVariance.toFixed(2)}), and normalized histograms align closely with the true analytical PDF as bin count fluctuations vanish.`}
    />
  );
};
