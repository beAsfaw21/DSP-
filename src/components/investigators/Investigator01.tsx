import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  simulateMedicalSensor,
} from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeNormalizedHistogram,
  computeStatistics,
  generateRandomSignal,
  NoiseDistribution,
} from '../../dsp';
import {
  applyAudioNoise,
  AudioBufferData,
  AudioNoiseResult,
  computeSpectrogram,
  decimateWaveformPoints,
  formatSnrDb,
  generateSyntheticAudio,
  MEDIA_LIMITS,
  SpectrogramResult,
  SyntheticAudioPreset,
} from '../../dsp/multimedia';
import { runAudioNoiseAsync, runSpectrogramAsync } from '../../dsp/multimediaClient';
import { useExperimentState } from '../../hooks/useExperimentState';
import { decodeUploadedAudioFile, downloadBlob, formatBytes } from '../../utils/mediaBrowser';
import {
  ComparativeDecision,
  evaluateInv1Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner } from '../ExperimentControlBar';
import { LiveEquationBinding } from '../engineering/EquationsGuideGrid';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AudioPlayerBar, AudioTrackInput } from '../multimedia/AudioPlayerBar';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { SpectrogramCanvas } from '../multimedia/SpectrogramCanvas';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';
import { SensorMeasurementBench } from '../workbenches/SensorMeasurementBench';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

type ApplicationMode = 'medical' | 'audio';
type AudioSourceMode = SyntheticAudioPreset | 'uploaded';
type AudioNoiseChoice = 'gaussian' | 'uniform' | 'correlated';
type AudioComparisonMode = 'dist' | 'realization' | 'correlation';

interface Inv1TheoryParams {
  thMean: number;
  thVariance: number;
  thLength: number;
  seedA: number;
  seedB: number;
  thDist: NoiseDistribution;
}

interface Inv1MedParams {
  medSamples: number;
  medNoiseStd: number;
  medOffset: number;
  medCorrelated: boolean;
  medComparisonMode: 'dist' | 'realization';
  medDistA: NoiseDistribution;
  seedA: number;
  seedB: number;
}

interface Inv1AudioParams {
  audioSourceMode: AudioSourceMode;
  audioDurationSec: number;
  audioComparisonMode: AudioComparisonMode;
  audioNoiseChoice: AudioNoiseChoice;
  audioArCoef: number;
  audioNoiseStd: number;
  audioNoiseMean: number;
  audioSampleCount: number;
  seedA: number;
  seedB: number;
  uploadVersion: number;
}

interface AudioSimulationBundle {
  params: Inv1AudioParams;
  sourceLabel: string;
  condA: AudioNoiseResult;
  condB: AudioNoiseResult;
  labelA: string;
  labelB: string;
  distA: NoiseDistribution;
  distB: NoiseDistribution;
  corrA: boolean;
  corrB: boolean;
  cleanSpectrogram: SpectrogramResult;
  condASpectrogram: SpectrogramResult;
  condBSpectrogram: SpectrogramResult;
}

const DEFAULT_AUDIO_DURATION_SEC = 1.5;
const DEFAULT_AUDIO_SAMPLE_RATE = 16000;

const DEFAULT_INV1_THEORY: Inv1TheoryParams = {
  thMean: 0,
  thVariance: 1.0,
  thLength: 400,
  seedA: 101,
  seedB: 202,
  thDist: 'gaussian',
};

const DEFAULT_INV1_MED: Inv1MedParams = {
  medSamples: 300,
  medNoiseStd: 0.18,
  medOffset: 0.0,
  medCorrelated: false,
  medComparisonMode: 'dist',
  medDistA: 'gaussian',
  seedA: 101,
  seedB: 202,
};

const DEFAULT_INV1_AUDIO: Inv1AudioParams = {
  audioSourceMode: 'harmonic',
  audioDurationSec: DEFAULT_AUDIO_DURATION_SEC,
  audioComparisonMode: 'dist',
  audioNoiseChoice: 'gaussian',
  audioArCoef: 0.78,
  audioNoiseStd: 0.12,
  audioNoiseMean: 0.0,
  audioSampleCount: Math.round(DEFAULT_AUDIO_SAMPLE_RATE * DEFAULT_AUDIO_DURATION_SEC),
  seedA: 101,
  seedB: 202,
  uploadVersion: 0,
};

