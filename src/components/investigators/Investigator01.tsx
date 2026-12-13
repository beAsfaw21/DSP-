import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, RotateCcw } from 'lucide-react';
import { simulateMedicalSensor } from '../../applications/models';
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
import { decodeUploadedAudioFile, downloadBlob, formatBytes } from '../../utils/mediaBrowser';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AudioPlayerBar, AudioTrackInput } from '../multimedia/AudioPlayerBar';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { SpectrogramCanvas } from '../multimedia/SpectrogramCanvas';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';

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

interface AudioSimulationBundle {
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

export const Investigator01: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  // Active Real-World Application switcher (Medical Sensor vs Audio Lab)
  const [appMode, setAppMode] = useState<ApplicationMode>('medical');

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

  // Real-world Audio Signal Generation & Analysis state
  const [audioSourceMode, setAudioSourceMode] = useState<AudioSourceMode>('harmonic');
  const [audioDurationSec, setAudioDurationSec] = useState(DEFAULT_AUDIO_DURATION_SEC);
  const [uploadedAudio, setUploadedAudio] = useState<AudioBufferData | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const [audioComparisonMode, setAudioComparisonMode] = useState<AudioComparisonMode>('dist');
  const [audioNoiseChoice, setAudioNoiseChoice] = useState<AudioNoiseChoice>('gaussian');
  const [audioArCoef, setAudioArCoef] = useState(0.78);
  const [audioNoiseStd, setAudioNoiseStd] = useState(0.12);
  const [audioNoiseMean, setAudioNoiseMean] = useState(0.0);
  const [audioSampleCount, setAudioSampleCount] = useState(
    Math.round(DEFAULT_AUDIO_SAMPLE_RATE * DEFAULT_AUDIO_DURATION_SEC),
  );
  const [waveformView, setWaveformView] = useState<'full' | 'zoom'>('full');
  const [specCompareTarget, setSpecCompareTarget] = useState<'condA' | 'condB'>('condA');
  const [audioProcessing, setAudioProcessing] = useState(false);
  const [audioWorkerError, setAudioWorkerError] = useState<string | null>(null);

  // Active clean audio source (immutable Float32Array)
  const activeAudioSource = useMemo<AudioBufferData>(() => {
    if (audioSourceMode === 'uploaded' && uploadedAudio) {
      return uploadedAudio;
    }
    const preset: SyntheticAudioPreset =
      audioSourceMode === 'uploaded' ? 'harmonic' : audioSourceMode;
    return generateSyntheticAudio(preset, DEFAULT_AUDIO_SAMPLE_RATE, audioDurationSec, seedA);
  }, [audioSourceMode, uploadedAudio, audioDurationSec, seedA]);

  // Keep sample count within active audio source bounds
  const effectiveSampleCount = Math.max(
    Math.min(1000, activeAudioSource.samples.length),
    Math.min(audioSampleCount, activeAudioSource.samples.length, MEDIA_LIMITS.audio.maxSamples),
  );

