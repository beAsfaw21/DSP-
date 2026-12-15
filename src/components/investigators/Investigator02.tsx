import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { simulateTemperatureMonitoring, TempRegime } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  compareVarianceEstimators,
  computeNormalizedHistogram,
  computePearsonCorrelation,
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
  FinalInvestigationAnswerData,
  ResultsEvidenceData,
} from '../../data/investigatorIntelligence';
import {
  ComparativeDecision,
  evaluateInv2Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner, RunningResultsBanner } from '../ExperimentControlBar';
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
  crossNoiseCorr: number;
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
  const [appMode, setAppMode] = useState<ApplicationMode>('image');

  const thCtrl = useExperimentState<Inv2TheoryParams>(DEFAULT_INV2_THEORY, false);
  const tempCtrl = useExperimentState<Inv2TempParams>(DEFAULT_INV2_TEMP, false);
  const imgCtrl = useExperimentState<Inv2ImgParams>(DEFAULT_INV2_IMG, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const tempDraft = tempCtrl.draft;
  const tempExec = tempCtrl.executed;
  const imgDraft = imgCtrl.draft;

  const pendingThRunRef = useRef(false);
  const pendingTempRunRef = useRef(false);
  useEffect(() => {
    if (pendingThRunRef.current) {
      pendingThRunRef.current = false;
      thCtrl.runExperiment();
    }
  }, [thCtrl, thDraft]);
  useEffect(() => {
    if (pendingTempRunRef.current) {
      pendingTempRunRef.current = false;
      tempCtrl.runExperiment();
    }
  }, [tempCtrl, tempDraft]);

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

  function computeRgbaNoiseCorr(
    orig: Uint8ClampedArray,
    a: Uint8ClampedArray,
    b: Uint8ClampedArray,
  ): number {
    const numPixels = Math.min(orig.length, a.length, b.length) >> 2;
    const n = numPixels * 3;
    if (n < 2) return 0;
    const diffA = new Float32Array(n);
    const diffB = new Float32Array(n);
    for (let p = 0; p < numPixels; p++) {
      const o4 = p * 4;
      const o3 = p * 3;
      diffA[o3] = a[o4] - orig[o4];
      diffA[o3 + 1] = a[o4 + 1] - orig[o4 + 1];
      diffA[o3 + 2] = a[o4 + 2] - orig[o4 + 2];
      diffB[o3] = b[o4] - orig[o4];
      diffB[o3 + 1] = b[o4 + 1] - orig[o4 + 1];
      diffB[o3 + 2] = b[o4 + 2] - orig[o4 + 2];
    }
    return computePearsonCorrelation(diffA, diffB);
  }

  const [imgBundle, setImgBundle] = useState<ImageSimulationBundle>(() => {
    const initImg = generateSyntheticTestImage(256, 256, 'calibration_chart');
    const initSeedB =
      DEFAULT_INV2_IMG.imgSeedB !== DEFAULT_INV2_IMG.imgSeedA
        ? DEFAULT_INV2_IMG.imgSeedB
        : DEFAULT_INV2_IMG.imgSeedA + 1009;
    const condA = applyImageNoise(initImg, 'gaussian', DEFAULT_INV2_IMG.imgNoiseStdA, DEFAULT_INV2_IMG.imgSeedA, 0);
    const condB = applyImageNoise(initImg, 'uniform', DEFAULT_INV2_IMG.imgNoiseStdA, initSeedB, 0);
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
      stdA: DEFAULT_INV2_IMG.imgNoiseStdA,
      stdB: DEFAULT_INV2_IMG.imgNoiseStdA,
      seedA: DEFAULT_INV2_IMG.imgSeedA,
      seedB: initSeedB,
      crossNoiseCorr: computeRgbaNoiseCorr(initImg.rgba, condA.noisyRgba, condB.noisyRgba),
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
        seedB =
          targetParams.imgSeedB !== targetParams.imgSeedA
            ? targetParams.imgSeedB
            : targetParams.imgSeedA + 1009;
        labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      } else if (targetParams.imgCompareMode === 'seed') {
        seedB = targetParams.imgSeedB;
        labelA = `Cond A (Seed ${seedA})`;
        labelB = `Cond B (Seed ${seedB})`;
      } else {
        stdB = targetParams.imgNoiseStdB;
        seedB =
          targetParams.imgSeedB !== targetParams.imgSeedA
            ? targetParams.imgSeedB
            : targetParams.imgSeedA + 1009;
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
          crossNoiseCorr: computeRgbaNoiseCorr(
            sourceSnapshot.rgba,
            condA.noisyRgba,
            condB.noisyRgba,
          ),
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
        crossNoiseCorrelation: imgBundle.crossNoiseCorr,
        originalLuminanceStats: imgBundle.condA.originalLumaStats,
        conditionA: {
          label: imgBundle.labelA,
          generator:
            imgBundle.distA === 'gaussian'
              ? 'Mulberry32 + Box-Muller'
              : 'Mulberry32 + Inverse-CDF Uniform',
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
          generator:
            imgBundle.distB === 'gaussian'
              ? 'Mulberry32 + Box-Muller'
              : 'Mulberry32 + Inverse-CDF Uniform',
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
      metric: 'Noise Excess Kurtosis (Full Kurtosis)',
      theoretical: `${imgBundle.distA === 'gaussian' ? '0.000 (3.00)' : '-1.200 (1.80)'} / ${imgBundle.distB === 'gaussian' ? '0.000 (3.00)' : '-1.200 (1.80)'}`,
      conditionA: `${imgBundle.condA.measuredNoiseStats.excessKurtosis.toFixed(3)} (${(imgBundle.condA.measuredNoiseStats.excessKurtosis + 3).toFixed(2)})`,
      conditionB: `${imgBundle.condB.measuredNoiseStats.excessKurtosis.toFixed(3)} (${(imgBundle.condB.measuredNoiseStats.excessKurtosis + 3).toFixed(2)})`,
      unit: 'shape',
    },
    {
      metric: 'Noisy Luminance Excess Kurtosis (Full)',
      theoretical: `${imgBundle.condA.originalLumaStats.excessKurtosis.toFixed(3)} (Orig)`,
      conditionA: `${imgBundle.condA.noisyLumaStats.excessKurtosis.toFixed(3)} (${(imgBundle.condA.noisyLumaStats.excessKurtosis + 3).toFixed(2)})`,
      conditionB: `${imgBundle.condB.noisyLumaStats.excessKurtosis.toFixed(3)} (${(imgBundle.condB.noisyLumaStats.excessKurtosis + 3).toFixed(2)})`,
      unit: 'shape',
    },
    {
      metric: 'Inter-Stream Noise Correlation r(eA, eB)',
      theoretical: '0.0000 (independent)',
      conditionA: imgBundle.crossNoiseCorr.toFixed(4),
      conditionB: imgBundle.crossNoiseCorr.toFixed(4),
      unit: 'ratio',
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
    <div className="space-y-5 text-[16px]">
      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Distribution</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          {(['gaussian', 'uniform'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => thCtrl.updateDraft({ thDist: d })}
              className={`py-2 rounded-md text-[16px] font-semibold capitalize transition-colors ${
                thDraft.thDist === d
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Sample Size Preset (N)</label>
        <div className="grid grid-cols-3 gap-2">
          {[100, 1000, 10000].map((nVal) => (
            <button
              key={nVal}
              type="button"
              onClick={() => thCtrl.updateDraft({ thN: nVal })}
              className={`py-2 rounded-lg font-mono text-[15px] font-semibold border transition-colors ${
                thDraft.thN === nVal
                  ? 'bg-[#175CD3] text-[#FFFFFF] border-[#175CD3] shadow-xs'
                  : 'bg-[#FFFFFF] text-[#172B4D] border-[#DCE3EB] hover:border-[#175CD3] hover:text-[#175CD3]'
              }`}
            >
              {nVal.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv2-mean" className="text-[16px] font-medium text-[#172B4D]">
            Population Mean (mu)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {thDraft.thMean.toFixed(1)}
          </span>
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv2-var" className="text-[16px] font-medium text-[#172B4D]">
            Population Variance (sigma^2)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="pt-3 border-t border-[#DCE3EB] space-y-2">
        <div className="text-[15px] font-semibold text-[#172B4D]">
          Multi-Decade Convergence (Seed {thExec.thSeed})
        </div>
        {theoretical.convergence.map((pt) => (
          <div key={pt.n} className="flex justify-between text-[15px] font-mono tabular-nums">
            <span className="text-[#52647A]">N={pt.n}:</span>
            <span className="font-semibold text-[#172B4D]">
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
    <div className="space-y-5">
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
            color: '#B45309',
            points: theoretical.convergence.map((c) => ({
              x: Math.log10(c.n),
              y: c.theoreticalSE,
            })),
          },
          {
            id: 'obsErr',
            label: 'Observed |x_bar - mu|',
            color: '#175CD3',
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
    <div className="space-y-5 text-[16px]">
      <div className="space-y-2">
        <span className="block text-[16px] text-[#172B4D] font-semibold">Interactive Thermal Scenarios</span>
        <div className="grid grid-cols-2 gap-2">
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
              className="py-2 px-3 rounded-lg text-[15px] font-medium bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:text-[#175CD3] hover:bg-[#EFF6FF] transition-colors text-left shadow-xs"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Comparison Focus</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          <button
            type="button"
            onClick={() => tempCtrl.updateDraft({ compareMode: 'regime' })}
            className={`py-2 px-2 rounded-md text-[15px] font-semibold transition-colors ${
              tempDraft.compareMode === 'regime'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Operating Regimes
          </button>
          <button
            type="button"
            onClick={() => tempCtrl.updateDraft({ compareMode: 'window' })}
            className={`py-2 px-2 rounded-md text-[15px] font-semibold transition-colors ${
              tempDraft.compareMode === 'window'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Short vs Long N
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="temp-regime-a" className="block text-[16px] font-medium text-[#172B4D]">
          Condition A Regime
        </label>
        <select
          id="temp-regime-a"
          value={tempDraft.regimeA}
          onChange={(e) => tempCtrl.updateDraft({ regimeA: e.target.value as TempRegime })}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          {(Object.keys(REGIME_LABELS) as TempRegime[]).map((r) => (
            <option key={r} value={r}>
              {REGIME_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {tempDraft.compareMode === 'regime' && (
        <div className="space-y-1.5">
          <label htmlFor="temp-regime-b" className="block text-[16px] font-medium text-[#172B4D]">
            Condition B Regime
          </label>
          <select
            id="temp-regime-b"
            value={tempDraft.regimeB}
            onChange={(e) => tempCtrl.updateDraft({ regimeB: e.target.value as TempRegime })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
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
        <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-lg p-3.5 text-[15px] text-[#172B4D] leading-relaxed">
          <strong className="text-[#B45309]">Simulated Unstable Regime: </strong>
          Models control-loop hunting plus overheating ramp:
          <span className="block font-mono text-[14px] text-[#52647A] mt-1">
            T_true[k] = T_nom + 2.5*sin(7*pi*p) + 3.2*p^2
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="temp-noise" className="text-[16px] font-medium text-[#172B4D]">
            Measurement Noise (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="temp-offset" className="text-[16px] font-medium text-[#172B4D]">
            Sensor Calibration Offset
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="temp-longn" className="text-[16px] font-medium text-[#172B4D]">
            Observation Window N
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {tempDraft.longWindowN}
          </span>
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
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="temp-shortn" className="text-[16px] font-medium text-[#172B4D]">
              Short Window N_A
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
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
            color: '#175CD3',
            points: tempData.condA.index.map((x, i) => ({ x, y: tempData.condA.readings[i] })),
          },
          {
            id: 'condB',
            label: tempData.labelB,
            color: '#B45309',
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
          barColor="#175CD3"
          curveColor="#B45309"
        />
        <HistogramPdfPlot
          title={`${tempData.labelB} Distribution`}
          xLabel="Temperature (°C)"
          bins={tempData.condB.histogram.bins}
          pdfCurve={tempData.condB.histogram.pdfCurve}
          sampleMean={tempData.condB.stats.sampleMean}
          theoreticalMean={tempData.condB.theoreticalMean}
          barColor="#B45309"
          curveColor="#175CD3"
        />
      </div>
    </div>
  );

  const imageApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="image-source-select" className="block text-[16px] text-[#172B4D] font-medium">
          2D Image Source
        </label>
        <select
          id="image-source-select"
          value={imgDraft.imgSourceMode}
          onChange={(e) =>
            imgCtrl.updateDraft({ imgSourceMode: e.target.value as ImageSourceMode })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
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
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1.5 text-[15px] text-[#172B4D]">
        <div className="flex justify-between">
          <span className="text-[#52647A]">Draft Canvas Size:</span>
          <span className="font-mono tabular-nums font-semibold text-[#175CD3]">
            {draftImageSource.width} × {draftImageSource.height} px
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#52647A]">Executed RGB Channels:</span>
          <span className="font-mono tabular-nums font-medium text-[#172B4D]">
            {imgBundle.condA.totalChannels.toLocaleString()}
          </span>
        </div>
        {imgDraft.imgSourceMode === 'uploaded' && uploadedMeta && (
          <div className="flex justify-between">
            <span className="text-[#52647A]">Uploaded Original:</span>
            <span className="font-mono tabular-nums font-medium text-[#172B4D]">
              {uploadedMeta.originalWidth} × {uploadedMeta.originalHeight} px
              {uploadedMeta.resized ? ' (resized)' : ''}
            </span>
          </div>
        )}
        <div className="text-[14px] text-[#52647A] pt-1.5 border-t border-[#DCE3EB]">
          2D spatial noise per RGB channel [0..255]; alpha preserved, source buffer immutable.
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-[16px] text-[#172B4D] font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-3 gap-1 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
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
              className={`py-2 px-1.5 rounded-md text-[14px] font-semibold transition-colors whitespace-nowrap ${
                imgDraft.imgCompareMode === mode.id
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="img-dist-a" className="block text-[16px] font-medium text-[#172B4D]">
          Condition A Spatial Noise Model
        </label>
        <select
          id="img-dist-a"
          value={imgDraft.imgDistA}
          onChange={(e) =>
            imgCtrl.updateDraft({ imgDistA: e.target.value as NoiseDistribution })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="gaussian">Gaussian 2D Spatial Noise</option>
          <option value="uniform">Uniform 2D Spatial Noise</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="img-std-a" className="text-[16px] font-medium text-[#172B4D]">
            {imgDraft.imgCompareMode === 'intensity'
              ? 'Condition A Intensity (sigma_A)'
              : 'Noise Intensity (sigma)'}
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="img-std-b" className="text-[16px] font-medium text-[#172B4D]">
              Condition B Intensity (sigma_B)
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="img-mean" className="text-[16px] font-medium text-[#172B4D]">
            Additive Brightness Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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
        <div className="space-y-1.5">
          <label htmlFor="img-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A
          </label>
          <input
            id="img-seeda"
            type="number"
            value={imgDraft.imgSeedA}
            onChange={(e) => imgCtrl.updateDraft({ imgSeedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="img-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B
          </label>
          <input
            id="img-seedb"
            type="number"
            value={imgDraft.imgSeedB}
            onChange={(e) => imgCtrl.updateDraft({ imgSeedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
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

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condA.noisyRgba, 'inv02_condition_a_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[15px] font-semibold text-[#175CD3] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:bg-[#EFF6FF] hover:border-[#175CD3] whitespace-nowrap transition-colors"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download PNG A
        </button>
        <button
          type="button"
          onClick={() =>
            void handleExportPng(imgBundle.condB.noisyRgba, 'inv02_condition_b_noisy.png')
          }
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[15px] font-semibold text-[#B45309] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:bg-[#FFFBEB] hover:border-[#B45309] whitespace-nowrap transition-colors"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download PNG B
        </button>
      </div>

      {imgWorkerError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3.5 py-2.5 text-[15px] text-[#B42318]"
        >
          {imgWorkerError}
        </div>
      )}
    </div>
  );

  // Lightweight 3x3 spatial mean denoising preview computed strictly from executed imgBundle (no DSP engine mutation)
  const imageDenoisePreview = useMemo(() => {
    const { origRgba, condB, width, height } = imgBundle;
    const noisy = condB.noisyRgba;
    if (width < 3 || height < 3 || origRgba.length !== width * height * 4) {
      return null;
    }
    let mseSum = 0;
    const count = width * height * 3;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          let hits = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= height) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx;
              if (xx < 0 || xx >= width) continue;
              acc += noisy[(yy * width + xx) * 4 + c];
              hits += 1;
            }
          }
          const avg = Math.round(acc / hits);
          const diff = avg - origRgba[(y * width + x) * 4 + c];
          mseSum += diff * diff;
        }
      }
    }
    const smoothedMse = mseSum / Math.max(1, count);
    const smoothedPsnrDb =
      smoothedMse <= 1e-9 ? Infinity : 10 * Math.log10((255 * 255) / smoothedMse);
    return {
      noisyMse: condB.quality.mse,
      noisyPsnrDb: condB.quality.psnrDb,
      smoothedMse,
      smoothedPsnrDb,
      psnrGainDb:
        Number.isFinite(smoothedPsnrDb) && Number.isFinite(condB.quality.psnrDb)
          ? smoothedPsnrDb - condB.quality.psnrDb
          : 0,
    };
  }, [imgBundle]);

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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[15px]">
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[17px] text-[#175CD3]">{imgBundle.labelA} Quality &amp; Noise</span>
            <span className="font-mono text-[12px] text-[#52647A]">
              {imgBundle.distA === 'gaussian' ? 'Mulberry32 + Box-Muller' : 'Mulberry32 + Inverse-CDF'} · Seed {imgBundle.seedA}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[14px] text-[#172B4D]">
            MSE={imgBundle.condA.quality.mse.toFixed(2)} · RMSE=
            {imgBundle.condA.quality.rmse.toFixed(2)} · PSNR=
            {formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB · SNR=
            {formatImageSnrDb(imgBundle.condA.quality.snrDb)} dB
          </div>
          <div className="font-mono tabular-nums text-[13px] text-[#52647A]">
            Mean={imgBundle.condA.measuredNoiseStats.sampleMean.toFixed(2)} · Var=
            {imgBundle.condA.measuredNoiseStats.unbiasedVariance.toFixed(2)} · Kurtosis=
            {(imgBundle.condA.measuredNoiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
            {imgBundle.condA.measuredNoiseStats.excessKurtosis.toFixed(3)}) · Clipped=
            {imgBundle.condA.clippedChannelCount.toLocaleString()} ch
          </div>
        </div>
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[17px] text-[#B45309]">{imgBundle.labelB} Quality &amp; Noise</span>
            <span className="font-mono text-[12px] text-[#52647A]">
              {imgBundle.distB === 'gaussian' ? 'Mulberry32 + Box-Muller' : 'Mulberry32 + Inverse-CDF'} · Seed {imgBundle.seedB}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[14px] text-[#172B4D]">
            MSE={imgBundle.condB.quality.mse.toFixed(2)} · RMSE=
            {imgBundle.condB.quality.rmse.toFixed(2)} · PSNR=
            {formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB · SNR=
            {formatImageSnrDb(imgBundle.condB.quality.snrDb)} dB
          </div>
          <div className="font-mono tabular-nums text-[13px] text-[#52647A]">
            Mean={imgBundle.condB.measuredNoiseStats.sampleMean.toFixed(2)} · Var=
            {imgBundle.condB.measuredNoiseStats.unbiasedVariance.toFixed(2)} · Kurtosis=
            {(imgBundle.condB.measuredNoiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
            {imgBundle.condB.measuredNoiseStats.excessKurtosis.toFixed(3)}) · Clipped=
            {imgBundle.condB.clippedChannelCount.toLocaleString()} ch
          </div>
        </div>
      </div>

      {imageDenoisePreview && (
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 text-[16px] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[17px] text-[#15803D]">
              Spatial 3×3 Box-Averaging Trade-Off Estimate ({imgBundle.labelB})
            </span>
            <span className="font-mono tabular-nums text-[15px] font-medium text-[#172B4D]">
              Noisy PSNR: {formatPsnrDb(imageDenoisePreview.noisyPsnrDb)} dB → 3×3 Mean:{' '}
              {formatPsnrDb(imageDenoisePreview.smoothedPsnrDb)} dB (
              {imageDenoisePreview.psnrGainDb >= 0 ? '+' : ''}
              {imageDenoisePreview.psnrGainDb.toFixed(2)} dB)
            </span>
          </div>
          <p className="text-[15px] text-[#52647A] leading-relaxed">
            Averaging 9 nearby pixels suppresses independent random grain on smooth patches, but can slightly blur fine edges on detailed test patterns when initial noise is very low.
          </p>
        </div>
      )}

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 text-[16px] space-y-2" data-testid="inv2-image-similarity-explanation">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[17px] text-[#175CD3]">
            Why Equal-Variance Gaussian &amp; Uniform Noise Look Nearly Identical (and What Differs)
          </span>
          <span className="font-mono tabular-nums text-[13px] px-2.5 py-0.5 rounded bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D]">
            Cross-Corr r(e_A, e_B) = {imgBundle.crossNoiseCorr.toFixed(4)}
          </span>
        </div>
        <p className="text-[15px] text-[#172B4D] leading-relaxed">
          <strong className="font-semibold text-[#172B4D]">Equal Spatial Power &amp; Retinal Pooling: </strong>
          {imgExec.imgCompareMode === 'dist'
            ? `At matched σ = ${imgBundle.stdA} levels (σ² = ${(imgBundle.stdA * imgBundle.stdA).toFixed(0)} lv²), Gaussian and Uniform noise produce essentially identical MSE (${imgBundle.condA.quality.mse.toFixed(1)} vs ${imgBundle.condB.quality.mse.toFixed(1)}), PSNR (${formatPsnrDb(imgBundle.condA.quality.psnrDb)} vs ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB), and flat white 2D spectra. Because human vision pools local pixel neighborhoods, the Central Limit Theorem smooths local patch differences and hides the kurtosis gap (${(imgBundle.condA.measuredNoiseStats.excessKurtosis + 3).toFixed(2)} vs ${(imgBundle.condB.measuredNoiseStats.excessKurtosis + 3).toFixed(2)}).`
            : `Realized MSE rises quadratically with noise variance plus any brightness bias (μ² + σ²): Condition A measured MSE = ${imgBundle.condA.quality.mse.toFixed(1)} (PSNR ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB, SNR ${formatImageSnrDb(imgBundle.condA.quality.snrDb)} dB) vs. Condition B MSE = ${imgBundle.condB.quality.mse.toFixed(1)} (PSNR ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB).`}
        </p>
        <p className="text-[15px] text-[#52647A] leading-relaxed">
          <strong className="font-semibold text-[#172B4D]">Tails, Clamping &amp; Shoulder Density: </strong>
          Neither distribution is universally more visible: Uniform concentrates slightly higher density inside the ±[1.2σ, 1.732σ] mid-shoulder without outliers, while Gaussian spawns ~8.3% outer-tail spikes past ±√3·σ (±{(Math.sqrt(3) * imgBundle.stdA).toFixed(1)} lv) that clip earlier at 0/255 ({imgBundle.condA.clippedChannelCount.toLocaleString()} vs {imgBundle.condB.clippedChannelCount.toLocaleString()} clipped ch). Notice the noise histograms below separate the bell vs. box shapes unmistakably.
        </p>
      </div>

      <HistogramPdfPlot
        title={`Original Image Luminance Histogram (${imgBundle.width}×${imgBundle.height} px)`}
        xLabel="Luminance Y [0..255]"
        bins={imgBundle.condA.originalLumaHistogram.bins}
        pdfCurve={imgBundle.condA.originalLumaHistogram.pdfCurve}
        sampleMean={imgBundle.condA.originalLumaStats.sampleMean}
        theoreticalMean={imgBundle.condA.originalLumaStats.sampleMean}
        barColor="#15803D"
        curveColor="#52647A"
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
          barColor="#175CD3"
          curveColor="#B45309"
          testId="inv2-image-luma-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Luminance Histogram`}
          xLabel="Noisy Luminance Y [0..255]"
          bins={imgBundle.condB.lumaHistogram.bins}
          pdfCurve={imgBundle.condB.lumaHistogram.pdfCurve}
          sampleMean={imgBundle.condB.noisyLumaStats.sampleMean}
          theoreticalMean={imgBundle.condB.originalLumaStats.sampleMean + imgExec.imgNoiseMean}
          barColor="#B45309"
          curveColor="#175CD3"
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
          barColor="#175CD3"
          curveColor="#B45309"
          testId="inv2-image-noise-hist-a"
        />
        <HistogramPdfPlot
          title={`${imgBundle.labelB} Spatial Noise vs Analytical PDF`}
          xLabel="Realized Pixel Error (levels)"
          bins={imgBundle.condB.noiseHistogram.bins}
          pdfCurve={imgBundle.condB.noiseHistogram.pdfCurve}
          sampleMean={imgBundle.condB.measuredNoiseStats.sampleMean}
          theoreticalMean={imgExec.imgNoiseMean}
          barColor="#B45309"
          curveColor="#175CD3"
          testId="inv2-image-noise-hist-b"
        />
      </div>
    </div>
  );

  const switcherHeader = (
    <div
      role="tablist"
      aria-label="Investigator 02 Real-World Engineering Applications"
      className="flex flex-wrap items-center gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-1.5"
      onKeyDown={(e) => {
        const order: ApplicationMode[] = ['image', 'temperature'];
        const curIdx = order.indexOf(appMode);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          setAppMode(order[(curIdx + 1) % order.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setAppMode(order[(curIdx - 1 + order.length) % order.length]);
        }
      }}
    >
      <button
        id="inv2-tab-image"
        type="button"
        role="tab"
        aria-selected={appMode === 'image'}
        onClick={() => setAppMode('image')}
        className={`px-4 py-2 rounded-md text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'image'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        1. Add Noise to a Photograph
      </button>
      <button
        id="inv2-tab-temperature"
        type="button"
        role="tab"
        aria-selected={appMode === 'temperature'}
        onClick={() => setAppMode('temperature')}
        className={`px-4 py-2 rounded-md text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'temperature'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        2. Industrial Temperature Monitoring
      </button>
      <span className="ml-auto text-[15px] text-[#52647A] px-2 hidden sm:inline">
        {appMode === 'image'
          ? 'Camera sensor noise, Gaussian vs. Uniform histograms, MSE, RMSE & PSNR'
          : 'Noise characterization in measurement systems & finite-window estimation'}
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
      : imgCtrl.status === 'running'
        ? (
            <RunningResultsBanner
              runNumber={imgCtrl.runNumber}
              label="Running 2D spatial RGB noise & histogram worker..."
              onCancel={handleCancelOrRevertImg}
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
        pendingThRunRef.current = true;
        thCtrl.updateDraft(adj.patch as Partial<Inv2TheoryParams>);
        return;
      }
      if (appMode === 'temperature') {
        pendingTempRunRef.current = true;
        tempCtrl.updateDraft(adj.patch as Partial<Inv2TempParams>);
      } else {
        const next = { ...imgDraft, ...(adj.patch as Partial<Inv2ImgParams>) };
        imgCtrl.updateDraft(adj.patch as Partial<Inv2ImgParams>);
        void executeImageSimulation(next);
      }
    },
    [appMode, thCtrl, tempCtrl, imgDraft, imgCtrl, executeImageSimulation],
  );

  const handleApplyChallengePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (appMode === 'temperature') {
        pendingTempRunRef.current = true;
        tempCtrl.updateDraft(patch as Partial<Inv2TempParams>);
      } else {
        const next = { ...imgDraft, ...(patch as Partial<Inv2ImgParams>) };
        imgCtrl.updateDraft(patch as Partial<Inv2ImgParams>);
        void executeImageSimulation(next);
      }
    },
    [appMode, tempCtrl, imgDraft, imgCtrl, executeImageSimulation],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    const conv100 = theoretical.convergence[0];
    const conv10k = theoretical.convergence[2];
    return [
      {
        equationId: 'sample-mean-se',
        liveSummary: `At N = ${thExec.thN}: measured average = ${theoretical.stats.sampleMean.toFixed(3)} (target ${thExec.thMean.toFixed(1)}). Standard error drops from ${conv100.theoreticalSE.toFixed(4)} (N=100) to ${conv10k.theoreticalSE.toFixed(4)} (N=10,000).`,
      },
      {
        equationId: 'bessel-variance',
        liveSummary:
          appMode === 'temperature'
            ? `Temp Cond A s² = ${tempData.condA.stats.unbiasedVariance.toFixed(3)} °C² vs Cond B s² = ${tempData.condB.stats.unbiasedVariance.toFixed(3)} °C² (noise target σ² = ${(tempExec.noiseStd * tempExec.noiseStd).toFixed(3)}).`
            : `Theory N = ${thExec.thN}: unbiased variance s² = ${theoretical.stats.unbiasedVariance.toFixed(4)} (target ${thExec.thVariance.toFixed(2)}).`,
      },
      {
        equationId: 'image-psnr-luma',
        liveSummary: `Image Cond A: MSE = ${imgBundle.condA.quality.mse.toFixed(2)}, PSNR = ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB | Cond B: MSE = ${imgBundle.condB.quality.mse.toFixed(2)}, PSNR = ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB.`,
      },
    ];
  }, [theoretical, thExec, appMode, tempData, tempExec, imgBundle]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'temperature') {
      const aBetter =
        tempData.condA.stats.unbiasedVariance <= tempData.condB.stats.unbiasedVariance &&
        tempData.condA.exceedanceCount <= tempData.condB.exceedanceCount;
      return {
        objective: 'Keep random measurement jitter small without missing real temperature faults',
        winnerLabel:
          tempExec.compareMode === 'window'
            ? `${tempData.labelB} (N = ${tempExec.longWindowN}) cut mean wobble (SE) down to ${tempData.condB.stats.standardErrorOfMean.toFixed(4)} °C vs ${tempData.condA.stats.standardErrorOfMean.toFixed(4)} °C in ${tempData.labelA}.`
            : `${aBetter ? tempData.labelA : tempData.labelB} stayed closer to the safe target (spread s² = ${(aBetter ? tempData.condA : tempData.condB).stats.unbiasedVariance.toFixed(3)} °C², ${(aBetter ? tempData.condA : tempData.condB).exceedanceCount} alarms).`,
        supportingMetrics: `Cond A mean = ${tempData.condA.stats.sampleMean.toFixed(2)} °C, s² = ${tempData.condA.stats.unbiasedVariance.toFixed(3)} | Cond B mean = ${tempData.condB.stats.sampleMean.toFixed(2)} °C, s² = ${tempData.condB.stats.unbiasedVariance.toFixed(3)}`,
        limitations: 'Very long averaging windows calm random noise well, but react slowly when the machine suddenly overheats.',
        sensitivityToChange: 'Any slow drift or sudden jump pushes total variance up fast no matter how big N is.',
      };
    }
    const aHigherPsnr = imgBundle.condA.quality.psnrDb >= imgBundle.condB.quality.psnrDb;
    return {
      objective: 'Keep image clarity (PSNR) high and avoid bright/dark pixel clipping',
      winnerLabel: `${aHigherPsnr ? imgBundle.labelA : imgBundle.labelB} kept a cleaner image (PSNR = ${formatPsnrDb(Math.max(imgBundle.condA.quality.psnrDb, imgBundle.condB.quality.psnrDb))} dB vs ${formatPsnrDb(Math.min(imgBundle.condA.quality.psnrDb, imgBundle.condB.quality.psnrDb))} dB).`,
      supportingMetrics: `Cond A MSE = ${imgBundle.condA.quality.mse.toFixed(2)}, clipped = ${imgBundle.condA.clippedChannelCount} ch | Cond B MSE = ${imgBundle.condB.quality.mse.toFixed(2)}, clipped = ${imgBundle.condB.clippedChannelCount} ch`,
      limitations: 'PSNR averages error over the whole photo equally and does not know whether noise sits in flat skies or busy edges.',
      sensitivityToChange: 'Doubling pixel noise σ makes MSE 4× worse and drops PSNR by about 6 dB until [0, 255] limits clip the pixels.',
    };
  }, [appMode, tempData, tempExec, imgBundle]);

  const resultsEvidence: ResultsEvidenceData = useMemo(() => {
    if (appMode === 'temperature') {
      const targetVar = tempExec.noiseStd * tempExec.noiseStd;
      return {
        items: [
          {
            metric: 'Sample Mean & Standard Error (SE)',
            measuredValue: `Cond A: ${tempData.condA.stats.sampleMean.toFixed(3)} °C (SE ${tempData.condA.stats.standardErrorOfMean.toFixed(4)}) · Cond B: ${tempData.condB.stats.sampleMean.toFixed(3)} °C (SE ${tempData.condB.stats.standardErrorOfMean.toFixed(4)})`,
            whatItMeasures:
              'Estimated baseline temperature [[math:\\bar{x}]] and uncertainty [[math:\\text{SE} = s / \\sqrt{N}]].',
            whatChangedAndWhy:
              tempExec.compareMode === 'window'
                ? `Increasing window size from N = ${tempExec.shortWindowN} to N = ${tempExec.longWindowN} pulled SE down by [[math:\\sqrt{N}]].`
                : `Condition B (${tempExec.regimeB.replace('_', ' ')}) shifted away from the ${tempExec.nominalTempC.toFixed(1)} °C nominal setpoint while Condition A stayed near target.`,
            engineeringMeaning:
              'Large windows calm random jitter, whereas mean drift flags real heating/cooling changes.',
          },
          {
            metric: 'Unbiased Variance s² vs Expected σ²',
            measuredValue: `Cond A: ${tempData.condA.stats.unbiasedVariance.toFixed(4)} °C² · Cond B: ${tempData.condB.stats.unbiasedVariance.toFixed(4)} °C² (Noise σ² = ${targetVar.toFixed(4)})`,
            whatItMeasures:
              'Total spread via Bessel-corrected variance [[math:s^2 = \\frac{1}{N-1}\\sum (x_i - \\bar{x})^2]].',
            whatChangedAndWhy:
              tempData.condB.stats.unbiasedVariance > targetVar * 1.4
                ? `Because Condition B is non-stationary (drift, step, or oscillation), total spread s² jumped well above baseline sensor noise σ² = ${targetVar.toFixed(3)} °C².`
                : `Under steady conditions, s² converged closely toward the theoretical sensor noise variance σ² = ${targetVar.toFixed(3)} °C².`,
            engineeringMeaning:
              'When s² exceeds normal noise σ², the machine itself is shifting—taking a larger sample N will not fix it.',
          },
          {
            metric: `Safety Threshold Exceedances (> ${(tempExec.nominalTempC + 3).toFixed(1)} °C)`,
            measuredValue: `Cond A: ${tempData.condA.exceedanceCount} · Cond B: ${tempData.condB.exceedanceCount} samples`,
            whatItMeasures:
              'Count of readings crossing the high-temperature alarm limit.',
            whatChangedAndWhy:
              tempData.condB.exceedanceCount > tempData.condA.exceedanceCount
                ? `Mean drift or oscillation in Condition B pushed ${tempData.condB.exceedanceCount} readings past the upper alarm boundary.`
                : 'Both conditions kept exceedances low relative to the alarm band.',
            engineeringMeaning:
              'Tracking exceedances alongside variance distinguishes harmless jitter from unsafe process drift.',
          },
        ],
        canConclude: [
          `At [[math:N = ${tempData.condB.stats.n}]], steady-state standard error obeys [[math:\\text{SE} = \\sigma/\\sqrt{N}]] (theory lab SE drops 10× from N = 100 to N = 10,000).`,
          `Condition A averaged ${tempData.condA.stats.sampleMean.toFixed(2)} °C (${tempData.condA.exceedanceCount} alarms) while Condition B averaged ${tempData.condB.stats.sampleMean.toFixed(2)} °C (${tempData.condB.exceedanceCount} alarms).`,
          'Bessel correction (N − 1) prevents small samples from systematically under-estimating true variance.',
        ],
        cannotConclude: [
          'Cannot treat this synthetic thermal sequence as real plant telemetry with sensor thermal lag or closed-loop PID delays.',
          'Cannot pinpoint whether an elevated variance came from a heater fault, coolant blockage, or wiring drift without physical checks.',
          'Cannot erase a real temperature step or drift merely by averaging over a huge window N—averaging blurs sudden shifts.',
        ],
      };
    }

    const totalChan = Math.max(1, imgBundle.condA.totalChannels);
    const clipPctA = (100 * imgBundle.condA.clippedChannelCount) / totalChan;
    const clipPctB = (100 * imgBundle.condB.clippedChannelCount) / totalChan;

    return {
      items: [
        {
          metric: 'Pixel Error (MSE & PSNR)',
          measuredValue: `Cond A: ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB (MSE ${imgBundle.condA.quality.mse.toFixed(1)}) · Cond B: ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB (MSE ${imgBundle.condB.quality.mse.toFixed(1)})`,
          whatItMeasures:
            'Squared pixel distortion [[math:\\text{MSE}]] and logarithmic clarity score [[math:\\text{PSNR} = 10\\log_{10}(255^2 / \\text{MSE})]].',
          whatChangedAndWhy:
            imgBundle.stdA !== imgBundle.stdB
              ? `Changing spatial noise intensity between σ_A = ${imgBundle.stdA} and σ_B = ${imgBundle.stdB} scaled MSE roughly with σ².`
              : `Equal variance σ = ${imgBundle.stdA} produces nearly matching global PSNR across ${imgBundle.width}×${imgBundle.height} pixels even when seeds or distributions change.`,
          engineeringMeaning:
            'Higher PSNR reliably marks cleaner overall pixel fidelity, while MSE directly reflects total noise energy.',
        },
        {
          metric: '8-Bit Saturation & Clipped RGB Channels',
          measuredValue: `Cond A: ${imgBundle.condA.clippedChannelCount.toLocaleString()} (${clipPctA.toFixed(1)}%) · Cond B: ${imgBundle.condB.clippedChannelCount.toLocaleString()} (${clipPctB.toFixed(1)}%)`,
          whatItMeasures:
            'RGB sub-pixels forced against the hard 0 (black) or 255 (white) byte walls.',
          whatChangedAndWhy:
            imgBundle.condB.clippedChannelCount > 0 || imgBundle.condA.clippedChannelCount > 0
              ? `Tail spikes plus brightness offset (μ = ${imgExec.imgNoiseMean}) pushed channels outside [0, 255], shrinking realized noise variance below theoretical σ².`
              : 'At low noise and zero brightness offset, virtually no pixels hit 0 or 255.',
          engineeringMeaning:
            'Clipping permanently destroys highlight and shadow detail and biases measured image histograms toward 0 and 255.',
        },
        {
          metric: 'Spatial Distribution & 3×3 Mean Denoising Trade-Off',
          measuredValue: imageDenoisePreview
            ? `Cond B 3×3 Mean: ${formatPsnrDb(imageDenoisePreview.smoothedPsnrDb)} dB (${imageDenoisePreview.psnrGainDb >= 0 ? '+' : ''}${imageDenoisePreview.psnrGainDb.toFixed(2)} dB vs noisy)`
            : `Cond B Noise Var: ${imgBundle.condB.measuredNoiseStats.unbiasedVariance.toFixed(1)}`,
          whatItMeasures:
            'How 2D noise distribution tails and simple spatial box averaging affect image fidelity.',
          whatChangedAndWhy:
            'Because noise is spatially independent across adjacent pixels, averaging 9 neighbors cuts random variance—but blurs sharp edges.',
          engineeringMeaning:
            'Simple spatial smoothing helps when noise σ is high on flat zones, whereas edge-preserving filters are needed to protect fine lines.',
        },
      ],
      canConclude: [
        `On "${imgBundle.sourceLabel}" (${imgBundle.width}×${imgBundle.height} px), Cond A scored ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB PSNR and Cond B scored ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB PSNR.`,
        'Realized post-clipping noise mean and variance diverge from target [[math:\\mu, \\sigma^2]] whenever pixels hit 0 or 255.',
        'Global PSNR summarizes pixel energy well via [[math:10\\log_{10}(255^2/\\text{MSE})]], making σ comparisons quantitative.',
      ],
      cannotConclude: [
        'Cannot claim PSNR tells you how annoying noise looks to human eyes across flat areas vs textured edges.',
        'Cannot treat simple 3×3 spatial averaging as a lossless denoiser—it trades high-frequency edge sharpness for lower noise variance.',
        'Cannot conflate 2D independent RGB spatial noise with lens optical blur, JPEG block compression, or motion blur.',
      ],
    };
  }, [appMode, tempData, tempExec, imgBundle, imgExec, imageDenoisePreview]);

  const finalAnswer: FinalInvestigationAnswerData = useMemo(() => {
    if (appMode === 'temperature') {
      return {
        question:
          'How many temperature readings N do we need to estimate the baseline reliably without hiding a real heating fault?',
        whatWeDid: `We simulated N = ${tempData.condA.stats.n} readings (${tempData.labelA}) vs N = ${tempData.condB.stats.n} readings (${tempData.labelB}) around ${tempExec.nominalTempC.toFixed(1)} °C with sensor noise [[math:\\sigma = ${tempExec.noiseStd.toFixed(2)}]] °C, alongside theoretical convergence tests at N = 100, 1,000, and 10,000.`,
        whatWeObserved: `Theory SE dropped 10× from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} (N=100) to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} (N=10,000). In the temperature run, ${tempData.labelA} measured mean = ${tempData.condA.stats.sampleMean.toFixed(2)} °C (s² = ${tempData.condA.stats.unbiasedVariance.toFixed(3)}, ${tempData.condA.exceedanceCount} alarms) vs ${tempData.labelB} mean = ${tempData.condB.stats.sampleMean.toFixed(2)} °C (s² = ${tempData.condB.stats.unbiasedVariance.toFixed(3)}, ${tempData.condB.exceedanceCount} alarms).`,
        whyItHappened:
          'Under steady conditions, random positive and negative sensor noise cancels at rate [[math:\\sigma/\\sqrt{N}]]. When real drift or step faults appear, the underlying mean moves and inflates total variance s².',
        whatResultsMean:
          'Sample averaging defeats stationary sensor noise, whereas rising variance s² above σ² signals real non-stationary process faults.',
        recommendation:
          'Use medium/large steady windows (N ≥ 200) to track baseline mean accurately, paired with shorter moving checks or variance alarms to catch sudden steps fast.',
        limitations:
          'Synthetic plant model with white noise; excludes thermocouple thermal lag, serial correlation drift, and closed-loop controller feedback.',
        finalConclusion: `Increasing N shrinks random mean error predictably via [[math:1/\\sqrt{N}]], while comparing unbiased variance s² (${tempData.condA.stats.unbiasedVariance.toFixed(3)} vs ${tempData.condB.stats.unbiasedVariance.toFixed(3)}) and threshold exceedances (${tempData.condB.exceedanceCount} alarms) keeps real thermal faults visible.`,
        supportingFormulaLatex: String.raw`\text{SE} = \frac{\sigma}{\sqrt{N}}, \qquad s^2 = \frac{1}{N-1}\sum_{i=1}^N (x_i - \bar{x})^2`,
        supportingFormulaCaption: 'Average error shrinks as 1/√N, while Bessel-corrected s² tracks true process spread.',
      };
    }

    return {
      question:
        'How does increasing spatial pixel noise change image histograms, byte clipping, MSE, and PSNR?',
      whatWeDid: `We applied 2D spatial RGB noise across "${imgBundle.sourceLabel}" (${imgBundle.width}×${imgBundle.height} px) comparing ${imgBundle.labelA} against ${imgBundle.labelB}, plus an interactive 3×3 spatial mean estimate.`,
      whatWeObserved: `${imgBundle.labelA} achieved PSNR = ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB (${imgBundle.condA.clippedChannelCount.toLocaleString()} clipped channels), while ${imgBundle.labelB} measured PSNR = ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB (${imgBundle.condB.clippedChannelCount.toLocaleString()} clipped channels).`,
      whyItHappened:
        'MSE grows with noise variance [[math:\\sigma^2]], widening the clean luminance histogram bars and pushing outer pixel values into hard [0, 255] byte limits.',
      whatResultsMean:
        'Measuring noisy luminance histograms and clipped channel counts reveals camera grain and brightness saturation immediately, even before comparing PSNR.',
      recommendation:
        'Prevent clipping first (zero brightness bias μ, control exposure/gain σ), and use edge-aware denoising instead of plain box blurring when sharp detail matters.',
      limitations:
        'Applies independent pixel-wise additive RGB noise in 8-bit sRGB rather than sensor Poisson shot noise or human perceptual SSIM.',
      finalConclusion: `Spatial pixel statistics clearly quantify visual degradation: ${imgBundle.labelA} vs ${imgBundle.labelB} shows PSNR shifting from ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB to ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB alongside ${imgBundle.condB.clippedChannelCount.toLocaleString()} saturated byte channels.`,
      supportingFormulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
      supportingFormulaCaption: 'PSNR converts pixel mean-squared error into an interpretable decibel image quality score.',
    };
  }, [appMode, tempData, tempExec, theoretical, imgBundle]);

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      activeAppBriefKey={appMode}
      onSelectAppBriefKey={(k) => setAppMode(k as ApplicationMode)}
      alerts={stage7Alerts}
      onApplyAdjustment={handleApplyAdjustment}
      liveEquationBindings={liveEquationBindings}
      comparativeDecision={comparativeDecision}
      resultsEvidence={resultsEvidence}
      finalAnswer={finalAnswer}
      disclaimer={
        appMode === 'temperature'
          ? 'These temperature logs (including overheating examples) are synthetic simulations made for learning—never live factory data.'
          : 'Image noise here is added across 2D RGB pixels [0..255] without altering your original picture. 2D pixel noise acts differently from 1D sound waves.'
      }
      applicationTitleOverride={
        appMode === 'image' ? 'Add Noise to a Photograph' : spec.applicationTitle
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
      executedSettingsSummary={
        appMode === 'temperature'
          ? `Mode: ${tempExec.compareMode} · Regimes: ${tempExec.regimeA} vs ${tempExec.regimeB} · T_nom = ${tempExec.nominalTempC.toFixed(1)} °C · σ = ${tempExec.noiseStd.toFixed(2)} °C · Offset = ${tempExec.sensorOffset.toFixed(2)} °C · Windows ${tempExec.shortWindowN}/${tempExec.longWindowN}`
          : `Source: ${imgBundle.sourceLabel} (${imgBundle.width}×${imgBundle.height} px) · Compare: ${imgExec.imgCompareMode} · σ_A = ${imgBundle.stdA} lv / σ_B = ${imgBundle.stdB} lv · μ = ${imgExec.imgNoiseMean} lv · Seeds ${imgBundle.seedA}/${imgBundle.seedB}`
      }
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
          onApplyChallengePatch={handleApplyChallengePatch}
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
                  ? `We kept the same ${tempExec.regimeA.replace('_', ' ')} temperature behavior and increased the sample count from N = ${tempExec.shortWindowN} (Cond A) to N = ${tempExec.longWindowN} (Cond B).`
                  : `We compared ${tempExec.regimeA.replace('_', ' ')} (Cond A) against ${tempExec.regimeB.replace('_', ' ')} (Cond B) using N = ${tempExec.longWindowN} readings each.`,
              whyItChanged:
                tempExec.compareMode === 'window'
                  ? 'More readings average out random plus-and-minus fluctuations, making the average steady and accurate.'
                  : 'Real overheating, drift, or cycling pulls the actual temperature away from the target, so spread and alarms jump far above normal random noise.',
              mathProperty:
                'The error of the sample average shrinks as [[math:\\text{SE} = \\sigma / \\sqrt{N}]] (4× more readings cuts error in half). Dividing variance by [[math:N - 1]] prevents short windows from looking artificially small.',
              engineeringConclusion:
                'Use larger sample averages to measure steady background noise accurately, and use short moving checks to catch sudden overheating quickly.',
              whatToInvestigateNext:
                'Switch between "Compare Window Lengths" and "Compare Machine Regimes" to see how N helps calm noise but cannot erase a real temperature jump.',
              whatEngineerShouldDo:
                tempData.condB.exceedanceCount > 0
                  ? 'Inspect the rising trend in Condition B—the alarms reflect a real shift above the limit, not just random sensor jitter.'
                  : 'Keep enough readings (N ≥ 200) for calm steady monitoring, and watch the alarm line for upward drift.',
            }
          : {
              whatChanged:
                imgExec.imgCompareMode === 'dist'
                  ? `Condition A adds ${imgBundle.distA} pixel noise ([[math:\\sigma = ${imgBundle.stdA}]]) while Condition B adds ${imgBundle.distB} pixel noise at the same brightness shift (${imgExec.imgNoiseMean}).`
                  : imgExec.imgCompareMode === 'seed'
                    ? `Both photos have ${imgBundle.distA} noise ([[math:\\sigma = ${imgBundle.stdA}]]) with different random seeds (${imgBundle.seedA} vs ${imgBundle.seedB}).`
                    : `Condition A uses [[math:\\sigma = ${imgBundle.stdA}]] pixel noise while Condition B uses [[math:\\sigma = ${imgBundle.stdB}]] (${imgBundle.distA}).`,
              whyItChanged:
                imgExec.imgCompareMode === 'dist'
                  ? `At equal variance σ² = ${(imgBundle.stdA * imgBundle.stdA).toFixed(0)} lv², Gaussian and Uniform spatial noise produce nearly identical PSNR (${formatPsnrDb(imgBundle.condA.quality.psnrDb)} vs ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB) and look nearly identical because human vision pools neighboring pixels (CLT). The quantitative differences show clearly in kurtosis (${imgBundle.condA.measuredNoiseStats.excessKurtosis.toFixed(2)} vs ${imgBundle.condB.measuredNoiseStats.excessKurtosis.toFixed(2)}), noise histograms, and outer-tail 0/255 clipping.`
                  : imgExec.imgCompareMode === 'seed'
                    ? `Changing seeds moves grainy specks to new pixels, while global PSNR and MSE stay nearly identical across all ${imgBundle.width * imgBundle.height} pixels.`
                    : 'Stronger noise [[math:\\sigma]] increases MSE quadratically ([[math:\\sigma^2]]), blurring smooth brightness steps and clipping bright/dark pixels at 0 and 255.',
              mathProperty:
                'MSE averages squared pixel differences across all R, G, and B values, and [[math:\\text{PSNR} = 10\\log_{10}(255^2 / \\text{MSE})]] turns that error into an easy-to-compare decibel clarity score.',
              engineeringConclusion:
                'Cutting camera or channel noise [[math:\\sigma]] and avoiding brightness shifts prevents highlight/shadow clipping and restores crisp picture contrast.',
              whatToInvestigateNext:
                'Try switching Compare Mode to "Noise Strength" and raising Brightness Shift to +25 to watch the clipped pixel count jump.',
              whatEngineerShouldDo:
                imgBundle.condB.clippedChannelCount > 0
                  ? 'Lower noise strength [[math:\\sigma]] or remove positive brightness bias so highlights and shadows stop clipping at 0 and 255.'
                  : 'Compare PSNR against the difference image to see how random pixel grain distributes across flat vs. detailed regions.',
            }
      }
      interpretationText={
        appMode === 'temperature'
          ? `In the Theory test, jumping from N = 100 to N = 10,000 cut expected average error from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} (10× smaller). In the Temperature app, ${tempData.labelA} averaged ${tempData.condA.stats.sampleMean.toFixed(2)} °C (${tempData.condA.exceedanceCount} alarms) and ${tempData.labelB} averaged ${tempData.condB.stats.sampleMean.toFixed(2)} °C (${tempData.condB.exceedanceCount} alarms).`
          : `On "${imgBundle.sourceLabel}" (${imgBundle.width}×${imgBundle.height} px): ${imgBundle.labelA} measured PSNR = ${formatPsnrDb(imgBundle.condA.quality.psnrDb)} dB (${imgBundle.condA.clippedChannelCount.toLocaleString()} clipped), while ${imgBundle.labelB} measured PSNR = ${formatPsnrDb(imgBundle.condB.quality.psnrDb)} dB (${imgBundle.condB.clippedChannelCount.toLocaleString()} clipped).`
      }
      directAnswerText={`Taking more samples N makes our averages and histograms steadily more accurate: average error shrinks at [[math:1/\\sqrt{N}]] (from ${theoretical.convergence[0].theoreticalSE.toFixed(4)} at N = 100 down to ${theoretical.convergence[2].theoreticalSE.toFixed(4)} at N = 10,000), sample variance [[math:s^2]] settles near ${thExec.thVariance.toFixed(2)}, and noisy histograms smooth out toward the true bell or flat curve.`}
    />
  );
};