export const Investigator01: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const [appMode, setAppMode] = useState<ApplicationMode>('medical');

  // Explicit experiment lifecycle controllers
  const thCtrl = useExperimentState<Inv1TheoryParams>(DEFAULT_INV1_THEORY, false);
  const medCtrl = useExperimentState<Inv1MedParams>(DEFAULT_INV1_MED, false);
  const audioCtrl = useExperimentState<Inv1AudioParams>(DEFAULT_INV1_AUDIO, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const medDraft = medCtrl.draft;
  const medExec = medCtrl.executed;
  const audioDraft = audioCtrl.draft;

  const pendingThRunRef = useRef(false);
  const pendingMedRunRef = useRef(false);
  useEffect(() => {
    if (pendingThRunRef.current) {
      pendingThRunRef.current = false;
      thCtrl.runExperiment();
    }
  }, [thCtrl, thDraft]);
  useEffect(() => {
    if (pendingMedRunRef.current) {
      pendingMedRunRef.current = false;
      medCtrl.runExperiment();
    }
  }, [medCtrl, medDraft]);

  // Audio uploads & presentation view preferences
  const [uploadedAudio, setUploadedAudio] = useState<AudioBufferData | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [waveformView, setWaveformView] = useState<'full' | 'zoom'>('full');
  const [specCompareTarget, setSpecCompareTarget] = useState<'condA' | 'condB'>('condA');
  const [audioWorkerError, setAudioWorkerError] = useState<string | null>(null);

  const resolveAudioSource = useCallback(
    (params: Inv1AudioParams, uploadOverride?: AudioBufferData | null): AudioBufferData => {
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

  // Active draft audio source (for control slider max bounds only)
  const draftAudioSource = useMemo(
    () => resolveAudioSource(audioDraft),
    [audioDraft, resolveAudioSource],
  );

  const clampSampleCount = (requested: number, sourceLen: number) =>
    Math.max(
      Math.min(1000, sourceLen),
      Math.min(requested, sourceLen, MEDIA_LIMITS.audio.maxSamples),
    );

  const draftEffectiveSampleCount = clampSampleCount(
    audioDraft.audioSampleCount,
    draftAudioSource.samples.length,
  );

  // Initial synchronous audio bundle for instantaneous first render
  const [audioBundle, setAudioBundle] = useState<AudioSimulationBundle>(() => {
    const initialSource = generateSyntheticAudio(
      'harmonic',
      DEFAULT_AUDIO_SAMPLE_RATE,
      DEFAULT_AUDIO_DURATION_SEC,
      DEFAULT_INV1_AUDIO.seedA,
    );
    const condA = applyAudioNoise(initialSource, {
      distribution: 'gaussian',
      mean: DEFAULT_INV1_AUDIO.audioNoiseMean,
      noiseStd: DEFAULT_INV1_AUDIO.audioNoiseStd,
      correlated: false,
      correlationA: DEFAULT_INV1_AUDIO.audioArCoef,
      seed: DEFAULT_INV1_AUDIO.seedA,
      maxSamples: initialSource.samples.length,
    });
    const condB = applyAudioNoise(initialSource, {
      distribution: 'uniform',
      mean: DEFAULT_INV1_AUDIO.audioNoiseMean,
      noiseStd: DEFAULT_INV1_AUDIO.audioNoiseStd,
      correlated: false,
      correlationA: DEFAULT_INV1_AUDIO.audioArCoef,
      seed: DEFAULT_INV1_AUDIO.seedA,
      maxSamples: initialSource.samples.length,
    });
    return {
      params: DEFAULT_INV1_AUDIO,
      sourceLabel: initialSource.label,
      condA,
      condB,
      labelA: 'Cond A (Gaussian)',
      labelB: 'Cond B (Uniform)',
      distA: 'gaussian',
      distB: 'uniform',
      corrA: false,
      corrB: false,
      cleanSpectrogram: computeSpectrogram(condA.cleanSamples, condA.sampleRate, 256, 128),
      condASpectrogram: computeSpectrogram(condA.noisySamples, condA.sampleRate, 256, 128),
      condBSpectrogram: computeSpectrogram(condB.noisySamples, condB.sampleRate, 256, 128),
    };
  });

  const runSeqRef = useRef(0);

  const executeAudioSimulation = useCallback(
    async (targetParams: Inv1AudioParams, uploadOverride?: AudioBufferData | null) => {
      const reqId = ++runSeqRef.current;
      const asyncToken = audioCtrl.beginAsyncRun();
      setAudioWorkerError(null);

      const source = resolveAudioSource(targetParams, uploadOverride);
      const maxSamples = clampSampleCount(targetParams.audioSampleCount, source.samples.length);

      let distA: NoiseDistribution =
        targetParams.audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
      let distB: NoiseDistribution = distA;
      let corrA = targetParams.audioNoiseChoice === 'correlated';
      let corrB = corrA;
      let seedForB = targetParams.seedA;
      let labelA = '';
      let labelB = '';

      if (targetParams.audioComparisonMode === 'dist') {
        distA = targetParams.audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
        distB = distA === 'gaussian' ? 'uniform' : 'gaussian';
        corrA = false;
        corrB = false;
        seedForB = targetParams.seedA;
        labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      } else if (targetParams.audioComparisonMode === 'realization') {
        distA = targetParams.audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
        distB = distA;
        corrA = targetParams.audioNoiseChoice === 'correlated';
        corrB = corrA;
        seedForB = targetParams.seedB;
        labelA = `Cond A (Seed ${targetParams.seedA})`;
        labelB = `Cond B (Seed ${targetParams.seedB})`;
      } else {
        distA = targetParams.audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
        distB = distA;
        corrA = false;
        corrB = true;
        seedForB = targetParams.seedA;
        labelA = `Cond A (White ${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
        labelB = `Cond B (AR(1) a=${targetParams.audioArCoef.toFixed(2)})`;
      }

      try {
        const [condA, condB] = await Promise.all([
          runAudioNoiseAsync(source, {
            distribution: distA,
            mean: targetParams.audioNoiseMean,
            noiseStd: targetParams.audioNoiseStd,
            correlated: corrA,
            correlationA: targetParams.audioArCoef,
            seed: targetParams.seedA,
            maxSamples,
          }),
          runAudioNoiseAsync(source, {
            distribution: distB,
            mean: targetParams.audioNoiseMean,
            noiseStd: targetParams.audioNoiseStd,
            correlated: corrB,
            correlationA: targetParams.audioArCoef,
            seed: seedForB,
            maxSamples,
          }),
        ]);

        const [cleanSpectrogram, condASpectrogram, condBSpectrogram] = await Promise.all([
          runSpectrogramAsync(condA.cleanSamples, condA.sampleRate, 256, 128),
          runSpectrogramAsync(condA.noisySamples, condA.sampleRate, 256, 128),
          runSpectrogramAsync(condB.noisySamples, condB.sampleRate, 256, 128),
        ]);

        if (runSeqRef.current !== reqId) return;

        setAudioBundle({
          params: targetParams,
          sourceLabel: source.label,
          condA,
          condB,
          labelA,
          labelB,
          distA,
          distB,
          corrA,
          corrB,
          cleanSpectrogram,
          condASpectrogram,
          condBSpectrogram,
        });
        audioCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (runSeqRef.current !== reqId) return;
        audioCtrl.cancelAsyncRun();
        setAudioWorkerError(
          err instanceof Error ? err.message : 'Audio signal simulation failed.',
        );
      }
    },
    [audioCtrl, resolveAudioSource],
  );

  // When Auto-run is enabled and draft changes in Audio tab, execute automatically
  useEffect(() => {
    if (appMode !== 'audio' || !audioCtrl.autoRun) return;
    if (audioCtrl.executed === audioCtrl.draft) return;
    void executeAudioSimulation(audioCtrl.draft);
  }, [appMode, audioCtrl.autoRun, audioCtrl.draft, audioCtrl.executed, executeAudioSimulation]);

  const handleAudioFileSelected = async (file: File) => {
    setUploadLoading(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const { audio, notice } = await decodeUploadedAudioFile(file);
      setUploadedAudio(audio);
      const nextParams: Inv1AudioParams = {
        ...audioDraft,
        audioSourceMode: 'uploaded',
        audioSampleCount: audio.samples.length,
        uploadVersion: audioDraft.uploadVersion + 1,
      };
      audioCtrl.updateDraft(nextParams);
      const baseSummary = `Loaded "${file.name}" (${audio.durationSec.toFixed(2)}s · ${audio.sampleRate} Hz mono · ${formatBytes(file.size)}).`;
      setUploadNotice(notice ? `${baseSummary} ${notice}` : baseSummary);
      await executeAudioSimulation(nextParams, audio);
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
    setWaveformView('full');
    setSpecCompareTarget('condA');
    setAudioWorkerError(null);
    audioCtrl.restoreDefaults();
    void executeAudioSimulation(DEFAULT_INV1_AUDIO, null);
  };

  const handleReset = () => {
    thCtrl.restoreDefaults();
    medCtrl.restoreDefaults();
    handleRestoreAudioDefaults();
  };

  // Theoretical computations (strictly from thExec)
  const theoreticalData = useMemo(() => {
    const gSig = generateRandomSignal({
      distribution: 'gaussian',
      length: thExec.thLength,
      mean: thExec.thMean,
      variance: thExec.thVariance,
      seed: thExec.seedA,
    });
    const uSig = generateRandomSignal({
      distribution: 'uniform',
      length: thExec.thLength,
      mean: thExec.thMean,
      variance: thExec.thVariance,
      seed: thExec.seedA,
    });
    const r2Sig = generateRandomSignal({
      distribution: thExec.thDist,
      length: thExec.thLength,
      mean: thExec.thMean,
      variance: thExec.thVariance,
      seed: thExec.seedB,
    });
    const primarySig = thExec.thDist === 'gaussian' ? gSig : uSig;
    const primaryStats = computeStatistics(primarySig);
    const secondStats = computeStatistics(r2Sig);
    const histPrimary = computeNormalizedHistogram(
      primarySig,
      24,
      thExec.thDist,
      thExec.thMean,
      thExec.thVariance,
    );
    const histAlt = computeNormalizedHistogram(
      thExec.thDist === 'gaussian' ? uSig : gSig,
      24,
      thExec.thDist === 'gaussian' ? 'uniform' : 'gaussian',
      thExec.thMean,
      thExec.thVariance,
    );

    let diffSq = 0;
    for (let i = 0; i < thExec.thLength; i++) {
      const d = primarySig[i] - r2Sig[i];
      diffSq += d * d;
    }
    const realizationRmsDiff = Math.sqrt(diffSq / thExec.thLength);

    return {
      gSig,
      uSig,
      primarySig,
      r2Sig,
      primaryStats,
      secondStats,
      histPrimary,
      histAlt,
      realizationRmsDiff,
    };
  }, [thExec]);

  // Real-world Medical Sensor A vs B (strictly from medExec)
  const medicalData = useMemo(() => {
    const condA = simulateMedicalSensor({
      noiseType: medExec.medDistA,
      noiseStd: medExec.medNoiseStd,
      dcOffset: medExec.medOffset,
      numSamples: medExec.medSamples,
      correlatedNoise: medExec.medCorrelated,
      correlationA: 0.78,
      seed: medExec.seedA,
    });
    const distB: NoiseDistribution =
      medExec.medComparisonMode === 'dist'
        ? medExec.medDistA === 'gaussian'
          ? 'uniform'
          : 'gaussian'
        : medExec.medDistA;
    const seedForB = medExec.medComparisonMode === 'dist' ? medExec.seedA : medExec.seedB;

    const condB = simulateMedicalSensor({
      noiseType: distB,
      noiseStd: medExec.medNoiseStd,
      dcOffset: medExec.medOffset,
      numSamples: medExec.medSamples,
      correlatedNoise: medExec.medCorrelated,
      correlationA: 0.78,
      seed: seedForB,
    });

    let diffSq = 0;
    for (let i = 0; i < medExec.medSamples; i++) {
      const d = condA.measured[i] - condB.measured[i];
      diffSq += d * d;
    }
    const interRunRms = Math.sqrt(diffSq / medExec.medSamples);

    return {
      condA,
      condB,
      labelA:
        medExec.medComparisonMode === 'dist'
          ? `Cond A (${medExec.medDistA === 'gaussian' ? 'Gaussian' : 'Uniform'})`
          : `Realization A (Seed ${medExec.seedA})`,
      labelB:
        medExec.medComparisonMode === 'dist'
          ? `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`
          : `Realization B (Seed ${medExec.seedB})`,
      interRunRms,
    };
  }, [medExec]);

  // Memoized audio tracks tied strictly to executed audioBundle
  const audioTracks = useMemo<AudioTrackInput[]>(
    () => [
      {
        id: 'orig',
        label: `Original (${audioBundle.sourceLabel})`,
        samples: audioBundle.condA.cleanSamples,
        sampleRate: audioBundle.condA.sampleRate,
        filename: 'inv01_original_audio.wav',
        accent: 'emerald',
      },
      {
        id: 'condA',
        label: audioBundle.labelA,
        samples: audioBundle.condA.noisySamples,
        sampleRate: audioBundle.condA.sampleRate,
        filename: 'inv01_condition_a_noisy.wav',
        accent: 'cyan',
      },
      {
        id: 'condB',
        label: audioBundle.labelB,
        samples: audioBundle.condB.noisySamples,
        sampleRate: audioBundle.condB.sampleRate,
        filename: 'inv01_condition_b_noisy.wav',
        accent: 'amber',
      },
    ],
    [audioBundle],
  );

  // Waveform plot series (decimated <= 2,000 points or zoomed first 30 ms)
  const audioWaveforms = useMemo(() => {
    const fs = audioBundle.condA.sampleRate;
    const zoomSamples = Math.min(audioBundle.condA.cleanSamples.length, Math.round(fs * 0.03));
    const cleanSlice =
      waveformView === 'zoom'
        ? audioBundle.condA.cleanSamples.subarray(0, zoomSamples)
        : audioBundle.condA.cleanSamples;
    const condASlice =
      waveformView === 'zoom'
        ? audioBundle.condA.noisySamples.subarray(0, zoomSamples)
        : audioBundle.condA.noisySamples;
    const condBSlice =
      waveformView === 'zoom'
        ? audioBundle.condB.noisySamples.subarray(0, zoomSamples)
        : audioBundle.condB.noisySamples;

    return {
      cleanPts: decimateWaveformPoints(cleanSlice, fs, MEDIA_LIMITS.waveformMaxPlottedPoints),
      condAPts: decimateWaveformPoints(condASlice, fs, MEDIA_LIMITS.waveformMaxPlottedPoints),
      condBPts: decimateWaveformPoints(condBSlice, fs, MEDIA_LIMITS.waveformMaxPlottedPoints),
    };
  }, [audioBundle, waveformView]);

  const handleExportTheoryJson = () => {
    downloadBlob(
      'inv01_theoretical_signal_generation.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 01 — Theoretical Signal Generation',
              runNumber: thCtrl.runNumber,
              parameters: thExec,
              results: {
                seedAStats: theoreticalData.primaryStats,
                seedBStats: theoreticalData.secondStats,
                realizationRmsDiff: theoreticalData.realizationRmsDiff,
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

  const handleExportMedicalJson = () => {
    downloadBlob(
      'inv01_medical_sensor_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 01 — Medical Sensor Measurement',
              runNumber: medCtrl.runNumber,
              parameters: medExec,
              results: {
                conditionA: {
                  label: medicalData.labelA,
                  noiseStats: medicalData.condA.noiseStats,
                  rmse: medicalData.condA.rmse,
                  snrDb: medicalData.condA.snrDb,
                },
                conditionB: {
                  label: medicalData.labelB,
                  noiseStats: medicalData.condB.noiseStats,
                  rmse: medicalData.condB.rmse,
                  snrDb: medicalData.condB.snrDb,
                },
                interRunRms: medicalData.interRunRms,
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

  const handleExportAudioJson = () => {
    const p = audioBundle.params;
    const payload = {
      investigation: 'Investigator 01 — Audio Signal Generation & Analysis',
      runNumber: audioCtrl.runNumber,
      source: {
        label: audioBundle.sourceLabel,
        sampleRateHz: audioBundle.condA.sampleRate,
        analyzedSamples: audioBundle.condA.cleanSamples.length,
        durationSec: audioBundle.condA.durationSec,
      },
      parameters: {
        comparisonMode: p.audioComparisonMode,
        noiseChoice: p.audioNoiseChoice,
        targetMean: p.audioNoiseMean,
        targetStd: p.audioNoiseStd,
        targetVariance: p.audioNoiseStd * p.audioNoiseStd,
        ar1Coefficient: p.audioArCoef,
        seedA: p.seedA,
        seedB: p.seedB,
      },
      results: {
        conditionA: {
          label: audioBundle.labelA,
          noiseStats: audioBundle.condA.noiseStats,
          noisySignalStats: audioBundle.condA.noisyStats,
          measuredSnrDb: audioBundle.condA.snrDb,
          expectedSnrDb: audioBundle.condA.expectedSnrDb,
          lag1NoiseCorrelation: audioBundle.condA.lag1Correlation,
        },
        conditionB: {
          label: audioBundle.labelB,
          noiseStats: audioBundle.condB.noiseStats,
          noisySignalStats: audioBundle.condB.noisyStats,
          measuredSnrDb: audioBundle.condB.snrDb,
          expectedSnrDb: audioBundle.condB.expectedSnrDb,
          lag1NoiseCorrelation: audioBundle.condB.lag1Correlation,
        },
      },
    };
    downloadBlob(
      'inv01_audio_analysis_results.json',
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
  };

  // Numerical results table (strictly reading executed states)
  const medicalNumericalRows: NumericalRow[] = [
    {
      metric: 'Noise Sample Mean',
      theoretical: '0.000',
      conditionA: medicalData.condA.noiseStats.sampleMean.toFixed(4),
      conditionB: medicalData.condB.noiseStats.sampleMean.toFixed(4),
      unit: 'mV',
    },
    {
      metric: 'Noise Unbiased Variance',
      theoretical: (medExec.medNoiseStd * medExec.medNoiseStd).toFixed(4),
      conditionA: medicalData.condA.noiseStats.unbiasedVariance.toFixed(4),
      conditionB: medicalData.condB.noiseStats.unbiasedVariance.toFixed(4),
      unit: 'mV^2',
    },
    {
      metric: 'Total Sensor RMSE (vs Ref)',
      theoretical: Math.hypot(medExec.medNoiseStd, medExec.medOffset).toFixed(4),
      conditionA: medicalData.condA.rmse.toFixed(4),
      conditionB: medicalData.condB.rmse.toFixed(4),
      unit: 'mV',
    },
    {
      metric: 'Measured Peak Deviation (Max |Noise|)',
      theoretical:
        medExec.medDistA === 'uniform'
          ? (Math.sqrt(3) * medExec.medNoiseStd).toFixed(4)
          : `~${(3 * medExec.medNoiseStd).toFixed(4)}`,
      conditionA: Math.max(
        Math.abs(medicalData.condA.noiseStats.min),
        Math.abs(medicalData.condA.noiseStats.max),
      ).toFixed(4),
      conditionB: Math.max(
        Math.abs(medicalData.condB.noiseStats.min),
        Math.abs(medicalData.condB.noiseStats.max),
      ).toFixed(4),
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

  const audioExec = audioBundle.params;
  const audioNumericalRows: NumericalRow[] = [
    {
      metric: 'Noise Sample Mean (vs Target mu)',
      theoretical: audioExec.audioNoiseMean.toFixed(4),
      conditionA: audioBundle.condA.noiseStats.sampleMean.toFixed(4),
      conditionB: audioBundle.condB.noiseStats.sampleMean.toFixed(4),
      unit: 'FS',
    },
    {
      metric: 'Noise Unbiased Variance (vs Target sigma^2)',
      theoretical: (audioExec.audioNoiseStd * audioExec.audioNoiseStd).toFixed(5),
      conditionA: audioBundle.condA.noiseStats.unbiasedVariance.toFixed(5),
      conditionB: audioBundle.condB.noiseStats.unbiasedVariance.toFixed(5),
      unit: 'FS^2',
    },
    {
      metric: 'Noise Sample Std Dev (vs Target sigma)',
      theoretical: audioExec.audioNoiseStd.toFixed(4),
      conditionA: audioBundle.condA.noiseStats.sampleStd.toFixed(4),
      conditionB: audioBundle.condB.noiseStats.sampleStd.toFixed(4),
      unit: 'FS',
    },
    {
      metric: 'Lag-1 Temporal Noise Correlation rho[1]',
      theoretical:
        audioBundle.corrA || audioBundle.corrB
          ? `${audioBundle.corrA ? audioExec.audioArCoef.toFixed(2) : '0.00'} / ${audioBundle.corrB ? audioExec.audioArCoef.toFixed(2) : '0.00'}`
          : '0.000',
      conditionA: audioBundle.condA.lag1Correlation.toFixed(4),
      conditionB: audioBundle.condB.lag1Correlation.toFixed(4),
      unit: 'ratio',
    },
    {
      metric: 'Signal-to-Noise Ratio (Measured vs Expected)',
      theoretical: formatSnrDb(audioBundle.condA.expectedSnrDb),
      conditionA: formatSnrDb(audioBundle.condA.snrDb),
      conditionB: formatSnrDb(audioBundle.condB.snrDb),
      unit: 'dB',
    },
    {
      metric: 'Clean vs. Noisy Signal Std Dev',
      theoretical: audioBundle.condA.cleanStats.sampleStd.toFixed(4),
      conditionA: audioBundle.condA.noisyStats.sampleStd.toFixed(4),
      conditionB: audioBundle.condB.noisyStats.sampleStd.toFixed(4),
      unit: 'FS',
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

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-mean" className="text-slate-300">
            Target Mean (mu)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.thMean.toFixed(2)}</span>
        </div>
        <input
          id="inv1-mean"
          type="range"
          min={-3}
          max={3}
          step={0.25}
          value={thDraft.thMean}
          onChange={(e) => thCtrl.updateDraft({ thMean: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-var" className="text-slate-300">
            Target Variance (sigma^2)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {thDraft.thVariance.toFixed(2)}
          </span>
        </div>
        <input
          id="inv1-var"
          type="range"
          min={0.25}
          max={4.0}
          step={0.25}
          value={thDraft.thVariance}
          onChange={(e) => thCtrl.updateDraft({ thVariance: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-len" className="text-slate-300">
            Sample Length (N)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.thLength}</span>
        </div>
        <input
          id="inv1-len"
          type="range"
          min={100}
          max={2000}
          step={100}
          value={thDraft.thLength}
          onChange={(e) => thCtrl.updateDraft({ thLength: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="space-y-1">
          <label htmlFor="inv1-seeda" className="block text-slate-300">
            Seed A
          </label>
          <input
            id="inv1-seeda"
            type="number"
            value={thDraft.seedA}
            onChange={(e) => thCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="inv1-seedb" className="block text-slate-300">
            Seed B
          </label>
          <input
            id="inv1-seedb"
            type="number"
            value={thDraft.seedB}
            onChange={(e) => thCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-400">
        <div className="flex justify-between">
          <span>Seed A Mean / Var:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoreticalData.primaryStats.sampleMean.toFixed(3)} /{' '}
            {theoreticalData.primaryStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Seed B Mean / Var:</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoreticalData.secondStats.sampleMean.toFixed(3)} /{' '}
            {theoreticalData.secondStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>RMS(Seed A - Seed B):</span>
          <span className="font-mono tabular-nums text-amber-300">
            {theoreticalData.realizationRmsDiff.toFixed(3)}
          </span>
        </div>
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
      <LineSeriesPlot
        title={`Two Independent ${thExec.thDist === 'gaussian' ? 'Gaussian' : 'Uniform'} Realizations (Seed ${thExec.seedA} vs Seed ${thExec.seedB})`}
        xLabel="Sample Index n"
        yLabel="Amplitude x[n]"
        series={[
          {
            id: 'seedA',
            label: `Realization A (Seed ${thExec.seedA})`,
            color: '#06B6D4',
            points: theoreticalData.primarySig.slice(0, 160).map((y, x) => ({ x, y })),
          },
          {
            id: 'seedB',
            label: `Realization B (Seed ${thExec.seedB})`,
            color: '#F59E0B',
            points: theoreticalData.r2Sig.slice(0, 160).map((y, x) => ({ x, y })),
          },
        ]}
        testId="inv1-theoretical-waveforms"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`Primary (${thExec.thDist === 'gaussian' ? 'Gaussian' : 'Uniform'}) Density`}
          xLabel="Value x"
          bins={theoreticalData.histPrimary.bins}
          pdfCurve={theoreticalData.histPrimary.pdfCurve}
          sampleMean={theoreticalData.primaryStats.sampleMean}
          theoreticalMean={thExec.thMean}
        />
        <HistogramPdfPlot
          title={`Matched-Variance ${thExec.thDist === 'gaussian' ? 'Uniform' : 'Gaussian'} Density`}
          xLabel="Value x"
          bins={theoreticalData.histAlt.bins}
          pdfCurve={theoreticalData.histAlt.pdfCurve}
          sampleMean={
            computeStatistics(
              thExec.thDist === 'gaussian' ? theoreticalData.uSig : theoreticalData.gSig,
            ).sampleMean
          }
          theoreticalMean={thExec.thMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
        />
      </div>
    </div>
  );

  const medicalApplicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <span className="block text-slate-300 font-medium">Interactive Sensor Scenarios</span>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            {
              id: 'normal',
              label: 'A. Normal Sensor',
              patch: { medNoiseStd: 0.12, medOffset: 0.0, medCorrelated: false, medComparisonMode: 'dist' as const },
            },
            {
              id: 'high-noise',
              label: 'B. High Noise (0.45)',
              patch: { medNoiseStd: 0.45, medOffset: 0.0, medCorrelated: false, medComparisonMode: 'dist' as const },
            },
            {
              id: 'dc-bias',
              label: 'C. Offset Bias (+0.35)',
              patch: { medNoiseStd: 0.18, medOffset: 0.35, medCorrelated: false, medComparisonMode: 'dist' as const },
            },
            {
              id: 'correlated',
              label: 'D. Correlated AR(1)',
              patch: { medNoiseStd: 0.22, medOffset: 0.0, medCorrelated: true, medComparisonMode: 'realization' as const },
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => medCtrl.updateDraft(preset.patch)}
              className="py-1.5 px-2 rounded text-xs font-medium bg-[#080D18] border border-slate-700/80 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors text-left"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => medCtrl.updateDraft({ medComparisonMode: 'dist' })}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medDraft.medComparisonMode === 'dist'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Gaussian vs Uniform
          </button>
          <button
            type="button"
            onClick={() => medCtrl.updateDraft({ medComparisonMode: 'realization' })}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medDraft.medComparisonMode === 'realization'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Seed A vs Seed B
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="med-dist-select" className="block text-slate-300">
          Condition A Noise Model
        </label>
        <select
          id="med-dist-select"
          value={medDraft.medDistA}
          onChange={(e) =>
            medCtrl.updateDraft({ medDistA: e.target.value as NoiseDistribution })
          }
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian Measurement Noise</option>
          <option value="uniform">Uniform Quantization-like Noise</option>
        </select>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-std" className="text-slate-300">
            Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {medDraft.medNoiseStd.toFixed(2)} mV
          </span>
        </div>
        <input
          id="med-std"
          type="range"
          min={0.02}
          max={0.6}
          step={0.02}
          value={medDraft.medNoiseStd}
          onChange={(e) => medCtrl.updateDraft({ medNoiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-offset" className="text-slate-300">
            Calibration DC Offset
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {medDraft.medOffset.toFixed(2)} mV
          </span>
        </div>
        <input
          id="med-offset"
          type="range"
          min={-0.5}
          max={0.5}
          step={0.05}
          value={medDraft.medOffset}
          onChange={(e) => medCtrl.updateDraft({ medOffset: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="med-samples" className="text-slate-300">
            Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{medDraft.medSamples}</span>
        </div>
        <input
          id="med-samples"
          type="range"
          min={100}
          max={1000}
          step={50}
          value={medDraft.medSamples}
          onChange={(e) => medCtrl.updateDraft({ medSamples: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label htmlFor="med-seeda" className="block text-slate-300">
            Seed A
          </label>
          <input
            id="med-seeda"
            type="number"
            value={medDraft.seedA}
            onChange={(e) => medCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="med-seedb" className="block text-slate-300">
            Seed B
          </label>
          <input
            id="med-seedb"
            type="number"
            value={medDraft.seedB}
            onChange={(e) => medCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <label className="flex items-center gap-2.5 pt-1 text-slate-200 cursor-pointer">
        <input
          type="checkbox"
          checked={medDraft.medCorrelated}
          onChange={(e) => medCtrl.updateDraft({ medCorrelated: e.target.checked })}
          className="rounded border-slate-600 bg-slate-900"
        />
        <span>Use temporally correlated AR(1) sensor noise (a = 0.78)</span>
      </label>

      <ExperimentControlBar
        status={medCtrl.status}
        runNumber={medCtrl.runNumber}
        isDirty={medCtrl.isDirty}
        autoRun={medCtrl.autoRun}
        onToggleAutoRun={medCtrl.setAutoRun}
        onRun={medCtrl.runExperiment}
        onCancel={medCtrl.cancelOrRevert}
        onRestoreDefaults={medCtrl.restoreDefaults}
        onExportJson={handleExportMedicalJson}
      />
    </div>
  );

  const medicalApplicationPlots = (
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

  const audioApplicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label htmlFor="audio-source-select" className="block text-slate-300 font-medium">
          Audio Signal Source
        </label>
        <select
          id="audio-source-select"
          value={audioDraft.audioSourceMode}
          onChange={(e) => {
            const val = e.target.value as AudioSourceMode;
            const nextSamples =
              val === 'uploaded' && uploadedAudio
                ? uploadedAudio.samples.length
                : Math.round(DEFAULT_AUDIO_SAMPLE_RATE * audioDraft.audioDurationSec);
            audioCtrl.updateDraft({ audioSourceMode: val, audioSampleCount: nextSamples });
          }}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="harmonic">Built-in Harmonic Stack (220/440/660 Hz)</option>
          <option value="speech_formant">Built-in Speech-like Formant Signal</option>
          <option value="chirp">Built-in Linear Chirp (180–1800 Hz)</option>
          <option value="nonperiodic_noise">Built-in Nonperiodic Noise Burst</option>
          {uploadedAudio && (
            <option value="uploaded">Uploaded: {uploadedAudio.label}</option>
          )}
        </select>
      </div>

      {audioDraft.audioSourceMode !== 'uploaded' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="audio-duration" className="text-slate-300">
              Synthetic Clip Duration (16 kHz)
            </label>
            <span className="font-mono tabular-nums text-cyan-300">
              {audioDraft.audioDurationSec.toFixed(1)} s
            </span>
          </div>
          <input
            id="audio-duration"
            type="range"
            min={0.5}
            max={4.0}
            step={0.5}
            value={audioDraft.audioDurationSec}
            onChange={(e) => {
              const dur = Number(e.target.value);
              audioCtrl.updateDraft({
                audioDurationSec: dur,
                audioSampleCount: Math.round(DEFAULT_AUDIO_SAMPLE_RATE * dur),
              });
            }}
            className="w-full"
          />
        </div>
      )}

      <MediaUploadDropzone
        label="Upload Audio File (WAV, MP3, OGG, M4A, WebM)"
        accept=".wav,.mp3,.ogg,.m4a,.aac,.webm,audio/*"
        hint="Max 20 MB · mono downmix · up to 8s @ <= 24 kHz"
        loading={uploadLoading}
        error={uploadError}
        notice={uploadNotice}
        onFileSelected={handleAudioFileSelected}
      />

      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-3 gap-1 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(
            [
              { id: 'dist', label: 'Gauss vs Unif' },
              { id: 'realization', label: 'Seed A vs B' },
              { id: 'correlation', label: 'White vs AR(1)' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => audioCtrl.updateDraft({ audioComparisonMode: mode.id })}
              className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                audioDraft.audioComparisonMode === mode.id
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
        <label htmlFor="audio-noise-model" className="block text-slate-300">
          Primary Noise Process
        </label>
        <select
          id="audio-noise-model"
          value={audioDraft.audioNoiseChoice}
          onChange={(e) =>
            audioCtrl.updateDraft({ audioNoiseChoice: e.target.value as AudioNoiseChoice })
          }
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian Temporal Noise</option>
          <option value="uniform">Uniform Temporal Noise</option>
          <option value="correlated">Correlated AR(1) Noise</option>
        </select>
      </div>

      {(audioDraft.audioNoiseChoice === 'correlated' ||
        audioDraft.audioComparisonMode === 'correlation') && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="audio-ar-coef" className="text-slate-300">
              AR(1) Correlation Coefficient (a)
            </label>
            <span className="font-mono tabular-nums text-cyan-300">
              {audioDraft.audioArCoef.toFixed(2)}
            </span>
          </div>
          <input
            id="audio-ar-coef"
            type="range"
            min={-0.9}
            max={0.9}
            step={0.05}
            value={audioDraft.audioArCoef}
            onChange={(e) => audioCtrl.updateDraft({ audioArCoef: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="audio-noise-std" className="text-slate-300">
            Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {audioDraft.audioNoiseStd.toFixed(2)} FS
          </span>
        </div>
        <input
          id="audio-noise-std"
          type="range"
          min={0.0}
          max={0.45}
          step={0.01}
          value={audioDraft.audioNoiseStd}
          onChange={(e) => audioCtrl.updateDraft({ audioNoiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="audio-noise-mean" className="text-slate-300">
            Noise Mean Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {audioDraft.audioNoiseMean.toFixed(2)} FS
          </span>
        </div>
        <input
          id="audio-noise-mean"
          type="range"
          min={-0.2}
          max={0.2}
          step={0.02}
          value={audioDraft.audioNoiseMean}
          onChange={(e) => audioCtrl.updateDraft({ audioNoiseMean: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="audio-sample-count" className="text-slate-300">
            Analysis Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {draftEffectiveSampleCount.toLocaleString()}
          </span>
        </div>
        <input
          id="audio-sample-count"
          type="range"
          min={Math.min(1000, draftAudioSource.samples.length)}
          max={Math.min(draftAudioSource.samples.length, MEDIA_LIMITS.audio.maxSamples)}
          step={Math.max(250, Math.floor(draftAudioSource.samples.length / 24))}
          value={draftEffectiveSampleCount}
          onChange={(e) => audioCtrl.updateDraft({ audioSampleCount: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div className="space-y-1">
          <label htmlFor="audio-seeda" className="block text-slate-300">
            Seed A
          </label>
          <input
            id="audio-seeda"
            type="number"
            value={audioDraft.seedA}
            onChange={(e) => audioCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="audio-seedb" className="block text-slate-300">
            Seed B
          </label>
          <input
            id="audio-seedb"
            type="number"
            value={audioDraft.seedB}
            onChange={(e) => audioCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <ExperimentControlBar
        status={audioCtrl.status}
        runNumber={audioCtrl.runNumber}
        isDirty={audioCtrl.isDirty}
        autoRun={audioCtrl.autoRun}
        onToggleAutoRun={audioCtrl.setAutoRun}
        onRun={() => void executeAudioSimulation(audioDraft)}
        onCancel={handleCancelOrRevertAudio}
        onRestoreDefaults={handleRestoreAudioDefaults}
        onExportJson={handleExportAudioJson}
        canCancel={audioCtrl.status === 'running' || audioCtrl.isDirty}
        runLabel="Run Audio Lab"
      />

      {audioWorkerError && (
        <div
          role="alert"
          className="bg-rose-950/40 border border-rose-500/40 rounded px-3 py-2 text-xs text-rose-200"
        >
          {audioWorkerError}
        </div>
      )}
    </div>
  );

  const audioApplicationPlots = (
    <div className="space-y-4">
      <AudioPlayerBar tracks={audioTracks} />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#080D18] border border-slate-800 rounded-lg px-3.5 py-2 text-xs">
        <span className="text-slate-300 font-medium">
          Waveform Resolution ({audioWaveforms.cleanPts.length.toLocaleString()} plotted pts max 2,000)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWaveformView('full')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
              waveformView === 'full'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Full Analyzed Clip ({audioBundle.condA.durationSec.toFixed(2)}s)
          </button>
          <button
            type="button"
            onClick={() => setWaveformView('zoom')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
              waveformView === 'zoom'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Zoom First 30 ms
          </button>
        </div>
      </div>

      <LineSeriesPlot
        title={`Original Clean Audio Waveform (${audioBundle.sourceLabel})`}
        xLabel="Time (s)"
        yLabel="Amplitude (FS)"
        height={200}
        series={[
          {
            id: 'clean',
            label: 'Original Signal',
            color: '#10B981',
            points: audioWaveforms.cleanPts,
          },
        ]}
        testId="inv1-audio-clean-waveform"
      />

      <LineSeriesPlot
        title="Noisy Audio Waveforms (Condition A vs. Condition B)"
        xLabel="Time (s)"
        yLabel="Amplitude (FS)"
        height={230}
        series={[
          ...(waveformView === 'zoom'
            ? [
                {
                  id: 'ref-zoom',
                  label: 'Original',
                  color: '#10B981',
                  strokeWidth: 2,
                  points: audioWaveforms.cleanPts,
                },
              ]
            : []),
          {
            id: 'audio-condA',
            label: `${audioBundle.labelA} (SNR ${formatSnrDb(audioBundle.condA.snrDb)} dB)`,
            color: '#06B6D4',
            points: audioWaveforms.condAPts,
          },
          {
            id: 'audio-condB',
            label: `${audioBundle.labelB} (SNR ${formatSnrDb(audioBundle.condB.snrDb)} dB)`,
            color: '#F59E0B',
            dashed: waveformView === 'zoom',
            points: audioWaveforms.condBPts,
          },
        ]}
        testId="inv1-audio-noisy-waveform"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${audioBundle.labelA} Noise Amplitude Distribution`}
          xLabel="Temporal Noise Amplitude (FS)"
          bins={audioBundle.condA.histogram.bins}
          pdfCurve={audioBundle.condA.histogram.pdfCurve}
          sampleMean={audioBundle.condA.noiseStats.sampleMean}
          theoreticalMean={audioExec.audioNoiseMean}
          testId="inv1-audio-hist-a"
        />
        <HistogramPdfPlot
          title={`${audioBundle.labelB} Noise Amplitude Distribution`}
          xLabel="Temporal Noise Amplitude (FS)"
          bins={audioBundle.condB.histogram.bins}
          pdfCurve={audioBundle.condB.histogram.pdfCurve}
          sampleMean={audioBundle.condB.noiseStats.sampleMean}
          theoreticalMean={audioExec.audioNoiseMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
          testId="inv1-audio-hist-b"
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#080D18] border border-slate-800 rounded-lg px-3.5 py-2 text-xs">
          <span className="text-slate-300 font-medium">
            STFT Time-Frequency Spectrogram Comparison
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpecCompareTarget('condA')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                specCompareTarget === 'condA'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Compare {audioBundle.labelA}
            </button>
            <button
              type="button"
              onClick={() => setSpecCompareTarget('condB')}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                specCompareTarget === 'condB'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Compare {audioBundle.labelB}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <SpectrogramCanvas
            title="Original Clean Audio Spectrogram"
            spectrogram={audioBundle.cleanSpectrogram}
            height={200}
            testId="inv1-audio-spec-clean"
          />
          <SpectrogramCanvas
            title={
              specCompareTarget === 'condA'
                ? `${audioBundle.labelA} Spectrogram`
                : `${audioBundle.labelB} Spectrogram`
            }
            spectrogram={
              specCompareTarget === 'condA'
                ? audioBundle.condASpectrogram
                : audioBundle.condBSpectrogram
            }
            height={200}
            testId="inv1-audio-spec-noisy"
          />
        </div>
      </div>
    </div>
  );

  const switcherHeader = (
    <div
      role="tablist"
      aria-label="Investigator 01 Real-World Engineering Applications"
      className="flex flex-wrap items-center gap-2 bg-[#080D18] border border-slate-800 rounded-lg p-1.5"
    >
      <button
        id="inv1-tab-medical"
        type="button"
        role="tab"
        aria-selected={appMode === 'medical'}
        onClick={() => setAppMode('medical')}
        className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          appMode === 'medical'
            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        1. Medical Sensor Measurement
      </button>
      <button
        id="inv1-tab-audio"
        type="button"
        role="tab"
        aria-selected={appMode === 'audio'}
        onClick={() => setAppMode('audio')}
        className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          appMode === 'audio'
            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        2. Audio Signal Generation &amp; Analysis
      </button>
      <span className="ml-auto text-[11px] text-slate-400 px-2 hidden sm:inline">
        {appMode === 'medical'
          ? 'Synthetic biomedical voltage telemetry & stochastic sensor noise'
          : '1D temporal audio synthesis/upload, playback, SNR & STFT spectrogram'}
      </span>
    </div>
  );

  const activeAppBanner =
    appMode === 'medical'
      ? medCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={medCtrl.runNumber}
            onRun={medCtrl.runExperiment}
            onRevert={medCtrl.cancelOrRevert}
          />
        )
      : audioCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={audioCtrl.runNumber}
            onRun={() => void executeAudioSimulation(audioDraft)}
            onRevert={handleCancelOrRevertAudio}
          />
        );

  const stage7Alerts = useMemo(
    () =>
      evaluateInv1Alerts({
        mode: appMode,
        thLength: thExec.thLength,
        thVariance: thExec.thVariance,
        medSamples: medExec.medSamples,
        medNoiseStd: medExec.medNoiseStd,
        medOffset: medExec.medOffset,
        medCorrelated: medExec.medCorrelated,
        medSnrADb: medicalData.condA.snrDb,
        medRmseA: medicalData.condA.rmse,
        audioSampleCount: audioBundle.condA.cleanSamples.length,
        audioNoiseStd: audioExec.audioNoiseStd,
        audioNoiseMean: audioExec.audioNoiseMean,
        audioNoiseChoice: audioExec.audioNoiseChoice,
        audioArCoef: audioExec.audioArCoef,
        audioSnrADb: audioBundle.condA.snrDb,
        audioSnrBDb: audioBundle.condB.snrDb,
      }),
    [appMode, thExec, medExec, medicalData, audioBundle, audioExec],
  );

  const handleApplyAdjustment = useCallback(
    (adj: ProposedAdjustment) => {
      if (adj.scope === 'theory') {
        pendingThRunRef.current = true;
        thCtrl.updateDraft(adj.patch as Partial<Inv1TheoryParams>);
        return;
      }
      if (appMode === 'medical') {
        pendingMedRunRef.current = true;
        medCtrl.updateDraft(adj.patch as Partial<Inv1MedParams>);
      } else {
        const next = { ...audioDraft, ...(adj.patch as Partial<Inv1AudioParams>) };
        audioCtrl.updateDraft(adj.patch as Partial<Inv1AudioParams>);
        void executeAudioSimulation(next);
      }
    },
    [appMode, thCtrl, medCtrl, audioDraft, audioCtrl, executeAudioSimulation],
  );

  const handleApplyChallengePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (appMode === 'medical') {
        pendingMedRunRef.current = true;
        medCtrl.updateDraft(patch as Partial<Inv1MedParams>);
      } else {
        const next = { ...audioDraft, ...(patch as Partial<Inv1AudioParams>) };
        audioCtrl.updateDraft(patch as Partial<Inv1AudioParams>);
        void executeAudioSimulation(next);
      }
    },
    [appMode, medCtrl, audioDraft, audioCtrl, executeAudioSimulation],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    const thSigma = Math.sqrt(Math.max(0, thExec.thVariance));
    const medPeakA = Math.max(
      Math.abs(medicalData.condA.noiseStats.min),
      Math.abs(medicalData.condA.noiseStats.max),
    );
    const medPeakB = Math.max(
      Math.abs(medicalData.condB.noiseStats.min),
      Math.abs(medicalData.condB.noiseStats.max),
    );
    return [
      {
        equationId: 'gaussian-pdf',
        liveSummary: `In Theory lab: center μ = ${thExec.thMean.toFixed(2)}, spread σ = ${thSigma.toFixed(3)} → 99.7% of values sit between ${(thExec.thMean - 3 * thSigma).toFixed(2)} and ${(thExec.thMean + 3 * thSigma).toFixed(2)}.`,
      },
      {
        equationId: 'uniform-pdf',
        liveSummary: `Uniform noise stays inside ±√3·σ = ±${(Math.sqrt(3) * thSigma).toFixed(3)}. In this run, biggest spikes were ${medPeakA.toFixed(3)} (A) and ${medPeakB.toFixed(3)} (B).`,
      },
      {
        equationId: 'additive-sensor-model',
        liveSummary:
          appMode === 'medical'
            ? `Sensor A total error (RMSE) = ${medicalData.condA.rmse.toFixed(4)} mV (SNR ${medicalData.condA.snrDb.toFixed(1)} dB); Sensor B = ${medicalData.condB.rmse.toFixed(4)} mV.`
            : `Audio Cond A clarity = ${formatSnrDb(audioBundle.condA.snrDb)} dB SNR; Cond B = ${formatSnrDb(audioBundle.condB.snrDb)} dB SNR.`,
      },
    ];
  }, [thExec, appMode, medicalData, audioBundle]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'medical') {
      const aBetter = medicalData.condA.rmse <= medicalData.condB.rmse;
      return {
        objective: 'Keep total error (RMSE) low and stop sudden noise spikes',
        winnerLabel: aBetter
          ? `${medicalData.labelA} had slightly lower overall error (${medicalData.condA.rmse.toFixed(4)} vs ${medicalData.condB.rmse.toFixed(4)} mV), while Uniform noise keeps spikes strictly inside ±1.732·σ.`
          : `${medicalData.labelB} had lower overall error (${medicalData.condB.rmse.toFixed(4)} vs ${medicalData.condA.rmse.toFixed(4)} mV).`,
        supportingMetrics: `Cond A SNR = ${medicalData.condA.snrDb.toFixed(1)} dB, variance = ${medicalData.condA.noiseStats.unbiasedVariance.toFixed(4)} | Cond B SNR = ${medicalData.condB.snrDb.toFixed(1)} dB, variance = ${medicalData.condB.noiseStats.unbiasedVariance.toFixed(4)}`,
        limitations: 'A single random seed can wobble slightly by luck; look at the histogram shape and spike size, not just one run.',
        sensitivityToChange: `Any offset shift bigger than 0.15 mV raises error on every sample; turning on AR(1) makes noise move in slower waves.`,
      };
    }
    const aBetter = audioBundle.condA.snrDb >= audioBundle.condB.snrDb;
    return {
      objective: 'Keep audio clean (high SNR) without loud hiss or clipping spikes',
      winnerLabel: `${aBetter ? audioBundle.labelA : audioBundle.labelB} kept cleaner sound (${formatSnrDb(Math.max(audioBundle.condA.snrDb, audioBundle.condB.snrDb))} dB vs ${formatSnrDb(Math.min(audioBundle.condA.snrDb, audioBundle.condB.snrDb))} dB).`,
      supportingMetrics: `Cond A neighbor link ρ[1] = ${audioBundle.condA.lag1Correlation.toFixed(3)}, SNR = ${formatSnrDb(audioBundle.condA.snrDb)} dB | Cond B ρ[1] = ${audioBundle.condB.lag1Correlation.toFixed(3)}, SNR = ${formatSnrDb(audioBundle.condB.snrDb)} dB`,
      limitations: 'Two sounds with the exact same SNR in dB can still sound different: white noise hisses while AR(1) noise rumbles.',
      sensitivityToChange: 'Raising noise size σ or adding a DC shift drops audio SNR right away and risks distortion.',
    };
  }, [appMode, medicalData, audioBundle]);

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
        appMode === 'medical'
          ? 'This is a teaching simulation using a synthetic test wave to study sensor noise—it never reads real patients or gives medical advice.'
          : 'Audio analysis works on mono clips (up to 8 s, 24 kHz) and keeps your original sound untouched. Switch to Tab 1 anytime for the voltage sensor lab.'
      }
      applicationTitleOverride={
        appMode === 'medical' ? spec.applicationTitle : 'Audio Signal Generation & Analysis'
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
        appMode === 'medical' ? medicalApplicationControls : audioApplicationControls
      }
      applicationBanner={activeAppBanner || undefined}
      applicationWorkbench={
        <SensorMeasurementBench
          mode={appMode}
          noiseStd={appMode === 'medical' ? medExec.medNoiseStd : audioBundle.params.audioNoiseStd}
          dcOffset={appMode === 'medical' ? medExec.medOffset : audioBundle.params.audioNoiseMean}
          numSamples={appMode === 'medical' ? medExec.medSamples : audioBundle.condA.cleanSamples.length}
          correlatedNoise={appMode === 'medical' ? medExec.medCorrelated : audioBundle.corrB}
          correlationA={appMode === 'medical' ? 0.78 : audioBundle.params.audioArCoef}
          distALabel={appMode === 'medical' ? medicalData.labelA : audioBundle.labelA}
          distBLabel={appMode === 'medical' ? medicalData.labelB : audioBundle.labelB}
          peakAbsA={
            appMode === 'medical'
              ? Math.max(Math.abs(medicalData.condA.noiseStats.min), Math.abs(medicalData.condA.noiseStats.max))
              : Math.max(Math.abs(audioBundle.condA.noiseStats.min), Math.abs(audioBundle.condA.noiseStats.max))
          }
          peakAbsB={
            appMode === 'medical'
              ? Math.max(Math.abs(medicalData.condB.noiseStats.min), Math.abs(medicalData.condB.noiseStats.max))
              : Math.max(Math.abs(audioBundle.condB.noiseStats.min), Math.abs(audioBundle.condB.noiseStats.max))
          }
          snrA={appMode === 'medical' ? medicalData.condA.snrDb : audioBundle.condA.snrDb}
          snrB={appMode === 'medical' ? medicalData.condB.snrDb : audioBundle.condB.snrDb}
          rmseA={appMode === 'medical' ? medicalData.condA.rmse : undefined}
          rmseB={appMode === 'medical' ? medicalData.condB.rmse : undefined}
          interRunRms={appMode === 'medical' ? medicalData.interRunRms : undefined}
          unitLabel={appMode === 'medical' ? 'mV' : 'FS'}
          sourceName={appMode === 'medical' ? 'Test Wave (100 Hz)' : audioBundle.sourceLabel}
          onApplyChallengePatch={handleApplyChallengePatch}
        />
      }
      applicationPlots={
        appMode === 'medical' ? medicalApplicationPlots : audioApplicationPlots
      }
      numericalRows={appMode === 'medical' ? medicalNumericalRows : audioNumericalRows}
      conditionALabel={appMode === 'medical' ? medicalData.labelA : audioBundle.labelA}
      conditionBLabel={appMode === 'medical' ? medicalData.labelB : audioBundle.labelB}
      comparisonAnalysis={
        appMode === 'medical'
          ? {
              whatChanged:
                medExec.medComparisonMode === 'dist'
                  ? `Condition A adds ${medExec.medDistA} noise (spread σ = ${medExec.medNoiseStd.toFixed(2)} mV), while Condition B adds ${medExec.medDistA === 'gaussian' ? 'uniform' : 'gaussian'} noise with the exact same spread σ.`
                  : `Both conditions use ${medExec.medDistA} noise with the same average and spread, changing only the random seed (${medExec.seedA} vs ${medExec.seedB}).`,
              whyItChanged:
                medExec.medComparisonMode === 'dist'
                  ? 'Even when average power (σ²) matches, Gaussian noise can jump into big rare spikes, whereas Uniform noise stays trapped inside ±√3·σ.'
                  : `Different seeds generate different moment-by-moment random wiggle (difference = ${medicalData.interRunRms.toFixed(4)} mV), even though their overall histograms look alike.`,
              mathProperty:
                'Total error combines steady shift and random spread: RMSE = √(μ² + σ²). Knowing only mean and variance does not tell you the maximum spike size—you need the distribution shape too.',
              engineeringConclusion:
                'Engineers must zero out steady calibration offsets (μ) before worrying about random jitter, and plan for rare large spikes whenever sensor noise is Gaussian.',
              whatToInvestigateNext:
                'Try turning on "Correlated Noise (AR1)" or raising DC Offset to +0.30 mV in the controls above to see how steady bias vs. smooth noise drift behaves.',
              whatEngineerShouldDo:
                medExec.medOffset !== 0
                  ? 'Calibrate the sensor back to 0.0 mV offset first to remove steady bias from every sample.'
                  : 'Compare Gaussian vs. Uniform peak bars above to decide if you need extra headroom against rare Gaussian spikes.',
            }
          : {
              whatChanged:
                audioExec.audioComparisonMode === 'dist'
                  ? `Condition A adds ${audioBundle.distA} noise (shift = ${audioExec.audioNoiseMean.toFixed(2)}, spread = ${audioExec.audioNoiseStd.toFixed(2)}) to "${audioBundle.sourceLabel}", while Condition B adds ${audioBundle.distB} noise at the same strength.`
                  : audioExec.audioComparisonMode === 'realization'
                    ? `Both tracks add ${audioExec.audioNoiseChoice} noise at equal strength (σ = ${audioExec.audioNoiseStd.toFixed(2)}), changing only the random seed (${audioExec.seedA} vs ${audioExec.seedB}).`
                    : `Condition A adds hiss-like white ${audioBundle.distA} noise, while Condition B adds smooth AR(1) noise (a = ${audioExec.audioArCoef.toFixed(2)}) at the same overall loudness.`,
              whyItChanged:
                audioExec.audioComparisonMode === 'dist'
                  ? 'Gaussian noise produces occasional tall spikes past ±√3·σ, while Uniform noise keeps every sample inside strict bounds.'
                  : audioExec.audioComparisonMode === 'realization'
                    ? 'A seed acts like a recipe ID: the same seed always plays back the exact same noise, while a new seed creates a fresh random wave with the same loudness.'
                    : `AR(1) memory ties neighboring samples together (lag-1 link = ${audioBundle.condB.lag1Correlation.toFixed(3)} vs ${audioBundle.condA.lag1Correlation.toFixed(3)}), making the noise sound darker and heavier in low frequencies.`,
              mathProperty:
                'Total added noise power equals μ² + σ², so SNR drops whenever either DC offset μ or noise spread σ grows.',
              engineeringConclusion:
                'Audio quality depends on both loudness (SNR in dB) and noise texture: white noise hisses softly, correlated noise masks bass, and big Gaussian spikes risk speaker clipping.',
              whatToInvestigateNext:
                'Switch Comparison Mode to "White vs AR(1) Memory" and listen to both tracks to hear how correlation changes sound color at identical SNR.',
              whatEngineerShouldDo:
                'Keep DC mean at 0.0 and lower noise spread σ so speech or musical tones stay cleanly above the background floor.',
            }
      }
      interpretationText={
        appMode === 'medical'
          ? `Over ${medExec.medSamples} samples (σ = ${medExec.medNoiseStd.toFixed(2)} mV), Cond A had RMSE = ${medicalData.condA.rmse.toFixed(4)} mV (SNR ${medicalData.condA.snrDb.toFixed(1)} dB) and Cond B had RMSE = ${medicalData.condB.rmse.toFixed(4)} mV (SNR ${medicalData.condB.snrDb.toFixed(1)} dB). Notice how Gaussian noise can exceed the Uniform cap of ±${(Math.sqrt(3) * medExec.medNoiseStd).toFixed(3)} mV.`
          : `Across ${audioBundle.condA.cleanSamples.length.toLocaleString()} samples of "${audioBundle.sourceLabel}", Cond A measured SNR = ${formatSnrDb(audioBundle.condA.snrDb)} dB and Cond B measured SNR = ${formatSnrDb(audioBundle.condB.snrDb)} dB.`
      }
      directAnswerText={`Two random signals can share the exact same mean (${thExec.thMean.toFixed(2)}) and variance (${thExec.thVariance.toFixed(2)}) yet act very differently: Gaussian noise packs near the middle with occasional huge spikes, while Uniform noise stays strictly flat inside ±√3·σ. Running two different seeds creates two unique waveforms (RMS difference = ${theoreticalData.realizationRmsDiff.toFixed(3)}) that still follow the same overall rule.`}
    />
  );
};
