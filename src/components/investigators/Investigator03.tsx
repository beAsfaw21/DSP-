import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { simulateMachineVibration, VibrationMode } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  AcfNormalization,
  AutocorrelationResult,
  compareAcfEstimators,
  computeAutocorrelation,
  generateAR1Signal,
  lagToFrequencyHz,
  lagToTimeMs,
  NoiseDistribution,
} from '../../dsp';
import {
  applyAudioNoise,
  applyVideoNoiseComparison,
  AudioAutocorrelationResult,
  AudioBufferData,
  AudioNoiseResult,
  computeAudioAutocorrelation,
  computeVideoTemporalAutocorrelation,
  decimateWaveformPoints,
  formatImageSnrDb,
  formatPsnrDb,
  formatSnrDb,
  generateSyntheticAudio,
  generateSyntheticVideoFrames,
  MEDIA_LIMITS,
  SyntheticAudioPreset,
  VideoFrameData,
  VideoNoiseComparisonResult,
  VideoTemporalAcfResult,
  VideoTemporalFeatureMode,
  VideoTemporalNoiseModel,
} from '../../dsp/multimedia';
import {
  runAudioAutocorrelationAsync,
  runAudioNoiseAsync,
  runVideoAutocorrelationAsync,
  runVideoNoiseComparisonAsync,
} from '../../dsp/multimediaClient';
import { useExperimentState } from '../../hooks/useExperimentState';
import {
  decodeUploadedAudioFile,
  downloadBlob,
  extractVideoFramesFromFile,
  formatBytes,
} from '../../utils/mediaBrowser';
import {
  FinalInvestigationAnswerData,
  ResultsEvidenceData,
} from '../../data/investigatorIntelligence';
import {
  ComparativeDecision,
  evaluateInv3Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner, RunningResultsBanner } from '../ExperimentControlBar';
import { LiveEquationBinding } from '../engineering/EquationsGuideGrid';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AudioPlayerBar, AudioTrackInput } from '../multimedia/AudioPlayerBar';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { VideoNoiseComparer } from '../multimedia/VideoNoiseComparer';
import { AutocorrelationStemPlot, LineSeriesPlot } from '../plots/ScientificPlot';
import { MachineVibrationRig } from '../workbenches/MachineVibrationRig';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

type ApplicationMode = 'vibration' | 'audio' | 'video';
type AudioSourceMode = SyntheticAudioPreset | 'uploaded';
type AudioNoiseChoice = 'gaussian' | 'uniform' | 'correlated';
type AudioAcfCompareMode = 'clean_vs_noisy' | 'white_vs_ar1' | 'dist' | 'realization';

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
  normMode: AcfNormalization;
}

interface Inv3AudioParams {
  audioSourceMode: AudioSourceMode;
  audioDurationSec: number;
  compareMode: AudioAcfCompareMode;
  noiseChoice: AudioNoiseChoice;
  noiseStd: number;
  noiseMean: number;
  arCoef: number;
  sampleCount: number;
  maxLag: number;
  normMode: AcfNormalization;
  seedA: number;
  seedB: number;
  uploadVersion: number;
}

interface AudioAcfSimulationBundle {
  params: Inv3AudioParams;
  sourceLabel: string;
  condA: AudioNoiseResult;
  condB: AudioNoiseResult;
  acfA: AudioAutocorrelationResult;
  acfB: AudioAutocorrelationResult;
  whiteNoiseAcf: AutocorrelationResult;
  ar1NoiseAcf: AutocorrelationResult;
  labelA: string;
  labelB: string;
}

interface Inv3VideoParams {
  videoSource: 'synthetic' | 'uploaded';
  cycles: number;
  fps: number;
  numFrames: number;
  featureModeB: VideoTemporalFeatureMode;
  temporalNoiseModel: VideoTemporalNoiseModel;
  frameNoiseStd: number;
  noiseStd: number;
  arCoef: number;
  maxLag: number;
  normMode: AcfNormalization;
  seedA: number;
  seedB: number;
  uploadVersion: number;
}

interface VideoAcfBundle {
  params: Inv3VideoParams;
  sourceLabel: string;
  frames: VideoFrameData[];
  condA: VideoTemporalAcfResult;
  condB: VideoTemporalAcfResult;
  noiseComparison: VideoNoiseComparisonResult;
  acfComparison: ReturnType<typeof compareAcfEstimators>;
  labelA: string;
  labelB: string;
}

const DEFAULT_AUDIO_SAMPLE_RATE = 16000;
const DEFAULT_AUDIO_DURATION_SEC = 1.5;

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
  normMode: 'biased',
};

const DEFAULT_INV3_AUDIO: Inv3AudioParams = {
  audioSourceMode: 'harmonic',
  audioDurationSec: DEFAULT_AUDIO_DURATION_SEC,
  compareMode: 'clean_vs_noisy',
  noiseChoice: 'gaussian',
  noiseStd: 0.14,
  noiseMean: 0.0,
  arCoef: 0.82,
  sampleCount: Math.round(DEFAULT_AUDIO_SAMPLE_RATE * DEFAULT_AUDIO_DURATION_SEC),
  maxLag: 240,
  normMode: 'biased',
  seedA: 601,
  seedB: 702,
  uploadVersion: 0,
};

const DEFAULT_INV3_VIDEO: Inv3VideoParams = {
  videoSource: 'synthetic',
  cycles: 3,
  fps: 12,
  numFrames: 60,
  featureModeB: 'roi_luma',
  temporalNoiseModel: 'independent',
  frameNoiseStd: 16,
  noiseStd: 5,
  arCoef: 0.85,
  maxLag: 36,
  normMode: 'biased',
  seedA: 801,
  seedB: 902,
  uploadVersion: 0,
};

function describeSourcePeriodicity(
  mode: AudioSourceMode,
  sampleRate: number,
  sourceLabel: string,
): { expectedFreqText: string; summary: string } {
  if (mode === 'harmonic') {
    return {
      expectedFreqText: `220.0 Hz (~${(sampleRate / 220).toFixed(1)} samples)`,
      summary: 'Periodic harmonic stack (220 Hz fundamental + 440/660 Hz harmonics).',
    };
  }
  if (mode === 'speech_formant') {
    return {
      expectedFreqText: `140.0 Hz (~${(sampleRate / 140).toFixed(1)} samples)`,
      summary: 'Speech-like voiced formant signal (140 Hz glottal pitch + 560/1400 Hz formants).',
    };
  }
  if (mode === 'chirp') {
    return {
      expectedFreqText: 'Non-stationary sweep (180–1800 Hz)',
      summary: 'Time-varying linear chirp; global autocorrelation smears period peaks across frequency.',
    };
  }
  if (mode === 'nonperiodic_noise') {
    return {
      expectedFreqText: 'None (broadband nonperiodic)',
      summary: 'Stochastic broadband burst without repeating fundamental period.',
    };
  }
  return {
    expectedFreqText: 'Unknown (uploaded audio)',
    summary: `Uploaded mono recording (${sourceLabel}); pitch reliability depends on stationary voiced/tonal segments.`,
  };
}