  // Synchronous initial audio state for instantaneous first render
  const [audioBundle, setAudioBundle] = useState<AudioSimulationBundle>(() => {
    const initialSource = generateSyntheticAudio(
      'harmonic',
      DEFAULT_AUDIO_SAMPLE_RATE,
      DEFAULT_AUDIO_DURATION_SEC,
      101,
    );
    const condA = applyAudioNoise(initialSource, {
      distribution: 'gaussian',
      mean: 0,
      noiseStd: 0.12,
      correlated: false,
      correlationA: 0.78,
      seed: 101,
      maxSamples: initialSource.samples.length,
    });
    const condB = applyAudioNoise(initialSource, {
      distribution: 'uniform',
      mean: 0,
      noiseStd: 0.12,
      correlated: false,
      correlationA: 0.78,
      seed: 101,
      maxSamples: initialSource.samples.length,
    });
    return {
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

  const executeAudioSimulation = useCallback(async () => {
    const reqId = ++runSeqRef.current;
    setAudioProcessing(true);
    setAudioWorkerError(null);

    let distA: NoiseDistribution = audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
    let distB: NoiseDistribution = distA;
    let corrA = audioNoiseChoice === 'correlated';
    let corrB = corrA;
    let seedForB = seedA;
    let labelA = '';
    let labelB = '';

    if (audioComparisonMode === 'dist') {
      distA = audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
      distB = distA === 'gaussian' ? 'uniform' : 'gaussian';
      corrA = false;
      corrB = false;
      seedForB = seedA;
      labelA = `Cond A (${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      labelB = `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
    } else if (audioComparisonMode === 'realization') {
      distA = audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
      distB = distA;
      corrA = audioNoiseChoice === 'correlated';
      corrB = corrA;
      seedForB = seedB;
      labelA = `Cond A (Seed ${seedA})`;
      labelB = `Cond B (Seed ${seedB})`;
    } else {
      distA = audioNoiseChoice === 'uniform' ? 'uniform' : 'gaussian';
      distB = distA;
      corrA = false;
      corrB = true;
      seedForB = seedA;
      labelA = `Cond A (White ${distA === 'gaussian' ? 'Gaussian' : 'Uniform'})`;
      labelB = `Cond B (AR(1) a=${audioArCoef.toFixed(2)})`;
    }

    try {
      const [condA, condB] = await Promise.all([
        runAudioNoiseAsync(activeAudioSource, {
          distribution: distA,
          mean: audioNoiseMean,
          noiseStd: audioNoiseStd,
          correlated: corrA,
          correlationA: audioArCoef,
          seed: seedA,
          maxSamples: effectiveSampleCount,
        }),
        runAudioNoiseAsync(activeAudioSource, {
          distribution: distB,
          mean: audioNoiseMean,
          noiseStd: audioNoiseStd,
          correlated: corrB,
          correlationA: audioArCoef,
          seed: seedForB,
          maxSamples: effectiveSampleCount,
        }),
      ]);

      const [cleanSpectrogram, condASpectrogram, condBSpectrogram] = await Promise.all([
        runSpectrogramAsync(condA.cleanSamples, condA.sampleRate, 256, 128),
        runSpectrogramAsync(condA.noisySamples, condA.sampleRate, 256, 128),
        runSpectrogramAsync(condB.noisySamples, condB.sampleRate, 256, 128),
      ]);

      if (runSeqRef.current !== reqId) return;

      setAudioBundle({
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
    } catch (err) {
      if (runSeqRef.current !== reqId) return;
      setAudioWorkerError(
        err instanceof Error ? err.message : 'Audio signal simulation failed.',
      );
    } finally {
      if (runSeqRef.current === reqId) {
        setAudioProcessing(false);
      }
    }
  }, [
    activeAudioSource,
    audioArCoef,
    audioComparisonMode,
    audioNoiseChoice,
    audioNoiseMean,
    audioNoiseStd,
    effectiveSampleCount,
    seedA,
    seedB,
  ]);

  // Run worker computation whenever Audio Lab inputs change while Audio tab is active
  useEffect(() => {
    if (appMode !== 'audio') return;
    void executeAudioSimulation();
  }, [appMode, executeAudioSimulation]);

  const handleAudioFileSelected = async (file: File) => {
    setUploadLoading(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const { audio, notice } = await decodeUploadedAudioFile(file);
      setUploadedAudio(audio);
      setAudioSourceMode('uploaded');
      setAudioSampleCount(audio.samples.length);
      const baseSummary = `Loaded "${file.name}" (${audio.durationSec.toFixed(2)}s · ${audio.sampleRate} Hz mono · ${formatBytes(file.size)}).`;
      setUploadNotice(notice ? `${baseSummary} ${notice}` : baseSummary);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not decode the selected audio file.',
      );
    } finally {
      setUploadLoading(false);
    }
  };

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

    setAudioSourceMode('harmonic');
    setAudioDurationSec(DEFAULT_AUDIO_DURATION_SEC);
    setUploadedAudio(null);
    setUploadError(null);
    setUploadNotice(null);
    setAudioComparisonMode('dist');
    setAudioNoiseChoice('gaussian');
    setAudioArCoef(0.78);
    setAudioNoiseStd(0.12);
    setAudioNoiseMean(0.0);
    setAudioSampleCount(Math.round(DEFAULT_AUDIO_SAMPLE_RATE * DEFAULT_AUDIO_DURATION_SEC));
    setWaveformView('full');
    setSpecCompareTarget('condA');
    setAudioWorkerError(null);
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

    let diffSq = 0;
    for (let i = 0; i < thLength; i++) {
      const d = primarySig[i] - r2Sig[i];
      diffSq += d * d;
    }
    const realizationRmsDiff = Math.sqrt(diffSq / thLength);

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
  }, [thLength, thMean, thVariance, seedA, seedB, thDist]);

  // Real-world Medical Sensor A vs B (preserved intact)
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
      labelA:
        medComparisonMode === 'dist'
          ? `Cond A (${medDistA === 'gaussian' ? 'Gaussian' : 'Uniform'})`
          : `Realization A (Seed ${seedA})`,
      labelB:
        medComparisonMode === 'dist'
          ? `Cond B (${distB === 'gaussian' ? 'Gaussian' : 'Uniform'})`
          : `Realization B (Seed ${seedB})`,
      interRunRms,
    };
  }, [medDistA, medNoiseStd, medOffset, medSamples, medCorrelated, medComparisonMode, seedA, seedB]);

  // Memoized audio tracks so AudioPlayerBar doesn't recreate Object URLs on unrelated renders
  const audioTracks = useMemo<AudioTrackInput[]>(
    () => [
      {
        id: 'orig',
        label: `Original (${activeAudioSource.label})`,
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
    [activeAudioSource.label, audioBundle],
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

  const handleExportAudioJson = () => {
    const payload = {
      investigation: 'Investigator 01 — Audio Signal Generation & Analysis',
      source: {
        label: activeAudioSource.label,
        sampleRateHz: audioBundle.condA.sampleRate,
        analyzedSamples: audioBundle.condA.cleanSamples.length,
        durationSec: audioBundle.condA.durationSec,
      },
      parameters: {
        comparisonMode: audioComparisonMode,
        noiseChoice: audioNoiseChoice,
        targetMean: audioNoiseMean,
        targetStd: audioNoiseStd,
        targetVariance: audioNoiseStd * audioNoiseStd,
        ar1Coefficient: audioArCoef,
        seedA,
        seedB,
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

  // Numerical results table (switched per active application tab)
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
      theoretical:
        medDistA === 'uniform'
          ? (Math.sqrt(3) * medNoiseStd).toFixed(4)
          : `~${(3 * medNoiseStd).toFixed(4)}`,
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

  const audioNumericalRows: NumericalRow[] = [
    {
      metric: 'Noise Sample Mean (vs Target mu)',
      theoretical: audioNoiseMean.toFixed(4),
      conditionA: audioBundle.condA.noiseStats.sampleMean.toFixed(4),
      conditionB: audioBundle.condB.noiseStats.sampleMean.toFixed(4),
      unit: 'FS',
    },
    {
      metric: 'Noise Unbiased Variance (vs Target sigma^2)',
      theoretical: (audioNoiseStd * audioNoiseStd).toFixed(5),
      conditionA: audioBundle.condA.noiseStats.unbiasedVariance.toFixed(5),
      conditionB: audioBundle.condB.noiseStats.unbiasedVariance.toFixed(5),
      unit: 'FS^2',
    },
    {
      metric: 'Noise Sample Std Dev (vs Target sigma)',
      theoretical: audioNoiseStd.toFixed(4),
      conditionA: audioBundle.condA.noiseStats.sampleStd.toFixed(4),
      conditionB: audioBundle.condB.noiseStats.sampleStd.toFixed(4),
      unit: 'FS',
    },
    {
      metric: 'Lag-1 Temporal Noise Correlation rho[1]',
      theoretical:
        audioBundle.corrA || audioBundle.corrB
          ? `${audioBundle.corrA ? audioArCoef.toFixed(2) : '0.00'} / ${audioBundle.corrB ? audioArCoef.toFixed(2) : '0.00'}`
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

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv1-mean" className="text-slate-300">
            Target Mean (mu)
          </label>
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
          <label htmlFor="inv1-var" className="text-slate-300">
            Target Variance (sigma^2)
          </label>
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
          <label htmlFor="inv1-len" className="text-slate-300">
            Sample Length (N)
          </label>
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
          <label htmlFor="inv1-seeda" className="block text-slate-300">
            Seed A
          </label>
          <input
            id="inv1-seeda"
            type="number"
            value={seedA}
            onChange={(e) => setSeedA(Number(e.target.value) || 1)}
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
          sampleMean={
            computeStatistics(thDist === 'gaussian' ? theoreticalData.uSig : theoreticalData.gSig)
              .sampleMean
          }
          theoreticalMean={thMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
        />
      </div>
    </div>
  );

  const medicalApplicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Scenario Comparison Mode</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          <button
            type="button"
            onClick={() => setMedComparisonMode('dist')}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medComparisonMode === 'dist'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Gaussian vs Uniform
          </button>
          <button
            type="button"
            onClick={() => setMedComparisonMode('realization')}
            className={`py-1.5 px-2 rounded text-xs font-medium transition-colors ${
              medComparisonMode === 'realization'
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
          <label htmlFor="med-std" className="text-slate-300">
            Noise Intensity (sigma)
          </label>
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
          <label htmlFor="med-offset" className="text-slate-300">
            Calibration DC Offset
          </label>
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
          <label htmlFor="med-samples" className="text-slate-300">
            Sample Count (N)
          </label>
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
          value={audioSourceMode}
          onChange={(e) => {
            const val = e.target.value as AudioSourceMode;
            setAudioSourceMode(val);
            if (val === 'uploaded' && uploadedAudio) {
              setAudioSampleCount(uploadedAudio.samples.length);
            } else {
              setAudioSampleCount(Math.round(DEFAULT_AUDIO_SAMPLE_RATE * audioDurationSec));
            }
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

      {audioSourceMode !== 'uploaded' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="audio-duration" className="text-slate-300">
              Synthetic Clip Duration (16 kHz)
            </label>
            <span className="font-mono tabular-nums text-cyan-300">
              {audioDurationSec.toFixed(1)} s
            </span>
          </div>
          <input
            id="audio-duration"
            type="range"
            min={0.5}
            max={4.0}
            step={0.5}
            value={audioDurationSec}
            onChange={(e) => {
              const dur = Number(e.target.value);
              setAudioDurationSec(dur);
              setAudioSampleCount(Math.round(DEFAULT_AUDIO_SAMPLE_RATE * dur));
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
              onClick={() => setAudioComparisonMode(mode.id)}
              className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                audioComparisonMode === mode.id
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
          value={audioNoiseChoice}
          onChange={(e) => setAudioNoiseChoice(e.target.value as AudioNoiseChoice)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="gaussian">Gaussian Temporal Noise</option>
          <option value="uniform">Uniform Temporal Noise</option>
          <option value="correlated">Correlated AR(1) Noise</option>
        </select>
      </div>

      {(audioNoiseChoice === 'correlated' || audioComparisonMode === 'correlation') && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="audio-ar-coef" className="text-slate-300">
              AR(1) Correlation Coefficient (a)
            </label>
            <span className="font-mono tabular-nums text-cyan-300">
              {audioArCoef.toFixed(2)}
            </span>
          </div>
          <input
            id="audio-ar-coef"
            type="range"
            min={-0.9}
            max={0.9}
            step={0.05}
            value={audioArCoef}
            onChange={(e) => setAudioArCoef(Number(e.target.value))}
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
            {audioNoiseStd.toFixed(2)} FS
          </span>
        </div>
        <input
          id="audio-noise-std"
          type="range"
          min={0.0}
          max={0.45}
          step={0.01}
          value={audioNoiseStd}
          onChange={(e) => setAudioNoiseStd(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="audio-noise-mean" className="text-slate-300">
            Noise Mean Bias (mu)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {audioNoiseMean.toFixed(2)} FS
          </span>
        </div>
        <input
          id="audio-noise-mean"
          type="range"
          min={-0.2}
          max={0.2}
          step={0.02}
          value={audioNoiseMean}
          onChange={(e) => setAudioNoiseMean(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="audio-sample-count" className="text-slate-300">
            Analysis Sample Count (N)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">
            {effectiveSampleCount.toLocaleString()}
          </span>
        </div>
        <input
          id="audio-sample-count"
          type="range"
          min={Math.min(1000, activeAudioSource.samples.length)}
          max={Math.min(activeAudioSource.samples.length, MEDIA_LIMITS.audio.maxSamples)}
          step={Math.max(250, Math.floor(activeAudioSource.samples.length / 24))}
          value={effectiveSampleCount}
          onChange={(e) => setAudioSampleCount(Number(e.target.value))}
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
            value={seedA}
            onChange={(e) => setSeedA(Number(e.target.value) || 1)}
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
            value={seedB}
            onChange={(e) => setSeedB(Number(e.target.value) || 2)}
            className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => void executeAudioSimulation()}
          disabled={audioProcessing}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 rounded-md hover:bg-cyan-300 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          {audioProcessing ? 'Computing...' : 'Run Simulation'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset
        </button>
        <button
          type="button"
          onClick={handleExportAudioJson}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#080D18] border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          JSON
        </button>
      </div>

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
      {/* Synchronized Audio Playback & WAV Downloads */}
      <AudioPlayerBar tracks={audioTracks} />

      {/* Waveform View Switcher + Plots */}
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
        title={`Original Clean Audio Waveform (${activeAudioSource.label})`}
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

      {/* Amplitude Distribution Histograms + Analytical PDF */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title={`${audioBundle.labelA} Noise Amplitude Distribution`}
          xLabel="Temporal Noise Amplitude (FS)"
          bins={audioBundle.condA.histogram.bins}
          pdfCurve={audioBundle.condA.histogram.pdfCurve}
          sampleMean={audioBundle.condA.noiseStats.sampleMean}
          theoreticalMean={audioNoiseMean}
          testId="inv1-audio-hist-a"
        />
        <HistogramPdfPlot
          title={`${audioBundle.labelB} Noise Amplitude Distribution`}
          xLabel="Temporal Noise Amplitude (FS)"
          bins={audioBundle.condB.histogram.bins}
          pdfCurve={audioBundle.condB.histogram.pdfCurve}
          sampleMean={audioBundle.condB.noiseStats.sampleMean}
          theoreticalMean={audioNoiseMean}
          barColor="#F59E0B"
          curveColor="#06B6D4"
          testId="inv1-audio-hist-b"
        />
      </div>

      {/* STFT Spectrogram Comparison */}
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

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      disclaimer={
        appMode === 'medical'
          ? 'Non-clinical engineering simulation only. The reference curve is a synthetic test waveform used to quantify sensor measurement uncertainty—never actual patient telemetry or medical diagnosis.'
          : 'Audio analysis processes mono signals up to 8 s and 24 kHz (max 20 MB upload) without modifying the original source audio buffer. Medical Sensor Measurement remains available via Tab 1.'
      }
      applicationTitleOverride={
        appMode === 'medical'
          ? spec.applicationTitle
          : 'Audio Signal Generation & Analysis'
      }
      applicationHeaderSlot={switcherHeader}
      theoreticalControls={theoreticalControls}
      theoreticalPlots={theoreticalPlots}
      applicationControls={
        appMode === 'medical' ? medicalApplicationControls : audioApplicationControls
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
            }
          : {
              whatChanged:
                audioComparisonMode === 'dist'
                  ? `Condition A injects ${audioBundle.distA} temporal noise (mu = ${audioNoiseMean.toFixed(2)}, sigma = ${audioNoiseStd.toFixed(2)}) into "${activeAudioSource.label}" while Condition B injects ${audioBundle.distB} noise with matched theoretical moments.`
                  : audioComparisonMode === 'realization'
                    ? `Both conditions inject ${audioNoiseChoice} noise into "${activeAudioSource.label}" with identical target mean (${audioNoiseMean.toFixed(2)}) and std (${audioNoiseStd.toFixed(2)}), changing only the PRNG seed (${seedA} vs ${seedB}).`
                    : `Condition A injects memoryless white ${audioBundle.distA} noise while Condition B injects temporally correlated AR(1) noise (a = ${audioArCoef.toFixed(2)}) at matched marginal variance (${(audioNoiseStd * audioNoiseStd).toFixed(5)}).`,
              whyItChanged:
                audioComparisonMode === 'dist'
                  ? 'Gaussian noise spreads extreme amplitude spikes into unbounded tails, whereas Uniform noise confines every perturbation strictly to [mu - sqrt(3)*sigma, mu + sqrt(3)*sigma].'
                  : audioComparisonMode === 'realization'
                    ? 'Deterministic seeded draws guarantee reproducible results for each seed, while independent seeds yield distinct instantaneous noise waveforms around the same statistical distribution.'
                    : 'AR(1) filtering concentrates noise energy across adjacent samples (measured lag-1 rho = ' +
                      audioBundle.condB.lag1Correlation.toFixed(3) +
                      ' vs white ' +
                      audioBundle.condA.lag1Correlation.toFixed(3) +
                      '), coloring its audible timbre and spectrogram floor.',
              mathProperty:
                'Total expected additive noise power is E[n^2] = mu^2 + sigma^2, yielding Expected SNR = 10*log10(P_signal / (mu^2 + sigma^2)); finite-N sample mean and unbiased variance fluctuate around (mu, sigma^2) with error scaling as 1/sqrt(N).',
              engineeringConclusion:
                'Auditory perception and spectrogram floors respond not only to SNR in dB, but also to temporal correlation and tail distribution: uniform quantization error is strictly bounded, while Gaussian and positive AR(1) noise reshape peak transients and low-frequency hiss.',
            }
      }
      interpretationText={
        appMode === 'medical'
          ? `With N = ${medSamples} samples and sigma = ${medNoiseStd.toFixed(2)} mV, Condition A measured noise variance = ${medicalData.condA.noiseStats.unbiasedVariance.toFixed(4)} mV^2 (RMSE = ${medicalData.condA.rmse.toFixed(4)} mV, SNR = ${medicalData.condA.snrDb.toFixed(2)} dB), while Condition B measured variance = ${medicalData.condB.noiseStats.unbiasedVariance.toFixed(4)} mV^2 (RMSE = ${medicalData.condB.rmse.toFixed(4)} mV). Notice that the observed peak noise deviation in Gaussian mode routinely exceeds the Uniform cap of +/- ${(Math.sqrt(3) * medNoiseStd).toFixed(3)} mV.`
          : `Analyzing N = ${audioBundle.condA.cleanSamples.length.toLocaleString()} mono samples (${audioBundle.condA.sampleRate} Hz) of "${activeAudioSource.label}": Condition A achieved sample noise mean = ${audioBundle.condA.noiseStats.sampleMean.toFixed(4)}, unbiased variance = ${audioBundle.condA.noiseStats.unbiasedVariance.toFixed(5)}, and measured SNR = ${formatSnrDb(audioBundle.condA.snrDb)} dB (expected ${formatSnrDb(audioBundle.condA.expectedSnrDb)} dB). Condition B achieved sample mean = ${audioBundle.condB.noiseStats.sampleMean.toFixed(4)}, variance = ${audioBundle.condB.noiseStats.unbiasedVariance.toFixed(5)}, and measured SNR = ${formatSnrDb(audioBundle.condB.snrDb)} dB.`
      }
      directAnswerText={`Gaussian and uniform signals with matched mean (${thMean.toFixed(2)}) and variance (${thVariance.toFixed(2)}) differ in probability density shape and tail support: Gaussian noise concentrates near the mean with unbounded tails, while Uniform noise spreads density flatly over [mu - sqrt(3)*sigma, mu + sqrt(3)*sigma]. Two realizations from the same distribution produce distinct waveforms (measured sample-by-sample RMS difference = ${theoreticalData.realizationRmsDiff.toFixed(3)}) because a distribution specifies the ensemble probability law rather than a deterministic sample sequence.`}
    />
  );
};
