import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  simulateMedicalSensor,
} from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeNormalizedHistogram,
  computePearsonCorrelation,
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
  FinalInvestigationAnswerData,
  ResultsEvidenceData,
} from '../../data/investigatorIntelligence';
import {
  ComparativeDecision,
  evaluateInv1Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner, RunningResultsBanner } from '../ExperimentControlBar';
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
  audioFundamentalHz: number;
  audioSignalAmp: number;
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
  seedUsedA: number;
  seedUsedB: number;
  crossNoiseCorr: number;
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
  audioFundamentalHz: 220,
  audioSignalAmp: 1.0,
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
  const [appMode, setAppMode] = useState<ApplicationMode>('audio');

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
  const [waveformLayout, setWaveformLayout] = useState<'side_by_side' | 'overlay'>('side_by_side');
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
        {
          fundamentalHz: params.audioFundamentalHz,
          amplitude: params.audioSignalAmp,
        },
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
      {
        fundamentalHz: DEFAULT_INV1_AUDIO.audioFundamentalHz,
        amplitude: DEFAULT_INV1_AUDIO.audioSignalAmp,
      },
    );
    const initialSeedB =
      DEFAULT_INV1_AUDIO.seedB !== DEFAULT_INV1_AUDIO.seedA
        ? DEFAULT_INV1_AUDIO.seedB
        : DEFAULT_INV1_AUDIO.seedA + 1009;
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
      seed: initialSeedB,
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
      seedUsedA: DEFAULT_INV1_AUDIO.seedA,
      seedUsedB: initialSeedB,
      crossNoiseCorr: computePearsonCorrelation(condA.noiseOnly, condB.noiseOnly),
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
        seedForB =
          targetParams.seedB !== targetParams.seedA
            ? targetParams.seedB
            : targetParams.seedA + 1009;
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
        seedForB =
          targetParams.seedB !== targetParams.seedA
            ? targetParams.seedB
            : targetParams.seedA + 1009;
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
          seedUsedA: targetParams.seedA,
          seedUsedB: seedForB,
          crossNoiseCorr: computePearsonCorrelation(condA.noiseOnly, condB.noiseOnly),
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
        crossNoiseCorrelation: audioBundle.crossNoiseCorr,
        conditionA: {
          label: audioBundle.labelA,
          generator:
            audioBundle.distA === 'gaussian'
              ? 'Mulberry32 + Box-Muller'
              : 'Mulberry32 + Inverse-CDF Uniform',
          seedUsed: audioBundle.seedUsedA,
          noiseStats: audioBundle.condA.noiseStats,
          noisePower: audioBundle.condA.noisePower,
          clippedSamples: audioBundle.condA.clippedCount,
          noisySignalStats: audioBundle.condA.noisyStats,
          measuredSnrDb: audioBundle.condA.snrDb,
          expectedSnrDb: audioBundle.condA.expectedSnrDb,
          lag1NoiseCorrelation: audioBundle.condA.lag1Correlation,
        },
        conditionB: {
          label: audioBundle.labelB,
          generator:
            audioBundle.distB === 'gaussian'
              ? 'Mulberry32 + Box-Muller'
              : 'Mulberry32 + Inverse-CDF Uniform',
          seedUsed: audioBundle.seedUsedB,
          noiseStats: audioBundle.condB.noiseStats,
          noisePower: audioBundle.condB.noisePower,
          clippedSamples: audioBundle.condB.clippedCount,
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
      metric: 'Mean Noise Power E[n^2] = mu^2 + sigma^2',
      theoretical: (
        audioExec.audioNoiseMean * audioExec.audioNoiseMean +
        audioExec.audioNoiseStd * audioExec.audioNoiseStd
      ).toFixed(5),
      conditionA: audioBundle.condA.noisePower.toFixed(5),
      conditionB: audioBundle.condB.noisePower.toFixed(5),
      unit: 'FS^2',
    },
    {
      metric: 'Noise Excess Kurtosis (Full Kurtosis)',
      theoretical: `${audioBundle.distA === 'gaussian' ? '0.000 (3.00)' : '-1.200 (1.80)'} / ${audioBundle.distB === 'gaussian' ? '0.000 (3.00)' : '-1.200 (1.80)'}`,
      conditionA: `${audioBundle.condA.noiseStats.excessKurtosis.toFixed(3)} (${(audioBundle.condA.noiseStats.excessKurtosis + 3).toFixed(2)})`,
      conditionB: `${audioBundle.condB.noiseStats.excessKurtosis.toFixed(3)} (${(audioBundle.condB.noiseStats.excessKurtosis + 3).toFixed(2)})`,
      unit: 'shape',
    },
    {
      metric: 'Clipped Samples (|x + n| > 1.0 FS)',
      theoretical: '0 (<= 1.0 FS)',
      conditionA: audioBundle.condA.clippedCount.toLocaleString(),
      conditionB: audioBundle.condB.clippedCount.toLocaleString(),
      unit: 'samples',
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
      metric: 'Inter-Stream Correlation r(nA, nB)',
      theoretical: '0.0000 (independent)',
      conditionA: audioBundle.crossNoiseCorr.toFixed(4),
      conditionB: audioBundle.crossNoiseCorr.toFixed(4),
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
    <div className="space-y-5 text-[16px]">
      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Primary Distribution</label>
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv1-mean" className="text-[16px] font-medium text-[#172B4D]">
            Target Mean (mu)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {thDraft.thMean.toFixed(2)}
          </span>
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv1-var" className="text-[16px] font-medium text-[#172B4D]">
            Target Variance (sigma^2)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv1-len" className="text-[16px] font-medium text-[#172B4D]">
            Sample Length (N)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {thDraft.thLength}
          </span>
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
        <div className="space-y-1.5">
          <label htmlFor="inv1-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A
          </label>
          <input
            id="inv1-seeda"
            type="number"
            value={thDraft.seedA}
            onChange={(e) => thCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="inv1-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B
          </label>
          <input
            id="inv1-seedb"
            type="number"
            value={thDraft.seedB}
            onChange={(e) => thCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
          />
        </div>
      </div>

      <div className="pt-3 border-t border-[#DCE3EB] space-y-1.5 text-[15px] text-[#52647A]">
        <div className="flex justify-between">
          <span>Seed A Mean / Var:</span>
          <span className="font-mono tabular-nums font-semibold text-[#172B4D]">
            {theoreticalData.primaryStats.sampleMean.toFixed(3)} /{' '}
            {theoreticalData.primaryStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Seed B Mean / Var:</span>
          <span className="font-mono tabular-nums font-semibold text-[#172B4D]">
            {theoreticalData.secondStats.sampleMean.toFixed(3)} /{' '}
            {theoreticalData.secondStats.unbiasedVariance.toFixed(3)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>RMS(Seed A - Seed B):</span>
          <span className="font-mono tabular-nums font-semibold text-[#B45309]">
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
    <div className="space-y-5">
      <LineSeriesPlot
        title={`Two Independent ${thExec.thDist === 'gaussian' ? 'Gaussian' : 'Uniform'} Realizations (Seed ${thExec.seedA} vs Seed ${thExec.seedB})`}
        xLabel="Sample Index n"
        yLabel="Amplitude x[n]"
        series={[
          {
            id: 'seedA',
            label: `Realization A (Seed ${thExec.seedA})`,
            color: '#175CD3',
            points: theoreticalData.primarySig.slice(0, 160).map((y, x) => ({ x, y })),
          },
          {
            id: 'seedB',
            label: `Realization B (Seed ${thExec.seedB})`,
            color: '#B45309',
            points: theoreticalData.r2Sig.slice(0, 160).map((y, x) => ({ x, y })),
          },
        ]}
        testId="inv1-theoretical-waveforms"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
          barColor="#B45309"
          curveColor="#175CD3"
        />
      </div>
    </div>
  );

  const medicalApplicationControls = (
    <div className="space-y-5 text-[16px]">
      <div className="space-y-2">
        <span className="block text-[16px] text-[#172B4D] font-semibold">Interactive Sensor Scenarios</span>
        <div className="grid grid-cols-2 gap-2">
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
              className="py-2 px-3 rounded-lg text-[15px] font-medium bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:text-[#175CD3] hover:bg-[#EFF6FF] transition-colors text-left shadow-xs"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Scenario Comparison Mode</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          <button
            type="button"
            onClick={() => medCtrl.updateDraft({ medComparisonMode: 'dist' })}
            className={`py-2 px-2.5 rounded-md text-[15px] font-semibold transition-colors ${
              medDraft.medComparisonMode === 'dist'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Gaussian vs Uniform
          </button>
          <button
            type="button"
            onClick={() => medCtrl.updateDraft({ medComparisonMode: 'realization' })}
            className={`py-2 px-2.5 rounded-md text-[15px] font-semibold transition-colors ${
              medDraft.medComparisonMode === 'realization'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
            }`}
          >
            Seed A vs Seed B
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="med-dist-select" className="block text-[16px] font-medium text-[#172B4D]">
          Condition A Noise Model
        </label>
        <select
          id="med-dist-select"
          value={medDraft.medDistA}
          onChange={(e) =>
            medCtrl.updateDraft({ medDistA: e.target.value as NoiseDistribution })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="gaussian">Gaussian Measurement Noise</option>
          <option value="uniform">Uniform Quantization-like Noise</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="med-std" className="text-[16px] font-medium text-[#172B4D]">
            Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="med-offset" className="text-[16px] font-medium text-[#172B4D]">
            Calibration DC Offset
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="med-samples" className="text-[16px] font-medium text-[#172B4D]">
            Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {medDraft.medSamples}
          </span>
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

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="med-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A
          </label>
          <input
            id="med-seeda"
            type="number"
            value={medDraft.seedA}
            onChange={(e) => medCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="med-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B
          </label>
          <input
            id="med-seedb"
            type="number"
            value={medDraft.seedB}
            onChange={(e) => medCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
          />
        </div>
      </div>

      <label className="flex items-center gap-2.5 pt-1 text-[16px] text-[#172B4D] cursor-pointer">
        <input
          type="checkbox"
          checked={medDraft.medCorrelated}
          onChange={(e) => medCtrl.updateDraft({ medCorrelated: e.target.checked })}
          className="w-4 h-4 rounded border-[#DCE3EB]"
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
    <div className="space-y-5">
      <LineSeriesPlot
        title="Synthetic Sensor Reference vs. Noisy Measurements (Condition A & B)"
        xLabel="Time (s)"
        yLabel="Amplitude (mV)"
        series={[
          {
            id: 'ref',
            label: 'Clean Reference Signal',
            color: '#15803D',
            strokeWidth: 2,
            points: medicalData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condA.reference[i],
            })),
          },
          {
            id: 'condA',
            label: medicalData.labelA,
            color: '#175CD3',
            points: medicalData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condA.measured[i],
            })),
          },
          {
            id: 'condB',
            label: medicalData.labelB,
            color: '#B45309',
            dashed: true,
            points: medicalData.condB.time.slice(0, 200).map((x, i) => ({
              x,
              y: medicalData.condB.measured[i],
            })),
          },
        ]}
        testId="inv1-medical-waveform"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
          barColor="#B45309"
          curveColor="#175CD3"
        />
      </div>
    </div>
  );

  const audioApplicationControls = (
    <div className="space-y-5 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="audio-source-select" className="block text-[16px] text-[#172B4D] font-semibold">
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
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="harmonic">Built-in Harmonic Stack (Tunable f₀)</option>
          <option value="speech_formant">Built-in Speech-like Formant Vowel</option>
          <option value="chirp">Built-in Linear Chirp (Sweep)</option>
          <option value="nonperiodic_noise">Built-in Nonperiodic Noise Burst</option>
          {uploadedAudio && (
            <option value="uploaded">Uploaded: {uploadedAudio.label}</option>
          )}
        </select>
      </div>

      {audioDraft.audioSourceMode !== 'uploaded' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="audio-duration" className="text-[16px] font-medium text-[#172B4D]">
                Synthetic Clip Duration (16 kHz)
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

          {audioDraft.audioSourceMode !== 'nonperiodic_noise' && (
            <div className="space-y-1.5">
              <div className="flex justify-between items-baseline">
                <label htmlFor="audio-freq-hz" className="text-[16px] font-medium text-[#172B4D]">
                  {audioDraft.audioSourceMode === 'chirp'
                    ? 'Chirp Start Frequency (f_start)'
                    : 'Base / Pitch Frequency (f₀)'}
                </label>
                <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
                  {audioDraft.audioFundamentalHz} Hz
                </span>
              </div>
              <input
                id="audio-freq-hz"
                type="range"
                min={80}
                max={600}
                step={10}
                value={audioDraft.audioFundamentalHz}
                onChange={(e) =>
                  audioCtrl.updateDraft({ audioFundamentalHz: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="audio-sig-amp" className="text-[16px] font-medium text-[#172B4D]">
                Clean Signal Amplitude (A_sig)
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
                {audioDraft.audioSignalAmp.toFixed(2)} FS
              </span>
            </div>
            <input
              id="audio-sig-amp"
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={audioDraft.audioSignalAmp}
              onChange={(e) => audioCtrl.updateDraft({ audioSignalAmp: Number(e.target.value) })}
              className="w-full"
            />
          </div>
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

      <div className="space-y-2">
        <label className="block text-[16px] text-[#172B4D] font-semibold">Scenario Comparison Mode</label>
        <div className="grid grid-cols-3 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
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
              className={`py-2 px-2 rounded-md text-[14px] font-semibold transition-colors whitespace-nowrap ${
                audioDraft.audioComparisonMode === mode.id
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
        <label htmlFor="audio-noise-model" className="block text-[16px] font-medium text-[#172B4D]">
          Primary Noise Process
        </label>
        <select
          id="audio-noise-model"
          value={audioDraft.audioNoiseChoice}
          onChange={(e) =>
            audioCtrl.updateDraft({ audioNoiseChoice: e.target.value as AudioNoiseChoice })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="gaussian">Gaussian Temporal Noise</option>
          <option value="uniform">Uniform Temporal Noise</option>
          <option value="correlated">Correlated AR(1) Noise</option>
        </select>
      </div>

      {(audioDraft.audioNoiseChoice === 'correlated' ||
        audioDraft.audioComparisonMode === 'correlation') && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="audio-ar-coef" className="text-[16px] font-medium text-[#172B4D]">
              AR(1) Correlation Coefficient (a)
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-noise-std" className="text-[16px] font-medium text-[#172B4D]">
            Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-noise-mean" className="text-[16px] font-medium text-[#172B4D]">
            Noise Mean Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-sample-count" className="text-[16px] font-medium text-[#172B4D]">
            Analysis Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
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

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="space-y-1.5">
          <label htmlFor="audio-seeda" className="block text-[16px] font-medium text-[#172B4D]">
            Seed A
          </label>
          <input
            id="audio-seeda"
            type="number"
            value={audioDraft.seedA}
            onChange={(e) => audioCtrl.updateDraft({ seedA: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="audio-seedb" className="block text-[16px] font-medium text-[#172B4D]">
            Seed B
          </label>
          <input
            id="audio-seedb"
            type="number"
            value={audioDraft.seedB}
            onChange={(e) => audioCtrl.updateDraft({ seedB: Number(e.target.value) || 2 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] font-mono text-[#172B4D]"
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
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3 text-[16px] font-medium text-[#B42318]"
        >
          {audioWorkerError}
        </div>
      )}
    </div>
  );

  const audioApplicationPlots = (
    <div className="space-y-5">
      <AudioPlayerBar tracks={audioTracks} />

      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl px-4 py-3 text-[16px]">
        <span className="text-[#172B4D] font-semibold">
          Waveform Resolution ({audioWaveforms.cleanPts.length.toLocaleString()} plotted pts max 2,000)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWaveformLayout('side_by_side')}
            className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
              waveformLayout === 'side_by_side'
                ? 'bg-[#0F766E] text-[#FFFFFF] shadow-xs'
                : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Side-by-Side (3 Panels)
          </button>
          <button
            type="button"
            onClick={() => setWaveformLayout('overlay')}
            className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
              waveformLayout === 'overlay'
                ? 'bg-[#0F766E] text-[#FFFFFF] shadow-xs'
                : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Overlay A vs B
          </button>
          <span className="text-[#CBD5E1] hidden sm:inline">|</span>
          <button
            type="button"
            onClick={() => setWaveformView('full')}
            className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
              waveformView === 'full'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Full Clip ({audioBundle.condA.durationSec.toFixed(2)}s)
          </button>
          <button
            type="button"
            onClick={() => setWaveformView('zoom')}
            className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
              waveformView === 'zoom'
                ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Zoom First 30 ms
          </button>
        </div>
      </div>

      {waveformLayout === 'side_by_side' ? (
        <div
          className="grid grid-cols-1 xl:grid-cols-3 gap-4"
          data-testid="inv1-audio-side-by-side-waveforms"
        >
          <LineSeriesPlot
            title={`Original (${audioBundle.sourceLabel})`}
            xLabel="Time (s)"
            yLabel="Amplitude (FS)"
            height={215}
            yDomain={[-1.05, 1.05]}
            series={[
              {
                id: 'clean',
                label: `Clean (RMS ${audioBundle.condA.cleanStats.sampleStd.toFixed(3)} FS)`,
                color: '#15803D',
                points: audioWaveforms.cleanPts,
              },
            ]}
            testId="inv1-audio-clean-waveform"
          />
          <LineSeriesPlot
            title={audioBundle.labelA}
            xLabel="Time (s)"
            yLabel="Amplitude (FS)"
            height={215}
            yDomain={[-1.05, 1.05]}
            series={[
              {
                id: 'audio-condA',
                label: `SNR ${formatSnrDb(audioBundle.condA.snrDb)} dB · P_n ${audioBundle.condA.noisePower.toFixed(4)}`,
                color: '#175CD3',
                points: audioWaveforms.condAPts,
              },
            ]}
            testId="inv1-audio-cond-a-waveform"
          />
          <LineSeriesPlot
            title={audioBundle.labelB}
            xLabel="Time (s)"
            yLabel="Amplitude (FS)"
            height={215}
            yDomain={[-1.05, 1.05]}
            series={[
              {
                id: 'audio-condB',
                label: `SNR ${formatSnrDb(audioBundle.condB.snrDb)} dB · P_n ${audioBundle.condB.noisePower.toFixed(4)}`,
                color: '#B45309',
                points: audioWaveforms.condBPts,
              },
            ]}
            testId="inv1-audio-cond-b-waveform"
          />
        </div>
      ) : (
        <div className="space-y-4">
          <LineSeriesPlot
            title={`Original Clean Audio Waveform (${audioBundle.sourceLabel})`}
            xLabel="Time (s)"
            yLabel="Amplitude (FS)"
            height={210}
            series={[
              {
                id: 'clean',
                label: 'Original Signal',
                color: '#15803D',
                points: audioWaveforms.cleanPts,
              },
            ]}
            testId="inv1-audio-clean-waveform"
          />

          <LineSeriesPlot
            title="Noisy Audio Waveforms (Condition A vs. Condition B)"
            xLabel="Time (s)"
            yLabel="Amplitude (FS)"
            height={240}
            series={[
              ...(waveformView === 'zoom'
                ? [
                    {
                      id: 'ref-zoom',
                      label: 'Original',
                      color: '#15803D',
                      strokeWidth: 2,
                      points: audioWaveforms.cleanPts,
                    },
                  ]
                : []),
              {
                id: 'audio-condA',
                label: `${audioBundle.labelA} (SNR ${formatSnrDb(audioBundle.condA.snrDb)} dB)`,
                color: '#175CD3',
                points: audioWaveforms.condAPts,
              },
              {
                id: 'audio-condB',
                label: `${audioBundle.labelB} (SNR ${formatSnrDb(audioBundle.condB.snrDb)} dB)`,
                color: '#B45309',
                dashed: waveformView === 'zoom',
                points: audioWaveforms.condBPts,
              },
            ]}
            testId="inv1-audio-noisy-waveform"
          />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
          barColor="#B45309"
          curveColor="#175CD3"
          testId="inv1-audio-hist-b"
        />
      </div>

      <section
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 space-y-4 shadow-xs"
        data-testid="inv1-audio-noise-comparison-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3EB] pb-3">
          <div>
            <h4 className="text-[17px] font-bold text-[#172B4D]">
              Audio Statistical &amp; Perceptual Comparison (Same Source · Equal Target Variance σ² = {(audioExec.audioNoiseStd * audioExec.audioNoiseStd).toFixed(5)} FS²)
            </h4>
            <p className="text-[14px] text-[#52647A] mt-0.5">
              Independent PRNG streams verify r(n_A, n_B) ={' '}
              <span className="font-mono tabular-nums font-semibold text-[#172B4D]">
                {audioBundle.crossNoiseCorr.toFixed(4)}
              </span>{' '}
              across {audioBundle.condA.cleanSamples.length.toLocaleString()} samples @ {audioBundle.condA.sampleRate} Hz.
            </p>
          </div>
          <span className="font-mono tabular-nums text-[13px] px-2.5 py-1 rounded bg-[#F5F7FA] border border-[#DCE3EB] text-[#172B4D]">
            Seeds: A={audioBundle.seedUsedA} · B={audioBundle.seedUsedB}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[14px]">
          <div className="bg-[#F8FAFC] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#175CD3] text-[15px]">{audioBundle.labelA}</span>
              <span className="font-mono text-[12px] text-[#52647A]">
                {audioBundle.distA === 'gaussian' ? 'Mulberry32 + Box-Muller' : 'Mulberry32 + Inverse-CDF'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[13px] text-[#172B4D]">
              <span>Mean μ̂: {audioBundle.condA.noiseStats.sampleMean.toFixed(5)} FS</span>
              <span>Var σ̂²: {audioBundle.condA.noiseStats.unbiasedVariance.toFixed(5)}</span>
              <span>Noise Power: {audioBundle.condA.noisePower.toFixed(5)} FS²</span>
              <span>SNR: {formatSnrDb(audioBundle.condA.snrDb)} dB</span>
              <span>
                Kurtosis: {(audioBundle.condA.noiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
                {audioBundle.condA.noiseStats.excessKurtosis.toFixed(3)})
              </span>
              <span>Clipped: {audioBundle.condA.clippedCount.toLocaleString()} samp</span>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#B45309] text-[15px]">{audioBundle.labelB}</span>
              <span className="font-mono text-[12px] text-[#52647A]">
                {audioBundle.distB === 'gaussian' ? 'Mulberry32 + Box-Muller' : 'Mulberry32 + Inverse-CDF'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[13px] text-[#172B4D]">
              <span>Mean μ̂: {audioBundle.condB.noiseStats.sampleMean.toFixed(5)} FS</span>
              <span>Var σ̂²: {audioBundle.condB.noiseStats.unbiasedVariance.toFixed(5)}</span>
              <span>Noise Power: {audioBundle.condB.noisePower.toFixed(5)} FS²</span>
              <span>SNR: {formatSnrDb(audioBundle.condB.snrDb)} dB</span>
              <span>
                Kurtosis: {(audioBundle.condB.noiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
                {audioBundle.condB.noiseStats.excessKurtosis.toFixed(3)})
              </span>
              <span>Clipped: {audioBundle.condB.clippedCount.toLocaleString()} samp</span>
            </div>
          </div>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[14px] text-[#334155] leading-relaxed">
          <strong className="text-[#172B4D]">Why Equal-Variance Gaussian &amp; Uniform Noise Sound Nearly Identical:</strong>{' '}
          When noise variance σ² matches ({(audioExec.audioNoiseStd * audioExec.audioNoiseStd).toFixed(5)} FS²) and samples are white (ρ[1] ≈ 0), both distributions deliver identical average noise power P_n = μ² + σ², flat white PSD (2σ²/f_s), and essentially identical SNR. Inside the ear, cochlear critical-band filters integrate energy across many consecutive samples, causing the local envelope to approach Gaussian via the Central Limit Theorem and masking the fourth-moment kurtosis difference (3.00 vs 1.80). Subtle differences emerge mainly near full-scale ±1.0 FS headroom: Gaussian generates rare outer spikes (&gt; ±1.732σ) that trigger slightly more clipping, while Uniform places slightly more mass in the ±[1.2σ, 1.732σ] band—so neither distribution is universally louder or more audible.
        </div>
      </section>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl px-4 py-3 text-[16px]">
          <span className="text-[#172B4D] font-semibold">
            STFT Time-Frequency Spectrogram Comparison
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSpecCompareTarget('condA')}
              className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
                specCompareTarget === 'condA'
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
              }`}
            >
              Compare {audioBundle.labelA}
            </button>
            <button
              type="button"
              onClick={() => setSpecCompareTarget('condB')}
              className={`px-3.5 py-2 rounded-lg text-[15px] font-semibold transition-colors ${
                specCompareTarget === 'condB'
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'bg-[#FFFFFF] text-[#52647A] border border-[#DCE3EB] hover:text-[#172B4D]'
              }`}
            >
              Compare {audioBundle.labelB}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <SpectrogramCanvas
            title="Original Clean Audio Spectrogram"
            spectrogram={audioBundle.cleanSpectrogram}
            height={210}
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
            height={210}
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
      className="flex flex-wrap items-center gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-2"
      onKeyDown={(e) => {
        const order: ApplicationMode[] = ['audio', 'medical'];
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
        id="inv1-tab-audio"
        type="button"
        role="tab"
        aria-selected={appMode === 'audio'}
        onClick={() => setAppMode('audio')}
        className={`px-4 py-2.5 rounded-lg text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'audio'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        1. Generate Noise and Listen to It
      </button>
      <button
        id="inv1-tab-medical"
        type="button"
        role="tab"
        aria-selected={appMode === 'medical'}
        onClick={() => setAppMode('medical')}
        className={`px-4 py-2.5 rounded-lg text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'medical'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        2. Electronic &amp; Sensor Disturbances
      </button>
      <span className="ml-auto text-[15px] text-[#52647A] px-2 hidden xl:inline">
        {appMode === 'audio'
          ? 'Clean audio synthesis, adjustable random noise, playback & spectrogram'
          : 'Electronic noise & measurement disturbances (synthetic sensor model)'}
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
      : audioCtrl.status === 'running'
        ? (
            <RunningResultsBanner
              runNumber={audioCtrl.runNumber}
              label="Running audio synthesis & STFT spectrogram in Web Worker..."
              onCancel={handleCancelOrRevertAudio}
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
        audioFundamentalHz: audioExec.audioFundamentalHz,
        audioSignalAmp: audioExec.audioSignalAmp,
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

  const resultsEvidence: ResultsEvidenceData = useMemo(() => {
    if (appMode === 'medical') {
      const peakA = Math.max(
        Math.abs(medicalData.condA.noiseStats.min),
        Math.abs(medicalData.condA.noiseStats.max),
      );
      const peakB = Math.max(
        Math.abs(medicalData.condB.noiseStats.min),
        Math.abs(medicalData.condB.noiseStats.max),
      );
      const nEff = medExec.medCorrelated
        ? Math.round((medExec.medSamples * (1 - 0.78)) / (1 + 0.78))
        : medExec.medSamples;

      return {
        items: [
          {
            metric: 'Total Sensor RMSE & Calibration Offset',
            measuredValue: `Cond A: ${medicalData.condA.rmse.toFixed(4)} mV · Cond B: ${medicalData.condB.rmse.toFixed(4)} mV (offset ${medExec.medOffset.toFixed(2)} mV)`,
            whatItMeasures:
              'Combined root-mean-square voltage error relative to the clean 100 Hz synthetic test wave via [[math:\\text{RMSE} = \\sqrt{\\mu^2 + \\sigma^2}]].',
            whatChangedAndWhy:
              medExec.medOffset !== 0
                ? `A calibration bias of ${medExec.medOffset.toFixed(2)} mV shifted every sample and pushed RMSE well above the random noise spread (${medExec.medNoiseStd.toFixed(2)} mV).`
                : `With DC bias at 0.00 mV, RMSE stayed closely aligned with the random noise standard deviation (${medExec.medNoiseStd.toFixed(2)} mV).`,
            engineeringMeaning:
              'Steady offset bias must be calibrated out first because random smoothing does not remove a fixed bias.',
          },
          {
            metric: 'Peak Excursion & Distribution Tail',
            measuredValue: `Cond A max |e|: ${peakA.toFixed(4)} mV · Cond B max |e|: ${peakB.toFixed(4)} mV`,
            whatItMeasures:
              'Worst-case instantaneous voltage spike in this sample window compared with the Uniform cap [[math:\\pm\\sqrt{3}\\,\\sigma]] = ±' +
              `${(Math.sqrt(3) * medExec.medNoiseStd).toFixed(3)} mV.`,
            whatChangedAndWhy:
              medExec.medComparisonMode === 'dist'
                ? 'Gaussian noise occasionally jumps into rare outer-tail spikes past ±1.732σ, whereas Uniform noise is strictly bounded inside the box.'
                : `Even with the same distribution, two random seeds (${medExec.seedA} vs ${medExec.seedB}) create different peak spikes (inter-run RMS = ${medicalData.interRunRms.toFixed(4)} mV).`,
            engineeringMeaning:
              'Knowing only σ is not enough to size voltage headroom or alarm thresholds—you must inspect the histogram shape.',
          },
          {
            metric: 'Sensor SNR & Effective Independent Samples',
            measuredValue: `Cond A SNR: ${medicalData.condA.snrDb.toFixed(2)} dB · N_eff ≈ ${nEff} / ${medExec.medSamples}`,
            whatItMeasures:
              'Signal-to-noise ratio [[math:\\text{SNR}_{\\text{dB}} = 10\\log_{10}(P_s / P_n)]] plus effective independent sample count under AR(1) correlation.',
            whatChangedAndWhy: medExec.medCorrelated
              ? `Turning on AR(1) noise (a = 0.78) links neighbors together, cutting effective independent readings from ${medExec.medSamples} down to ≈ ${nEff} via [[math:N_{\\text{eff}} \\approx N\\frac{1-a}{1+a}]].`
              : `With white noise (a = 0), all ${medExec.medSamples} readings provide independent information (Cond B SNR = ${medicalData.condB.snrDb.toFixed(2)} dB).`,
            engineeringMeaning:
              'Slow correlated sensor drift reduces how much simple frame averaging helps unless offset or low-frequency drift is handled.',
          },
        ],
        canConclude: [
          `At [[math:\\sigma = ${medExec.medNoiseStd.toFixed(2)}\\text{ mV}]], total voltage error is [[math:\\text{RMSE} = ${medicalData.condA.rmse.toFixed(4)}\\text{ mV}]] (${medicalData.condA.snrDb.toFixed(1)} dB SNR) for ${medicalData.labelA} and ${medicalData.condB.rmse.toFixed(4)} mV for ${medicalData.labelB}.`,
          'Steady calibration bias adds to total error as [[math:\\mu^2 + \\sigma^2]], so zeroing offset removes deterministic error across every sample.',
          'Gaussian and Uniform noise with identical mean and variance still produce visibly different peak excursions and histogram tails.',
        ],
        cannotConclude: [
          'Cannot make any real clinical, ECG, or patient health conclusion—the reference is a synthetic 100 Hz multi-tone wave.',
          'Cannot guarantee a future hardware capture has the exact same max spike because one finite seed is only a single random realization.',
          'Cannot assume zero sample mean guarantees small noise jitter; large positive and negative noise spikes cancel in the average.',
        ],
      };
    }

    const peakAudioA = Math.max(
      Math.abs(audioBundle.condA.noiseStats.min),
      Math.abs(audioBundle.condA.noiseStats.max),
    );
    const peakAudioB = Math.max(
      Math.abs(audioBundle.condB.noiseStats.min),
      Math.abs(audioBundle.condB.noiseStats.max),
    );

    return {
      items: [
        {
          metric: 'Audio Clarity (Measured vs Expected SNR)',
          measuredValue: `Cond A: ${formatSnrDb(audioBundle.condA.snrDb)} dB · Cond B: ${formatSnrDb(audioBundle.condB.snrDb)} dB (Target: ${formatSnrDb(audioBundle.condA.expectedSnrDb)} dB)`,
          whatItMeasures:
            'How cleanly the audio signal stands above added noise power [[math:P_n = \\mu^2 + \\sigma^2]].',
          whatChangedAndWhy:
            audioExec.audioNoiseStd === 0 && audioExec.audioNoiseMean === 0
              ? 'With noise spread σ = 0 and bias μ = 0, no noise was added so SNR approaches clean baseline.'
              : `Setting σ = ${audioExec.audioNoiseStd.toFixed(2)} FS and mean μ = ${audioExec.audioNoiseMean.toFixed(2)} FS sets noise power near ${(audioExec.audioNoiseStd ** 2 + audioExec.audioNoiseMean ** 2).toFixed(4)} FS².`,
          engineeringMeaning:
            'Lowering noise σ or removing DC bias immediately raises SNR and keeps faint audio details audible.',
        },
        {
          metric: 'Lag-1 Noise Correlation ρ[1]',
          measuredValue: `Cond A: ${audioBundle.condA.lag1Correlation.toFixed(4)} · Cond B: ${audioBundle.condB.lag1Correlation.toFixed(4)}`,
          whatItMeasures:
            'Sample-to-sample correlation [[math:\\rho[1]]] separating bright white hiss (near 0) from heavy low-frequency AR(1) rumble (near a).',
          whatChangedAndWhy:
            audioBundle.corrB && !audioBundle.corrA
              ? `Condition B uses AR(1) coefficient a = ${audioExec.audioArCoef.toFixed(2)}, raising neighbor correlation to ${audioBundle.condB.lag1Correlation.toFixed(3)} while Condition A stays memoryless (${audioBundle.condA.lag1Correlation.toFixed(3)}).`
              : `Both channels share similar memory structure (ρ[1] ≈ ${audioBundle.condB.lag1Correlation.toFixed(3)}) with variance near ${(audioExec.audioNoiseStd ** 2).toFixed(4)} FS².`,
          engineeringMeaning:
            'Two audio tracks with identical dB SNR can sound very different—one hisses across highs while the other rumbles in bass.',
        },
        {
          metric: 'Peak Noise Excursion & Headroom Risk',
          measuredValue: `Cond A peak: ${peakAudioA.toFixed(4)} FS · Cond B peak: ${peakAudioB.toFixed(4)} FS`,
          whatItMeasures:
            'Largest single noise sample amplitude against full-scale (±1.0 FS) headroom.',
          whatChangedAndWhy:
            audioExec.audioComparisonMode === 'dist'
              ? `Gaussian noise reaches larger random spikes outside [[math:\\pm\\sqrt{3}\\sigma = \\pm${(Math.sqrt(3) * audioExec.audioNoiseStd).toFixed(3)}]] FS than Uniform noise of equal variance.`
              : `Two seeds (${audioExec.seedA} vs ${audioExec.seedB}) or correlation choices reshape local waveform peaks at constant noise power.`,
          engineeringMeaning:
            'Audio headroom design must plan for rare Gaussian peaks plus any DC offset to prevent harsh digital clipping.',
        },
      ],
      canConclude: [
        `For "${audioBundle.sourceLabel}" over ${audioBundle.condA.cleanSamples.length.toLocaleString()} samples, noise power [[math:\\mu^2 + \\sigma^2]] directly sets measured SNR (${formatSnrDb(audioBundle.condA.snrDb)} dB vs ${formatSnrDb(audioBundle.condB.snrDb)} dB).`,
        `Equal-variance audio noise can still have completely different character: white noise has [[math:\\rho[1] \\approx 0]] (flat hiss), while AR(1) noise tracks [[math:\\rho[1] \\approx a]].`,
        'STFT spectrograms visually confirm whether added noise smears energy evenly across all frequencies (white) or piles it into bass frequencies (AR(1)).',
      ],
      cannotConclude: [
        'Cannot claim dB SNR alone tells you how pleasant or distracting noise sounds—listen to white hiss vs AR(1) rumble directly.',
        'Cannot judge subtle spectral differences from a single decimated waveform plot without checking histograms and spectrograms.',
        'Cannot treat synthetic mono 16 kHz processing as a physical speaker, room-acoustics, or human psychoacoustic loudness model.',
      ],
    };
  }, [appMode, medExec, medicalData, audioExec, audioBundle]);

  const finalAnswer: FinalInvestigationAnswerData = useMemo(() => {
    if (appMode === 'medical') {
      const peakA = Math.max(
        Math.abs(medicalData.condA.noiseStats.min),
        Math.abs(medicalData.condA.noiseStats.max),
      );
      const peakB = Math.max(
        Math.abs(medicalData.condB.noiseStats.min),
        Math.abs(medicalData.condB.noiseStats.max),
      );
      return {
        question:
          'How can random signal analysis help engineers tell steady sensor bias, random jitter, and occasional voltage spikes apart?',
        whatWeDid: `We added controlled noise ([[math:\\sigma = ${medExec.medNoiseStd.toFixed(2)}\\text{ mV}]], DC bias [[math:\\mu = ${medExec.medOffset.toFixed(2)}\\text{ mV}]]) to ${medExec.medSamples} samples of a clean 100 Hz synthetic test wave and compared ${medicalData.labelA} against ${medicalData.labelB}.`,
        whatWeObserved: `${medicalData.labelA} measured mean = ${medicalData.condA.noiseStats.sampleMean.toFixed(3)} mV, RMSE = ${medicalData.condA.rmse.toFixed(4)} mV, max spike = ${peakA.toFixed(3)} mV (${medicalData.condA.snrDb.toFixed(1)} dB SNR); ${medicalData.labelB} measured RMSE = ${medicalData.condB.rmse.toFixed(4)} mV and max spike = ${peakB.toFixed(3)} mV.`,
        whyItHappened:
          medExec.medComparisonMode === 'dist'
            ? 'Total error obeys [[math:\\text{RMSE} = \\sqrt{\\mu^2 + \\sigma^2}]], so offset bias shifts all samples while Gaussian tails reach rare outer spikes beyond Uniform bounds [[math:\\pm\\sqrt{3}\\sigma]].'
            : `Changing the random seed creates a unique waveform path (inter-run RMS = ${medicalData.interRunRms.toFixed(4)} mV) while obeying the same underlying probability rule.`,
        whatResultsMean:
          'Two noise processes can have identical mean and variance yet require different spike headroom—and a non-zero mean signals calibration offset rather than random fluctuation.',
        recommendation:
          medExec.medOffset !== 0
            ? `Zero out the ${medExec.medOffset.toFixed(2)} mV DC calibration bias first, then keep Gaussian spike margin (at least 3σ) in alarm thresholds.`
            : 'Monitor both sample mean (offset check) and histogram tails (spike check), and allow extra headroom when noise follows a Gaussian curve.',
        limitations:
          'Uses a synthetic 100 Hz test signal (not real clinical patient recordings) over a single finite window without physical front-end analog filtering.',
        finalConclusion: `Random signal analysis cleanly separates deterministic calibration offset (${medExec.medOffset.toFixed(2)} mV) from zero-mean random spread (${medExec.medNoiseStd.toFixed(2)} mV) and proves via histogram shape and peak spikes (${peakA.toFixed(3)} vs ${peakB.toFixed(3)} mV) why mean and variance alone do not capture spike risk.`,
        supportingFormulaLatex: String.raw`\text{RMSE} = \sqrt{\mu_{\text{bias}}^2 + \sigma_{\text{noise}}^2}, \qquad |e_{\text{unif}}| \le \sqrt{3}\,\sigma`,
        supportingFormulaCaption: 'Total error combines DC calibration bias and random noise power; Uniform spikes stay bounded.',
      };
    }

    return {
      question:
        'Why do two corrupted audio tracks with the same SNR in dB still sound and behave differently?',
      whatWeDid: `We corrupted "${audioBundle.sourceLabel}" (${audioBundle.condA.cleanSamples.length.toLocaleString()} samples @ ${audioBundle.condA.sampleRate} Hz) under ${audioBundle.labelA} and ${audioBundle.labelB} with noise std [[math:\\sigma = ${audioExec.audioNoiseStd.toFixed(2)}]] FS and bias [[math:\\mu = ${audioExec.audioNoiseMean.toFixed(2)}]] FS.`,
      whatWeObserved: `${audioBundle.labelA} achieved ${formatSnrDb(audioBundle.condA.snrDb)} dB SNR (lag-1 ρ[1] = ${audioBundle.condA.lag1Correlation.toFixed(3)}), while ${audioBundle.labelB} measured ${formatSnrDb(audioBundle.condB.snrDb)} dB SNR (lag-1 ρ[1] = ${audioBundle.condB.lag1Correlation.toFixed(3)}).`,
      whyItHappened:
        'Total noise power [[math:\\mu^2 + \\sigma^2]] sets overall SNR, but probability shape controls peak spikes and AR(1) correlation [[math:\\rho[1] \\approx a]] shifts energy between flat high hiss and smooth low bass rumble.',
      whatResultsMean:
        'A single loudness or dB SNR number cannot predict clipping spikes or tonal hiss vs bass masking without checking amplitude histograms, lag correlation, and spectrograms.',
      recommendation:
        'Keep DC offset μ at 0.00 FS, monitor peak headroom for Gaussian spikes, and inspect spectrogram energy concentration when selecting denoising filters.',
      limitations:
        'Demonstrates controlled mono baseband noise additions at ≤ 24 kHz rather than acoustic room reverberation or human loudness weighting.',
      finalConclusion: `Our simulation confirms SNR (${formatSnrDb(audioBundle.condA.snrDb)} dB vs ${formatSnrDb(audioBundle.condB.snrDb)} dB) tracks noise power, while histogram tails and lag-1 correlation (${audioBundle.condA.lag1Correlation.toFixed(3)} vs ${audioBundle.condB.lag1Correlation.toFixed(3)}) explain audible differences in hiss, rumble, and clipping risk.`,
      supportingFormulaLatex: String.raw`\text{SNR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{\mu^2 + \sigma^2}\right), \qquad \rho[1] \approx a`,
      supportingFormulaCaption: 'Average noise power sets SNR, while AR(1) parameter a governs sound color.',
    };
  }, [appMode, medExec, medicalData, audioExec, audioBundle]);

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
        appMode === 'medical'
          ? 'This is a teaching simulation using a synthetic test wave to study sensor noise—it never reads real patients or gives medical advice.'
          : 'Audio analysis works on mono clips (up to 8 s, 24 kHz) and keeps your original sound untouched. Switch to Tab 2 anytime for the voltage sensor lab.'
      }
      applicationTitleOverride={
        appMode === 'audio' ? 'Generate Noise and Listen to It' : spec.applicationTitle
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
      executedSettingsSummary={
        appMode === 'medical'
          ? `Mode: ${medExec.medComparisonMode} · Model A: ${medExec.medDistA} · σ = ${medExec.medNoiseStd.toFixed(2)} mV · Offset = ${medExec.medOffset.toFixed(2)} mV · N = ${medExec.medSamples} · ${medExec.medCorrelated ? 'AR(1) a=0.78' : 'White'} · Seeds ${medExec.seedA}/${medExec.seedB}`
          : `Source: ${audioBundle.sourceLabel} · Compare: ${audioExec.audioComparisonMode} · Model: ${audioExec.audioNoiseChoice} · σ = ${audioExec.audioNoiseStd.toFixed(2)} FS · μ = ${audioExec.audioNoiseMean.toFixed(2)} FS · N = ${audioBundle.condA.cleanSamples.length.toLocaleString()} · Seeds ${audioExec.seedA}/${audioExec.seedB}`
      }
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
                  ? `Condition A adds ${medExec.medDistA} noise (spread [[math:\\sigma = ${medExec.medNoiseStd.toFixed(2)}]] mV), while Condition B adds ${medExec.medDistA === 'gaussian' ? 'uniform' : 'gaussian'} noise with the exact same spread [[math:\\sigma]].`
                  : `Both conditions use ${medExec.medDistA} noise with the same average and spread, changing only the random seed (${medExec.seedA} vs ${medExec.seedB}).`,
              whyItChanged:
                medExec.medComparisonMode === 'dist'
                  ? 'Even when average power ([[math:\\sigma^2]]) matches, Gaussian noise can jump into big rare spikes, whereas Uniform noise stays trapped inside [[math:\\pm\\sqrt{3}\\,\\sigma]].'
                  : `Different seeds generate different moment-by-moment random wiggle (difference = ${medicalData.interRunRms.toFixed(4)} mV), even though their overall histograms look alike.`,
              mathProperty:
                'Total error combines steady shift and random spread: [[math:\\text{RMSE} = \\sqrt{\\mu^2 + \\sigma^2}]]. Knowing only mean and variance does not tell you the maximum spike size—you need the distribution shape too.',
              engineeringConclusion:
                'Engineers must zero out steady calibration offsets ([[math:\\mu]]) before worrying about random jitter, and plan for rare large spikes whenever sensor noise is Gaussian.',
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
                  ? `Condition A adds ${audioBundle.distA} noise (shift = ${audioExec.audioNoiseMean.toFixed(2)}, spread = ${audioExec.audioNoiseStd.toFixed(2)}, seed ${audioBundle.seedUsedA}) to "${audioBundle.sourceLabel}", while Condition B adds ${audioBundle.distB} noise at equal variance (seed ${audioBundle.seedUsedB}, cross-corr r = ${audioBundle.crossNoiseCorr.toFixed(3)}).`
                  : audioExec.audioComparisonMode === 'realization'
                    ? `Both tracks add ${audioExec.audioNoiseChoice} noise at equal strength ([[math:\\sigma = ${audioExec.audioNoiseStd.toFixed(2)}]]), changing only the random seed (${audioExec.seedA} vs ${audioExec.seedB}).`
                    : `Condition A adds hiss-like white ${audioBundle.distA} noise, while Condition B adds smooth AR(1) noise (a = ${audioExec.audioArCoef.toFixed(2)}) at the same overall loudness.`,
              whyItChanged:
                audioExec.audioComparisonMode === 'dist'
                  ? 'Both tracks carry identical average noise power (P_n = μ² + σ²) and flat white spectra, so cochlear critical-band averaging makes them sound nearly indistinguishable even though kurtosis differs clearly (excess ≈ 0.0 vs -1.2) and Gaussian tails clip slightly earlier near ±1.0 FS.'
                  : audioExec.audioComparisonMode === 'realization'
                    ? 'A seed acts like a recipe ID: the same seed always plays back the exact same noise, while a new seed creates a fresh random wave with the same loudness.'
                    : `AR(1) memory ties neighboring samples together (lag-1 link = ${audioBundle.condB.lag1Correlation.toFixed(3)} vs ${audioBundle.condA.lag1Correlation.toFixed(3)}), making the noise sound darker and heavier in low frequencies.`,
              mathProperty:
                'Total added noise power equals [[math:\\mu^2 + \\sigma^2]], so SNR depends on variance rather than marginal distribution shape, while kurtosis [[math:\\kappa_{\\text{ex}}]] distinguishes Gaussian (0.0) from Uniform (-1.2).',
              engineeringConclusion:
                'White Gaussian and Uniform noise sound nearly identical at equal variance because auditory filtering averages local samples (CLT) and responds mainly to noise power and temporal correlation rather than kurtosis.',
              whatToInvestigateNext:
                'Switch Comparison Mode to "White vs AR(1) Memory" and listen to both tracks to hear how temporal correlation changes sound color much more dramatically than distribution shape.',
              whatEngineerShouldDo:
                'Use distribution histograms and kurtosis to verify clipping headroom, and use temporal correlation (ACF/PSD) when diagnosing audible hiss vs bass rumble.',
            }
      }
      interpretationText={
        appMode === 'medical'
          ? `Over ${medExec.medSamples} samples ([[math:\\sigma = ${medExec.medNoiseStd.toFixed(2)}]] mV), Cond A had RMSE = ${medicalData.condA.rmse.toFixed(4)} mV (SNR ${medicalData.condA.snrDb.toFixed(1)} dB) and Cond B had RMSE = ${medicalData.condB.rmse.toFixed(4)} mV (SNR ${medicalData.condB.snrDb.toFixed(1)} dB). Notice how Gaussian noise can exceed the Uniform cap of ±${(Math.sqrt(3) * medExec.medNoiseStd).toFixed(3)} mV.`
          : `Across ${audioBundle.condA.cleanSamples.length.toLocaleString()} samples of "${audioBundle.sourceLabel}", Cond A measured SNR = ${formatSnrDb(audioBundle.condA.snrDb)} dB and Cond B measured SNR = ${formatSnrDb(audioBundle.condB.snrDb)} dB.`
      }
      directAnswerText={`Two random signals can share the exact same mean (${thExec.thMean.toFixed(2)}) and variance (${thExec.thVariance.toFixed(2)}) yet act very differently: Gaussian noise packs near the middle with occasional huge spikes, while Uniform noise stays strictly flat inside [[math:\\pm\\sqrt{3}\\,\\sigma]]. Running two different seeds creates two unique waveforms (RMS difference = ${theoreticalData.realizationRmsDiff.toFixed(3)}) that still follow the same overall rule.`}
    />
  );
};