export const Investigator03: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const [appMode, setAppMode] = useState<ApplicationMode>('audio');

  const thCtrl = useExperimentState<Inv3TheoryParams>(DEFAULT_INV3_THEORY, false);
  const vibCtrl = useExperimentState<Inv3VibParams>(DEFAULT_INV3_VIB, false);
  const audioCtrl = useExperimentState<Inv3AudioParams>(DEFAULT_INV3_AUDIO, false);
  const vidCtrl = useExperimentState<Inv3VideoParams>(DEFAULT_INV3_VIDEO, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const vibDraft = vibCtrl.draft;
  const vibExec = vibCtrl.executed;
  const audioDraft = audioCtrl.draft;
  const vidDraft = vidCtrl.draft;

  const pendingThRunRef = useRef(false);
  const pendingVibRunRef = useRef(false);
  useEffect(() => {
    if (pendingThRunRef.current) {
      pendingThRunRef.current = false;
      thCtrl.runExperiment();
    }
  }, [thCtrl, thDraft]);
  useEffect(() => {
    if (pendingVibRunRef.current) {
      pendingVibRunRef.current = false;
      vibCtrl.runExperiment();
    }
  }, [vibCtrl, vibDraft]);

  // Audio upload & interactive inspection view controls
  const [uploadedAudio, setUploadedAudio] = useState<AudioBufferData | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [audioWorkerError, setAudioWorkerError] = useState<string | null>(null);
  const [waveformView, setWaveformView] = useState<'full' | 'zoom'>('full');
  const [lagSymmetry, setLagSymmetry] = useState<'symmetric' | 'nonnegative'>('symmetric');
  const [acfScaleMode, setAcfScaleMode] = useState<'normalized' | 'raw'>('normalized');
  const [selectedLag, setSelectedLag] = useState<number | null>(null);

  // Video temporal ACF state & uploads
  const [uploadedVideoFrames, setUploadedVideoFrames] = useState<VideoFrameData[] | null>(null);
  const [uploadedVideoLabel, setUploadedVideoLabel] = useState<string | null>(null);
  const [vidUploadLoading, setVidUploadLoading] = useState(false);
  const [vidUploadError, setVidUploadError] = useState<string | null>(null);
  const [vidUploadNotice, setVidUploadNotice] = useState<string | null>(null);
  const [vidWorkerError, setVidWorkerError] = useState<string | null>(null);
  const [vidPreviewFrame, setVidPreviewFrame] = useState(0);
  const vidCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vidRunSeqRef = useRef(0);

  const resolveAudioSource = useCallback(
    (params: Inv3AudioParams, uploadOverride?: AudioBufferData | null): AudioBufferData => {
      const uploadBuf = uploadOverride !== undefined ? uploadOverride : uploadedAudio;
      if (params.audioSourceMode === 'uploaded' && uploadBuf) {
        return uploadBuf;
      }
      const preset: SyntheticAudioPreset =
        params.audioSourceMode === 'uploaded' ? 'harmonic' : params.audioSourceMode;
      return generateSyntheticAudio(
        preset,
        DEFAULT_AUDIO_SAMPLE_RATE,
        params.audioDurationSec,
        params.seedA,
      );
    },
    [uploadedAudio],
  );

  const draftAudioSource = useMemo(
    () => resolveAudioSource(audioDraft),
    [audioDraft, resolveAudioSource],
  );

  const clampAudioSamples = (requested: number, sourceLen: number) =>
    Math.max(
      Math.min(512, sourceLen),
      Math.min(requested, sourceLen, MEDIA_LIMITS.audio.maxSamples),
    );

  const draftEffectiveSamples = clampAudioSamples(
    audioDraft.sampleCount,
    draftAudioSource.samples.length,
  );

  // Build deterministic initial bundle so first paint is immediate & consistent
  const [audioBundle, setAudioBundle] = useState<AudioAcfSimulationBundle>(() => {
    const initialSource = generateSyntheticAudio(
      'harmonic',
      DEFAULT_AUDIO_SAMPLE_RATE,
      DEFAULT_AUDIO_DURATION_SEC,
      DEFAULT_INV3_AUDIO.seedA,
    );
    const condA = applyAudioNoise(initialSource, {
      distribution: 'gaussian',
      mean: 0,
      noiseStd: 0,
      correlated: false,
      correlationA: DEFAULT_INV3_AUDIO.arCoef,
      seed: DEFAULT_INV3_AUDIO.seedA,
      maxSamples: initialSource.samples.length,
    });
    const condB = applyAudioNoise(initialSource, {
      distribution: 'gaussian',
      mean: DEFAULT_INV3_AUDIO.noiseMean,
      noiseStd: DEFAULT_INV3_AUDIO.noiseStd,
      correlated: false,
      correlationA: DEFAULT_INV3_AUDIO.arCoef,
      seed: DEFAULT_INV3_AUDIO.seedA,
      maxSamples: initialSource.samples.length,
    });
    const acfA = computeAudioAutocorrelation(condA.noisySamples, condA.sampleRate, {
      maxLag: DEFAULT_INV3_AUDIO.maxLag,
      normalization: DEFAULT_INV3_AUDIO.normMode,
    });
    const acfB = computeAudioAutocorrelation(condB.noisySamples, condB.sampleRate, {
      maxLag: DEFAULT_INV3_AUDIO.maxLag,
      normalization: DEFAULT_INV3_AUDIO.normMode,
    });
    const whiteRef = generateAR1Signal({
      length: condB.noiseOnly.length,
      a: 0,
      innovationVariance: Math.max(1e-4, DEFAULT_INV3_AUDIO.noiseStd ** 2),
      seed: DEFAULT_INV3_AUDIO.seedA,
      steadyStateInit: true,
    });
    const ar1Ref = generateAR1Signal({
      length: condB.noiseOnly.length,
      a: DEFAULT_INV3_AUDIO.arCoef,
      innovationVariance: 1.0,
      seed: DEFAULT_INV3_AUDIO.seedA,
      steadyStateInit: true,
    });
    const refLag = Math.min(80, DEFAULT_INV3_AUDIO.maxLag);
    return {
      params: DEFAULT_INV3_AUDIO,
      sourceLabel: initialSource.label,
      condA,
      condB,
      acfA,
      acfB,
      whiteNoiseAcf: computeAutocorrelation(whiteRef, refLag, DEFAULT_INV3_AUDIO.normMode, 0),
      ar1NoiseAcf: computeAutocorrelation(
        ar1Ref,
        refLag,
        DEFAULT_INV3_AUDIO.normMode,
        DEFAULT_INV3_AUDIO.arCoef,
      ),
      labelA: 'Cond A (Clean Original)',
      labelB: 'Cond B (Gaussian sigma=0.14)',
    };
  });

  const runSeqRef = useRef(0);

  const executeAudioAcfSimulation = useCallback(
    async (targetParams: Inv3AudioParams, uploadOverride?: AudioBufferData | null) => {
      const reqId = ++runSeqRef.current;
      const asyncToken = audioCtrl.beginAsyncRun();
      setAudioWorkerError(null);

      const source = resolveAudioSource(targetParams, uploadOverride);
      const maxSamples = clampAudioSamples(targetParams.sampleCount, source.samples.length);
      const effectiveMaxLag = Math.max(
        20,
        Math.min(targetParams.maxLag, Math.max(20, maxSamples - 2)),
      );

      let distA: NoiseDistribution =
        targetParams.noiseChoice === 'uniform' ? 'uniform' : 'gaussian';
      let distB: NoiseDistribution = distA;
      let corrA = targetParams.noiseChoice === 'correlated';
      let corrB = corrA;
      let stdA = targetParams.noiseStd;
      let stdB = targetParams.noiseStd;
      let meanA = targetParams.noiseMean;
      let meanB = targetParams.noiseMean;
      let seedB = targetParams.seedA;
      let labelA = '';
      let labelB = '';

      if (targetParams.compareMode === 'clean_vs_noisy') {
        stdA = 0;
        meanA = 0;
        corrA = false;
        labelA = 'Cond A (Clean Original)';
        labelB =
          targetParams.noiseChoice === 'correlated'
            ? `Cond B (AR(1) a=${targetParams.arCoef.toFixed(2)}, sigma=${stdB.toFixed(2)})`
            : `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'} sigma=${stdB.toFixed(2)})`;
      } else if (targetParams.compareMode === 'white_vs_ar1') {
        distA = targetParams.noiseChoice === 'uniform' ? 'uniform' : 'gaussian';
        distB = distA;
        corrA = false;
        corrB = true;
        labelA = `Cond A (White ${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (AR(1) a=${targetParams.arCoef.toFixed(2)})`;
      } else if (targetParams.compareMode === 'dist') {
        distA = targetParams.noiseChoice === 'uniform' ? 'uniform' : 'gaussian';
        distB = distA === 'gaussian' ? 'uniform' : 'gaussian';
        corrA = false;
        corrB = false;
        labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      } else {
        seedB = targetParams.seedB;
        labelA = `Cond A (Seed ${targetParams.seedA})`;
        labelB = `Cond B (Seed ${targetParams.seedB})`;
      }

      try {
        const [condA, condB] = await Promise.all([
          runAudioNoiseAsync(source, {
            distribution: distA,
            mean: meanA,
            noiseStd: stdA,
            correlated: corrA,
            correlationA: targetParams.arCoef,
            seed: targetParams.seedA,
            maxSamples,
          }),
          runAudioNoiseAsync(source, {
            distribution: distB,
            mean: meanB,
            noiseStd: stdB,
            correlated: corrB,
            correlationA: targetParams.arCoef,
            seed: seedB,
            maxSamples,
          }),
        ]);

        const [acfA, acfB] = await Promise.all([
          runAudioAutocorrelationAsync(condA.noisySamples, condA.sampleRate, {
            maxLag: effectiveMaxLag,
            normalization: targetParams.normMode,
          }),
          runAudioAutocorrelationAsync(condB.noisySamples, condB.sampleRate, {
            maxLag: effectiveMaxLag,
            normalization: targetParams.normMode,
          }),
        ]);

        const refMaxLag = Math.min(80, effectiveMaxLag);
        const whiteRef = generateAR1Signal({
          length: maxSamples,
          a: 0,
          innovationVariance: Math.max(1e-4, targetParams.noiseStd * targetParams.noiseStd),
          seed: targetParams.seedA,
          steadyStateInit: true,
        });
        const ar1Ref = generateAR1Signal({
          length: maxSamples,
          a: targetParams.arCoef,
          innovationVariance: 1.0,
          seed: targetParams.seedA,
          steadyStateInit: true,
        });
        const whiteNoiseAcf = computeAutocorrelation(whiteRef, refMaxLag, targetParams.normMode, 0);
        const ar1NoiseAcf = computeAutocorrelation(
          ar1Ref,
          refMaxLag,
          targetParams.normMode,
          targetParams.arCoef,
        );

        if (runSeqRef.current !== reqId) return;

        setAudioBundle({
          params: targetParams,
          sourceLabel: source.label,
          condA,
          condB,
          acfA,
          acfB,
          whiteNoiseAcf,
          ar1NoiseAcf,
          labelA,
          labelB,
        });
        const nextDefaultLag = acfA.pitch.fundamentalLag ?? acfB.pitch.fundamentalLag ?? null;
        setSelectedLag(nextDefaultLag);
        audioCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (runSeqRef.current !== reqId) return;
        audioCtrl.cancelAsyncRun();
        setAudioWorkerError(
          err instanceof Error ? err.message : 'Audio autocorrelation simulation failed.',
        );
      }
    },
    [audioCtrl, resolveAudioSource],
  );

  // When Auto-run is enabled on the Audio tab, execute automatically on draft change
  useEffect(() => {
    if (appMode !== 'audio' || !audioCtrl.autoRun) return;
    if (audioCtrl.executed === audioCtrl.draft) return;
    void executeAudioAcfSimulation(audioCtrl.draft);
  }, [appMode, audioCtrl.autoRun, audioCtrl.draft, audioCtrl.executed, executeAudioAcfSimulation]);

  const handleAudioFileSelected = async (file: File) => {
    setUploadLoading(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const { audio, notice } = await decodeUploadedAudioFile(file);
      setUploadedAudio(audio);
      const nextParams: Inv3AudioParams = {
        ...audioDraft,
        audioSourceMode: 'uploaded',
        sampleCount: audio.samples.length,
        uploadVersion: audioDraft.uploadVersion + 1,
      };
      audioCtrl.updateDraft(nextParams);
      const summary = `Loaded "${file.name}" (${audio.durationSec.toFixed(2)}s · ${audio.sampleRate} Hz mono · ${formatBytes(file.size)}).`;
      setUploadNotice(notice ? `${summary} ${notice}` : summary);
      await executeAudioAcfSimulation(nextParams, audio);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not decode the selected audio file.',
      );
    } finally {
      setUploadLoading(false);
    }
  };

  const handleCancelOrRevertAudio = () => {
    if (audioCtrl.status === 'running') {
      runSeqRef.current += 1;
      audioCtrl.cancelAsyncRun();
    } else {
      audioCtrl.cancelOrRevert();
    }
  };

  const handleRestoreAudioDefaults = () => {
    setUploadedAudio(null);
    setUploadError(null);
    setUploadNotice(null);
    setAudioWorkerError(null);
    setWaveformView('full');
    setLagSymmetry('symmetric');
    setAcfScaleMode('normalized');
    setSelectedLag(null);
    audioCtrl.restoreDefaults();
    void executeAudioAcfSimulation(DEFAULT_INV3_AUDIO, null);
  };

  const [videoBundle, setVideoBundle] = useState<VideoAcfBundle>(() => {
    const frames = generateSyntheticVideoFrames(
      DEFAULT_INV3_VIDEO.numFrames,
      DEFAULT_INV3_VIDEO.fps,
      64,
      48,
      DEFAULT_INV3_VIDEO.cycles,
    );
    const condA = computeVideoTemporalAutocorrelation(frames, DEFAULT_INV3_VIDEO.fps, {
      featureMode: 'roi_luma',
      noiseStd: 0,
      correlationA: DEFAULT_INV3_VIDEO.arCoef,
      maxLag: DEFAULT_INV3_VIDEO.maxLag,
      normalization: DEFAULT_INV3_VIDEO.normMode,
      seed: DEFAULT_INV3_VIDEO.seedA,
    });
    const condB = computeVideoTemporalAutocorrelation(frames, DEFAULT_INV3_VIDEO.fps, {
      featureMode: DEFAULT_INV3_VIDEO.featureModeB,
      noiseStd: DEFAULT_INV3_VIDEO.noiseStd,
      correlationA: DEFAULT_INV3_VIDEO.arCoef,
      maxLag: DEFAULT_INV3_VIDEO.maxLag,
      normalization: DEFAULT_INV3_VIDEO.normMode,
      seed: DEFAULT_INV3_VIDEO.seedA,
    });
    const noiseComparison = applyVideoNoiseComparison(frames, DEFAULT_INV3_VIDEO.fps, {
      noiseStd: DEFAULT_INV3_VIDEO.frameNoiseStd,
      temporalModel: DEFAULT_INV3_VIDEO.temporalNoiseModel,
      correlationA: DEFAULT_INV3_VIDEO.arCoef,
      seedGaussian: DEFAULT_INV3_VIDEO.seedA,
      seedUniform: DEFAULT_INV3_VIDEO.seedB,
    });
    return {
      params: DEFAULT_INV3_VIDEO,
      sourceLabel: `Synthetic Cyclic Motion (${DEFAULT_INV3_VIDEO.cycles} cycles / ${DEFAULT_INV3_VIDEO.numFrames} frames)`,
      frames,
      condA,
      condB,
      noiseComparison,
      acfComparison: compareAcfEstimators(condB.temporalTrace, DEFAULT_INV3_VIDEO.maxLag, DEFAULT_INV3_VIDEO.arCoef),
      labelA: 'Cond A (Clean ROI Brightness)',
      labelB: `Cond B (ROI Brightness, σ=${DEFAULT_INV3_VIDEO.noiseStd})`,
    };
  });

  const executeVideoAcfSimulation = useCallback(
    async (
      targetParams: Inv3VideoParams,
      overrideFrames?: VideoFrameData[] | null,
      overrideLabel?: string | null,
    ) => {
      const reqId = ++vidRunSeqRef.current;
      const asyncToken = vidCtrl.beginAsyncRun();
      setVidWorkerError(null);

      try {
        const useUploaded =
          targetParams.videoSource === 'uploaded' &&
          (overrideFrames ?? uploadedVideoFrames);
        const frames = useUploaded
          ? (overrideFrames ?? uploadedVideoFrames)!
          : generateSyntheticVideoFrames(
              targetParams.numFrames,
              targetParams.fps,
              64,
              48,
              targetParams.cycles,
            );
        const sourceLabel = useUploaded
          ? (overrideLabel ?? uploadedVideoLabel ?? 'Uploaded Video')
          : `Synthetic Cyclic Motion (${targetParams.cycles} cycles / ${targetParams.numFrames} frames)`;

        const [condA, condB, noiseComparison] = await Promise.all([
          runVideoAutocorrelationAsync(frames, targetParams.fps, {
            featureMode: 'roi_luma',
            noiseStd: 0,
            correlationA: targetParams.arCoef,
            maxLag: targetParams.maxLag,
            normalization: targetParams.normMode,
            seed: targetParams.seedA,
          }),
          runVideoAutocorrelationAsync(frames, targetParams.fps, {
            featureMode: targetParams.featureModeB,
            noiseStd: targetParams.noiseStd,
            correlationA: targetParams.arCoef,
            maxLag: targetParams.maxLag,
            normalization: targetParams.normMode,
            seed: targetParams.seedA,
          }),
          runVideoNoiseComparisonAsync(frames, targetParams.fps, {
            noiseStd: targetParams.frameNoiseStd,
            temporalModel: targetParams.temporalNoiseModel,
            correlationA: targetParams.arCoef,
            seedGaussian: targetParams.seedA,
            seedUniform: targetParams.seedB,
          }),
        ]);

        if (vidRunSeqRef.current !== reqId) return;

        const featName =
          targetParams.featureModeB === 'roi_luma'
            ? 'ROI Brightness'
            : targetParams.featureModeB === 'frame_motion'
              ? 'Frame Motion'
              : `AR(1) Drift a=${targetParams.arCoef.toFixed(2)}`;

        setVideoBundle({
          params: targetParams,
          sourceLabel,
          frames,
          condA,
          condB,
          noiseComparison,
          acfComparison: compareAcfEstimators(
            condB.temporalTrace,
            Math.min(targetParams.maxLag, Math.max(2, frames.length - 2)),
            targetParams.arCoef,
          ),
          labelA: 'Cond A (Clean ROI Reference)',
          labelB: `Cond B (${featName}, σ=${targetParams.noiseStd})`,
        });
        setVidPreviewFrame(0);
        vidCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (vidRunSeqRef.current !== reqId) return;
        vidCtrl.cancelAsyncRun();
        setVidWorkerError(err instanceof Error ? err.message : 'Video analysis failed.');
      }
    },
    [vidCtrl, uploadedVideoFrames, uploadedVideoLabel],
  );

  useEffect(() => {
    if (appMode !== 'video' || !vidCtrl.autoRun) return;
    if (vidCtrl.executed === vidCtrl.draft) return;
    void executeVideoAcfSimulation(vidCtrl.draft);
  }, [appMode, vidCtrl.autoRun, vidCtrl.draft, vidCtrl.executed, executeVideoAcfSimulation]);

  useEffect(() => {
    if (appMode !== 'video') return;
    const fr = videoBundle.frames[Math.min(vidPreviewFrame, Math.max(0, videoBundle.frames.length - 1))];
    const canvas = vidCanvasRef.current;
    if (!fr || !canvas) return;
    canvas.width = fr.width;
    canvas.height = fr.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(fr.rgba), fr.width, fr.height), 0, 0);
  }, [appMode, videoBundle.frames, vidPreviewFrame]);

  const handleVideoFileSelected = async (file: File) => {
    setVidUploadLoading(true);
    setVidUploadError(null);
    setVidUploadNotice(null);
    try {
      const extracted = await extractVideoFramesFromFile(
        file,
        vidDraft.fps,
        64,
        48,
        72,
      );
      setUploadedVideoFrames(extracted.frames);
      const lbl = `${file.name} (${extracted.frames.length} frames)`;
      setUploadedVideoLabel(lbl);
      const nextParams: Inv3VideoParams = {
        ...vidDraft,
        videoSource: 'uploaded',
        fps: extracted.fps,
        numFrames: extracted.frames.length,
        maxLag: Math.min(vidDraft.maxLag, Math.max(12, Math.floor(extracted.frames.length * 0.65))),
        uploadVersion: vidDraft.uploadVersion + 1,
      };
      vidCtrl.updateDraft(nextParams);
      setVidUploadNotice(`Loaded "${file.name}" (${formatBytes(file.size)}). ${extracted.notice ?? ''}`.trim());
      await executeVideoAcfSimulation(nextParams, extracted.frames, lbl);
    } catch (err) {
      setVidUploadError(err instanceof Error ? err.message : 'Failed to extract frames from video.');
    } finally {
      setVidUploadLoading(false);
    }
  };

  const handleCancelOrRevertVideo = () => {
    if (vidCtrl.status === 'running') {
      vidRunSeqRef.current += 1;
      vidCtrl.cancelAsyncRun();
    } else {
      vidCtrl.cancelOrRevert();
    }
  };

  const handleRestoreVideoDefaults = () => {
    setUploadedVideoFrames(null);
    setUploadedVideoLabel(null);
    setVidUploadError(null);
    setVidUploadNotice(null);
    setVidWorkerError(null);
    setVidPreviewFrame(0);
    vidCtrl.restoreDefaults();
    void executeVideoAcfSimulation(DEFAULT_INV3_VIDEO, null, null);
  };

  const handleReset = () => {
    thCtrl.restoreDefaults();
    vibCtrl.restoreDefaults();
    handleRestoreAudioDefaults();
    handleRestoreVideoDefaults();
  };

  // Theoretical AR(1) vs White Noise computations (strictly from thExec)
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

  // Machine Vibration computations (strictly from vibExec)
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
      normalization: vibExec.normMode,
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
      normalization: vibExec.normMode,
      seed: 707,
    });
    const acfComparison = compareAcfEstimators(condB.waveform, 60, vibExec.vibCorrA);
    return { condA, condB, acfComparison };
  }, [vibExec]);

  const audioAcfComparison = useMemo(
    () =>
      compareAcfEstimators(
        audioBundle.condB.noisySamples,
        audioBundle.params.maxLag,
        audioBundle.params.arCoef,
      ),
    [audioBundle],
  );

  // Decimated audio waveforms from executed bundle
  const audioWaveforms = useMemo(() => {
    const fs = audioBundle.condA.sampleRate;
    const zoomSamples = Math.min(audioBundle.condA.cleanSamples.length, Math.round(fs * 0.03));
    const sliceLen =
      waveformView === 'zoom' ? zoomSamples : audioBundle.condA.cleanSamples.length;
    return {
      cleanPts: decimateWaveformPoints(audioBundle.condA.cleanSamples.subarray(0, sliceLen), fs),
      condAPts: decimateWaveformPoints(audioBundle.condA.noisySamples.subarray(0, sliceLen), fs),
      condBPts: decimateWaveformPoints(audioBundle.condB.noisySamples.subarray(0, sliceLen), fs),
    };
  }, [audioBundle, waveformView]);

  const audioTracks: AudioTrackInput[] = useMemo(
    () => [
      {
        id: 'orig',
        label: `Original (${audioBundle.sourceLabel})`,
        samples: audioBundle.condA.cleanSamples,
        sampleRate: audioBundle.condA.sampleRate,
        filename: 'inv03_original_audio.wav',
        accent: 'emerald',
      },
      {
        id: 'condA',
        label: audioBundle.labelA,
        samples: audioBundle.condA.noisySamples,
        sampleRate: audioBundle.condA.sampleRate,
        filename: 'inv03_condition_a_audio.wav',
        accent: 'cyan',
      },
      {
        id: 'condB',
        label: audioBundle.labelB,
        samples: audioBundle.condB.noisySamples,
        sampleRate: audioBundle.condB.sampleRate,
        filename: 'inv03_condition_b_audio.wav',
        accent: 'amber',
      },
    ],
    [audioBundle],
  );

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
              parameters: vibExec,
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

  const handleExportAudioAcfJson = () => {
    const p = audioBundle.params;
    downloadBlob(
      'inv03_audio_autocorrelation_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 03 — Audio Autocorrelation & Pitch Analysis',
              runNumber: audioCtrl.runNumber,
              source: {
                label: audioBundle.sourceLabel,
                sampleRateHz: audioBundle.acfA.sampleRate,
                analyzedSamples: audioBundle.acfA.analyzedLength,
                durationSec: audioBundle.acfA.durationSec,
              },
              parameters: p,
              results: {
                conditionA: {
                  label: audioBundle.labelA,
                  snrDb: audioBundle.condA.snrDb,
                  r0Variance: audioBundle.acfA.acf.r0,
                  lag1Correlation: audioBundle.acfA.acf.lag1Correlation,
                  pitchEstimate: audioBundle.acfA.pitch,
                },
                conditionB: {
                  label: audioBundle.labelB,
                  snrDb: audioBundle.condB.snrDb,
                  r0Variance: audioBundle.acfB.acf.r0,
                  lag1Correlation: audioBundle.acfB.acf.lag1Correlation,
                  pitchEstimate: audioBundle.acfB.pitch,
                },
                noiseComparison: {
                  whiteLag1: audioBundle.whiteNoiseAcf.lag1Correlation,
                  ar1Lag1: audioBundle.ar1NoiseAcf.lag1Correlation,
                  confidenceBound95: audioBundle.acfA.acf.confidenceBound95,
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

  const handleExportVideoAcfJson = () => {
    const nc = videoBundle.noiseComparison;
    downloadBlob(
      'inv03_video_temporal_autocorrelation.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 03 — Video Temporal Patterns & 2D+Time Noise Comparison',
              runNumber: vidCtrl.runNumber,
              source: videoBundle.sourceLabel,
              parameters: vidExec,
              results: {
                conditionA: {
                  label: videoBundle.labelA,
                  fps: videoBundle.condA.fps,
                  numFrames: videoBundle.condA.numFrames,
                  periodicReliable: videoBundle.condA.periodicReliable,
                  detectedPeriodFrames: videoBundle.condA.detectedPeriodFrames,
                  detectedFreqHz: videoBundle.condA.detectedFreqHz,
                  lag1Correlation: videoBundle.condA.acf.lag1Correlation,
                },
                conditionB: {
                  label: videoBundle.labelB,
                  fps: videoBundle.condB.fps,
                  numFrames: videoBundle.condB.numFrames,
                  periodicReliable: videoBundle.condB.periodicReliable,
                  detectedPeriodFrames: videoBundle.condB.detectedPeriodFrames,
                  detectedFreqHz: videoBundle.condB.detectedFreqHz,
                  lag1Correlation: videoBundle.condB.acf.lag1Correlation,
                },
                videoNoiseComparison: {
                  temporalModel: nc.temporalModel,
                  targetNoiseStd: nc.targetNoiseStd,
                  targetNoiseVariance: nc.targetNoiseVariance,
                  crossNoiseCorrelation: nc.crossNoiseCorrelation,
                  gaussian: {
                    generator: nc.gaussian.generatorLabel,
                    seedUsed: nc.gaussian.seedUsed,
                    aggregateMse: nc.gaussian.aggregateMse,
                    aggregateRmse: nc.gaussian.aggregateRmse,
                    aggregatePsnrDb: nc.gaussian.aggregatePsnrDb,
                    aggregateSnrDb: nc.gaussian.aggregateSnrDb,
                    realizedTemporalLag1Corr: nc.gaussian.realizedTemporalLag1Corr,
                    intendedNoiseStats: nc.gaussian.intendedNoiseStats,
                    measuredNoiseStats: nc.gaussian.measuredNoiseStats,
                  },
                  uniform: {
                    generator: nc.uniform.generatorLabel,
                    seedUsed: nc.uniform.seedUsed,
                    aggregateMse: nc.uniform.aggregateMse,
                    aggregateRmse: nc.uniform.aggregateRmse,
                    aggregatePsnrDb: nc.uniform.aggregatePsnrDb,
                    aggregateSnrDb: nc.uniform.aggregateSnrDb,
                    realizedTemporalLag1Corr: nc.uniform.realizedTemporalLag1Corr,
                    intendedNoiseStats: nc.uniform.intendedNoiseStats,
                    measuredNoiseStats: nc.uniform.measuredNoiseStats,
                  },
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

  // Numerical comparison rows strictly reading active tab's executed outputs
  const vibNumericalRows: NumericalRow[] = [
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

  const audioExec = audioBundle.params;
  const sourcePeriodInfo = describeSourcePeriodicity(
    audioExec.audioSourceMode,
    audioBundle.acfA.sampleRate,
    audioBundle.sourceLabel,
  );

  const audioNumericalRows: NumericalRow[] = [
    {
      metric: 'Zero-Lag Autocovariance R[0] (AC Power)',
      theoretical: 'sigma_x^2',
      conditionA: audioBundle.acfA.acf.r0.toFixed(5),
      conditionB: audioBundle.acfB.acf.r0.toFixed(5),
      unit: 'FS^2',
    },
    {
      metric: 'Lag-1 Normalized ACF rho[1]',
      theoretical: `${audioExec.normMode} (N=${audioBundle.acfA.analyzedLength})`,
      conditionA: audioBundle.acfA.acf.lag1Correlation.toFixed(4),
      conditionB: audioBundle.acfB.acf.lag1Correlation.toFixed(4),
      unit: 'ratio',
    },
    {
      metric: 'Estimated Fundamental Pitch (Hz)',
      theoretical: sourcePeriodInfo.expectedFreqText,
      conditionA: audioBundle.acfA.pitch.reliable
        ? `${audioBundle.acfA.pitch.estimatedFreqHz!.toFixed(1)} Hz`
        : 'Unreliable / Withheld',
      conditionB: audioBundle.acfB.pitch.reliable
        ? `${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz`
        : 'Unreliable / Withheld',
      unit: 'Hz',
    },
    {
      metric: 'Fundamental Lag & Period',
      theoretical: 'tau = k / fs',
      conditionA:
        audioBundle.acfA.pitch.reliable && audioBundle.acfA.pitch.fundamentalLag !== null
          ? `k=${audioBundle.acfA.pitch.fundamentalLag} (${audioBundle.acfA.pitch.fundamentalPeriodMs!.toFixed(2)} ms)`
          : 'Withheld (unreliable)',
      conditionB:
        audioBundle.acfB.pitch.reliable && audioBundle.acfB.pitch.fundamentalLag !== null
          ? `k=${audioBundle.acfB.pitch.fundamentalLag} (${audioBundle.acfB.pitch.fundamentalPeriodMs!.toFixed(2)} ms)`
          : 'Withheld (unreliable)',
      unit: 'ms',
    },
    {
      metric: 'Audio SNR (Signal / Added Noise)',
      theoretical: formatSnrDb(audioBundle.condB.expectedSnrDb),
      conditionA: formatSnrDb(audioBundle.condA.snrDb),
      conditionB: formatSnrDb(audioBundle.condB.snrDb),
      unit: 'dB',
    },
    {
      metric: 'Noise Reference Lag-1 (White vs AR(1))',
      theoretical: `0.000 vs ${audioExec.arCoef.toFixed(2)}`,
      conditionA: `White: ${audioBundle.whiteNoiseAcf.lag1Correlation.toFixed(4)}`,
      conditionB: `AR(1): ${audioBundle.ar1NoiseAcf.lag1Correlation.toFixed(4)}`,
      unit: 'ratio',
    },
    {
      metric: '95% White-Noise Confidence Bound',
      theoretical: `+/- ${audioBundle.acfA.acf.confidenceBound95.toFixed(4)}`,
      conditionA: `+/- ${audioBundle.acfA.acf.confidenceBound95.toFixed(4)}`,
      conditionB: `+/- ${audioBundle.acfB.acf.confidenceBound95.toFixed(4)}`,
      unit: 'ratio',
    },
  ];

  const vidExec = videoBundle.params;
  const vidNoise = videoBundle.noiseComparison;
  const videoNumericalRows: NumericalRow[] = [
    {
      metric: 'Detected Video Cycle Period',
      theoretical:
        vidExec.videoSource === 'synthetic'
          ? `${(vidExec.numFrames / Math.max(1, vidExec.cycles)).toFixed(1)} frames`
          : 'Scene dependent',
      conditionA:
        videoBundle.condA.periodicReliable && videoBundle.condA.detectedPeriodFrames !== null
          ? `${videoBundle.condA.detectedPeriodFrames} fr (${videoBundle.condA.detectedPeriodSec!.toFixed(2)} s)`
          : 'Unreliable / Withheld',
      conditionB:
        videoBundle.condB.periodicReliable && videoBundle.condB.detectedPeriodFrames !== null
          ? `${videoBundle.condB.detectedPeriodFrames} fr (${videoBundle.condB.detectedPeriodSec!.toFixed(2)} s)`
          : 'Unreliable / Withheld',
      unit: 'frames',
    },
    {
      metric: 'Detected Temporal Frequency',
      theoretical:
        vidExec.videoSource === 'synthetic'
          ? `${((vidExec.cycles * vidExec.fps) / Math.max(1, vidExec.numFrames)).toFixed(2)} Hz`
          : 'fps / k_p',
      conditionA:
        videoBundle.condA.detectedFreqHz !== null
          ? `${videoBundle.condA.detectedFreqHz.toFixed(2)} Hz`
          : '—',
      conditionB:
        videoBundle.condB.detectedFreqHz !== null
          ? `${videoBundle.condB.detectedFreqHz.toFixed(2)} Hz`
          : '—',
      unit: 'Hz',
    },
    {
      metric: 'ROI Trace Lag-1 Correlation ρ[1]',
      theoretical: vidExec.featureModeB === 'ar1_drift' ? `AR(1) a=${vidExec.arCoef.toFixed(2)}` : 'Smooth cycle',
      conditionA: videoBundle.condA.acf.lag1Correlation.toFixed(4),
      conditionB: videoBundle.condB.acf.lag1Correlation.toFixed(4),
      unit: 'ratio',
    },
    {
      metric: '2D+Time Noise Var (Gauss vs Unif)',
      theoretical: `${vidNoise.targetNoiseVariance.toFixed(2)} lv^2`,
      conditionA: `Gauss: ${vidNoise.gaussian.measuredNoiseStats.unbiasedVariance.toFixed(2)}`,
      conditionB: `Unif: ${vidNoise.uniform.measuredNoiseStats.unbiasedVariance.toFixed(2)}`,
      unit: 'lv^2',
    },
    {
      metric: '2D+Time Noise Kurtosis (Excess / Full)',
      theoretical:
        vidNoise.temporalModel === 'ar1_temporal'
          ? `0.00 / ${(-1.2 * ((1 - vidNoise.correlationA ** 2) / Math.max(1e-6, 1 + vidNoise.correlationA ** 2))).toFixed(2)}`
          : '0.00 (3.0) / -1.20 (1.8)',
      conditionA: `Gauss: ${vidNoise.gaussian.intendedNoiseStats.excessKurtosis.toFixed(3)} (${(vidNoise.gaussian.intendedNoiseStats.excessKurtosis + 3).toFixed(2)})`,
      conditionB: `Unif: ${vidNoise.uniform.intendedNoiseStats.excessKurtosis.toFixed(3)} (${(vidNoise.uniform.intendedNoiseStats.excessKurtosis + 3).toFixed(2)})`,
      unit: 'shape',
    },
    {
      metric: '2D+Time Video PSNR (Gauss vs Unif)',
      theoretical:
        vidNoise.targetNoiseVariance > 0
          ? `${(10 * Math.log10((255 * 255) / vidNoise.targetNoiseVariance)).toFixed(2)} dB`
          : '+Inf',
      conditionA: `Gauss: ${formatPsnrDb(vidNoise.gaussian.aggregatePsnrDb)}`,
      conditionB: `Unif: ${formatPsnrDb(vidNoise.uniform.aggregatePsnrDb)}`,
      unit: 'dB',
    },
    {
      metric: '2D+Time Video SNR (Gauss vs Unif)',
      theoretical: '+Inf (Zero Noise)',
      conditionA: `Gauss: ${formatImageSnrDb(vidNoise.gaussian.aggregateSnrDb)}`,
      conditionB: `Unif: ${formatImageSnrDb(vidNoise.uniform.aggregateSnrDb)}`,
      unit: 'dB',
    },
    {
      metric: 'Video Noise Temporal Lag-1 ρ_time[1]',
      theoretical:
        vidNoise.temporalModel === 'independent'
          ? '0.000'
          : vidNoise.temporalModel === 'static_pattern'
            ? '1.000'
            : `AR(1) ${vidNoise.correlationA.toFixed(2)}`,
      conditionA: `Gauss: ${vidNoise.gaussian.realizedTemporalLag1Corr.toFixed(4)}`,
      conditionB: `Unif: ${vidNoise.uniform.realizedTemporalLag1Corr.toFixed(4)}`,
      unit: 'ratio',
    },
    {
      metric: 'Cross-Stream Noise Corr r(n_G, n_U)',
      theoretical: '0.0000 (independent)',
      conditionA: vidNoise.crossNoiseCorrelation.toFixed(4),
      conditionB: vidNoise.crossNoiseCorrelation.toFixed(4),
      unit: 'ratio',
    },
    {
      metric: '95% White-Noise Bound (±1.96/√T)',
      theoretical: `+/- ${videoBundle.condA.acf.confidenceBound95.toFixed(4)}`,
      conditionA: `+/- ${videoBundle.condA.acf.confidenceBound95.toFixed(4)}`,
      conditionB: `+/- ${videoBundle.condB.acf.confidenceBound95.toFixed(4)}`,
      unit: 'ratio',
    },
  ];

  // Theoretical workbench controls & plots (always preserved)
  const theoreticalControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-a" className="text-[16px] font-medium text-[#172B4D]">
            AR(1) Parameter (a)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{thDraft.corrA.toFixed(2)}</span>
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
        <label className="block text-[16px] text-[#172B4D] font-medium">Estimator Normalization</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['biased', 'unbiased'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => thCtrl.updateDraft({ normMode: m })}
              className={`py-2 rounded-md text-[15px] font-semibold capitalize transition-colors ${
                thDraft.normMode === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-n" className="text-[16px] font-medium text-[#172B4D]">
            Sequence Length (N)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{thDraft.thN}</span>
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-lag" className="text-[16px] font-medium text-[#172B4D]">
            Max Lag (k_max)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{thDraft.maxLag}</span>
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

      <label className="flex items-center gap-2.5 text-[16px] text-[#172B4D] cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={thDraft.steadyInit}
          onChange={(e) => thCtrl.updateDraft({ steadyInit: e.target.checked })}
          className="rounded border-[#DCE3EB] bg-[#FFFFFF]"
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
            color: '#175CD3',
            points: theoretical.correlated.slice(0, 150).map((y, x) => ({ x, y })),
          },
          {
            id: 'white',
            label: 'White Noise (a = 0)',
            color: '#B45309',
            points: theoretical.white.slice(0, 150).map((y, x) => ({ x, y })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`Correlated AR(1) ACF (${thExec.normMode})`}
          lags={theoretical.corrAcf.lags}
          normalized={theoretical.corrAcf.normalized}
          raw={theoretical.corrAcf.raw}
          rawUnitLabel="var"
          theoreticalNormalized={theoretical.corrAcf.theoreticalNormalized}
          confidenceBound95={theoretical.corrAcf.confidenceBound95}
          testId="inv3-acf-ar1"
        />
        <AutocorrelationStemPlot
          title={`White Noise ACF (${thExec.normMode}, nonzero lag fluctuations)`}
          lags={theoretical.whiteAcf.lags}
          normalized={theoretical.whiteAcf.normalized}
          raw={theoretical.whiteAcf.raw}
          rawUnitLabel="var"
          theoreticalNormalized={theoretical.whiteAcf.theoreticalNormalized}
          confidenceBound95={theoretical.whiteAcf.confidenceBound95}
        />
      </div>
    </div>
  );

  // Tab 1: Preserved Industrial Machine Vibration controls & plots
  const vibApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <span className="block text-[16px] text-[#172B4D] font-medium">Interactive Vibration Scenarios</span>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              id: 'norm-vs-periodic',
              label: 'A. Normal vs Periodic',
              patch: { vibModeA: 'normal' as VibrationMode, vibModeB: 'periodic' as VibrationMode, rpm: 1800, periodicAmp: 1.2, bgNoiseStd: 0.6, vibCorrA: 0.45 },
            },
            {
              id: 'high-amp',
              label: 'B. High Periodic Amp',
              patch: { vibModeA: 'normal' as VibrationMode, vibModeB: 'periodic' as VibrationMode, rpm: 2400, periodicAmp: 2.4, bgNoiseStd: 0.6, vibCorrA: 0.45 },
            },
            {
              id: 'heavy-memory',
              label: 'C. AR(1) Memory (0.85)',
              patch: { vibModeA: 'normal' as VibrationMode, vibModeB: 'periodic' as VibrationMode, rpm: 1500, periodicAmp: 0.9, bgNoiseStd: 0.8, vibCorrA: 0.85 },
            },
            {
              id: 'low-snr-challenge',
              label: 'D. Low-SNR Periodicity',
              patch: { vibModeA: 'normal' as VibrationMode, vibModeB: 'periodic' as VibrationMode, rpm: 1800, periodicAmp: 0.7, bgNoiseStd: 1.8, vibCorrA: 0.25 },
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => vibCtrl.updateDraft(preset.patch)}
              className="py-2 px-2.5 rounded-md text-[14px] font-semibold bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:bg-[#EFF6FF] hover:text-[#175CD3] transition-colors text-left"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label htmlFor="vib-a" className="block text-[16px] font-medium text-[#172B4D]">
            Scenario A
          </label>
          <select
            id="vib-a"
            value={vibDraft.vibModeA}
            onChange={(e) => vibCtrl.updateDraft({ vibModeA: e.target.value as VibrationMode })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="vib-b" className="block text-[16px] font-medium text-[#172B4D]">
            Scenario B
          </label>
          <select
            id="vib-b"
            value={vibDraft.vibModeB}
            onChange={(e) => vibCtrl.updateDraft({ vibModeB: e.target.value as VibrationMode })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
          >
            <option value="normal">Normal Noise</option>
            <option value="periodic">Periodic + Noise</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="vib-rpm" className="text-[16px] font-medium text-[#172B4D]">
            Machine Speed (RPM)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="vib-corr" className="text-[16px] font-medium text-[#172B4D]">
            Background Correlation (a)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="vib-pamp" className="text-[16px] font-medium text-[#172B4D]">
            Periodic Amplitude
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="vib-bg" className="text-[16px] font-medium text-[#172B4D]">
            Background Noise (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <label className="block text-[16px] text-[#172B4D] font-medium">ACF Estimator Normalization</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['biased', 'unbiased'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => vibCtrl.updateDraft({ normMode: m })}
              className={`py-2 rounded-md text-[15px] font-semibold transition-colors ${
                vibDraft.normMode === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {m === 'biased' ? 'Biased (1/N)' : 'Unbiased (1/(N-k))'}
            </button>
          ))}
        </div>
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

  const vibApplicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Machine Vibration Waveform (fs = 600 Hz)"
        xLabel="Time (s)"
        yLabel="Velocity (mm/s)"
        series={[
          {
            id: 'vibA',
            label: `Scenario A (${vibExec.vibModeA})`,
            color: '#175CD3',
            points: vibData.condA.time.slice(0, 220).map((x, i) => ({
              x,
              y: vibData.condA.waveform[i],
            })),
          },
          {
            id: 'vibB',
            label: `Scenario B (${vibExec.vibModeB})`,
            color: '#B45309',
            points: vibData.condB.time.slice(0, 220).map((x, i) => ({
              x,
              y: vibData.condB.waveform[i],
            })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`Scenario A (${vibExec.vibModeA}) ACF (${vibExec.normMode})`}
          lags={vibData.condA.acf.lags}
          normalized={vibData.condA.acf.normalized}
          raw={vibData.condA.acf.raw}
          rawUnitLabel="(mm/s)^2"
          sampleRate={600}
          hideTheoryCurve={vibExec.vibModeA === 'periodic'}
          theoreticalNormalized={vibData.condA.acf.theoreticalNormalized}
          confidenceBound95={vibData.condA.acf.confidenceBound95}
        />
        <AutocorrelationStemPlot
          title={`Scenario B (${vibExec.vibModeB}) ACF (${vibExec.normMode}, Period ~ ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples)`}
          lags={vibData.condB.acf.lags}
          normalized={vibData.condB.acf.normalized}
          raw={vibData.condB.acf.raw}
          rawUnitLabel="(mm/s)^2"
          sampleRate={600}
          hideTheoryCurve={vibExec.vibModeB === 'periodic'}
          theoreticalNormalized={vibData.condB.acf.theoreticalNormalized}
          confidenceBound95={vibData.condB.acf.confidenceBound95}
        />
      </div>
    </div>
  );

  // Tab 2: Audio Autocorrelation & Pitch Analysis controls & plots
  const audioApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="audio-acf-source-select" className="block text-[16px] text-[#172B4D] font-medium">
          Audio Signal Source
        </label>
        <select
          id="audio-acf-source-select"
          value={audioDraft.audioSourceMode}
          onChange={(e) => {
            const nextSource = e.target.value as AudioSourceMode;
            const nextLen =
              nextSource === 'uploaded' && uploadedAudio
                ? uploadedAudio.samples.length
                : Math.round(DEFAULT_AUDIO_SAMPLE_RATE * audioDraft.audioDurationSec);
            audioCtrl.updateDraft({ audioSourceMode: nextSource, sampleCount: nextLen });
          }}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="harmonic">Synthetic Harmonic Stack (220 + 440 + 660 Hz)</option>
          <option value="speech_formant">Speech-Like Formant Signal (140 Hz Pitch)</option>
          <option value="chirp">Non-Stationary Linear Chirp (180–1800 Hz)</option>
          <option value="nonperiodic_noise">Broadband Nonperiodic Noise Burst</option>
          {uploadedAudio && (
            <option value="uploaded">Uploaded: {uploadedAudio.label}</option>
          )}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload Audio File (.wav, .mp3, .ogg, .m4a)"
        accept=".wav,.mp3,.ogg,.m4a,.aac,.webm,audio/*"
        hint="Max 20 MB · capped at 8s mono, max 24 kHz"
        loading={uploadLoading}
        error={uploadError}
        notice={uploadNotice}
        onFileSelected={handleAudioFileSelected}
      />

      <div className="space-y-1.5">
        <label className="block text-[16px] text-[#172B4D] font-medium">Condition A vs B Comparison</label>
        <div className="grid grid-cols-2 gap-1 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(
            [
              { id: 'clean_vs_noisy', label: 'Clean vs Noisy' },
              { id: 'white_vs_ar1', label: 'White vs AR(1)' },
              { id: 'dist', label: 'Gauss vs Unif' },
              { id: 'realization', label: 'Seed A vs B' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => audioCtrl.updateDraft({ compareMode: mode.id })}
              className={`py-2 px-2 rounded-md text-[14px] font-semibold transition-colors whitespace-nowrap ${
                audioDraft.compareMode === mode.id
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
        <label htmlFor="audio-acf-noise-choice" className="block text-[16px] font-medium text-[#172B4D]">
          Added Noise Model
        </label>
        <select
          id="audio-acf-noise-choice"
          value={audioDraft.noiseChoice}
          onChange={(e) =>
            audioCtrl.updateDraft({ noiseChoice: e.target.value as AudioNoiseChoice })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="gaussian">Independent Gaussian Noise</option>
          <option value="uniform">Independent Uniform Noise</option>
          <option value="correlated">Correlated AR(1) Noise</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-acf-std" className="text-[16px] font-medium text-[#172B4D]">
            Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {audioDraft.noiseStd.toFixed(2)} FS
          </span>
        </div>
        <input
          id="audio-acf-std"
          type="range"
          min={0}
          max={0.5}
          step={0.02}
          value={audioDraft.noiseStd}
          onChange={(e) => audioCtrl.updateDraft({ noiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      {(audioDraft.noiseChoice === 'correlated' || audioDraft.compareMode === 'white_vs_ar1') && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="audio-acf-ar" className="text-[16px] font-medium text-[#172B4D]">
              AR(1) Noise Parameter (a)
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
              {audioDraft.arCoef.toFixed(2)}
            </span>
          </div>
          <input
            id="audio-acf-ar"
            type="range"
            min={-0.95}
            max={0.95}
            step={0.05}
            value={audioDraft.arCoef}
            onChange={(e) => audioCtrl.updateDraft({ arCoef: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-acf-maxlag" className="text-[16px] font-medium text-[#172B4D]">
            Max Autocorrelation Lag (k_max)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {audioDraft.maxLag} samples ({lagToTimeMs(audioDraft.maxLag, draftAudioSource.sampleRate).toFixed(1)} ms)
          </span>
        </div>
        <input
          id="audio-acf-maxlag"
          type="range"
          min={60}
          max={480}
          step={20}
          value={audioDraft.maxLag}
          onChange={(e) => audioCtrl.updateDraft({ maxLag: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-[16px] text-[#172B4D] font-medium">ACF Estimator Normalization</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['biased', 'unbiased'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => audioCtrl.updateDraft({ normMode: m })}
              className={`py-2 rounded-md text-[15px] font-semibold capitalize transition-colors ${
                audioDraft.normMode === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-acf-samples" className="text-[16px] font-medium text-[#172B4D]">
            Analyzed Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {draftEffectiveSamples.toLocaleString()}
          </span>
        </div>
        <input
          id="audio-acf-samples"
          type="range"
          min={Math.min(512, draftAudioSource.samples.length)}
          max={Math.min(MEDIA_LIMITS.audio.maxSamples, draftAudioSource.samples.length)}
          step={Math.max(128, Math.floor(draftAudioSource.samples.length / 20))}
          value={draftEffectiveSamples}
          onChange={(e) => audioCtrl.updateDraft({ sampleCount: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label htmlFor="audio-acf-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A
          </label>
          <input
            id="audio-acf-seeda"
            type="number"
            value={audioDraft.seedA}
            onChange={(e) => audioCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="audio-acf-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B
          </label>
          <input
            id="audio-acf-seedb"
            type="number"
            value={audioDraft.seedB}
            onChange={(e) => audioCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
      </div>

      <ExperimentControlBar
        status={audioCtrl.status}
        runNumber={audioCtrl.runNumber}
        isDirty={audioCtrl.isDirty}
        autoRun={audioCtrl.autoRun}
        onToggleAutoRun={audioCtrl.setAutoRun}
        onRun={() => void executeAudioAcfSimulation(audioDraft)}
        onCancel={handleCancelOrRevertAudio}
        onRestoreDefaults={handleRestoreAudioDefaults}
        onExportJson={handleExportAudioAcfJson}
        canCancel={audioCtrl.status === 'running' || audioCtrl.isDirty}
        runLabel="Run Audio ACF"
      />

      {audioWorkerError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3.5 py-2.5 text-[15px] text-[#B42318]"
        >
          {audioWorkerError}
        </div>
      )}
    </div>
  );

  // Pick the primary ACF result to inspect peaks from (Cond A if clean/reliable, else Cond B)
  const inspectedAcfBundle =
    audioBundle.acfA.pitch.peaks.length > 0 ? audioBundle.acfA : audioBundle.acfB;
  const inspectedPitch = inspectedAcfBundle.pitch;
  const activeLagIdx =
    selectedLag !== null
      ? inspectedAcfBundle.acf.lags.indexOf(Math.abs(selectedLag))
      : -1;
  const activeLagFreq =
    selectedLag !== null ? lagToFrequencyHz(selectedLag, inspectedAcfBundle.sampleRate) : null;

  const audioApplicationPlots = (
    <div className="space-y-4">
      <AudioPlayerBar tracks={audioTracks} />

      {/* Interactive Pitch & Peak Periodicity Workbench */}
      <div
        data-testid="inv3-pitch-inspector"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-3 text-[16px] shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[18px] font-semibold text-[#172B4D]">
              Interactive Pitch &amp; Periodicity Peak Inspector
            </h4>
            <p className="text-[15px] text-[#52647A]">
              Select a detected peak below or click any stem on the autocorrelation plots to convert lag{' '}
              <span className="font-mono text-[#172B4D]">k</span> to period{' '}
              <span className="font-mono text-[#172B4D]">tau = k / fs</span> and frequency{' '}
              <span className="font-mono text-[#172B4D]">f = fs / |k|</span>.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-md font-mono text-[14px] font-semibold border ${
              inspectedPitch.reliable
                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
            }`}
          >
            {inspectedPitch.reliable
              ? `Estimated Pitch: ${inspectedPitch.estimatedFreqHz!.toFixed(1)} Hz`
              : 'No Reliable Pitch (Withheld)'}
          </span>
        </div>

        <p className="text-[15px] text-[#172B4D] leading-relaxed">{inspectedPitch.reason}</p>

        {inspectedPitch.peaks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-medium text-[#52647A] mr-1">Detected Peaks:</span>
            {inspectedPitch.peaks.map((pk) => {
              const isSelected = selectedLag !== null && Math.abs(selectedLag) === pk.lag;
              return (
                <button
                  key={pk.lag}
                  type="button"
                  onClick={() => setSelectedLag(pk.lag)}
                  className={`px-2.5 py-1.5 rounded-md text-[14px] font-mono tabular-nums border transition-colors ${
                    isSelected
                      ? 'bg-[#15803D] text-[#FFFFFF] border-[#15803D] font-semibold shadow-xs'
                      : 'bg-[#F5F7FA] text-[#172B4D] border-[#DCE3EB] hover:border-[#175CD3] hover:bg-[#EFF6FF]'
                  }`}
                >
                  k={pk.lag} · {pk.timeMs.toFixed(2)} ms · {pk.frequencyHz.toFixed(1)} Hz (rho=
                  {pk.normalizedAcf.toFixed(2)})
                </button>
              );
            })}
          </div>
        )}

        {selectedLag !== null && activeLagIdx >= 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2.5 border-t border-[#DCE3EB] font-mono tabular-nums">
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
              <div className="text-[13px] text-[#52647A]">Selected Lag k</div>
              <div className="text-[16px] text-[#175CD3] font-semibold">{selectedLag} samples</div>
            </div>
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
              <div className="text-[13px] text-[#52647A]">Lag Time (tau = k/fs)</div>
              <div className="text-[16px] text-[#172B4D] font-semibold">
                {lagToTimeMs(selectedLag, inspectedAcfBundle.sampleRate).toFixed(3)} ms
              </div>
            </div>
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
              <div className="text-[13px] text-[#52647A]">Implied Freq (fs / |k|)</div>
              <div className="text-[16px] text-[#15803D] font-semibold">
                {activeLagFreq !== null ? `${activeLagFreq.toFixed(2)} Hz` : 'DC / Inf'}
              </div>
            </div>
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
              <div className="text-[13px] text-[#52647A]">Normalized / Raw</div>
              <div className="text-[16px] text-[#B45309] font-semibold">
                {inspectedAcfBundle.acf.normalized[activeLagIdx].toFixed(3)} /{' '}
                {inspectedAcfBundle.acf.raw[activeLagIdx].toFixed(4)}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2.5 border-t border-[#DCE3EB] text-[15px] text-[#52647A] leading-relaxed">
          <div>
            <strong className="font-semibold text-[#172B4D]">Autocorrelation vs. Cross-Correlation: </strong>
            Autocorrelation <span className="font-mono text-[#172B4D]">R_xx[k]</span> compares a signal
            with its own shifted copy, producing even symmetry{' '}
            <span className="font-mono text-[#172B4D]">R_xx[-k] = R_xx[k]</span> and global peak at{' '}
            <span className="font-mono text-[#172B4D]">k = 0</span>. Cross-correlation{' '}
            <span className="font-mono text-[#172B4D]">R_xy[k]</span> compares two distinct signals{' '}
            <span className="font-mono text-[#172B4D]">x</span> and{' '}
            <span className="font-mono text-[#172B4D]">y</span>, is generally asymmetric, and peaks at
            the inter-signal delay.
          </div>
          <div>
            <strong className="font-semibold text-[#172B4D]">Pitch Limitations &amp; Finite-Sample Reality: </strong>
            Broadband noise, non-stationary chirps, subharmonic multiples{' '}
            <span className="font-mono text-[#172B4D]">2T_0, 3T_0</span>, and short windows limit
            pitch accuracy. Finite-sample white-noise ACF is never identically zero at every nonzero lag;
            sample values fluctuate around <span className="font-mono text-[#172B4D]">+/- 1.96/sqrt(N)</span>.
          </div>
        </div>
      </div>

      {/* Waveform View Switcher & Audio Waveforms */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-3.5 py-2.5 text-[15px]">
        <span className="text-[#172B4D] font-medium">
          Audio Waveform Display ({audioWaveforms.cleanPts.length.toLocaleString()} plotted pts max 2,000)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWaveformView('full')}
            className={`px-3 py-1.5 rounded-md text-[14px] font-semibold transition-colors ${
              waveformView === 'full'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Full Clip ({audioBundle.condA.durationSec.toFixed(2)}s)
          </button>
          <button
            type="button"
            onClick={() => setWaveformView('zoom')}
            className={`px-3 py-1.5 rounded-md text-[14px] font-semibold transition-colors ${
              waveformView === 'zoom'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Zoom First 30 ms
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <LineSeriesPlot
          title={`Original Audio Waveform (${audioBundle.sourceLabel})`}
          xLabel="Time (s)"
          yLabel="Amplitude (FS)"
          height={200}
          series={[
            {
              id: 'orig',
              label: 'Original Signal',
              color: '#15803D',
              points: audioWaveforms.cleanPts,
            },
          ]}
          testId="inv3-audio-clean-waveform"
        />
        <LineSeriesPlot
          title="Processed Audio Waveforms (Condition A vs. Condition B)"
          xLabel="Time (s)"
          yLabel="Amplitude (FS)"
          height={200}
          series={[
            {
              id: 'procA',
              label: `${audioBundle.labelA} (SNR ${formatSnrDb(audioBundle.condA.snrDb)} dB)`,
              color: '#175CD3',
              points: audioWaveforms.condAPts,
            },
            {
              id: 'procB',
              label: `${audioBundle.labelB} (SNR ${formatSnrDb(audioBundle.condB.snrDb)} dB)`,
              color: '#B45309',
              dashed: waveformView === 'zoom',
              points: audioWaveforms.condBPts,
            },
          ]}
          testId="inv3-audio-processed-waveform"
        />
      </div>

      {/* Autocorrelation Display Toolbar: Symmetric vs Positive Lags & Normalized vs Raw */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-3.5 py-2.5 text-[15px]">
        <span className="text-[#172B4D] font-medium">
          Autocorrelation View ({audioExec.normMode} estimator ·{' '}
          {lagSymmetry === 'symmetric' ? `-${audioBundle.acfA.maxLag}..+${audioBundle.acfA.maxLag}` : `0..+${audioBundle.acfA.maxLag}`}{' '}
          lags)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#FFFFFF] p-1 rounded-md border border-[#DCE3EB]">
            <button
              type="button"
              onClick={() => setLagSymmetry('symmetric')}
              className={`px-2.5 py-1 rounded text-[14px] font-semibold transition-colors ${
                lagSymmetry === 'symmetric'
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Symmetric (-K..+K)
            </button>
            <button
              type="button"
              onClick={() => setLagSymmetry('nonnegative')}
              className={`px-2.5 py-1 rounded text-[14px] font-semibold transition-colors ${
                lagSymmetry === 'nonnegative'
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Nonnegative (0..+K)
            </button>
          </div>

          <div className="flex items-center gap-1 bg-[#FFFFFF] p-1 rounded-md border border-[#DCE3EB]">
            <button
              type="button"
              onClick={() => setAcfScaleMode('normalized')}
              className={`px-2.5 py-1 rounded text-[14px] font-semibold transition-colors ${
                acfScaleMode === 'normalized'
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Normalized rho[k]
            </button>
            <button
              type="button"
              onClick={() => setAcfScaleMode('raw')}
              className={`px-2.5 py-1 rounded text-[14px] font-semibold transition-colors ${
                acfScaleMode === 'raw'
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Raw R_xx[k]
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`${audioBundle.labelA} Autocorrelation`}
          lags={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfA.symmetric.lags
              : audioBundle.acfA.acf.lags
          }
          normalized={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfA.symmetric.normalized
              : audioBundle.acfA.acf.normalized
          }
          raw={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfA.symmetric.raw
              : audioBundle.acfA.acf.raw
          }
          valueMode={acfScaleMode}
          onValueModeChange={setAcfScaleMode}
          rawUnitLabel="FS^2"
          sampleRate={audioBundle.acfA.sampleRate}
          selectedLag={selectedLag}
          highlightLags={audioBundle.acfA.pitch.peaks.map((p) => p.lag)}
          onSelectLag={(k) => setSelectedLag(k)}
          hideTheoryCurve
          theoreticalNormalized={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfA.symmetric.theoreticalNormalized
              : audioBundle.acfA.acf.theoreticalNormalized
          }
          confidenceBound95={audioBundle.acfA.acf.confidenceBound95}
          testId="inv3-audio-acf-a"
        />

        <AutocorrelationStemPlot
          title={`${audioBundle.labelB} Autocorrelation`}
          lags={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfB.symmetric.lags
              : audioBundle.acfB.acf.lags
          }
          normalized={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfB.symmetric.normalized
              : audioBundle.acfB.acf.normalized
          }
          raw={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfB.symmetric.raw
              : audioBundle.acfB.acf.raw
          }
          valueMode={acfScaleMode}
          onValueModeChange={setAcfScaleMode}
          rawUnitLabel="FS^2"
          sampleRate={audioBundle.acfB.sampleRate}
          selectedLag={selectedLag}
          highlightLags={audioBundle.acfB.pitch.peaks.map((p) => p.lag)}
          onSelectLag={(k) => setSelectedLag(k)}
          hideTheoryCurve
          theoreticalNormalized={
            lagSymmetry === 'symmetric'
              ? audioBundle.acfB.symmetric.theoreticalNormalized
              : audioBundle.acfB.acf.theoreticalNormalized
          }
          confidenceBound95={audioBundle.acfB.acf.confidenceBound95}
          testId="inv3-audio-acf-b"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-[15px] font-medium text-[#172B4D]">
          <span>White Noise vs AR(1) Reference ACF</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AutocorrelationStemPlot
            title={`White Noise Reference ACF (a = 0, N = ${audioBundle.acfA.analyzedLength.toLocaleString()})`}
            lags={audioBundle.whiteNoiseAcf.lags}
            normalized={audioBundle.whiteNoiseAcf.normalized}
            raw={audioBundle.whiteNoiseAcf.raw}
            rawUnitLabel="FS^2"
            theoreticalNormalized={audioBundle.whiteNoiseAcf.theoreticalNormalized}
            confidenceBound95={audioBundle.whiteNoiseAcf.confidenceBound95}
            height={210}
            testId="inv3-audio-white-ref"
          />
          <AutocorrelationStemPlot
            title={`Correlated AR(1) Noise Reference ACF (a = ${audioExec.arCoef.toFixed(2)})`}
            lags={audioBundle.ar1NoiseAcf.lags}
            normalized={audioBundle.ar1NoiseAcf.normalized}
            raw={audioBundle.ar1NoiseAcf.raw}
            rawUnitLabel="FS^2"
            theoreticalNormalized={audioBundle.ar1NoiseAcf.theoreticalNormalized}
            confidenceBound95={audioBundle.ar1NoiseAcf.confidenceBound95}
            height={210}
            testId="inv3-audio-ar1-ref"
          />
        </div>
      </div>
    </div>
  );

  const videoApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="inv3-vid-source" className="block text-[16px] text-[#172B4D] font-medium">
          Video Sequence Source
        </label>
        <select
          id="inv3-vid-source"
          value={vidDraft.videoSource}
          onChange={(e) =>
            vidCtrl.updateDraft({ videoSource: e.target.value as 'synthetic' | 'uploaded' })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="synthetic">Synthetic Periodic Motion Video</option>
          {uploadedVideoFrames && (
            <option value="uploaded">Uploaded: {uploadedVideoLabel}</option>
          )}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload Short Video File (MP4, WebM)"
        accept="video/mp4,video/webm,.mp4,.webm"
        hint="Extracts up to 72 downscaled frames for temporal brightness/motion ACF"
        loading={vidUploadLoading}
        error={vidUploadError}
        notice={vidUploadNotice}
        onFileSelected={handleVideoFileSelected}
      />

      {vidDraft.videoSource === 'synthetic' && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="inv3-vid-cycles" className="text-[16px] font-medium text-[#172B4D]">
              Synthetic Motion Cycles in Clip
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
              {vidDraft.cycles} cycles ({((vidDraft.cycles * vidDraft.fps) / vidDraft.numFrames).toFixed(2)} Hz)
            </span>
          </div>
          <input
            id="inv3-vid-cycles"
            type="range"
            min={1}
            max={6}
            step={1}
            value={vidDraft.cycles}
            onChange={(e) => vidCtrl.updateDraft({ cycles: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="inv3-vid-feat" className="block text-[16px] font-medium text-[#172B4D]">
          Condition B Temporal Feature
        </label>
        <select
          id="inv3-vid-feat"
          value={vidDraft.featureModeB}
          onChange={(e) =>
            vidCtrl.updateDraft({ featureModeB: e.target.value as VideoTemporalFeatureMode })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="roi_luma">ROI Mean Luminance + Camera Grain</option>
          <option value="frame_motion">Frame-to-Frame Motion Difference</option>
          <option value="ar1_drift">AR(1) Correlated Lighting Drift</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="inv3-vid-temporal-noise" className="block text-[16px] text-[#172B4D] font-medium">
          2D+Time Video Noise Temporal Model
        </label>
        <select
          id="inv3-vid-temporal-noise"
          value={vidDraft.temporalNoiseModel}
          onChange={(e) =>
            vidCtrl.updateDraft({ temporalNoiseModel: e.target.value as VideoTemporalNoiseModel })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="independent">Independent Per-Frame (White across time, ρ₁ ≈ 0)</option>
          <option value="ar1_temporal">AR(1) Temporally Correlated Flicker (ρ₁ ≈ a)</option>
          <option value="static_pattern">Static Fixed-Pattern Sensor Noise (ρ₁ = 1.0)</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-vid-frame-noise" className="text-[16px] font-medium text-[#172B4D]">
            Video Frame Pixel Noise (σ, Gauss vs Unif)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {vidDraft.frameNoiseStd} lv
          </span>
        </div>
        <input
          id="inv3-vid-frame-noise"
          type="range"
          min={0}
          max={45}
          step={1}
          value={vidDraft.frameNoiseStd}
          onChange={(e) => vidCtrl.updateDraft({ frameNoiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-vid-noise" className="text-[16px] font-medium text-[#172B4D]">
            ROI Trace Temporal Noise (σ_trace)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{vidDraft.noiseStd} lv</span>
        </div>
        <input
          id="inv3-vid-noise"
          type="range"
          min={0}
          max={30}
          step={1}
          value={vidDraft.noiseStd}
          onChange={(e) => vidCtrl.updateDraft({ noiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      {(vidDraft.featureModeB === 'ar1_drift' || vidDraft.temporalNoiseModel === 'ar1_temporal') && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="inv3-vid-ar" className="text-[16px] font-medium text-[#172B4D]">
              AR(1) Temporal Correlation (a)
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
              {vidDraft.arCoef.toFixed(2)}
            </span>
          </div>
          <input
            id="inv3-vid-ar"
            type="range"
            min={0.1}
            max={0.95}
            step={0.05}
            value={vidDraft.arCoef}
            onChange={(e) => vidCtrl.updateDraft({ arCoef: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label htmlFor="inv3-vid-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A (Gaussian)
          </label>
          <input
            id="inv3-vid-seeda"
            type="number"
            value={vidDraft.seedA}
            onChange={(e) => vidCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="inv3-vid-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B (Uniform)
          </label>
          <input
            id="inv3-vid-seedb"
            type="number"
            value={vidDraft.seedB}
            onChange={(e) => vidCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv3-vid-maxlag" className="text-[16px] font-medium text-[#172B4D]">
            Max Frame Lag (K)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {vidDraft.maxLag} frames ({(vidDraft.maxLag / Math.max(1, vidDraft.fps)).toFixed(2)} s)
          </span>
        </div>
        <input
          id="inv3-vid-maxlag"
          type="range"
          min={10}
          max={48}
          step={2}
          value={vidDraft.maxLag}
          onChange={(e) => vidCtrl.updateDraft({ maxLag: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-[16px] text-[#172B4D] font-medium">ACF Estimator Normalization</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['biased', 'unbiased'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => vidCtrl.updateDraft({ normMode: m })}
              className={`py-2 rounded-md text-[15px] font-semibold capitalize transition-colors ${
                vidDraft.normMode === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <ExperimentControlBar
        status={vidCtrl.status}
        runNumber={vidCtrl.runNumber}
        isDirty={vidCtrl.isDirty}
        autoRun={vidCtrl.autoRun}
        onToggleAutoRun={vidCtrl.setAutoRun}
        onRun={() => void executeVideoAcfSimulation(vidDraft)}
        onCancel={handleCancelOrRevertVideo}
        onRestoreDefaults={handleRestoreVideoDefaults}
        onExportJson={handleExportVideoAcfJson}
        canCancel={vidCtrl.status === 'running' || vidCtrl.isDirty}
        runLabel="Run Video ACF"
      />

      {vidWorkerError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3.5 py-2.5 text-[15px] text-[#B42318]"
        >
          {vidWorkerError}
        </div>
      )}
    </div>
  );

  const videoApplicationPlots = (
    <div className="space-y-5">
      <VideoNoiseComparer
        result={videoBundle.noiseComparison}
        sourceLabel={videoBundle.sourceLabel}
        testId="inv3-video-noise-comparer"
      />

      <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-3 text-[16px] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[18px] font-semibold text-[#172B4D]">
              Video Sequence Frame Scrubber &amp; ROI Trace Inspector
            </h4>
            <p className="text-[15px] text-[#52647A]">{videoBundle.condB.reason}</p>
          </div>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
            Frame #{vidPreviewFrame} / {Math.max(0, videoBundle.frames.length - 1)} ({videoBundle.condA.fps} FPS)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-4 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 flex flex-col items-center gap-2">
            <canvas
              ref={vidCanvasRef}
              aria-label={`Video analysis frame ${vidPreviewFrame}`}
              style={{ imageRendering: 'pixelated' }}
              className="w-full max-w-[200px] aspect-[4/3] object-contain rounded-xs"
            />
            <input
              type="range"
              aria-label="Inspect video frame index"
              min={0}
              max={Math.max(0, videoBundle.frames.length - 1)}
              value={vidPreviewFrame}
              onChange={(e) => setVidPreviewFrame(Number(e.target.value))}
              className="w-full"
            />
          </div>
          <div className="md:col-span-8">
            <LineSeriesPlot
              title={`Temporal Feature Trace Over Frame Index (${videoBundle.sourceLabel})`}
              xLabel="Frame Index t"
              yLabel="Trace Amplitude (luma / diff)"
              height={210}
              series={[
                {
                  id: 'vid-trace-a',
                  label: videoBundle.labelA,
                  color: '#175CD3',
                  points: videoBundle.condA.frameIndices.map((x, i) => ({
                    x,
                    y: videoBundle.condA.temporalTrace[i],
                  })),
                },
                {
                  id: 'vid-trace-b',
                  label: videoBundle.labelB,
                  color: '#B45309',
                  points: videoBundle.condB.frameIndices.map((x, i) => ({
                    x,
                    y: videoBundle.condB.temporalTrace[i],
                  })),
                },
              ]}
              testId="inv3-video-trace"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <AutocorrelationStemPlot
          title={`${videoBundle.labelA} Temporal ACF`}
          lags={videoBundle.condA.acf.lags}
          normalized={videoBundle.condA.acf.normalized}
          raw={videoBundle.condA.acf.raw}
          rawUnitLabel="luma^2"
          highlightLags={
            videoBundle.condA.detectedPeriodFrames ? [videoBundle.condA.detectedPeriodFrames] : []
          }
          hideTheoryCurve
          theoreticalNormalized={videoBundle.condA.acf.theoreticalNormalized}
          confidenceBound95={videoBundle.condA.acf.confidenceBound95}
          testId="inv3-video-acf-a"
        />
        <AutocorrelationStemPlot
          title={`${videoBundle.labelB} Temporal ACF`}
          lags={videoBundle.condB.acf.lags}
          normalized={videoBundle.condB.acf.normalized}
          raw={videoBundle.condB.acf.raw}
          rawUnitLabel="luma^2"
          highlightLags={
            videoBundle.condB.detectedPeriodFrames ? [videoBundle.condB.detectedPeriodFrames] : []
          }
          hideTheoryCurve={vidExec.featureModeB !== 'ar1_drift'}
          theoreticalNormalized={videoBundle.condB.acf.theoreticalNormalized}
          confidenceBound95={videoBundle.condB.acf.confidenceBound95}
          testId="inv3-video-acf-b"
        />
      </div>
    </div>
  );

  const switcherHeader = (
    <div
      role="tablist"
      aria-label="Investigator 03 Real-World Engineering Applications"
      className="flex flex-wrap items-center gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-1.5"
      onKeyDown={(e) => {
        const order: ApplicationMode[] = ['audio', 'vibration', 'video'];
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
        id="inv3-tab-audio"
        type="button"
        role="tab"
        aria-selected={appMode === 'audio'}
        onClick={() => setAppMode('audio')}
        className={`px-4 py-2 rounded-md text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'audio'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        1. Detect Musical Pitch Using Autocorrelation
      </button>
      <button
        id="inv3-tab-vibration"
        type="button"
        role="tab"
        aria-selected={appMode === 'vibration'}
        onClick={() => setAppMode('vibration')}
        className={`px-4 py-2 rounded-md text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'vibration'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        2. Machine Vibration &amp; Periodic Detection
      </button>
      <button
        id="inv3-tab-video"
        type="button"
        role="tab"
        aria-selected={appMode === 'video'}
        onClick={() => setAppMode('video')}
        className={`px-4 py-2 rounded-md text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'video'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        3. Video Temporal Patterns
      </button>
      <span className="ml-auto text-[15px] text-[#52647A] px-2 hidden sm:inline">
        {appMode === 'audio'
          ? 'Musical pitch & speech formant detection via lag autocorrelation'
          : appMode === 'vibration'
            ? 'Rotating shaft periodicity & correlated vibration diagnostics'
            : 'Frame-to-frame luminance/motion periodicity vs random/AR(1) video noise'}
      </span>
    </div>
  );

  const activeApplicationBanner =
    appMode === 'vibration'
      ? vibCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={vibCtrl.runNumber}
            onRun={vibCtrl.runExperiment}
            onRevert={vibCtrl.cancelOrRevert}
          />
        )
      : appMode === 'audio'
        ? audioCtrl.status === 'running'
          ? (
              <RunningResultsBanner
                runNumber={audioCtrl.runNumber}
                label="Running audio autocorrelation & pitch worker..."
                onCancel={handleCancelOrRevertAudio}
              />
            )
          : audioCtrl.isDirty && (
              <PendingResultsBanner
                runNumber={audioCtrl.runNumber}
                onRun={() => void executeAudioAcfSimulation(audioDraft)}
                onRevert={handleCancelOrRevertAudio}
              />
            )
        : vidCtrl.status === 'running'
          ? (
              <RunningResultsBanner
                runNumber={vidCtrl.runNumber}
                label="Running video temporal autocorrelation worker..."
                onCancel={handleCancelOrRevertVideo}
              />
            )
          : vidCtrl.isDirty && (
              <PendingResultsBanner
                runNumber={vidCtrl.runNumber}
                onRun={() => void executeVideoAcfSimulation(vidDraft)}
                onRevert={handleCancelOrRevertVideo}
              />
            );

  const stage7Alerts = useMemo(
    () =>
      evaluateInv3Alerts({
        mode: appMode,
        corrA: thExec.corrA,
        thN: thExec.thN,
        maxLag: thExec.maxLag,
        normMode: appMode === 'vibration' ? vibExec.normMode : thExec.normMode,
        vibModeB: vibExec.vibModeB,
        rpm: vibExec.rpm,
        audioMaxLag: audioExec.maxLag,
        audioLength: audioBundle.acfA.analyzedLength,
        audioNormMode: audioExec.normMode,
        audioPitchReliableB: audioBundle.acfB.pitch.reliable,
        audioSnrBDb: audioBundle.condB.snrDb,
        audioSourceMode: audioExec.audioSourceMode,
        videoFeatureMode: vidExec.featureModeB,
        videoPeriodicReliable: videoBundle.condB.periodicReliable,
        videoNumFrames: videoBundle.condB.numFrames,
        videoMaxLag: vidExec.maxLag,
        videoNoiseStd: vidExec.noiseStd,
      }),
    [appMode, thExec, vibExec, audioExec, audioBundle, vidExec, videoBundle],
  );

  const handleApplyAdjustment = useCallback(
    (adj: ProposedAdjustment) => {
      if (adj.scope === 'theory') {
        pendingThRunRef.current = true;
        thCtrl.updateDraft(adj.patch as Partial<Inv3TheoryParams>);
        return;
      }
      if (appMode === 'vibration') {
        pendingVibRunRef.current = true;
        vibCtrl.updateDraft(adj.patch as Partial<Inv3VibParams>);
      } else if (appMode === 'audio') {
        const next = { ...audioDraft, ...(adj.patch as Partial<Inv3AudioParams>) };
        audioCtrl.updateDraft(adj.patch as Partial<Inv3AudioParams>);
        void executeAudioAcfSimulation(next);
      } else {
        const next = { ...vidDraft, ...(adj.patch as Partial<Inv3VideoParams>) };
        vidCtrl.updateDraft(adj.patch as Partial<Inv3VideoParams>);
        void executeVideoAcfSimulation(next);
      }
    },
    [appMode, thCtrl, vibCtrl, audioDraft, audioCtrl, executeAudioAcfSimulation, vidDraft, vidCtrl, executeVideoAcfSimulation],
  );

  const handleApplyChallengePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (appMode === 'vibration') {
        pendingVibRunRef.current = true;
        vibCtrl.updateDraft(patch as Partial<Inv3VibParams>);
      } else if (appMode === 'audio') {
        const next = { ...audioDraft, ...(patch as Partial<Inv3AudioParams>) };
        audioCtrl.updateDraft(patch as Partial<Inv3AudioParams>);
        void executeAudioAcfSimulation(next);
      } else {
        const next = { ...vidDraft, ...(patch as Partial<Inv3VideoParams>) };
        vidCtrl.updateDraft(patch as Partial<Inv3VideoParams>);
        void executeVideoAcfSimulation(next);
      }
    },
    [appMode, vibCtrl, audioDraft, audioCtrl, executeAudioAcfSimulation, vidDraft, vidCtrl, executeVideoAcfSimulation],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    const varAmp = 1 / Math.max(1e-6, 1 - thExec.corrA * thExec.corrA);
    return [
      {
        equationId: 'ar1-model',
        liveSummary: `At memory a = ${thExec.corrA.toFixed(2)}, variance grows by 1/(1 - a²) = ${varAmp.toFixed(2)}×. Lag-1 similarity is ${theoretical.corrAcf.lag1Correlation.toFixed(3)} vs white noise ${theoretical.whiteAcf.lag1Correlation.toFixed(3)}.`,
      },
      {
        equationId: 'sample-acf',
        liveSummary:
          appMode === 'vibration'
            ? `Vibration (${vibExec.normMode}): Cond A ρ[1] = ${vibData.condA.acf.lag1Correlation.toFixed(3)}, Cond B ρ[1] = ${vibData.condB.acf.lag1Correlation.toFixed(3)} (noise band ±${vibData.condA.acf.confidenceBound95.toFixed(4)}).`
            : appMode === 'audio'
              ? `Audio (${audioExec.normMode}): Cond A ρ[1] = ${audioBundle.acfA.acf.lag1Correlation.toFixed(3)}, Cond B ρ[1] = ${audioBundle.acfB.acf.lag1Correlation.toFixed(3)}.`
              : `Video (${vidExec.normMode}): Cond A ρ[1] = ${videoBundle.condA.acf.lag1Correlation.toFixed(3)}, Cond B ρ[1] = ${videoBundle.condB.acf.lag1Correlation.toFixed(3)} (band ±${videoBundle.condA.acf.confidenceBound95.toFixed(3)}).`,
      },
      {
        equationId: 'pitch-lag-map',
        liveSummary:
          appMode === 'vibration'
            ? `At ${vibExec.rpm} RPM (${(vibExec.rpm / 60).toFixed(1)} Hz), one rotation takes ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples.`
            : appMode === 'audio'
              ? audioBundle.acfB.pitch.reliable
                ? `Cond B pitch peak at lag k_p = ${audioBundle.acfB.pitch.fundamentalLag} → period ${audioBundle.acfB.pitch.fundamentalPeriodMs!.toFixed(2)} ms (${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz).`
                : `Cond B pitch was hidden or non-repeating (SNR = ${formatSnrDb(audioBundle.condB.snrDb)} dB).`
              : videoBundle.condB.detectedPeriodFrames !== null
                ? `Video cycle lag k_p = ${videoBundle.condB.detectedPeriodFrames} frames → ${videoBundle.condB.detectedPeriodSec!.toFixed(2)} s (${videoBundle.condB.detectedFreqHz!.toFixed(2)} Hz @ ${videoBundle.condB.fps} FPS).`
                : `Cond B video trace showed no periodic rebound (${vidExec.featureModeB}).`,
      },
    ];
  }, [thExec, theoretical, appMode, vibData, vibExec, audioExec, audioBundle, vidExec, videoBundle]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'vibration') {
      const hasPeriodicB = vibExec.vibModeB === 'periodic';
      return {
        objective: 'Spot hidden repeating shaft motion inside random vibration',
        winnerLabel: hasPeriodicB
          ? `Scenario B (${vibExec.vibModeB}, RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s) showed clear repeating peaks every ~${vibData.condB.expectedPeriodSamples.toFixed(1)} samples (${(vibExec.rpm / 60).toFixed(1)} Hz), while Scenario A (${vibExec.vibModeA}) faded smoothly toward zero.`
          : `Scenario A (${vibExec.vibModeA}) and Scenario B (${vibExec.vibModeB}) both faded out over lag.`,
        supportingMetrics: `Cond A ρ[1] = ${vibData.condA.acf.lag1Correlation.toFixed(3)}, RMS = ${vibData.condA.rmsVibration.toFixed(3)} | Cond B ρ[1] = ${vibData.condB.acf.lag1Correlation.toFixed(3)}, RMS = ${vibData.condB.rmsVibration.toFixed(3)}`,
        limitations: 'Autocorrelation finds how often motion repeats, not which specific gear or bearing is worn—physical or frequency checks come next.',
        sensitivityToChange: 'Stronger background noise shrinks the repeating peaks; unbiased 1/(N-k) mode gets noisy at very large lags.',
      };
    }
    if (appMode === 'audio') {
      return {
        objective: 'Find musical and speech pitch clearly and separate hiss from smooth AR(1) rumble',
        winnerLabel: `${audioBundle.labelA} kept clearer pitch (${audioBundle.acfA.pitch.reliable ? `${audioBundle.acfA.pitch.estimatedFreqHz!.toFixed(1)} Hz, ρ = ${audioBundle.acfA.pitch.peakNormalizedAcf!.toFixed(3)}` : 'none'}) than ${audioBundle.labelB} (${audioBundle.acfB.pitch.reliable ? `${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz, ρ = ${audioBundle.acfB.pitch.peakNormalizedAcf!.toFixed(3)}` : 'hidden'}).`,
        supportingMetrics: `Cond A ρ[1] = ${audioBundle.acfA.acf.lag1Correlation.toFixed(3)} | Cond B ρ[1] = ${audioBundle.acfB.acf.lag1Correlation.toFixed(3)} | White ref = ${audioBundle.whiteNoiseAcf.lag1Correlation.toFixed(3)} vs AR(1) ref = ${audioBundle.ar1NoiseAcf.lag1Correlation.toFixed(3)}`,
        limitations: 'Global autocorrelation assumes a single steady pitch and smears sliding chirps.',
        sensitivityToChange: 'Positive AR(1) noise builds a tall hump at small lags (1–5), while broadband hiss lowers repeating peaks everywhere.',
      };
    }
    return {
      objective: 'Detect periodic temporal motion across video frames and tell cyclic motion apart from random or AR(1) flicker',
      winnerLabel: `${videoBundle.labelA} isolated repeating motion at ${videoBundle.condA.detectedPeriodFrames ? `${videoBundle.condA.detectedPeriodFrames} frames (${videoBundle.condA.detectedFreqHz!.toFixed(2)} Hz)` : 'no peak'}, whereas ${videoBundle.labelB} ${videoBundle.condB.periodicReliable ? `also confirmed ${videoBundle.condB.detectedPeriodFrames} frames (${videoBundle.condB.detectedFreqHz!.toFixed(2)} Hz)` : 'decayed without periodic peaks'}.`,
      supportingMetrics: `Cond A ρ[1] = ${videoBundle.condA.acf.lag1Correlation.toFixed(3)} | Cond B ρ[1] = ${videoBundle.condB.acf.lag1Correlation.toFixed(3)} | White-noise bound ±${videoBundle.condA.acf.confidenceBound95.toFixed(3)}`,
      limitations: 'Video frame rate (fps) caps detectable frequencies strictly below fps / 2 Hz.',
      sensitivityToChange: 'High frame-to-frame camera noise shrinks normalized cycle peaks; AR(1) drift decays monotonically without rebounding.',
    };
  }, [appMode, vibExec, vibData, audioBundle, videoBundle]);

  const resultsEvidence: ResultsEvidenceData = useMemo(() => {
    if (appMode === 'vibration') {
      const fRot = vibExec.rpm / 60;
      const tailGain = vibData.acfComparison.tailAmplificationFactor;
      return {
        items: [
          {
            metric: 'Periodic Repeat Lag & Speed Match',
            measuredValue: `Expected Lag: ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples (${fRot.toFixed(1)} Hz @ ${vibExec.rpm} RPM)`,
            whatItMeasures:
              'Delay time between repeating machine shakes via [[math:k_p \\approx f_s / f_0]] (using [[math:f_s = 600\\text{ Hz}]]).',
            whatChangedAndWhy:
              vibExec.vibModeB === 'periodic'
                ? `In Scenario B, the periodic machine motion lines up with itself every ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples, creating repeating stems outside the ±${vibData.condB.acf.confidenceBound95.toFixed(3)} noise band.`
                : `Scenario B is set to normal random vibration, so correlation decays back inside the ±${vibData.condB.acf.confidenceBound95.toFixed(3)} white-noise confidence band.`,
            engineeringMeaning:
              'Repeating lag spikes prove a rhythmic motion locked to shaft speed rather than pure random floor shaking.',
          },
          {
            metric: 'Lag-1 Correlation ρ[1] & AR(1) Memory',
            measuredValue: `Cond A: ${vibData.condA.acf.lag1Correlation.toFixed(4)} · Cond B: ${vibData.condB.acf.lag1Correlation.toFixed(4)}`,
            whatItMeasures:
              'How strongly adjacent vibration readings move together ([[math:\\rho[1]]]).',
            whatChangedAndWhy: `Background AR(1) memory a = ${vibExec.vibCorrA.toFixed(2)} and shaft oscillation raise short-lag similarity well above memoryless white noise (ρ[1] ≈ 0).`,
            engineeringMeaning:
              'Smooth short-lag decay signals structural damping/memory, whereas repeating peaks at k_p, 2k_p, 3k_p signal periodic imbalance or misalignment.',
          },
          {
            metric: 'RMS Amplitude & Biased vs Unbiased Tail',
            measuredValue: `Cond A: ${vibData.condA.rmsVibration.toFixed(3)} mm/s · Cond B: ${vibData.condB.rmsVibration.toFixed(3)} mm/s (Tail ratio: ${tailGain.toFixed(2)}×)`,
            whatItMeasures:
              'Overall vibration energy plus how much unbiased [[math:1/(N-k)]] amplification distorts late lags.',
            whatChangedAndWhy:
              'Adding periodic motion boosted Scenario B RMS vibration while unbiased normalization amplifies late-lag edge variance as fewer pairs remain.',
            engineeringMeaning:
              'Engineers should rely on biased [[math:1/N]] normalization for stable period peaks and check RMS against baseline limits.',
          },
        ],
        canConclude: [
          `At ${vibExec.rpm} RPM (${fRot.toFixed(1)} Hz), repeating ACF peaks near multiples of [[math:k_p = ${vibData.condB.expectedPeriodSamples.toFixed(1)}]] samples confirm a real periodic component in ${vibExec.vibModeB} vibration.`,
          `Scenario A RMS = ${vibData.condA.rmsVibration.toFixed(3)} mm/s vs Scenario B RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s, with 95% random noise bound [[math:\\pm 1.96/\\sqrt{N} = \\pm${vibData.condA.acf.confidenceBound95.toFixed(4)}]].`,
          'Biased ACF keeps long-lag spikes safely damped, whereas unbiased ACF magnifies late-lag variance.',
        ],
        cannotConclude: [
          'Cannot identify which exact physical bearing, gear tooth, or bent shaft caused the repetition without PSD/frequency harmonics and inspection.',
          'Cannot guarantee a single weak period will appear clearly if background random noise σ completely buries the periodic amplitude.',
          'Cannot apply global ACF blindly if machine speed (RPM) is ramping up or down—non-stationary speeds smear lag peaks.',
        ],
      };
    }

    if (appMode === 'video') {
      return {
        items: [
          {
            metric: 'Detected Video Cycle Period & Frequency',
            measuredValue: `Cond A: ${videoBundle.condA.detectedPeriodFrames ?? '—'} fr (${videoBundle.condA.detectedFreqHz ? `${videoBundle.condA.detectedFreqHz.toFixed(2)} Hz` : '—'}) · Cond B: ${videoBundle.condB.detectedPeriodFrames ?? '—'} fr (${videoBundle.condB.detectedFreqHz ? `${videoBundle.condB.detectedFreqHz.toFixed(2)} Hz` : 'Masked/Drift'})`,
            whatItMeasures:
              'Repetition period in frames and cycles/sec via [[math:f_{\\text{video}} = \\text{fps} / k_p]].',
            whatChangedAndWhy: videoBundle.condB.reason,
            engineeringMeaning:
              'Turns raw frame sequences into calibrated temporal frequencies without optical tachometers.',
          },
          {
            metric: 'Temporal Trace Memory ρ[1]',
            measuredValue: `Cond A: ${videoBundle.condA.acf.lag1Correlation.toFixed(4)} · Cond B: ${videoBundle.condB.acf.lag1Correlation.toFixed(4)}`,
            whatItMeasures:
              'Frame-to-frame temporal similarity distinguishing smooth AR(1) flicker from independent pixel noise.',
            whatChangedAndWhy:
              vidExec.featureModeB === 'ar1_drift'
                ? `AR(1) lighting drift holds high ρ[1] = ${videoBundle.condB.acf.lag1Correlation.toFixed(3)} and decays smoothly without rebounding.`
                : `Periodic scene motion sustains oscillatory positive/negative ACF crests across integer multiples of k_p.`,
            engineeringMeaning:
              'Distinguishes true repeating motion from slow ambient lighting drift.',
          },
        ],
        canConclude: [
          `At ${videoBundle.condA.fps} FPS over ${videoBundle.condA.numFrames} frames, Cond A detected repeating motion every ${videoBundle.condA.detectedPeriodFrames ?? '—'} frames.`,
          'Cyclic ROI luminance and frame motion produce multi-cycle ACF rebounds above the ±1.96/√T confidence band, whereas AR(1) drift decays monotonically.',
        ],
        cannotConclude: [
          'Cannot resolve motion repeating faster than the camera Nyquist limit (fps / 2 Hz).',
          'Cannot locate moving objects outside the chosen ROI brightness region unless frame-motion mode is selected.',
        ],
      };
    }

    return {
      items: [
        {
          metric: 'Detected Pitch Frequency & Lag k_p',
          measuredValue: `Cond A: ${audioBundle.acfA.pitch.reliable ? `${audioBundle.acfA.pitch.estimatedFreqHz!.toFixed(1)} Hz (k=${audioBundle.acfA.pitch.fundamentalLag})` : 'Unreliable'} · Cond B: ${audioBundle.acfB.pitch.reliable ? `${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz (k=${audioBundle.acfB.pitch.fundamentalLag})` : 'Unreliable'}`,
          whatItMeasures:
            'Fundamental pitch calculated from repeating waveform lag via [[math:f_0 = f_s / k_p]].',
          whatChangedAndWhy:
            audioBundle.acfB.pitch.reliable
              ? `Clean/moderate SNR allowed repeating waveform crests to stand above noise at lag k_p = ${audioBundle.acfB.pitch.fundamentalLag}.`
              : 'Heavy noise, broadband burst, or a fast frequency chirp pushed normalized peaks below the reliable pitch threshold.',
          engineeringMeaning:
            'Lag correlation finds pitch accurately on steady voiced speech or musical tones without needing complex phase unwrapping.',
        },
        {
          metric: 'Lag-1 Similarity ρ[1] (White vs AR(1))',
          measuredValue: `Cond A: ${audioBundle.acfA.acf.lag1Correlation.toFixed(4)} · Cond B: ${audioBundle.acfB.acf.lag1Correlation.toFixed(4)}`,
          whatItMeasures:
            'Adjacent-sample similarity distinguishing white hiss ([[math:\\rho_{\\text{white}}[1] = ${audioBundle.whiteNoiseAcf.lag1Correlation.toFixed(3)}]]) from AR(1) noise ([[math:\\rho_{\\text{AR(1)}}[1] = ${audioBundle.ar1NoiseAcf.lag1Correlation.toFixed(3)}]]).',
          whatChangedAndWhy:
            'White noise adds power only at zero lag R[0] and fades immediately at k ≥ 1, while positive AR(1) correlation sustains a decaying hump near small lags.',
          engineeringMeaning:
            'Checking early lags tells engineers whether low-frequency rumble or broadband hiss dominates background interference.',
        },
        {
          metric: 'Zero-Lag Power R[0] & Audio SNR',
          measuredValue: `Cond A R[0]: ${audioBundle.acfA.acf.r0.toFixed(4)} (${formatSnrDb(audioBundle.condA.snrDb)} dB) · Cond B R[0]: ${audioBundle.acfB.acf.r0.toFixed(4)} (${formatSnrDb(audioBundle.condB.snrDb)} dB)`,
          whatItMeasures:
            'Total AC signal+noise variance [[math:R[0] = \\sigma_x^2 + \\sigma_n^2]] and overall signal-to-noise ratio.',
          whatChangedAndWhy:
            'Adding stronger noise raises zero-lag R[0] while leaving later repeating signal lags unchanged—diluting normalized peaks [[math:\\rho[k] = R[k]/R[0]]].',
          engineeringMeaning:
            'Even when normalized ACF peaks shrink under noise, raw autocovariance R[k] preserves the periodic amplitude scale.',
        },
      ],
      canConclude: [
        `For "${audioBundle.sourceLabel}" (${audioBundle.acfA.analyzedLength.toLocaleString()} samples), [[math:f_0 = f_s/k_p]] accurately extracts steady fundamental pitch when periodicity clears the noise floor.`,
        `Isolated noise checks show clear separation: white noise [[math:\\rho[1] = ${audioBundle.whiteNoiseAcf.lag1Correlation.toFixed(3)}]] vs AR(1) [[math:\\rho[1] = ${audioBundle.ar1NoiseAcf.lag1Correlation.toFixed(3)}]].`,
        'Raw autocovariance R[k] measures true signal+noise power at lag 0, while normalized ρ[k] stays safely bounded in [−1, +1].',
      ],
      cannotConclude: [
        'Cannot track sliding pitches (like chirps) with one clip-wide ACF—a single lag vector smears changing frequencies together.',
        'Cannot report a trusted musical pitch when the signal is broadband nonperiodic noise or buried under very low SNR.',
        'Cannot isolate individual upper harmonics as cleanly as Welch PSD / FFT (use Investigation 04 when separate overtones matter).',
      ],
    };
  }, [appMode, vibExec, vibData, audioBundle, videoBundle, vidExec]);

  const finalAnswer: FinalInvestigationAnswerData = useMemo(() => {
    if (appMode === 'vibration') {
      const fRot = vibExec.rpm / 60;
      return {
        question:
          'How can random signal analysis distinguish repeating machine vibration faults from harmless random background noise?',
        whatWeDid: `We simulated ${vibExec.vibModeA} vibration (Scenario A) vs ${vibExec.vibModeB} vibration (Scenario B) at ${vibExec.rpm} RPM (${fRot.toFixed(1)} Hz, periodic amp ${vibExec.periodicAmp.toFixed(2)} mm/s, noise σ = ${vibExec.bgNoiseStd.toFixed(2)} mm/s) and computed biased/unbiased ACF.`,
        whatWeObserved: `Scenario A measured RMS = ${vibData.condA.rmsVibration.toFixed(3)} mm/s (ρ[1] = ${vibData.condA.acf.lag1Correlation.toFixed(3)}), while Scenario B measured RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s (ρ[1] = ${vibData.condB.acf.lag1Correlation.toFixed(3)}) with repeating lag peaks spaced every ~${vibData.condB.expectedPeriodSamples.toFixed(1)} samples beyond the ±${vibData.condB.acf.confidenceBound95.toFixed(3)} white-noise band.`,
        whyItHappened:
          'Pure random and AR(1) background vibrations forget their history over lag ([[math:\\rho[k] = a^{|k|} \\to 0]]), whereas periodic machine motion aligns with itself every full rotation [[math:T = f_s / f_0]] infinitely across lag.',
        whatResultsMean:
          'Autocorrelation mathematically amplifies hidden rhythmic faults buried inside noisy time waveforms and reveals the exact rotation period.',
        recommendation:
          'Keep biased (1/N) normalization as your primary detector, confirm repeating lag spacing matches shaft speed (f_s / k_p ≈ RPM / 60), and cross-check with Welch PSD (Investigation 04) before scheduling parts replacement.',
        limitations:
          'Models constant-speed 600 Hz velocity waveforms; variable-RPM ramps or multi-fault gearboxes need short-window or frequency-domain diagnosis.',
        finalConclusion: `Time-lag autocorrelation cleanly separates decaying random noise ([[math:\\rho[k] \\to 0]]) from persistent periodic vibration at ${fRot.toFixed(1)} Hz (expected period ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples, RMS ${vibData.condB.rmsVibration.toFixed(3)} mm/s).`,
        supportingFormulaLatex: String.raw`\rho[k] = \frac{R[k]}{R[0]}, \qquad k_p \approx \frac{f_s}{f_{\text{rot}}}`,
        supportingFormulaCaption: 'Normalized autocorrelation isolates repeating shaft periods from decaying AR(1) noise.',
      };
    }

    if (appMode === 'video') {
      return {
        question:
          'How does temporal autocorrelation reveal repeating patterns across video frames despite pixel noise and lighting drift?',
        whatWeDid: `We extracted 1D frame-by-frame ROI luminance and inter-frame motion signals from "${videoBundle.sourceLabel}" (${videoBundle.condA.numFrames} frames @ ${videoBundle.condA.fps} FPS) and compared ${videoBundle.labelA} vs ${videoBundle.labelB}.`,
        whatWeObserved: `${videoBundle.labelA} found cycle period ${videoBundle.condA.detectedPeriodFrames ?? '—'} frames (${videoBundle.condA.detectedFreqHz ? `${videoBundle.condA.detectedFreqHz.toFixed(2)} Hz` : '—'}), while ${videoBundle.labelB} measured ρ[1] = ${videoBundle.condB.acf.lag1Correlation.toFixed(3)} (${videoBundle.condB.periodicReliable ? `cycle ${videoBundle.condB.detectedPeriodFrames} frames` : 'no periodic cycle'}).`,
        whyItHappened:
          'Repeating visual motion lines up every k_p frames, generating multi-cycle peaks above ±1.96/√T, while camera noise drops immediately and AR(1) flicker decays monotonically.',
        whatResultsMean:
          'Standard autocorrelation applies seamlessly across time-series features from video sequences to detect visual frequencies below fps/2.',
        recommendation:
          'Center an ROI on the cyclic target, use biased normalization with max lag spanning ≥2 cycles, and verify frequencies stay under Nyquist (fps/2).',
        limitations:
          'Subsampled frames up to 72 frames cannot resolve fast cyclic motion above fps/2 Hz without aliasing.',
        finalConclusion: `Temporal video autocorrelation isolates repeating motion at ${videoBundle.condA.detectedFreqHz ? `${videoBundle.condA.detectedFreqHz.toFixed(2)} Hz` : 'scene cadence'} and distinguishes true visual cycles from random or AR(1) illumination drift.`,
        supportingFormulaLatex: String.raw`T_{\text{cycle}} = \frac{k_p}{\text{fps}}, \qquad f_{\text{video}} = \frac{\text{fps}}{k_p}`,
        supportingFormulaCaption: 'Frame cycle lag maps directly to real physical frequency via camera frame rate.',
      };
    }

    return {
      question:
        'How does time-lag autocorrelation detect steady audio/speech pitch and tell white hiss apart from correlated rumble?',
      whatWeDid: `We analyzed "${audioBundle.sourceLabel}" (${audioBundle.acfA.analyzedLength.toLocaleString()} samples @ ${audioBundle.acfA.sampleRate} Hz) under ${audioBundle.labelA} vs ${audioBundle.labelB}, alongside isolated white vs AR(1) noise benchmarks.`,
      whatWeObserved: `${audioBundle.labelA} measured ρ[1] = ${audioBundle.acfA.acf.lag1Correlation.toFixed(3)} (${audioBundle.acfA.pitch.reliable ? `pitch ${audioBundle.acfA.pitch.estimatedFreqHz!.toFixed(1)} Hz` : 'no clear pitch'}) vs ${audioBundle.labelB} ρ[1] = ${audioBundle.acfB.acf.lag1Correlation.toFixed(3)} (${audioBundle.acfB.pitch.reliable ? `pitch ${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz` : 'masked/non-stationary'}).`,
      whyItHappened:
        'Periodic tones line up every pitch period [[math:k_p = f_s / f_0]] across lag, whereas white noise adds power only at lag 0 (diluting peak height) and AR(1) noise builds short-lag memory [[math:a^{|k|}]].',
      whatResultsMean:
        'Autocorrelation recovers pitch directly in time without FFT bin interpolation and gives a direct lag-1 diagnostic for noise color.',
      recommendation:
        'Use biased normalization (1/N) with max lag ≤ 25% of signal length for pitch detection, and switch to spectrogram/STFT analysis when analyzing non-stationary chirps or speech transitions.',
      limitations:
        'A single clip-wide autocorrelation assumes constant pitch over the analyzed window and suppresses pitch reporting under excessive noise.',
      finalConclusion: `Audio autocorrelation reliably maps lag peaks [[math:k_p]] to fundamental frequency [[math:f_0 = f_s/k_p]] on steady tones and distinguishes white hiss (ρ[1] = ${audioBundle.whiteNoiseAcf.lag1Correlation.toFixed(3)}) from correlated AR(1) rumble (ρ[1] = ${audioBundle.ar1NoiseAcf.lag1Correlation.toFixed(3)}).`,
      supportingFormulaLatex: String.raw`f_0 = \frac{f_s}{k_p}, \qquad \rho_{\text{AR(1)}}[k] = a^{|k|}`,
      supportingFormulaCaption: 'Lag peak k_p converts directly to pitch frequency; early lag decay measures noise memory.',
    };
  }, [appMode, vibExec, vibData, audioBundle, videoBundle]);

  const vidFeatureLabel =
    vidExec.featureModeB === 'roi_luma'
      ? 'ROI Brightness'
      : vidExec.featureModeB === 'frame_motion'
        ? 'Frame Motion'
        : 'AR(1) Drift';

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
      applicationTitleOverride={
        appMode === 'audio'
          ? 'Detect Musical Pitch Using Autocorrelation'
          : appMode === 'vibration'
            ? spec.applicationTitle
            : 'Temporal Patterns in Video Sequences Laboratory'
      }
      applicationHeaderSlot={switcherHeader}
      disclaimer={
        appMode === 'vibration'
          ? 'Autocorrelation reveals repeating motion and lag memory, but cannot identify an exact broken bearing or part on its own without frequency plots and physical inspection.'
          : appMode === 'audio'
            ? 'Autocorrelation compares a clip against delayed copies of itself. Pitch numbers are hidden if the sound is too noisy or changes pitch rapidly (like a chirp).'
            : 'Temporal video autocorrelation resolves cyclic brightness or motion slower than half the frame rate (fps / 2 Hz).'
      }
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
        appMode === 'vibration'
          ? vibApplicationControls
          : appMode === 'audio'
            ? audioApplicationControls
            : videoApplicationControls
      }
      applicationBanner={activeApplicationBanner || undefined}
      executedSettingsSummary={
        appMode === 'vibration'
          ? `Scenarios: ${vibExec.vibModeA} vs ${vibExec.vibModeB} · ${vibExec.rpm} RPM (${(vibExec.rpm / 60).toFixed(1)} Hz @ fs=600 Hz) · Periodic Amp = ${vibExec.periodicAmp.toFixed(2)} mm/s · Noise σ = ${vibExec.bgNoiseStd.toFixed(2)} mm/s · AR(1) a = ${vibExec.vibCorrA.toFixed(2)} · ACF: ${vibExec.normMode}`
          : appMode === 'audio'
            ? `Source: ${audioBundle.sourceLabel} · Compare: ${audioExec.compareMode} · Noise: ${audioExec.noiseChoice} (σ = ${audioExec.noiseStd.toFixed(2)} FS, a = ${audioExec.arCoef.toFixed(2)}) · Max Lag K = ${audioExec.maxLag} · Norm: ${audioExec.normMode} · N = ${audioBundle.acfA.analyzedLength.toLocaleString()}`
            : `Source: ${videoBundle.sourceLabel} · Feature B: ${vidFeatureLabel} · Video Noise: ${vidExec.temporalNoiseModel} (σ=${vidExec.frameNoiseStd} lv) · FPS = ${videoBundle.condA.fps} · Frames = ${videoBundle.condA.numFrames} · Max Lag K = ${vidExec.maxLag} · Norm: ${vidExec.normMode}`
      }
      limitationsExtra={[
        'Unreliable pitch or cycle estimates (under low SNR, broadband nonperiodic noise, non-stationary chirps, or sub-threshold lag peaks) are explicitly marked Unreliable / Withheld rather than reported as guaranteed frequency estimates.',
        'Non-stationary frequency sweeps (chirps or ramping machine RPM) smear global autocorrelation peaks; use short-time STFT or spectrogram inspection for time-varying signals.',
        'Unbiased 1/(N−k) ACF normalization amplifies edge variance at large lags; prefer biased 1/N normalization when locating weak periodic peaks.',
      ]}
      applicationWorkbench={
        <MachineVibrationRig
          mode={appMode}
          rpm={vibExec.rpm}
          vibModeA={vibExec.vibModeA}
          vibModeB={vibExec.vibModeB}
          rmsA={vibData.condA.rmsVibration}
          rmsB={vibData.condB.rmsVibration}
          periodicAmp={vibExec.periodicAmp}
          bgNoiseStd={vibExec.bgNoiseStd}
          vibCorrA={vibExec.vibCorrA}
          expectedPeriodSamples={vibData.condB.expectedPeriodSamples}
          fs={
            appMode === 'vibration'
              ? 600
              : appMode === 'audio'
                ? audioBundle.acfA.sampleRate
                : videoBundle.condA.fps
          }
          acfComparison={
            appMode === 'vibration'
              ? vibData.acfComparison
              : appMode === 'audio'
                ? audioAcfComparison
                : videoBundle.acfComparison
          }
          audioSourceLabel={audioBundle.sourceLabel}
          audioReliableA={audioBundle.acfA.pitch.reliable}
          audioFreqA={audioBundle.acfA.pitch.estimatedFreqHz}
          audioLagA={audioBundle.acfA.pitch.fundamentalLag}
          audioReliableB={audioBundle.acfB.pitch.reliable}
          audioFreqB={audioBundle.acfB.pitch.estimatedFreqHz}
          audioLagB={audioBundle.acfB.pitch.fundamentalLag}
          videoSourceLabel={videoBundle.sourceLabel}
          videoFps={videoBundle.condA.fps}
          videoFeatureBLabel={vidFeatureLabel}
          videoReliableA={videoBundle.condA.periodicReliable}
          videoPeriodFramesA={videoBundle.condA.detectedPeriodFrames}
          videoFreqA={videoBundle.condA.detectedFreqHz}
          videoReliableB={videoBundle.condB.periodicReliable}
          videoPeriodFramesB={videoBundle.condB.detectedPeriodFrames}
          videoFreqB={videoBundle.condB.detectedFreqHz}
          onApplyChallengePatch={handleApplyChallengePatch}
        />
      }
      applicationPlots={
        appMode === 'vibration'
          ? vibApplicationPlots
          : appMode === 'audio'
            ? audioApplicationPlots
            : videoApplicationPlots
      }
      numericalRows={
        appMode === 'vibration'
          ? vibNumericalRows
          : appMode === 'audio'
            ? audioNumericalRows
            : videoNumericalRows
      }
      conditionALabel={
        appMode === 'vibration'
          ? `Scenario A (${vibExec.vibModeA})`
          : appMode === 'audio'
            ? audioBundle.labelA
            : videoBundle.labelA
      }
      conditionBLabel={
        appMode === 'vibration'
          ? `Scenario B (${vibExec.vibModeB})`
          : appMode === 'audio'
            ? audioBundle.labelB
            : videoBundle.labelB
      }
      comparisonAnalysis={
        appMode === 'vibration'
          ? {
              whatChanged: `Scenario A tests ${vibExec.vibModeA} vibration (RMS = ${vibData.condA.rmsVibration.toFixed(3)} mm/s), while Scenario B tests ${vibExec.vibModeB} vibration at ${vibExec.rpm} RPM (${(vibExec.rpm / 60).toFixed(1)} Hz, RMS = ${vibData.condB.rmsVibration.toFixed(3)} mm/s).`,
              whyItChanged:
                'Random shaking forgets its past quickly, so its correlation drops toward zero. A repeating bump lines up with itself every full turn (every [[math:T = f_s / f_0]] samples), creating repeating spikes in the correlation plot.',
              mathProperty:
                'Pure AR(1) memory dies out smoothly as [[math:\\rho[k] = a^{|k|}]], while a repeating sine wave stays oscillating forever at multiples of its period.',
              engineeringConclusion:
                'Autocorrelation lets engineers spot a steady, repeating mechanical beat even when random floor vibration hides it in the raw waveform.',
              whatToInvestigateNext:
                'Try raising Shaft Speed (RPM) or drag the Lag-to-Frequency slider above to confirm that the first big repeat peak lands right at 600 / (RPM/60) samples.',
              whatEngineerShouldDo:
                vibExec.vibModeB === 'periodic'
                  ? 'Check the repeat frequency against shaft speed in a spectrum (Investigator 04) and inspect rotor balance physically before replacing parts.'
                  : 'Keep using biased (1/N) ACF when checking long lag tails so random edge ripples do not look like false repeats.',
            }
          : appMode === 'audio'
            ? {
                whatChanged: `${audioBundle.labelA} (lag-1 similarity = ${audioBundle.acfA.acf.lag1Correlation.toFixed(3)}) vs ${audioBundle.labelB} (lag-1 similarity = ${audioBundle.acfB.acf.lag1Correlation.toFixed(3)}) on "${audioBundle.sourceLabel}".`,
                whyItChanged:
                  'White noise boosts zero-lag power without repeating at later lags, shrinking normalized peaks. Smooth AR(1) noise adds short-lag correlation ([[math:a^{|k|}]]) near lag 0.',
                mathProperty:
                  'Normalized autocorrelation [[math:\\rho[k] = R[k] / R[0]]] stays between −1 and +1, and peak lag [[math:k_p]] converts straight to pitch using [[math:f_0 = f_s / k_p]].',
                engineeringConclusion:
                  'Time-lag autocorrelation reveals musical and speech pitch in noisy audio and immediately tells smooth colored noise apart from flat white hiss.',
                whatToInvestigateNext:
                  'Switch the Audio Source to "Speech-like Formant" vs "Chirp" to see steady voiced pitch vs sweeping frequency blur.',
                whatEngineerShouldDo:
                  'Use Biased (1/N) normalization for reliable pitch detection and keep max lag under roughly 25% of your clip length.',
              }
            : {
                whatChanged: `${videoBundle.labelA} vs ${videoBundle.labelB} across ${videoBundle.condA.numFrames} frames of "${videoBundle.sourceLabel}", plus synchronized Original | Gaussian | Uniform 2D+time noise frames (model: ${vidNoise.temporalModel}, σ = ${vidNoise.targetNoiseStd} lv).`,
                whyItChanged:
                  `Equal-variance Gaussian and Uniform video noise share matching PSNR (${formatPsnrDb(vidNoise.gaussian.aggregatePsnrDb)} vs ${formatPsnrDb(vidNoise.uniform.aggregatePsnrDb)} dB) and look nearly identical under eye spatiotemporal pooling, while kurtosis (ex ${vidNoise.gaussian.intendedNoiseStats.excessKurtosis.toFixed(2)} vs ${vidNoise.uniform.intendedNoiseStats.excessKurtosis.toFixed(2)}) separates marginal shape and temporal correlation (ρ_time[1] = ${vidNoise.gaussian.realizedTemporalLag1Corr.toFixed(2)}) controls flicker vs. fixed patterns.`,
                mathProperty:
                  'Frame-rate conversion maps lag k_p to temporal frequency via [[math:f_{\\text{video}} = \\text{fps} / k_p]], while AR(1) temporal filtering preserves variance [[math:\\sigma^2]] and pushes Uniform kurtosis toward 0 via the Central Limit Theorem.',
                engineeringConclusion:
                  'Temporal autocorrelation tracks periodic visual behavior in video clips while side-by-side frame noise inspection proves that temporal correlation alters visual annoyance far more than Gaussian vs. Uniform amplitude shape.',
                whatToInvestigateNext:
                  'Switch "2D+Time Video Noise Temporal Model" between Independent Per-Frame, AR(1) Temporally Correlated, and Static Fixed-Pattern while watching Play All 3.',
                whatEngineerShouldDo:
                  'Distinguish spatial distribution shape (histograms/kurtosis) from temporal frame persistence (lag-1 ρ_time[1]) before choosing spatial vs. temporal video denoising.',
              }
      }
      interpretationText={
        appMode === 'vibration'
          ? `In the Theory test (a = ${thExec.corrA.toFixed(2)}), lag-1 similarity measured ${theoretical.corrAcf.lag1Correlation.toFixed(4)} vs white noise ${theoretical.whiteAcf.lag1Correlation.toFixed(4)}. In the Machine rig at ${vibExec.rpm} RPM, repeating peaks align near every ${vibData.condB.expectedPeriodSamples.toFixed(1)} samples.`
          : appMode === 'audio'
            ? `${sourcePeriodInfo.summary} Cond A: ${audioBundle.acfA.pitch.reliable ? `pitch = ${audioBundle.acfA.pitch.estimatedFreqHz!.toFixed(1)} Hz (lag ${audioBundle.acfA.pitch.fundamentalLag})` : 'no clear pitch'}. Cond B (SNR ${formatSnrDb(audioBundle.condB.snrDb)} dB): ${audioBundle.acfB.pitch.reliable ? `pitch = ${audioBundle.acfB.pitch.estimatedFreqHz!.toFixed(1)} Hz` : 'masked by noise or sweep'}.`
            : `Across ${videoBundle.condA.numFrames} frames @ ${videoBundle.condA.fps} FPS: ${videoBundle.condA.reason} Condition B: ${videoBundle.condB.reason}`
      }
      directAnswerText={`The memory number "a" controls how long a random signal remembers its past: [[math:\\rho[k] = a^{|k|}]]. At a = ${thExec.corrA.toFixed(2)}, neighboring samples stay strongly linked (lag-1 = ${theoretical.corrAcf.lag1Correlation.toFixed(3)}), positive "a" makes slow smooth waves, negative "a" flips up and down rapidly, and a = 0 makes memoryless white noise that stays inside [[math:\\pm 1.96/\\sqrt{N}]].`}
    />
  );
};
