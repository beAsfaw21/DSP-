import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  InterferenceMode,
  SensorNoiseProfile,
  simulateSensorFrequencyAnalysis,
  simulateWirelessInterference,
} from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  compareSpectralMethods,
  computeAmplitudeSpectrum,
  computeBandPower,
  computeStatistics,
  computeWelchPsd,
  generateAR1Signal,
  WindowType,
} from '../../dsp';
import {
  analyzeAudioFrequency,
  applyAudioNoise,
  AudioBufferData,
  AudioFrequencyAnalysisResult,
  AudioNoiseResult,
  decimateWaveformPoints,
  formatSnrDb,
  generateSyntheticAudio,
  MEDIA_LIMITS,
  SyntheticAudioPreset,
} from '../../dsp/multimedia';
import { runAudioFrequencyAnalysisAsync, runAudioNoiseAsync } from '../../dsp/multimediaClient';
import { useExperimentState } from '../../hooks/useExperimentState';
import { decodeUploadedAudioFile, downloadBlob, formatBytes } from '../../utils/mediaBrowser';
import {
  FinalInvestigationAnswerData,
  ResultsEvidenceData,
} from '../../data/investigatorIntelligence';
import {
  ComparativeDecision,
  evaluateInv4Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner, RunningResultsBanner } from '../ExperimentControlBar';
import { LiveEquationBinding } from '../engineering/EquationsGuideGrid';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AudioPlayerBar, AudioTrackInput } from '../multimedia/AudioPlayerBar';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { SpectrogramCanvas } from '../multimedia/SpectrogramCanvas';
import { LineSeriesPlot } from '../plots/ScientificPlot';
import { WirelessSpectrumBench } from '../workbenches/WirelessSpectrumBench';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

type ApplicationMode = 'wireless' | 'audio' | 'sensor';
type AudioSourceMode = SyntheticAudioPreset | 'uploaded';
type AudioNoiseModel = 'clean' | 'gaussian' | 'uniform' | 'ar1';
type ConditionSide = 'A' | 'B';

interface Inv4TheoryParams {
  corrA: number;
  thFs: number;
  nperseg: number;
  showAmplitudeView: boolean;
}

interface Inv4RxParams {
  desiredSignalEnabled: boolean;
  desiredCenterFreqHz: number;
  desiredSignalAmp: number;
  noiseStd: number;
  noiseModeB: 'white' | 'correlated';
  rxCorrA: number;
  intModeB: InterferenceMode;
  freq1Hz: number;
  amp1: number;
  freq2Hz: number;
  amp2: number;
  rxFs: number;
  rxNperseg: number;
  rxWindow: WindowType;
  rxOverlap: number;
  showRxAmplitude: boolean;
}

interface Inv4AudioParams {
  presetId: string;
  primarySource: AudioSourceMode;
  durationSec: number;
  sampleCount: number;
  uploadVersion: number;
  // Condition A parameters
  sourceA: AudioSourceMode;
  noiseModelA: AudioNoiseModel;
  noiseStdA: number;
  arCoefA: number;
  intEnabledA: boolean;
  intFreqA: number;
  intAmpA: number;
  windowA: WindowType;
  npersegA: number;
  overlapA: number;
  fftSizeA: number;
  seedA: number;
  // Condition B parameters
  sourceB: AudioSourceMode;
  noiseModelB: AudioNoiseModel;
  noiseStdB: number;
  arCoefB: number;
  intEnabledB: boolean;
  intFreqB: number;
  intAmpB: number;
  windowB: WindowType;
  npersegB: number;
  overlapB: number;
  fftSizeB: number;
  seedB: number;
}

interface AudioFrequencyBundle {
  params: Inv4AudioParams;
  labelA: string;
  labelB: string;
  sourceLabelA: string;
  sourceLabelB: string;
  noiseA: AudioNoiseResult;
  noiseB: AudioNoiseResult;
  freqA: AudioFrequencyAnalysisResult;
  freqB: AudioFrequencyAnalysisResult;
}

interface Inv4SensorParams {
  signalFreqHz: number;
  harmonicAmp: number;
  noiseProfile: SensorNoiseProfile;
  noiseStd: number;
  arCoef: number;
  interferenceEnabled: boolean;
  interferenceFreqHz: number;
  interferenceAmp: number;
  fs: number;
  nperseg: number;
  windowType: WindowType;
  overlapRatio: number;
  showAmplitude: boolean;
  seed: number;
}

const DEFAULT_AUDIO_SAMPLE_RATE = 16000;
const DEFAULT_AUDIO_DURATION_SEC = 1.5;

const DEFAULT_INV4_THEORY: Inv4TheoryParams = {
  corrA: 0.8,
  thFs: 1000,
  nperseg: 256,
  showAmplitudeView: false,
};

const DEFAULT_INV4_RX: Inv4RxParams = {
  desiredSignalEnabled: true,
  desiredCenterFreqHz: 380,
  desiredSignalAmp: 0.9,
  noiseStd: 0.55,
  noiseModeB: 'correlated',
  rxCorrA: 0.75,
  intModeB: 'multi',
  freq1Hz: 220,
  amp1: 1.6,
  freq2Hz: 680,
  amp2: 1.1,
  rxFs: 2000,
  rxNperseg: 256,
  rxWindow: 'hann',
  rxOverlap: 0.5,
  showRxAmplitude: false,
};

const DEFAULT_INV4_AUDIO: Inv4AudioParams = {
  presetId: 'clean_vs_narrowband',
  primarySource: 'harmonic',
  durationSec: DEFAULT_AUDIO_DURATION_SEC,
  sampleCount: Math.round(DEFAULT_AUDIO_SAMPLE_RATE * DEFAULT_AUDIO_DURATION_SEC),
  uploadVersion: 0,
  sourceA: 'harmonic',
  noiseModelA: 'gaussian',
  noiseStdA: 0.04,
  arCoefA: 0.85,
  intEnabledA: false,
  intFreqA: 1250,
  intAmpA: 0.45,
  windowA: 'hann',
  npersegA: 512,
  overlapA: 0.5,
  fftSizeA: 512,
  seedA: 401,
  sourceB: 'harmonic',
  noiseModelB: 'gaussian',
  noiseStdB: 0.04,
  arCoefB: 0.85,
  intEnabledB: true,
  intFreqB: 1250,
  intAmpB: 0.45,
  windowB: 'hann',
  npersegB: 512,
  overlapB: 0.5,
  fftSizeB: 512,
  seedB: 402,
};

const DEFAULT_INV4_SENSOR: Inv4SensorParams = {
  signalFreqHz: 24,
  harmonicAmp: 0.35,
  noiseProfile: 'correlated',
  noiseStd: 0.45,
  arCoef: 0.78,
  interferenceEnabled: true,
  interferenceFreqHz: 60,
  interferenceAmp: 1.1,
  fs: 500,
  nperseg: 256,
  windowType: 'hann',
  overlapRatio: 0.5,
  showAmplitude: false,
  seed: 440,
};

function formatConditionSummary(
  sourceLabel: string,
  noiseModel: AudioNoiseModel,
  noiseStd: number,
  arCoef: number,
  intEnabled: boolean,
  intFreq: number,
  intAmp: number,
  windowType: WindowType,
  nperseg: number,
  overlap: number,
): string {
  const parts: string[] = [];
  if (noiseModel === 'clean' || noiseStd <= 0) {
    parts.push('Clean');
  } else if (noiseModel === 'ar1') {
    parts.push(`AR(1) a=${arCoef.toFixed(2)} σ=${noiseStd.toFixed(2)}`);
  } else {
    parts.push(`${noiseModel === 'gaussian' ? 'Gaussian' : 'Uniform'} σ=${noiseStd.toFixed(2)}`);
  }
  if (intEnabled && intAmp > 0) {
    parts.push(`Tone ${Math.round(intFreq)} Hz (${intAmp.toFixed(2)})`);
  }
  parts.push(`${windowType === 'hann' ? 'Hann' : 'Rect'} N=${nperseg} (${Math.round(overlap * 100)}%)`);
  return `${sourceLabel} · ${parts.join(' · ')}`;
}

function interpolatePsdAtFreq(
  points: readonly { freq: number; psd: number; psdDb: number }[],
  targetFreq: number,
): { freq: number; psd: number; psdDb: number } {
  if (points.length === 0) return { freq: 0, psd: 0, psdDb: -180 };
  let best = points[0];
  let bestDist = Math.abs(best.freq - targetFreq);
  for (let i = 1; i < points.length; i++) {
    const d = Math.abs(points[i].freq - targetFreq);
    if (d < bestDist) {
      bestDist = d;
      best = points[i];
    }
  }
  return best;
}

function interpolateAmpAtFreq(
  points: readonly { freq: number; amplitude: number }[],
  targetFreq: number,
): { freq: number; amplitude: number } {
  if (points.length === 0) return { freq: 0, amplitude: 0 };
  let best = points[0];
  let bestDist = Math.abs(best.freq - targetFreq);
  for (let i = 1; i < points.length; i++) {
    const d = Math.abs(points[i].freq - targetFreq);
    if (d < bestDist) {
      bestDist = d;
      best = points[i];
    }
  }
  return best;
}

function buildConditionNoiseParams(
  noiseModel: AudioNoiseModel,
  noiseStd: number,
  arCoef: number,
  intEnabled: boolean,
  intFreq: number,
  intAmp: number,
  seed: number,
  maxSamples: number,
) {
  const isClean = noiseModel === 'clean';
  return {
    distribution: (noiseModel === 'uniform' ? 'uniform' : 'gaussian') as 'gaussian' | 'uniform',
    mean: 0,
    noiseStd: isClean ? 0 : noiseStd,
    correlated: noiseModel === 'ar1',
    correlationA: arCoef,
    seed,
    maxSamples,
    interferenceEnabled: intEnabled,
    interferenceFreqHz: intFreq,
    interferenceAmp: intAmp,
  };
}

export const Investigator04: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const [appMode, setAppMode] = useState<ApplicationMode>('audio');
  const [editingSide, setEditingSide] = useState<ConditionSide>('B');

  const thCtrl = useExperimentState<Inv4TheoryParams>(DEFAULT_INV4_THEORY, false);
  const rxCtrl = useExperimentState<Inv4RxParams>(DEFAULT_INV4_RX, false);
  const audioCtrl = useExperimentState<Inv4AudioParams>(DEFAULT_INV4_AUDIO, false);
  const sensorCtrl = useExperimentState<Inv4SensorParams>(DEFAULT_INV4_SENSOR, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const rxDraft = rxCtrl.draft;
  const rxExec = rxCtrl.executed;
  const audioDraft = audioCtrl.draft;
  const sensorDraft = sensorCtrl.draft;
  const sensorExec = sensorCtrl.executed;

  const pendingThRunRef = useRef(false);
  const pendingRxRunRef = useRef(false);
  const pendingSensorRunRef = useRef(false);
  useEffect(() => {
    if (pendingThRunRef.current) {
      pendingThRunRef.current = false;
      thCtrl.runExperiment();
    }
  }, [thCtrl, thDraft]);
  useEffect(() => {
    if (pendingRxRunRef.current) {
      pendingRxRunRef.current = false;
      rxCtrl.runExperiment();
    }
  }, [rxCtrl, rxDraft]);
  useEffect(() => {
    if (pendingSensorRunRef.current) {
      pendingSensorRunRef.current = false;
      sensorCtrl.runExperiment();
    }
  }, [sensorCtrl, sensorDraft]);

  // Wireless & Sensor cursor / band-power inspection state
  const [rxBandMinHz, setRxBandMinHz] = useState(150);
  const [rxBandMaxHz, setRxBandMaxHz] = useState(550);
  const [rxCursorHz, setRxCursorHz] = useState(220);
  const [sensorBandMinHz, setSensorBandMinHz] = useState(10);
  const [sensorBandMaxHz, setSensorBandMaxHz] = useState(90);
  const [sensorCursorHz, setSensorCursorHz] = useState(60);

  // Audio upload, waveform view, band-power & frequency cursor state
  const [uploadedAudio, setUploadedAudio] = useState<AudioBufferData | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [audioWorkerError, setAudioWorkerError] = useState<string | null>(null);
  const [waveformView, setWaveformView] = useState<'full' | 'zoom'>('full');
  const [audioBandMinHz, setAudioBandMinHz] = useState(100);
  const [audioBandMaxHz, setAudioBandMaxHz] = useState(1600);
  const [audioCursorHz, setAudioCursorHz] = useState(220);

  const resolveAudioSource = useCallback(
    (
      sourceMode: AudioSourceMode,
      durationSec: number,
      seed: number,
      uploadOverride?: AudioBufferData | null,
    ): AudioBufferData => {
      const uploadBuf = uploadOverride !== undefined ? uploadOverride : uploadedAudio;
      if (sourceMode === 'uploaded' && uploadBuf) {
        return uploadBuf;
      }
      const preset: SyntheticAudioPreset =
        sourceMode === 'uploaded' ? 'harmonic' : sourceMode;
      return generateSyntheticAudio(preset, DEFAULT_AUDIO_SAMPLE_RATE, durationSec, seed);
    },
    [uploadedAudio],
  );

  const draftPrimarySource = useMemo(
    () => resolveAudioSource(audioDraft.primarySource, audioDraft.durationSec, audioDraft.seedA),
    [audioDraft.primarySource, audioDraft.durationSec, audioDraft.seedA, resolveAudioSource],
  );

  const clampAudioSamples = (requested: number, sourceLen: number) =>
    Math.max(
      Math.min(512, sourceLen),
      Math.min(requested, sourceLen, MEDIA_LIMITS.audio.maxSamples),
    );

  const draftEffectiveSamples = clampAudioSamples(
    audioDraft.sampleCount,
    draftPrimarySource.samples.length,
  );

  // Deterministic initial Audio Frequency bundle so first paint is immediate & consistent
  const [audioBundle, setAudioBundle] = useState<AudioFrequencyBundle>(() => {
    const srcA = generateSyntheticAudio(
      DEFAULT_INV4_AUDIO.sourceA === 'uploaded' ? 'harmonic' : DEFAULT_INV4_AUDIO.sourceA,
      DEFAULT_AUDIO_SAMPLE_RATE,
      DEFAULT_INV4_AUDIO.durationSec,
      DEFAULT_INV4_AUDIO.seedA,
    );
    const srcB = generateSyntheticAudio(
      DEFAULT_INV4_AUDIO.sourceB === 'uploaded' ? 'harmonic' : DEFAULT_INV4_AUDIO.sourceB,
      DEFAULT_AUDIO_SAMPLE_RATE,
      DEFAULT_INV4_AUDIO.durationSec,
      DEFAULT_INV4_AUDIO.seedB,
    );
    const maxN = Math.min(srcA.samples.length, DEFAULT_INV4_AUDIO.sampleCount);
    const noiseA = applyAudioNoise(
      srcA,
      buildConditionNoiseParams(
        DEFAULT_INV4_AUDIO.noiseModelA,
        DEFAULT_INV4_AUDIO.noiseStdA,
        DEFAULT_INV4_AUDIO.arCoefA,
        DEFAULT_INV4_AUDIO.intEnabledA,
        DEFAULT_INV4_AUDIO.intFreqA,
        DEFAULT_INV4_AUDIO.intAmpA,
        DEFAULT_INV4_AUDIO.seedA,
        maxN,
      ),
    );
    const noiseB = applyAudioNoise(
      srcB,
      buildConditionNoiseParams(
        DEFAULT_INV4_AUDIO.noiseModelB,
        DEFAULT_INV4_AUDIO.noiseStdB,
        DEFAULT_INV4_AUDIO.arCoefB,
        DEFAULT_INV4_AUDIO.intEnabledB,
        DEFAULT_INV4_AUDIO.intFreqB,
        DEFAULT_INV4_AUDIO.intAmpB,
        DEFAULT_INV4_AUDIO.seedB,
        maxN,
      ),
    );
    const freqA = analyzeAudioFrequency(noiseA.noisySamples, noiseA.sampleRate, {
      nperseg: DEFAULT_INV4_AUDIO.npersegA,
      overlapRatio: DEFAULT_INV4_AUDIO.overlapA,
      windowType: DEFAULT_INV4_AUDIO.windowA,
      fftSize: DEFAULT_INV4_AUDIO.fftSizeA,
    });
    const freqB = analyzeAudioFrequency(noiseB.noisySamples, noiseB.sampleRate, {
      nperseg: DEFAULT_INV4_AUDIO.npersegB,
      overlapRatio: DEFAULT_INV4_AUDIO.overlapB,
      windowType: DEFAULT_INV4_AUDIO.windowB,
      fftSize: DEFAULT_INV4_AUDIO.fftSizeB,
    });
    return {
      params: DEFAULT_INV4_AUDIO,
      labelA: 'Cond A (Gauss σ=0.04 · Hann N=512)',
      labelB: 'Cond B (1250 Hz Interference · Hann N=512)',
      sourceLabelA: srcA.label,
      sourceLabelB: srcB.label,
      noiseA,
      noiseB,
      freqA,
      freqB,
    };
  });

  const runSeqRef = useRef(0);
  const lastDispatchedParamsRef = useRef<Inv4AudioParams>(DEFAULT_INV4_AUDIO);

  const executeAudioFreqSimulation = useCallback(
    async (targetParams: Inv4AudioParams, uploadOverride?: AudioBufferData | null) => {
      const reqId = ++runSeqRef.current;
      lastDispatchedParamsRef.current = targetParams;
      const asyncToken = audioCtrl.beginAsyncRun();
      setAudioWorkerError(null);

      const srcA = resolveAudioSource(
        targetParams.sourceA,
        targetParams.durationSec,
        targetParams.seedA,
        uploadOverride,
      );
      const srcB = resolveAudioSource(
        targetParams.sourceB,
        targetParams.durationSec,
        targetParams.seedB,
        uploadOverride,
      );
      const maxSamplesA = clampAudioSamples(targetParams.sampleCount, srcA.samples.length);
      const maxSamplesB = clampAudioSamples(targetParams.sampleCount, srcB.samples.length);

      try {
        const [noiseA, noiseB] = await Promise.all([
          runAudioNoiseAsync(
            srcA,
            buildConditionNoiseParams(
              targetParams.noiseModelA,
              targetParams.noiseStdA,
              targetParams.arCoefA,
              targetParams.intEnabledA,
              targetParams.intFreqA,
              targetParams.intAmpA,
              targetParams.seedA,
              maxSamplesA,
            ),
          ),
          runAudioNoiseAsync(
            srcB,
            buildConditionNoiseParams(
              targetParams.noiseModelB,
              targetParams.noiseStdB,
              targetParams.arCoefB,
              targetParams.intEnabledB,
              targetParams.intFreqB,
              targetParams.intAmpB,
              targetParams.seedB,
              maxSamplesB,
            ),
          ),
        ]);

        const [freqA, freqB] = await Promise.all([
          runAudioFrequencyAnalysisAsync(noiseA.noisySamples, noiseA.sampleRate, {
            nperseg: targetParams.npersegA,
            overlapRatio: targetParams.overlapA,
            windowType: targetParams.windowA,
            fftSize: targetParams.fftSizeA,
          }),
          runAudioFrequencyAnalysisAsync(noiseB.noisySamples, noiseB.sampleRate, {
            nperseg: targetParams.npersegB,
            overlapRatio: targetParams.overlapB,
            windowType: targetParams.windowB,
            fftSize: targetParams.fftSizeB,
          }),
        ]);

        if (runSeqRef.current !== reqId) return;

        const shortTagA =
          targetParams.noiseModelA === 'clean'
            ? 'Clean'
            : targetParams.noiseModelA === 'ar1'
              ? `AR(1) a=${targetParams.arCoefA.toFixed(2)}`
              : targetParams.noiseModelA === 'uniform'
                ? 'Uniform'
                : 'Gaussian';
        const shortTagB =
          targetParams.noiseModelB === 'clean'
            ? 'Clean'
            : targetParams.noiseModelB === 'ar1'
              ? `AR(1) a=${targetParams.arCoefB.toFixed(2)}`
              : targetParams.noiseModelB === 'uniform'
                ? 'Uniform'
                : 'Gaussian';

        const labelA = `Cond A (${targetParams.sourceA !== targetParams.sourceB ? srcA.label + ' · ' : ''}${shortTagA}${targetParams.intEnabledA && targetParams.intAmpA > 0 ? ` + ${Math.round(targetParams.intFreqA)}Hz` : ''} · ${targetParams.windowA} N=${freqA.welchPsd.nperseg})`;
        const labelB = `Cond B (${targetParams.sourceA !== targetParams.sourceB ? srcB.label + ' · ' : ''}${shortTagB}${targetParams.intEnabledB && targetParams.intAmpB > 0 ? ` + ${Math.round(targetParams.intFreqB)}Hz` : ''} · ${targetParams.windowB} N=${freqB.welchPsd.nperseg})`;

        setAudioBundle({
          params: targetParams,
          labelA,
          labelB,
          sourceLabelA: srcA.label,
          sourceLabelB: srcB.label,
          noiseA,
          noiseB,
          freqA,
          freqB,
        });
        setAudioCursorHz(Math.round(freqB.welchPsd.peakFreq || freqA.welchPsd.peakFreq || 220));
        audioCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (runSeqRef.current !== reqId) return;
        audioCtrl.cancelAsyncRun();
        setAudioWorkerError(
          err instanceof Error ? err.message : 'Audio frequency analysis failed.',
        );
      }
    },
    [audioCtrl, resolveAudioSource],
  );

  // Auto-run support for Audio Frequency tab
  useEffect(() => {
    if (appMode !== 'audio' || !audioCtrl.autoRun) return;
    if (lastDispatchedParamsRef.current === audioCtrl.draft || audioBundle.params === audioCtrl.draft) {
      return;
    }
    void executeAudioFreqSimulation(audioCtrl.draft);
  }, [appMode, audioCtrl.autoRun, audioCtrl.draft, audioBundle.params, executeAudioFreqSimulation]);

  const handleAudioFileSelected = async (file: File) => {
    setUploadLoading(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const { audio, notice } = await decodeUploadedAudioFile(file);
      setUploadedAudio(audio);
      const nextParams: Inv4AudioParams = {
        ...audioDraft,
        presetId: 'custom',
        primarySource: 'uploaded',
        sourceA: 'uploaded',
        sourceB: 'uploaded',
        sampleCount: audio.samples.length,
        uploadVersion: audioDraft.uploadVersion + 1,
      };
      audioCtrl.updateDraft(nextParams);
      const nyq = Math.floor(audio.sampleRate / 2);
      setAudioBandMinHz(0);
      setAudioBandMaxHz(Math.min(2000, nyq));
      const summary = `Loaded "${file.name}" (${audio.durationSec.toFixed(2)}s · ${audio.sampleRate} Hz mono · ${formatBytes(file.size)}).`;
      setUploadNotice(notice ? `${summary} ${notice}` : summary);
      await executeAudioFreqSimulation(nextParams, audio);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not decode the selected audio file.',
      );
    } finally {
      setUploadLoading(false);
    }
  };

  const handleApplyAudioPreset = (presetId: string) => {
    const baseSrc = audioDraft.primarySource;
    let next: Inv4AudioParams = { ...audioDraft, presetId };

    if (presetId === 'clean_vs_gaussian') {
      next = {
        ...next,
        sourceA: baseSrc,
        sourceB: baseSrc,
        noiseModelA: 'clean',
        noiseStdA: 0,
        intEnabledA: false,
        windowA: 'hann',
        npersegA: 512,
        overlapA: 0.5,
        fftSizeA: 512,
        noiseModelB: 'gaussian',
        noiseStdB: 0.16,
        intEnabledB: false,
        windowB: 'hann',
        npersegB: 512,
        overlapB: 0.5,
        fftSizeB: 512,
      };
    } else if (presetId === 'white_vs_ar1') {
      next = {
        ...next,
        sourceA: baseSrc,
        sourceB: baseSrc,
        noiseModelA: 'gaussian',
        noiseStdA: 0.24,
        intEnabledA: false,
        windowA: 'hann',
        npersegA: 512,
        overlapA: 0.5,
        fftSizeA: 512,
        noiseModelB: 'ar1',
        noiseStdB: 0.24,
        arCoefB: 0.88,
        intEnabledB: false,
        windowB: 'hann',
        npersegB: 512,
        overlapB: 0.5,
        fftSizeB: 512,
      };
    } else if (presetId === 'clean_vs_narrowband') {
      next = {
        ...next,
        sourceA: baseSrc,
        sourceB: baseSrc,
        noiseModelA: 'gaussian',
        noiseStdA: 0.04,
        intEnabledA: false,
        windowA: 'hann',
        npersegA: 512,
        overlapA: 0.5,
        fftSizeA: 512,
        noiseModelB: 'gaussian',
        noiseStdB: 0.04,
        intEnabledB: true,
        intFreqB: 1250,
        intAmpB: 0.45,
        windowB: 'hann',
        npersegB: 512,
        overlapB: 0.5,
        fftSizeB: 512,
      };
    } else if (presetId === 'speech_vs_noise') {
      next = {
        ...next,
        primarySource: 'speech_formant',
        sourceA: 'speech_formant',
        noiseModelA: 'clean',
        noiseStdA: 0,
        intEnabledA: false,
        windowA: 'hann',
        npersegA: 512,
        overlapA: 0.5,
        fftSizeA: 512,
        sourceB: 'nonperiodic_noise',
        noiseModelB: 'clean',
        noiseStdB: 0,
        intEnabledB: false,
        windowB: 'hann',
        npersegB: 512,
        overlapB: 0.5,
        fftSizeB: 512,
      };
    } else if (presetId === 'hann_vs_rect') {
      // 220 Hz at fs=16kHz with nperseg=256 (df=62.5 Hz -> bin 3.52) reveals strong spectral leakage contrast!
      next = {
        ...next,
        primarySource: 'harmonic',
        sourceA: 'harmonic',
        noiseModelA: 'clean',
        noiseStdA: 0,
        intEnabledA: false,
        windowA: 'hann',
        npersegA: 256,
        overlapA: 0.5,
        fftSizeA: 256,
        sourceB: 'harmonic',
        noiseModelB: 'clean',
        noiseStdB: 0,
        intEnabledB: false,
        windowB: 'rectangular',
        npersegB: 256,
        overlapB: 0.5,
        fftSizeB: 256,
      };
    } else if (presetId === 'welch_seg_overlap') {
      next = {
        ...next,
        sourceA: baseSrc,
        sourceB: baseSrc,
        noiseModelA: 'gaussian',
        noiseStdA: 0.14,
        intEnabledA: true,
        intFreqA: 1250,
        intAmpA: 0.25,
        windowA: 'hann',
        npersegA: 128,
        overlapA: 0.0,
        fftSizeA: 128,
        noiseModelB: 'gaussian',
        noiseStdB: 0.14,
        intEnabledB: true,
        intFreqB: 1250,
        intAmpB: 0.25,
        windowB: 'hann',
        npersegB: 1024,
        overlapB: 0.75,
        fftSizeB: 1024,
      };
    }

    audioCtrl.updateDraft(next);
    void executeAudioFreqSimulation(next);
  };

  const handleCancelOrRevertAudio = () => {
    lastDispatchedParamsRef.current = audioBundle.params;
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
    setAudioBandMinHz(100);
    setAudioBandMaxHz(1600);
    setAudioCursorHz(220);
    audioCtrl.restoreDefaults();
    void executeAudioFreqSimulation(DEFAULT_INV4_AUDIO, null);
  };

  const handleReset = () => {
    thCtrl.restoreDefaults();
    rxCtrl.restoreDefaults();
    sensorCtrl.restoreDefaults();
    setRxBandMinHz(150);
    setRxBandMaxHz(550);
    setRxCursorHz(220);
    setSensorBandMinHz(10);
    setSensorBandMaxHz(90);
    setSensorCursorHz(60);
    handleRestoreAudioDefaults();
  };

  // Theoretical AR(1) vs White Noise Welch PSD (strictly from thExec)
  const theoretical = useMemo(() => {
    const n = 4096;
    const white = generateAR1Signal({
      length: n,
      a: 0,
      innovationVariance: 1.0,
      seed: 801,
      steadyStateInit: true,
    });
    const innovVar = 1.0 * (1 - thExec.corrA * thExec.corrA);
    const corr = generateAR1Signal({
      length: n,
      a: thExec.corrA,
      innovationVariance: innovVar,
      seed: 801,
      steadyStateInit: true,
    });

    const whitePsd = computeWelchPsd(white, thExec.thFs, thExec.nperseg, 0.5, {
      a: 0,
      innovationVariance: 1.0,
    });
    const corrPsd = computeWelchPsd(corr, thExec.thFs, thExec.nperseg, 0.5, {
      a: thExec.corrA,
      innovationVariance: innovVar,
    });
    const corrAmp = computeAmplitudeSpectrum(corr, thExec.thFs, 512);
    const whiteStats = computeStatistics(white);
    const corrStats = computeStatistics(corr);

    return { whitePsd, corrPsd, corrAmp, whiteStats, corrStats };
  }, [thExec]);

  // Wireless Interference Analyzer calculations (strictly from rxExec)
  const wirelessData = useMemo(() => {
    const noiseVar = rxExec.noiseStd * rxExec.noiseStd;
    const clampedDesiredFreq = Math.min(rxExec.desiredCenterFreqHz, rxExec.rxFs * 0.42);
    const condA = simulateWirelessInterference({
      noiseType: 'white',
      correlationA: 0,
      noiseVariance: noiseVar,
      interferenceMode: 'none',
      freq1Hz: rxExec.freq1Hz,
      amp1: rxExec.amp1,
      freq2Hz: rxExec.freq2Hz,
      amp2: rxExec.amp2,
      fs: rxExec.rxFs,
      nperseg: rxExec.rxNperseg,
      numSamples: 4096,
      seed: 901,
      desiredSignalEnabled: rxExec.desiredSignalEnabled,
      desiredCenterFreqHz: clampedDesiredFreq,
      desiredSymbolRateHz: Math.max(40, rxExec.rxFs * 0.045),
      desiredSignalAmp: rxExec.desiredSignalAmp,
      windowType: rxExec.rxWindow,
      overlapRatio: rxExec.rxOverlap,
    });

    const condB = simulateWirelessInterference({
      noiseType: rxExec.noiseModeB,
      correlationA: rxExec.rxCorrA,
      noiseVariance: noiseVar,
      interferenceMode: rxExec.intModeB,
      freq1Hz: Math.min(rxExec.freq1Hz, rxExec.rxFs * 0.45),
      amp1: rxExec.amp1,
      freq2Hz: Math.min(rxExec.freq2Hz, rxExec.rxFs * 0.45),
      amp2: rxExec.amp2,
      fs: rxExec.rxFs,
      nperseg: rxExec.rxNperseg,
      numSamples: 4096,
      seed: 902,
      desiredSignalEnabled: rxExec.desiredSignalEnabled,
      desiredCenterFreqHz: clampedDesiredFreq,
      desiredSymbolRateHz: Math.max(40, rxExec.rxFs * 0.045),
      desiredSignalAmp: rxExec.desiredSignalAmp,
      windowType: rxExec.rxWindow,
      overlapRatio: rxExec.rxOverlap,
    });

    const spectralComparison = compareSpectralMethods(
      condB.signal,
      rxExec.rxFs,
      rxExec.rxNperseg,
      rxExec.rxOverlap,
      rxExec.rxWindow,
    );

    return { condA, condB, spectralComparison };
  }, [rxExec]);

  const audioSpectralComparison = useMemo(
    () =>
      compareSpectralMethods(
        audioBundle.noiseB.noisySamples,
        audioBundle.noiseB.sampleRate,
        audioBundle.freqB.welchPsd.nperseg,
        audioBundle.freqB.welchPsd.overlapRatio,
        audioBundle.freqB.welchPsd.windowType,
      ),
    [audioBundle],
  );

  const sensorNyquist = sensorExec.fs / 2;
  const rawSensorBandMin = Math.min(sensorBandMinHz, sensorBandMaxHz);
  const rawSensorBandMax = Math.max(sensorBandMinHz, sensorBandMaxHz);
  const effSensorBandMin = Math.max(0, Math.min(rawSensorBandMin, sensorNyquist));
  const effSensorBandMax = Math.max(effSensorBandMin, Math.min(rawSensorBandMax, sensorNyquist));

  const sensorData = useMemo(() => {
    const condA = simulateSensorFrequencyAnalysis({
      sensorSignalFreqHz: sensorExec.signalFreqHz,
      sensorHarmonicAmp: sensorExec.harmonicAmp,
      noiseProfile: 'white',
      noiseStd: sensorExec.noiseStd,
      correlationA: 0,
      interferenceEnabled: false,
      interferenceFreqHz: sensorExec.interferenceFreqHz,
      interferenceAmp: 0,
      fs: sensorExec.fs,
      nperseg: sensorExec.nperseg,
      numSamples: 2048,
      windowType: sensorExec.windowType,
      overlapRatio: sensorExec.overlapRatio,
      bandMinHz: effSensorBandMin,
      bandMaxHz: effSensorBandMax,
      seed: sensorExec.seed,
    });
    const condB = simulateSensorFrequencyAnalysis({
      sensorSignalFreqHz: sensorExec.signalFreqHz,
      sensorHarmonicAmp: sensorExec.harmonicAmp,
      noiseProfile: sensorExec.noiseProfile,
      noiseStd: sensorExec.noiseStd,
      correlationA: sensorExec.arCoef,
      interferenceEnabled: sensorExec.interferenceEnabled,
      interferenceFreqHz: sensorExec.interferenceFreqHz,
      interferenceAmp: sensorExec.interferenceAmp,
      fs: sensorExec.fs,
      nperseg: sensorExec.nperseg,
      numSamples: 2048,
      windowType: sensorExec.windowType,
      overlapRatio: sensorExec.overlapRatio,
      bandMinHz: effSensorBandMin,
      bandMaxHz: effSensorBandMax,
      seed: sensorExec.seed + 1,
    });
    const spectralComparison = compareSpectralMethods(
      condB.noisySensor,
      sensorExec.fs,
      sensorExec.nperseg,
      sensorExec.overlapRatio,
      sensorExec.windowType,
    );
    return { condA, condB, spectralComparison };
  }, [sensorExec, effSensorBandMin, effSensorBandMax]);

  const effSensorCursorHz = Math.max(0, Math.min(sensorCursorHz, sensorNyquist));
  const sensorCursorA = interpolatePsdAtFreq(sensorData.condA.welchPsd.points, effSensorCursorHz);
  const sensorCursorB = interpolatePsdAtFreq(sensorData.condB.welchPsd.points, effSensorCursorHz);

  // Live band power & frequency cursor inspection on executed Wireless data
  const rxNyquist = rxExec.rxFs / 2;
  const rawRxBandMin = Math.min(rxBandMinHz, rxBandMaxHz);
  const rawRxBandMax = Math.max(rxBandMinHz, rxBandMaxHz);
  const effRxBandMin = Math.max(0, Math.min(rawRxBandMin, rxNyquist));
  const effRxBandMax = Math.max(effRxBandMin, Math.min(rawRxBandMax, rxNyquist));
  const rxBandPowerA = useMemo(
    () => computeBandPower(wirelessData.condA.welchPsd.points, wirelessData.condA.welchPsd.df, effRxBandMin, effRxBandMax),
    [wirelessData.condA.welchPsd, effRxBandMin, effRxBandMax],
  );
  const rxBandPowerB = useMemo(
    () => computeBandPower(wirelessData.condB.welchPsd.points, wirelessData.condB.welchPsd.df, effRxBandMin, effRxBandMax),
    [wirelessData.condB.welchPsd, effRxBandMin, effRxBandMax],
  );
  const effRxCursorHz = Math.max(0, Math.min(rxCursorHz, rxNyquist));
  const rxCursorA = interpolatePsdAtFreq(wirelessData.condA.welchPsd.points, effRxCursorHz);
  const rxCursorB = interpolatePsdAtFreq(wirelessData.condB.welchPsd.points, effRxCursorHz);

  // Audio decimated waveforms & playback tracks from executed audioBundle
  const audioWaveforms = useMemo(() => {
    const fs = audioBundle.noiseA.sampleRate;
    const zoomSamples = Math.min(audioBundle.noiseA.cleanSamples.length, Math.round(fs * 0.03));
    const sliceLen = waveformView === 'zoom' ? zoomSamples : audioBundle.noiseA.cleanSamples.length;
    return {
      cleanPts: decimateWaveformPoints(audioBundle.noiseA.cleanSamples.subarray(0, sliceLen), fs),
      condAPts: decimateWaveformPoints(audioBundle.noiseA.noisySamples.subarray(0, sliceLen), fs),
      condBPts: decimateWaveformPoints(audioBundle.noiseB.noisySamples.subarray(0, sliceLen), fs),
    };
  }, [audioBundle, waveformView]);

  const audioTracks: AudioTrackInput[] = useMemo(
    () => [
      {
        id: 'orig',
        label: `Original (${audioBundle.sourceLabelA})`,
        samples: audioBundle.noiseA.cleanSamples,
        sampleRate: audioBundle.noiseA.sampleRate,
        filename: 'inv04_original_audio.wav',
        accent: 'emerald',
      },
      {
        id: 'condA',
        label: audioBundle.labelA,
        samples: audioBundle.noiseA.noisySamples,
        sampleRate: audioBundle.noiseA.sampleRate,
        filename: 'inv04_condition_a_audio.wav',
        accent: 'cyan',
      },
      {
        id: 'condB',
        label: audioBundle.labelB,
        samples: audioBundle.noiseB.noisySamples,
        sampleRate: audioBundle.noiseB.sampleRate,
        filename: 'inv04_condition_b_audio.wav',
        accent: 'amber',
      },
    ],
    [audioBundle],
  );

  // Live band power & frequency cursor inspection on executed Audio Frequency data
  const audioNyquist = audioBundle.freqA.sampleRate / 2;
  const rawAudioBandMin = Math.min(audioBandMinHz, audioBandMaxHz);
  const rawAudioBandMax = Math.max(audioBandMinHz, audioBandMaxHz);
  const effAudioBandMin = Math.max(0, Math.min(rawAudioBandMin, audioNyquist));
  const effAudioBandMax = Math.max(effAudioBandMin, Math.min(rawAudioBandMax, audioNyquist));
  const audioBandPowerA = useMemo(
    () => computeBandPower(audioBundle.freqA.welchPsd.points, audioBundle.freqA.welchPsd.df, effAudioBandMin, effAudioBandMax),
    [audioBundle.freqA.welchPsd, effAudioBandMin, effAudioBandMax],
  );
  const audioBandPowerB = useMemo(
    () => computeBandPower(audioBundle.freqB.welchPsd.points, audioBundle.freqB.welchPsd.df, effAudioBandMin, effAudioBandMax),
    [audioBundle.freqB.welchPsd, effAudioBandMin, effAudioBandMax],
  );
  const effAudioCursorHz = Math.max(0, Math.min(audioCursorHz, audioNyquist));
  const audioCursorPsdA = interpolatePsdAtFreq(audioBundle.freqA.welchPsd.points, effAudioCursorHz);
  const audioCursorPsdB = interpolatePsdAtFreq(audioBundle.freqB.welchPsd.points, effAudioCursorHz);
  const audioCursorAmpA = interpolateAmpAtFreq(audioBundle.freqA.amplitudeSpectrum.points, effAudioCursorHz);
  const audioCursorAmpB = interpolateAmpAtFreq(audioBundle.freqB.amplitudeSpectrum.points, effAudioCursorHz);

  const handleExportTheoryJson = () => {
    downloadBlob(
      'inv04_welch_psd_theory.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Theoretical Welch PSD & Wiener-Khinchin',
              runNumber: thCtrl.runNumber,
              parameters: thExec,
              results: {
                numSegments: theoretical.corrPsd.numSegments,
                dfHz: theoretical.corrPsd.df,
                correlatedSampleVariance: theoretical.corrStats.unbiasedVariance,
                correlatedIntegratedPsd: theoretical.corrPsd.totalIntegratedPower,
                whiteIntegratedPsd: theoretical.whitePsd.totalIntegratedPower,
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

  const handleExportRxJson = () => {
    downloadBlob(
      'inv04_wireless_interference_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Wireless Interference Analyzer',
              runNumber: rxCtrl.runNumber,
              parameters: rxExec,
              bandInspectionHz: [effRxBandMin, effRxBandMax],
              results: {
                condA: {
                  integratedPower: wirelessData.condA.welchPsd.totalIntegratedPower,
                  bandPower: rxBandPowerA,
                  peakFreqHz: wirelessData.condA.welchPsd.peakFreq,
                  peakPsdDb: wirelessData.condA.welchPsd.peakPsdDb,
                  snrDb: wirelessData.condA.snrDb,
                },
                condB: {
                  integratedPower: wirelessData.condB.welchPsd.totalIntegratedPower,
                  bandPower: rxBandPowerB,
                  peakFreqHz: wirelessData.condB.welchPsd.peakFreq,
                  peakPsdDb: wirelessData.condB.welchPsd.peakPsdDb,
                  snrDb: wirelessData.condB.snrDb,
                  sinrDb: wirelessData.condB.sinrDb,
                  interferenceToNoiseRatioDb: wirelessData.condB.interferenceToNoiseRatioDb,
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

  const handleExportAudioFreqJson = () => {
    const p = audioBundle.params;
    downloadBlob(
      'inv04_audio_frequency_analysis.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Audio Frequency Analysis Laboratory',
              runNumber: audioCtrl.runNumber,
              parameters: p,
              bandInspectionHz: [effAudioBandMin, effAudioBandMax],
              results: {
                conditionA: {
                  label: audioBundle.labelA,
                  sampleRateHz: audioBundle.freqA.sampleRate,
                  analyzedSamples: audioBundle.freqA.analyzedLength,
                  signalVariance: audioBundle.freqA.signalVariance,
                  welchIntegratedPower: audioBundle.freqA.welchPsd.totalIntegratedPower,
                  welchDfHz: audioBundle.freqA.welchPsd.df,
                  welchNumSegments: audioBundle.freqA.welchPsd.numSegments,
                  enbwHz: audioBundle.freqA.welchPsd.enbwHz,
                  peakPsdFreqHz: audioBundle.freqA.welchPsd.peakFreq,
                  peakPsdDbHz: audioBundle.freqA.welchPsd.peakPsdDb,
                  peakAmpFreqHz: audioBundle.freqA.amplitudeSpectrum.peakFreq,
                  peakAmpFs: audioBundle.freqA.amplitudeSpectrum.peakAmplitude,
                  bandPower: audioBandPowerA,
                  snrDb: audioBundle.noiseA.snrDb,
                },
                conditionB: {
                  label: audioBundle.labelB,
                  sampleRateHz: audioBundle.freqB.sampleRate,
                  analyzedSamples: audioBundle.freqB.analyzedLength,
                  signalVariance: audioBundle.freqB.signalVariance,
                  welchIntegratedPower: audioBundle.freqB.welchPsd.totalIntegratedPower,
                  welchDfHz: audioBundle.freqB.welchPsd.df,
                  welchNumSegments: audioBundle.freqB.welchPsd.numSegments,
                  enbwHz: audioBundle.freqB.welchPsd.enbwHz,
                  peakPsdFreqHz: audioBundle.freqB.welchPsd.peakFreq,
                  peakPsdDbHz: audioBundle.freqB.welchPsd.peakPsdDb,
                  peakAmpFreqHz: audioBundle.freqB.amplitudeSpectrum.peakFreq,
                  peakAmpFs: audioBundle.freqB.amplitudeSpectrum.peakAmplitude,
                  bandPower: audioBandPowerB,
                  snrDb: audioBundle.noiseB.snrDb,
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

  const handleExportSensorJson = () => {
    downloadBlob(
      'inv04_sensor_frequency_analysis.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Sensor Signal Frequency Analysis',
              runNumber: sensorCtrl.runNumber,
              parameters: sensorExec,
              bandInspectionHz: [effSensorBandMin, effSensorBandMax],
              results: {
                condA: {
                  integratedPower: sensorData.condA.welchPsd.totalIntegratedPower,
                  bandPower: sensorData.condA.bandPower,
                  peakFreqHz: sensorData.condA.welchPsd.peakFreq,
                  peakPsdDb: sensorData.condA.welchPsd.peakPsdDb,
                  snrDb: sensorData.condA.snrDb,
                },
                condB: {
                  integratedPower: sensorData.condB.welchPsd.totalIntegratedPower,
                  bandPower: sensorData.condB.bandPower,
                  peakFreqHz: sensorData.condB.welchPsd.peakFreq,
                  peakPsdDb: sensorData.condB.welchPsd.peakPsdDb,
                  snrDb: sensorData.condB.snrDb,
                  sinrDb: sensorData.condB.sinrDb,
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

  // Numerical comparison rows strictly matched to active application tab
  const wirelessNumericalRows: NumericalRow[] = [
    {
      metric: 'Welch Resolution (df = fs / nperseg)',
      theoretical: `${rxExec.rxWindow} (${(rxExec.rxOverlap * 100).toFixed(0)}% ovlp)`,
      conditionA: `${wirelessData.condA.welchPsd.df.toFixed(2)}`,
      conditionB: `${wirelessData.condB.welchPsd.df.toFixed(2)}`,
      unit: 'Hz',
    },
    {
      metric: 'Integrated PSD Power (Parseval Check)',
      theoretical: wirelessData.condB.stats.unbiasedVariance.toFixed(4),
      conditionA: wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4),
      conditionB: wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4),
      unit: 'V^2',
    },
    {
      metric: `Selected Band Power (${effRxBandMin.toFixed(0)}–${effRxBandMax.toFixed(0)} Hz)`,
      theoretical: 'sum(S_xx * df)',
      conditionA: rxBandPowerA.toFixed(4),
      conditionB: rxBandPowerB.toFixed(4),
      unit: 'V^2',
    },
    {
      metric: 'Dominant Spectral Peak Frequency',
      theoretical:
        rxExec.intModeB !== 'none'
          ? `${Math.min(rxExec.freq1Hz, rxExec.rxFs * 0.45).toFixed(0)} Hz`
          : rxExec.desiredSignalEnabled
            ? `${Math.min(rxExec.desiredCenterFreqHz, rxExec.rxFs * 0.42).toFixed(0)} Hz`
            : 'Flat Floor',
      conditionA: wirelessData.condA.welchPsd.peakFreq.toFixed(1),
      conditionB: wirelessData.condB.welchPsd.peakFreq.toFixed(1),
      unit: 'Hz',
    },
    {
      metric: 'Peak PSD Magnitude',
      theoretical: `${wirelessData.condA.theoreticalNoiseFloorDbHz.toFixed(2)} (noise floor)`,
      conditionA: wirelessData.condA.welchPsd.peakPsdDb.toFixed(2),
      conditionB: wirelessData.condB.welchPsd.peakPsdDb.toFixed(2),
      unit: 'dB/Hz',
    },
    {
      metric: 'Desired Signal SINR (Signal / [Noise + Int])',
      theoretical: rxExec.desiredSignalEnabled
        ? `SNR ${formatSnrDb(wirelessData.condA.snrDb)} dB`
        : 'Desired Off',
      conditionA: rxExec.desiredSignalEnabled ? formatSnrDb(wirelessData.condA.sinrDb) : '—',
      conditionB: rxExec.desiredSignalEnabled ? formatSnrDb(wirelessData.condB.sinrDb) : '—',
      unit: 'dB',
    },
    {
      metric: 'Interference-to-Noise Ratio (INR)',
      theoretical: '—',
      conditionA: '-Inf (Clean)',
      conditionB: Number.isFinite(wirelessData.condB.interferenceToNoiseRatioDb)
        ? wirelessData.condB.interferenceToNoiseRatioDb.toFixed(2)
        : '-Inf',
      unit: 'dB',
    },
  ];

  const audioExec = audioBundle.params;
  const audioNumericalRows: NumericalRow[] = [
    {
      metric: 'Frequency Resolution (df = fs / nperseg)',
      theoretical: `fs=${audioBundle.freqA.sampleRate} Hz`,
      conditionA: `${audioBundle.freqA.welchPsd.df.toFixed(2)} (K=${audioBundle.freqA.welchPsd.numSegments})`,
      conditionB: `${audioBundle.freqB.welchPsd.df.toFixed(2)} (K=${audioBundle.freqB.welchPsd.numSegments})`,
      unit: 'Hz',
    },
    {
      metric: 'Effective Noise Bandwidth (ENBW)',
      theoretical: '1.50·df (Hann) / 1.00·df (Rect)',
      conditionA: `${audioBundle.freqA.welchPsd.enbwHz.toFixed(2)} (${audioBundle.freqA.welchPsd.enbwBins.toFixed(2)} bins)`,
      conditionB: `${audioBundle.freqB.welchPsd.enbwHz.toFixed(2)} (${audioBundle.freqB.welchPsd.enbwBins.toFixed(2)} bins)`,
      unit: 'Hz',
    },
    {
      metric: 'Time Variance vs Integrated Welch PSD',
      theoretical: 'Parseval: Var ≈ ∫S_xx df',
      conditionA: `${audioBundle.freqA.signalVariance.toFixed(4)} / ${audioBundle.freqA.welchPsd.totalIntegratedPower.toFixed(4)}`,
      conditionB: `${audioBundle.freqB.signalVariance.toFixed(4)} / ${audioBundle.freqB.welchPsd.totalIntegratedPower.toFixed(4)}`,
      unit: 'FS^2',
    },
    {
      metric: `Selected Band Power (${effAudioBandMin.toFixed(0)}–${effAudioBandMax.toFixed(0)} Hz)`,
      theoretical: '∫_{f1}^{f2} S_xx(f) df',
      conditionA: `${audioBandPowerA.toFixed(4)} (${((audioBandPowerA / Math.max(audioBundle.freqA.welchPsd.totalIntegratedPower, 1e-12)) * 100).toFixed(1)}%)`,
      conditionB: `${audioBandPowerB.toFixed(4)} (${((audioBandPowerB / Math.max(audioBundle.freqB.welchPsd.totalIntegratedPower, 1e-12)) * 100).toFixed(1)}%)`,
      unit: 'FS^2',
    },
    {
      metric: 'Dominant Welch PSD Peak',
      theoretical: 'Power Density Peak',
      conditionA: `${audioBundle.freqA.welchPsd.peakFreq.toFixed(1)} Hz (${audioBundle.freqA.welchPsd.peakPsdDb.toFixed(1)} dB/Hz)`,
      conditionB: `${audioBundle.freqB.welchPsd.peakFreq.toFixed(1)} Hz (${audioBundle.freqB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz)`,
      unit: 'Hz / dB/Hz',
    },
    {
      metric: 'Peak Single-Sided Amplitude |X(f)|',
      theoretical: 'Amplitude (FS, not FS^2/Hz)',
      conditionA: `${audioBundle.freqA.amplitudeSpectrum.peakAmplitude.toFixed(4)} @ ${audioBundle.freqA.amplitudeSpectrum.peakFreq.toFixed(1)} Hz`,
      conditionB: `${audioBundle.freqB.amplitudeSpectrum.peakAmplitude.toFixed(4)} @ ${audioBundle.freqB.amplitudeSpectrum.peakFreq.toFixed(1)} Hz`,
      unit: 'FS',
    },
    {
      metric: 'Spectral Centroid (Power-Weighted)',
      theoretical: '∑ f·S_xx / ∑ S_xx',
      conditionA: audioBundle.freqA.spectralCentroidHz.toFixed(1),
      conditionB: audioBundle.freqB.spectralCentroidHz.toFixed(1),
      unit: 'Hz',
    },
    {
      metric: 'Audio SNR (Signal / Disturbance)',
      theoretical: `Ref: ${formatSnrDb(audioBundle.noiseB.expectedSnrDb)} dB`,
      conditionA: formatSnrDb(audioBundle.noiseA.snrDb),
      conditionB: formatSnrDb(audioBundle.noiseB.snrDb),
      unit: 'dB',
    },
  ];

  const sensorNumericalRows: NumericalRow[] = [
    {
      metric: 'Welch Resolution (df = fs / nperseg)',
      theoretical: `${sensorExec.windowType} (${Math.round(sensorExec.overlapRatio * 100)}% ovlp)`,
      conditionA: `${sensorData.condA.welchPsd.df.toFixed(2)} (K=${sensorData.condA.welchPsd.numSegments})`,
      conditionB: `${sensorData.condB.welchPsd.df.toFixed(2)} (K=${sensorData.condB.welchPsd.numSegments})`,
      unit: 'Hz',
    },
    {
      metric: 'Total Integrated PSD (Parseval Check)',
      theoretical: `Var_B = ${sensorData.condB.stats.unbiasedVariance.toFixed(4)}`,
      conditionA: sensorData.condA.welchPsd.totalIntegratedPower.toFixed(4),
      conditionB: sensorData.condB.welchPsd.totalIntegratedPower.toFixed(4),
      unit: 'V^2',
    },
    {
      metric: `Selected Band Power (${effSensorBandMin.toFixed(0)}–${effSensorBandMax.toFixed(0)} Hz)`,
      theoretical: '∫ S_xx(f) df',
      conditionA: sensorData.condA.bandPower.toFixed(4),
      conditionB: `${sensorData.condB.bandPower.toFixed(4)} (${sensorData.condB.bandPowerSharePct.toFixed(1)}%)`,
      unit: 'V^2',
    },
    {
      metric: 'Dominant Spectral Peak Frequency',
      theoretical: sensorExec.interferenceEnabled
        ? `Hum ${sensorExec.interferenceFreqHz} Hz / Sig ${sensorExec.signalFreqHz} Hz`
        : `${sensorExec.signalFreqHz} Hz`,
      conditionA: `${sensorData.condA.welchPsd.peakFreq.toFixed(1)} (${sensorData.condA.welchPsd.peakPsdDb.toFixed(1)} dB/Hz)`,
      conditionB: `${sensorData.condB.welchPsd.peakFreq.toFixed(1)} (${sensorData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz)`,
      unit: 'Hz',
    },
    {
      metric: 'Sensor Signal Power vs Noise + Unwanted',
      theoretical: '10 log10(Ps / (Pn + Pi))',
      conditionA: `${formatSnrDb(sensorData.condA.sinrDb)} (White baseline)`,
      conditionB: `${formatSnrDb(sensorData.condB.sinrDb)} (${sensorExec.noiseProfile})`,
      unit: 'dB SINR',
    },
  ];

  // Theoretical Workbench (preserved)
  const theoreticalControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv4-a" className="text-[16px] font-medium text-[#172B4D]">
            AR(1) Correlation (a)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{thDraft.corrA.toFixed(2)}</span>
        </div>
        <input
          id="inv4-a"
          type="range"
          min={-0.9}
          max={0.9}
          step={0.05}
          value={thDraft.corrA}
          onChange={(e) => thCtrl.updateDraft({ corrA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="inv4-nperseg" className="block text-[16px] font-medium text-[#172B4D]">
          Welch Segment Length (nperseg, Hann 50% overlap)
        </label>
        <select
          id="inv4-nperseg"
          value={thDraft.nperseg}
          onChange={(e) => thCtrl.updateDraft({ nperseg: Number(e.target.value) })}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
        >
          <option value={128}>128 samples (low variance, coarse df)</option>
          <option value={256}>256 samples (balanced)</option>
          <option value={512}>512 samples (fine df, higher ripple)</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="inv4-fs" className="text-[16px] font-medium text-[#172B4D]">
            Sampling Frequency (fs)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{thDraft.thFs} Hz</span>
        </div>
        <input
          id="inv4-fs"
          type="range"
          min={500}
          max={4000}
          step={250}
          value={thDraft.thFs}
          onChange={(e) => thCtrl.updateDraft({ thFs: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <label className="flex items-center gap-2.5 text-[16px] text-[#172B4D] cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={thDraft.showAmplitudeView}
          onChange={(e) => thCtrl.updateDraft({ showAmplitudeView: e.target.checked })}
          className="rounded border-[#DCE3EB] bg-[#FFFFFF]"
        />
        <span>Contrast with Amplitude Spectrum |X(f)|</span>
      </label>

      <div className="pt-2.5 border-t border-[#DCE3EB] space-y-1.5 text-[15px] text-[#52647A]">
        <div className="flex justify-between">
          <span>Welch Segments Averaged (K):</span>
          <span className="font-mono tabular-nums font-medium text-[#172B4D]">
            {theoretical.corrPsd.numSegments}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Bin Spacing (df):</span>
          <span className="font-mono tabular-nums font-medium text-[#172B4D]">
            {theoretical.corrPsd.df.toFixed(2)} Hz
          </span>
        </div>
        <div className="flex justify-between">
          <span>Correlated Var / Int PSD:</span>
          <span className="font-mono tabular-nums font-semibold text-[#15803D]">
            {theoretical.corrStats.unbiasedVariance.toFixed(3)} /{' '}
            {theoretical.corrPsd.totalIntegratedPower.toFixed(3)}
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
        title={`Welch PSD: White Noise vs AR(1) (a = ${thExec.corrA.toFixed(2)}) with Wiener-Khinchin Theory`}
        xLabel="Frequency f (Hz)"
        yLabel="Power Spectral Density (dB/Hz)"
        series={[
          {
            id: 'corrWelch',
            label: `AR(1) Welch PSD (K=${theoretical.corrPsd.numSegments})`,
            color: '#175CD3',
            points: theoretical.corrPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'corrTheory',
            label: 'Wiener-Khinchin Theory',
            color: '#15803D',
            dashed: true,
            points: theoretical.corrPsd.points.map((p) => ({
              x: p.freq,
              y: p.theoreticalPsdDb ?? p.psdDb,
            })),
          },
          {
            id: 'whiteWelch',
            label: 'White Noise Welch PSD',
            color: '#B45309',
            points: theoretical.whitePsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-theoretical-psd"
      />

      {thExec.showAmplitudeView && (
        <LineSeriesPlot
          title="Single-Block Amplitude Spectrum |X(f)| (V) vs Frequency — Contrast with PSD (V^2/Hz)"
          xLabel="Frequency f (Hz)"
          yLabel="Amplitude |X(f)| (V)"
          series={[
            {
              id: 'amp',
              label: 'Single-Sided Amplitude Spectrum',
              color: '#B45309',
              points: theoretical.corrAmp.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
          ]}
        />
      )}
    </div>
  );

  // Tab 1: Wireless Interference Controls & Plots
  const wirelessControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <span className="block text-[16px] text-[#172B4D] font-medium">Interactive Wireless Scenarios</span>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              id: 'clean-white',
              label: 'A. Clean White Floor',
              patch: { noiseStd: 0.45, noiseModeB: 'white' as const, intModeB: 'none' as InterferenceMode, rxWindow: 'hann' as WindowType, rxNperseg: 256 },
            },
            {
              id: 'high-noise',
              label: 'B. High Noise Floor',
              patch: { noiseStd: 1.05, noiseModeB: 'white' as const, intModeB: 'single' as InterferenceMode, rxWindow: 'hann' as WindowType, rxNperseg: 256 },
            },
            {
              id: 'multi-jam',
              label: 'C. Multi-Jammer + AR(1)',
              patch: { noiseStd: 0.55, noiseModeB: 'correlated' as const, rxCorrA: 0.75, intModeB: 'multi' as InterferenceMode, rxWindow: 'hann' as WindowType, rxNperseg: 256 },
            },
            {
              id: 'rect-leakage',
              label: 'D. Rect Leakage Test',
              patch: { noiseStd: 0.35, noiseModeB: 'white' as const, intModeB: 'single' as InterferenceMode, freq1Hz: 233, amp1: 1.9, rxWindow: 'rectangular' as WindowType, rxNperseg: 256 },
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => rxCtrl.updateDraft(preset.patch)}
              className="py-2 px-2.5 rounded-md text-[14px] font-semibold bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:bg-[#EFF6FF] hover:text-[#175CD3] transition-colors text-left"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3 space-y-2.5">
        <label className="flex items-center gap-2.5 text-[16px] text-[#172B4D] font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={rxDraft.desiredSignalEnabled}
            onChange={(e) => rxCtrl.updateDraft({ desiredSignalEnabled: e.target.checked })}
            className="rounded border-[#DCE3EB] bg-[#FFFFFF]"
          />
          <span>Include Desired Communication Signal</span>
        </label>

        {rxDraft.desiredSignalEnabled && (
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between items-baseline">
                <label htmlFor="rx-sig-freq" className="text-[16px] font-medium text-[#172B4D]">
                  Desired Carrier Center
                </label>
                <span className="font-mono tabular-nums text-[16px] font-semibold text-[#15803D]">
                  {Math.min(rxDraft.desiredCenterFreqHz, Math.floor(rxDraft.rxFs * 0.42))} Hz
                </span>
              </div>
              <input
                id="rx-sig-freq"
                type="range"
                min={100}
                max={Math.floor(rxDraft.rxFs * 0.42)}
                step={20}
                value={Math.min(rxDraft.desiredCenterFreqHz, Math.floor(rxDraft.rxFs * 0.42))}
                onChange={(e) => rxCtrl.updateDraft({ desiredCenterFreqHz: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-baseline">
                <label htmlFor="rx-sig-amp" className="text-[16px] font-medium text-[#172B4D]">
                  Desired Signal Strength
                </label>
                <span className="font-mono tabular-nums text-[16px] font-semibold text-[#15803D]">
                  {rxDraft.desiredSignalAmp.toFixed(2)} V
                </span>
              </div>
              <input
                id="rx-sig-amp"
                type="range"
                min={0.2}
                max={2.0}
                step={0.1}
                value={rxDraft.desiredSignalAmp}
                onChange={(e) => rxCtrl.updateDraft({ desiredSignalAmp: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="rx-noise-std" className="text-[16px] font-medium text-[#172B4D]">
            Background Noise Intensity (sigma)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
            {rxDraft.noiseStd.toFixed(2)} V (var={(rxDraft.noiseStd ** 2).toFixed(2)})
          </span>
        </div>
        <input
          id="rx-noise-std"
          type="range"
          min={0.1}
          max={1.5}
          step={0.05}
          value={rxDraft.noiseStd}
          onChange={(e) => rxCtrl.updateDraft({ noiseStd: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="rx-noise" className="block text-[16px] font-medium text-[#172B4D]">
          Condition B Noise Floor
        </label>
        <select
          id="rx-noise"
          value={rxDraft.noiseModeB}
          onChange={(e) =>
            rxCtrl.updateDraft({ noiseModeB: e.target.value as 'white' | 'correlated' })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="white">White Background Noise</option>
          <option value="correlated">Correlated Colored Noise (AR(1))</option>
        </select>
      </div>

      {rxDraft.noiseModeB === 'correlated' && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-baseline">
            <label htmlFor="rx-corra" className="text-[16px] font-medium text-[#172B4D]">
              Noise Correlation (a)
            </label>
            <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
              {rxDraft.rxCorrA.toFixed(2)}
            </span>
          </div>
          <input
            id="rx-corra"
            type="range"
            min={-0.85}
            max={0.9}
            step={0.05}
            value={rxDraft.rxCorrA}
            onChange={(e) => rxCtrl.updateDraft({ rxCorrA: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="rx-int" className="block text-[16px] font-medium text-[#172B4D]">
          Interference Condition (Condition B)
        </label>
        <select
          id="rx-int"
          value={rxDraft.intModeB}
          onChange={(e) => rxCtrl.updateDraft({ intModeB: e.target.value as InterferenceMode })}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="none">No Tone Interference</option>
          <option value="single">Single-Frequency Interferer</option>
          <option value="multi">Multi-Frequency Interferers</option>
        </select>
      </div>

      {rxDraft.intModeB !== 'none' && (
        <>
          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="rx-f1" className="text-[16px] font-medium text-[#172B4D]">
                Interferer 1 Frequency
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">
                {Math.min(rxDraft.freq1Hz, rxDraft.rxFs * 0.45)} Hz
              </span>
            </div>
            <input
              id="rx-f1"
              type="range"
              min={60}
              max={Math.floor(rxDraft.rxFs * 0.45)}
              step={20}
              value={Math.min(rxDraft.freq1Hz, rxDraft.rxFs * 0.45)}
              onChange={(e) => rxCtrl.updateDraft({ freq1Hz: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="rx-a1" className="text-[16px] font-medium text-[#172B4D]">
                Interferer 1 Strength
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{rxDraft.amp1.toFixed(2)} V</span>
            </div>
            <input
              id="rx-a1"
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={rxDraft.amp1}
              onChange={(e) => rxCtrl.updateDraft({ amp1: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </>
      )}

      {rxDraft.intModeB === 'multi' && (
        <>
          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="rx-f2" className="text-[16px] font-medium text-[#172B4D]">
                Interferer 2 Frequency
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
                {Math.min(rxDraft.freq2Hz, rxDraft.rxFs * 0.45)} Hz
              </span>
            </div>
            <input
              id="rx-f2"
              type="range"
              min={80}
              max={Math.floor(rxDraft.rxFs * 0.45)}
              step={20}
              value={Math.min(rxDraft.freq2Hz, rxDraft.rxFs * 0.45)}
              onChange={(e) => rxCtrl.updateDraft({ freq2Hz: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="rx-a2" className="text-[16px] font-medium text-[#172B4D]">
                Interferer 2 Strength
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#B45309]">
                {rxDraft.amp2.toFixed(2)} V
              </span>
            </div>
            <input
              id="rx-a2"
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={rxDraft.amp2}
              onChange={(e) => rxCtrl.updateDraft({ amp2: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline">
          <label htmlFor="rx-fs" className="text-[16px] font-medium text-[#172B4D]">
            Receiver Sampling Rate (fs)
          </label>
          <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{rxDraft.rxFs} Hz</span>
        </div>
        <input
          id="rx-fs"
          type="range"
          min={1000}
          max={4000}
          step={500}
          value={rxDraft.rxFs}
          onChange={(e) => rxCtrl.updateDraft({ rxFs: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1.5">
          <label htmlFor="rx-win" className="block text-[15px] font-medium text-[#172B4D]">
            Window
          </label>
          <select
            id="rx-win"
            value={rxDraft.rxWindow}
            onChange={(e) => rxCtrl.updateDraft({ rxWindow: e.target.value as WindowType })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-2 text-[16px] text-[#172B4D]"
          >
            <option value="hann">Hann</option>
            <option value="rectangular">Rect</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="rx-nperseg" className="block text-[15px] font-medium text-[#172B4D]">
            Welch N_seg
          </label>
          <select
            id="rx-nperseg"
            value={rxDraft.rxNperseg}
            onChange={(e) => rxCtrl.updateDraft({ rxNperseg: Number(e.target.value) })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-2 font-mono text-[16px] text-[#172B4D]"
          >
            <option value={128}>128</option>
            <option value={256}>256</option>
            <option value={512}>512</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="rx-overlap" className="block text-[15px] font-medium text-[#172B4D]">
            Overlap
          </label>
          <select
            id="rx-overlap"
            value={rxDraft.rxOverlap}
            onChange={(e) => rxCtrl.updateDraft({ rxOverlap: Number(e.target.value) })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-2 font-mono text-[16px] text-[#172B4D]"
          >
            <option value={0}>0%</option>
            <option value={0.25}>25%</option>
            <option value={0.5}>50%</option>
            <option value={0.75}>75%</option>
          </select>
        </div>
      </div>

      <label className="flex items-center gap-2.5 text-[16px] text-[#172B4D] cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={rxDraft.showRxAmplitude}
          onChange={(e) => rxCtrl.updateDraft({ showRxAmplitude: e.target.checked })}
          className="rounded border-[#DCE3EB] bg-[#FFFFFF]"
        />
        <span>Show Amplitude Spectrum |X(f)| (V)</span>
      </label>

      <ExperimentControlBar
        status={rxCtrl.status}
        runNumber={rxCtrl.runNumber}
        isDirty={rxCtrl.isDirty}
        autoRun={rxCtrl.autoRun}
        onToggleAutoRun={rxCtrl.setAutoRun}
        onRun={rxCtrl.runExperiment}
        onCancel={rxCtrl.cancelOrRevert}
        onRestoreDefaults={rxCtrl.restoreDefaults}
        onExportJson={handleExportRxJson}
      />
    </div>
  );

  const wirelessPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Time-Domain Received Signal Snippet (Clean Channel vs Interfered Channel)"
        xLabel="Time (s)"
        yLabel="Amplitude (V)"
        series={[
          ...(rxExec.desiredSignalEnabled
            ? [
                {
                  id: 'desired',
                  label: 'Desired Comm Signal Only',
                  color: '#15803D',
                  dashed: true,
                  points: wirelessData.condA.time.slice(0, 200).map((x, i) => ({
                    x,
                    y: wirelessData.condA.desiredSignal[i],
                  })),
                },
              ]
            : []),
          {
            id: 'rxA',
            label: 'Cond A: Baseline White Channel',
            color: '#175CD3',
            points: wirelessData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: wirelessData.condA.signal[i],
            })),
          },
          {
            id: 'rxB',
            label: `Cond B: ${rxExec.noiseModeB} + ${rxExec.intModeB} interference`,
            color: '#B45309',
            points: wirelessData.condB.time.slice(0, 200).map((x, i) => ({
              x,
              y: wirelessData.condB.signal[i],
            })),
          },
        ]}
      />
      <LineSeriesPlot
        title={`Wireless Receiver Welch PSD Comparison (fs = ${rxExec.rxFs} Hz, nperseg = ${wirelessData.condB.welchPsd.nperseg}, ${wirelessData.condB.welchPsd.windowType}, K=${wirelessData.condB.welchPsd.numSegments})`}
        xLabel="Frequency (Hz)"
        yLabel="PSD (dB/Hz)"
        series={[
          {
            id: 'psdA',
            label: 'Cond A: Clean White Baseline',
            color: '#175CD3',
            points: wirelessData.condA.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'psdB',
            label: `Cond B: ${rxExec.noiseModeB} + ${rxExec.intModeB}`,
            color: '#B45309',
            points: wirelessData.condB.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-wireless-psd"
      />

      {rxExec.showRxAmplitude && (
        <LineSeriesPlot
          title="Wireless Single-Sided Amplitude Spectrum |X(f)| (V) vs Welch PSD (V^2/Hz)"
          xLabel="Frequency (Hz)"
          yLabel="Amplitude |X(f)| (V)"
          series={[
            {
              id: 'rxAmpA',
              label: 'Cond A Amplitude |X(f)|',
              color: '#175CD3',
              points: wirelessData.condA.amplitudeSpectrum.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
            {
              id: 'rxAmpB',
              label: 'Cond B Amplitude |X(f)|',
              color: '#B45309',
              points: wirelessData.condB.amplitudeSpectrum.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
          ]}
        />
      )}

      {/* Wireless Peak, Frequency Cursor & Band-Power Inspector */}
      <div
        data-testid="inv4-wireless-inspector"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-3 text-[16px] shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[18px] font-semibold text-[#172B4D]">
              Spectrum Peak, Cursor &amp; Channel Band-Power Inspector
            </h4>
            <p className="text-[15px] text-[#52647A]">
              Inspect dominant interference peaks, scrub any frequency bin, or measure integrated channel power over [f_min, f_max].
            </p>
          </div>
          {rxExec.desiredSignalEnabled && (
            <span className="px-3 py-1 rounded-md font-mono text-[14px] font-semibold border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]">
              SINR: Cond A {formatSnrDb(wirelessData.condA.sinrDb)} dB vs Cond B {formatSnrDb(wirelessData.condB.sinrDb)} dB
            </span>
          )}
        </div>

        {wirelessData.condB.topPeaks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-medium text-[#52647A] mr-1">Cond B Peaks:</span>
            {wirelessData.condB.topPeaks.map((pk) => (
              <button
                key={pk.bin}
                type="button"
                onClick={() => setRxCursorHz(Math.round(pk.freq))}
                className={`px-2.5 py-1 rounded-md text-[14px] font-mono tabular-nums border transition-colors ${
                  Math.abs(effRxCursorHz - pk.freq) <= wirelessData.condB.welchPsd.df
                    ? 'bg-[#B45309] text-[#FFFFFF] border-[#B45309] font-semibold shadow-xs'
                    : 'bg-[#F5F7FA] text-[#172B4D] border-[#DCE3EB] hover:border-[#175CD3] hover:bg-[#EFF6FF]'
                }`}
              >
                {pk.freq.toFixed(1)} Hz ({pk.psdDb.toFixed(1)} dB/Hz)
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-[#DCE3EB]">
          <div className="space-y-1.5">
            <div className="flex justify-between items-baseline">
              <label htmlFor="rx-cursor-freq" className="text-[16px] font-medium text-[#172B4D]">
                Frequency Cursor
              </label>
              <span className="font-mono tabular-nums text-[16px] font-semibold text-[#175CD3]">{effRxCursorHz.toFixed(0)} Hz</span>
            </div>
            <input
              id="rx-cursor-freq"
              type="range"
              min={0}
              max={rxNyquist}
              step={Math.max(1, Math.round(wirelessData.condB.welchPsd.df))}
              value={effRxCursorHz}
              onChange={(e) => setRxCursorHz(Number(e.target.value))}
              className="w-full"
            />
            <div className="text-[14px] font-mono tabular-nums text-[#52647A]">
              A: {rxCursorA.psdDb.toFixed(1)} dB/Hz · B: {rxCursorB.psdDb.toFixed(1)} dB/Hz
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rx-band-min" className="block text-[16px] font-medium text-[#172B4D]">
              Band Min (Hz)
            </label>
            <input
              id="rx-band-min"
              type="number"
              min={0}
              max={rxNyquist}
              step={20}
              value={rxBandMinHz}
              onChange={(e) => setRxBandMinHz(Math.max(0, Number(e.target.value) || 0))}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rx-band-max" className="block text-[16px] font-medium text-[#172B4D]">
              Band Max (Hz)
            </label>
            <input
              id="rx-band-max"
              type="number"
              min={0}
              max={rxNyquist}
              step={20}
              value={rxBandMaxHz}
              onChange={(e) => setRxBandMaxHz(Math.min(rxNyquist, Number(e.target.value) || rxNyquist))}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums text-[15px]">
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">
              Cond A Band Power ({effRxBandMin.toFixed(0)}–{effRxBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#175CD3] font-semibold">{rxBandPowerA.toFixed(4)} V^2</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">
              Cond B Band Power ({effRxBandMin.toFixed(0)}–{effRxBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#B45309] font-semibold">{rxBandPowerB.toFixed(4)} V^2</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">Desired Sig Power</div>
            <div className="text-[#15803D] font-semibold">
              {wirelessData.condA.desiredSignalPower.toFixed(4)} V^2
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">Cond B Noise / Int</div>
            <div className="text-[#172B4D] font-semibold">
              {wirelessData.condB.noisePower.toFixed(3)} / {wirelessData.condB.interferencePower.toFixed(3)}
            </div>
          </div>
        </div>

        {/* Targeted Notch Suppression Conceptual Estimate */}
        {rxExec.intModeB !== 'none' && wirelessData.condB.interferencePower > 1e-6 && (() => {
          const peakHz = wirelessData.condB.welchPsd.peakFreq;
          const df = wirelessData.condB.welchPsd.df;
          const notchRadius = Math.max(2 * df, 30);
          const remainingNoiseAndInt = Math.max(1e-6, wirelessData.condB.noisePower);
          const estPostNotchSinrDb = rxExec.desiredSignalEnabled
            ? 10 * Math.log10(Math.max(1e-9, wirelessData.condB.desiredSignalPower) / remainingNoiseAndInt)
            : null;
          const desiredCarrierHz = Math.min(rxExec.desiredCenterFreqHz, rxExec.rxFs * 0.42);
          const carrierOverlap =
            rxExec.desiredSignalEnabled && Math.abs(desiredCarrierHz - peakHz) <= notchRadius;
          return (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-md p-3 text-[15px] space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#15803D]">
                  Targeted Welch Notch Estimate (centered at {peakHz.toFixed(1)} Hz, ±{notchRadius.toFixed(0)} Hz)
                </span>
                {estPostNotchSinrDb !== null && (
                  <span className="font-mono tabular-nums text-[14px] font-medium text-[#172B4D]">
                    Current SINR: {formatSnrDb(wirelessData.condB.sinrDb)} dB → Ideal Notch Estimate:{' '}
                    {carrierOverlap ? 'Blocked (carrier overlap!)' : `${formatSnrDb(estPostNotchSinrDb)} dB`}
                  </span>
                )}
              </div>
              <p className="text-[#52647A]">
                {carrierOverlap
                  ? `Warning: Desired carrier (${desiredCarrierHz.toFixed(0)} Hz) sits inside the jammer notch band—a notch filter would erase the useful signal too. Shift carrier frequency instead.`
                  : 'Removing only this narrow jammer spike preserves nearby carriers, assuming the interference tone stays steady inside the notch bandwidth.'}
              </p>
            </div>
          );
        })()}
      </div>
    </div>
  );

  // Active Condition Editor helper for Tab 2
  const isEditingA = editingSide === 'A';
  const activeSource = isEditingA ? audioDraft.sourceA : audioDraft.sourceB;
  const activeNoiseModel = isEditingA ? audioDraft.noiseModelA : audioDraft.noiseModelB;
  const activeNoiseStd = isEditingA ? audioDraft.noiseStdA : audioDraft.noiseStdB;
  const activeArCoef = isEditingA ? audioDraft.arCoefA : audioDraft.arCoefB;
  const activeIntEnabled = isEditingA ? audioDraft.intEnabledA : audioDraft.intEnabledB;
  const activeIntFreq = isEditingA ? audioDraft.intFreqA : audioDraft.intFreqB;
  const activeIntAmp = isEditingA ? audioDraft.intAmpA : audioDraft.intAmpB;
  const activeWindow = isEditingA ? audioDraft.windowA : audioDraft.windowB;
  const activeNperseg = isEditingA ? audioDraft.npersegA : audioDraft.npersegB;
  const activeOverlap = isEditingA ? audioDraft.overlapA : audioDraft.overlapB;
  const activeFftSize = isEditingA ? audioDraft.fftSizeA : audioDraft.fftSizeB;
  const activeSeed = isEditingA ? audioDraft.seedA : audioDraft.seedB;

  const updateActiveSide = (patch: Partial<{
    source: AudioSourceMode;
    noiseModel: AudioNoiseModel;
    noiseStd: number;
    arCoef: number;
    intEnabled: boolean;
    intFreq: number;
    intAmp: number;
    window: WindowType;
    nperseg: number;
    overlap: number;
    fftSize: number;
    seed: number;
  }>) => {
    const mapped: Partial<Inv4AudioParams> = { presetId: 'custom' };
    if (isEditingA) {
      if (patch.source !== undefined) mapped.sourceA = patch.source;
      if (patch.noiseModel !== undefined) mapped.noiseModelA = patch.noiseModel;
      if (patch.noiseStd !== undefined) mapped.noiseStdA = patch.noiseStd;
      if (patch.arCoef !== undefined) mapped.arCoefA = patch.arCoef;
      if (patch.intEnabled !== undefined) mapped.intEnabledA = patch.intEnabled;
      if (patch.intFreq !== undefined) mapped.intFreqA = patch.intFreq;
      if (patch.intAmp !== undefined) mapped.intAmpA = patch.intAmp;
      if (patch.window !== undefined) mapped.windowA = patch.window;
      if (patch.nperseg !== undefined) mapped.npersegA = patch.nperseg;
      if (patch.overlap !== undefined) mapped.overlapA = patch.overlap;
      if (patch.fftSize !== undefined) mapped.fftSizeA = patch.fftSize;
      if (patch.seed !== undefined) mapped.seedA = patch.seed;
    } else {
      if (patch.source !== undefined) mapped.sourceB = patch.source;
      if (patch.noiseModel !== undefined) mapped.noiseModelB = patch.noiseModel;
      if (patch.noiseStd !== undefined) mapped.noiseStdB = patch.noiseStd;
      if (patch.arCoef !== undefined) mapped.arCoefB = patch.arCoef;
      if (patch.intEnabled !== undefined) mapped.intEnabledB = patch.intEnabled;
      if (patch.intFreq !== undefined) mapped.intFreqB = patch.intFreq;
      if (patch.intAmp !== undefined) mapped.intAmpB = patch.intAmp;
      if (patch.window !== undefined) mapped.windowB = patch.window;
      if (patch.nperseg !== undefined) mapped.npersegB = patch.nperseg;
      if (patch.overlap !== undefined) mapped.overlapB = patch.overlap;
      if (patch.fftSize !== undefined) mapped.fftSizeB = patch.fftSize;
      if (patch.seed !== undefined) mapped.seedB = patch.seed;
    }
    audioCtrl.updateDraft(mapped);
  };

  // Tab 2: Audio Frequency Analysis Laboratory Controls
  const audioControls = (
    <div className="space-y-4 text-[16px]">
      {/* Quick Preset Experiments A-F */}
      <div className="space-y-1.5">
        <span className="block text-[16px] text-[#172B4D] font-medium">Interactive Experiments (A–F)</span>
        <div className="grid grid-cols-1 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          {(
            [
              { id: 'clean_vs_gaussian', label: 'A. Clean Signal vs Gaussian Noise' },
              { id: 'white_vs_ar1', label: 'B. White Noise vs AR(1) Noise' },
              { id: 'clean_vs_narrowband', label: 'C. No Interference vs Narrowband Tone' },
              { id: 'speech_vs_noise', label: 'D. Speech Formant vs Broadband Noise' },
              { id: 'hann_vs_rect', label: 'E. Hann Window vs Rectangular Window' },
              { id: 'welch_seg_overlap', label: 'F. Segment Length & Overlap Trade-Off' },
            ] as const
          ).map((exp) => (
            <button
              key={exp.id}
              type="button"
              onClick={() => handleApplyAudioPreset(exp.id)}
              className={`text-left px-3 py-2 rounded-md text-[14px] font-semibold transition-colors ${
                audioDraft.presetId === exp.id
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#172B4D] hover:bg-[#FFFFFF] border border-transparent'
              }`}
            >
              {exp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Audio Source & Upload */}
      <div className="space-y-1.5">
        <label htmlFor="audio-freq-source" className="block text-[16px] text-[#172B4D] font-medium">
          Primary Audio Source
        </label>
        <select
          id="audio-freq-source"
          value={audioDraft.primarySource}
          onChange={(e) => {
            const nextSource = e.target.value as AudioSourceMode;
            const nextLen =
              nextSource === 'uploaded' && uploadedAudio
                ? uploadedAudio.samples.length
                : Math.round(DEFAULT_AUDIO_SAMPLE_RATE * audioDraft.durationSec);
            audioCtrl.updateDraft({
              presetId: 'custom',
              primarySource: nextSource,
              sourceA: nextSource,
              sourceB: nextSource,
              sampleCount: nextLen,
            });
          }}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="harmonic">Harmonic Stack (220 + 440 + 660 Hz)</option>
          <option value="speech_formant">Speech-Like Formant Signal (140 Hz + Formants)</option>
          <option value="chirp">Linear Chirp (180–1800 Hz Time-Varying)</option>
          <option value="nonperiodic_noise">Broadband Random Noise Burst</option>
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
        <div className="flex justify-between items-baseline">
          <label htmlFor="audio-freq-samples" className="text-[16px] font-medium text-[#172B4D]">
            Analyzed Length (N)
          </label>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
            {draftEffectiveSamples.toLocaleString()} ({(draftEffectiveSamples / draftPrimarySource.sampleRate).toFixed(2)}s @ {draftPrimarySource.sampleRate} Hz)
          </span>
        </div>
        <input
          id="audio-freq-samples"
          type="range"
          min={Math.min(512, draftPrimarySource.samples.length)}
          max={Math.min(MEDIA_LIMITS.audio.maxSamples, draftPrimarySource.samples.length)}
          step={Math.max(128, Math.floor(draftPrimarySource.samples.length / 20))}
          value={draftEffectiveSamples}
          onChange={(e) => audioCtrl.updateDraft({ sampleCount: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      {/* Independent Condition A vs Condition B Parameter Editor */}
      <div className="border border-[#DCE3EB] rounded-lg p-3.5 bg-[#F5F7FA] space-y-3">
        <div className="space-y-1.5">
          <span className="block text-[14px] font-semibold uppercase tracking-wider text-[#52647A]">
            Independent Condition Parameters
          </span>
          <div className="grid grid-cols-2 gap-1.5 bg-[#FFFFFF] p-1 rounded-lg border border-[#DCE3EB]">
            <button
              type="button"
              onClick={() => setEditingSide('A')}
              className={`py-2 rounded-md text-[15px] font-semibold transition-colors ${
                isEditingA
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Edit Condition A
            </button>
            <button
              type="button"
              onClick={() => setEditingSide('B')}
              className={`py-2 rounded-md text-[15px] font-semibold transition-colors ${
                !isEditingA
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              Edit Condition B
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cond-source" className="block text-[15px] font-medium text-[#172B4D]">
            Condition {editingSide} Source
          </label>
          <select
            id="cond-source"
            value={activeSource}
            onChange={(e) => updateActiveSide({ source: e.target.value as AudioSourceMode })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
          >
            <option value="harmonic">Harmonic Stack</option>
            <option value="speech_formant">Speech-Like Formant</option>
            <option value="chirp">Linear Chirp</option>
            <option value="nonperiodic_noise">Broadband Random Noise</option>
            {uploadedAudio && <option value="uploaded">Uploaded: {uploadedAudio.label}</option>}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cond-noise-model" className="block text-[15px] font-medium text-[#172B4D]">
            Condition {editingSide} Noise Model
          </label>
          <select
            id="cond-noise-model"
            value={activeNoiseModel}
            onChange={(e) =>
              updateActiveSide({
                noiseModel: e.target.value as AudioNoiseModel,
                noiseStd:
                  e.target.value === 'clean'
                    ? 0
                    : activeNoiseStd === 0
                      ? 0.16
                      : activeNoiseStd,
              })
            }
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
          >
            <option value="clean">No Added Noise (Clean)</option>
            <option value="gaussian">White Gaussian Noise</option>
            <option value="uniform">White Uniform Noise</option>
            <option value="ar1">Correlated AR(1) Noise</option>
          </select>
        </div>

        {activeNoiseModel !== 'clean' && (
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="cond-noise-std" className="text-[15px] font-medium text-[#172B4D]">
                Noise Std (sigma)
              </label>
              <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
                {activeNoiseStd.toFixed(2)} FS
              </span>
            </div>
            <input
              id="cond-noise-std"
              type="range"
              min={0}
              max={0.5}
              step={0.02}
              value={activeNoiseStd}
              onChange={(e) => updateActiveSide({ noiseStd: Number(e.target.value) })}
              className="w-full accent-[#175CD3]"
            />
          </div>
        )}

        {activeNoiseModel === 'ar1' && (
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="cond-ar" className="text-[15px] font-medium text-[#172B4D]">
                AR(1) Coefficient (a)
              </label>
              <span className="font-mono tabular-nums text-[15px] font-semibold text-[#B45309]">
                {activeArCoef.toFixed(2)}
              </span>
            </div>
            <input
              id="cond-ar"
              type="range"
              min={-0.95}
              max={0.95}
              step={0.05}
              value={activeArCoef}
              onChange={(e) => updateActiveSide({ arCoef: Number(e.target.value) })}
              className="w-full accent-[#B45309]"
            />
          </div>
        )}

        <label className="flex items-center gap-2.5 text-[15px] text-[#172B4D] font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={activeIntEnabled}
            onChange={(e) => updateActiveSide({ intEnabled: e.target.checked })}
            className="w-4 h-4 rounded border-[#DCE3EB] accent-[#175CD3]"
          />
          <span>Add Narrowband Sinusoidal Interference</span>
        </label>

        {activeIntEnabled && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="cond-int-freq" className="text-[14px] font-medium text-[#172B4D]">
                  Tone Freq
                </label>
                <span className="font-mono text-[14px] font-semibold text-[#B45309]">
                  {Math.round(activeIntFreq)} Hz
                </span>
              </div>
              <input
                id="cond-int-freq"
                type="range"
                min={100}
                max={Math.floor(draftPrimarySource.sampleRate * 0.45)}
                step={25}
                value={Math.min(activeIntFreq, Math.floor(draftPrimarySource.sampleRate * 0.45))}
                onChange={(e) => updateActiveSide({ intFreq: Number(e.target.value) })}
                className="w-full accent-[#B45309]"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="cond-int-amp" className="text-[14px] font-medium text-[#172B4D]">
                  Tone Amp
                </label>
                <span className="font-mono text-[14px] font-semibold text-[#B45309]">
                  {activeIntAmp.toFixed(2)}
                </span>
              </div>
              <input
                id="cond-int-amp"
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={activeIntAmp}
                onChange={(e) => updateActiveSide({ intAmp: Number(e.target.value) })}
                className="w-full accent-[#B45309]"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#DCE3EB]">
          <div className="space-y-1.5">
            <label htmlFor="cond-window" className="block text-[14px] font-medium text-[#172B4D]">
              Window Type
            </label>
            <select
              id="cond-window"
              value={activeWindow}
              onChange={(e) => updateActiveSide({ window: e.target.value as WindowType })}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-1.5 text-[16px] text-[#172B4D]"
            >
              <option value="hann">Hann</option>
              <option value="rectangular">Rectangular</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cond-nperseg" className="block text-[14px] font-medium text-[#172B4D]">
              Welch N_seg
            </label>
            <select
              id="cond-nperseg"
              value={activeNperseg}
              onChange={(e) => updateActiveSide({ nperseg: Number(e.target.value) })}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            >
              <option value={128}>128</option>
              <option value={256}>256</option>
              <option value={512}>512</option>
              <option value={1024}>1024</option>
              <option value={2048}>2048</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cond-overlap" className="block text-[14px] font-medium text-[#172B4D]">
              Overlap
            </label>
            <select
              id="cond-overlap"
              value={activeOverlap}
              onChange={(e) => updateActiveSide({ overlap: Number(e.target.value) })}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            >
              <option value={0}>0%</option>
              <option value={0.25}>25%</option>
              <option value={0.5}>50%</option>
              <option value={0.75}>75%</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cond-fftsize" className="block text-[14px] font-medium text-[#172B4D]">
              STFT / Amp FFT
            </label>
            <select
              id="cond-fftsize"
              value={activeFftSize}
              onChange={(e) => updateActiveSide({ fftSize: Number(e.target.value) })}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            >
              <option value={128}>128</option>
              <option value={256}>256</option>
              <option value={512}>512</option>
              <option value={1024}>1024</option>
              <option value={2048}>2048</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cond-seed" className="block text-[15px] font-medium text-[#172B4D]">
            Condition {editingSide} PRNG Seed
          </label>
          <input
            id="cond-seed"
            type="number"
            value={activeSeed}
            onChange={(e) => updateActiveSide({ seed: Number(e.target.value) || 1 })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-1.5 font-mono text-[17px] text-[#172B4D]"
          />
        </div>

        <div className="text-[13px] text-[#52647A] space-y-1 pt-2 border-t border-[#DCE3EB]">
          <div className="text-[#175CD3] font-medium truncate">
            A: {formatConditionSummary(audioDraft.sourceA, audioDraft.noiseModelA, audioDraft.noiseStdA, audioDraft.arCoefA, audioDraft.intEnabledA, audioDraft.intFreqA, audioDraft.intAmpA, audioDraft.windowA, audioDraft.npersegA, audioDraft.overlapA)}
          </div>
          <div className="text-[#B45309] font-medium truncate">
            B: {formatConditionSummary(audioDraft.sourceB, audioDraft.noiseModelB, audioDraft.noiseStdB, audioDraft.arCoefB, audioDraft.intEnabledB, audioDraft.intFreqB, audioDraft.intAmpB, audioDraft.windowB, audioDraft.npersegB, audioDraft.overlapB)}
          </div>
        </div>
      </div>

      <ExperimentControlBar
        status={audioCtrl.status}
        runNumber={audioCtrl.runNumber}
        isDirty={audioCtrl.isDirty}
        autoRun={audioCtrl.autoRun}
        onToggleAutoRun={audioCtrl.setAutoRun}
        onRun={() => void executeAudioFreqSimulation(audioDraft)}
        onCancel={handleCancelOrRevertAudio}
        onRestoreDefaults={handleRestoreAudioDefaults}
        onExportJson={handleExportAudioFreqJson}
        canCancel={audioCtrl.status === 'running' || audioCtrl.isDirty}
        runLabel="Run Audio Analysis"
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

  // Tab 2: Audio Frequency Analysis Plots & Interactive Panels
  const audioPlots = (
    <div className="space-y-4">
      <AudioPlayerBar tracks={audioTracks} />

      {/* Waveform Display Switcher & Time-Domain Plot */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-2.5 text-[15px]">
        <span className="text-[#172B4D] font-semibold">
          Audio Waveform Display ({audioWaveforms.condAPts.length.toLocaleString()} plotted pts max 2,000)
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
            Full Clip ({audioBundle.noiseA.durationSec.toFixed(2)}s)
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

      <LineSeriesPlot
        title="Time-Domain Audio Waveform (Condition A vs Condition B)"
        xLabel="Time (s)"
        yLabel="Amplitude (FS)"
        height={210}
        series={[
          {
            id: 'audioA',
            label: `${audioBundle.labelA} (SNR ${formatSnrDb(audioBundle.noiseA.snrDb)} dB)`,
            color: '#175CD3',
            points: audioWaveforms.condAPts,
          },
          {
            id: 'audioB',
            label: `${audioBundle.labelB} (SNR ${formatSnrDb(audioBundle.noiseB.snrDb)} dB)`,
            color: '#B45309',
            dashed: waveformView === 'zoom',
            points: audioWaveforms.condBPts,
          },
        ]}
        testId="inv4-audio-waveform"
      />

      {/* Welch PSD & Amplitude Spectrum A/B Comparison */}
      <LineSeriesPlot
        title={`Welch Power Spectral Density (dB/Hz) — A: df=${audioBundle.freqA.welchPsd.df.toFixed(1)}Hz vs B: df=${audioBundle.freqB.welchPsd.df.toFixed(1)}Hz`}
        xLabel="Frequency (Hz)"
        yLabel="PSD (dB/Hz)"
        series={[
          {
            id: 'audioPsdA',
            label: `${audioBundle.labelA} (K=${audioBundle.freqA.welchPsd.numSegments})`,
            color: '#175CD3',
            points: audioBundle.freqA.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'audioPsdB',
            label: `${audioBundle.labelB} (K=${audioBundle.freqB.welchPsd.numSegments})`,
            color: '#B45309',
            points: audioBundle.freqB.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-audio-welch-psd"
      />

      <LineSeriesPlot
        title={`Single-Sided Amplitude Spectrum |X(f)| (FS) — Distinct from Power Spectral Density (FS^2/Hz)`}
        xLabel="Frequency (Hz)"
        yLabel="Amplitude |X(f)| (FS)"
        height={220}
        series={[
          {
            id: 'audioAmpA',
            label: `Cond A |X(f)| (FFT=${audioBundle.freqA.amplitudeSpectrum.fftSize}, ${audioBundle.freqA.amplitudeSpectrum.windowType})`,
            color: '#175CD3',
            points: audioBundle.freqA.amplitudeSpectrum.points.map((p) => ({
              x: p.freq,
              y: p.amplitude,
            })),
          },
          {
            id: 'audioAmpB',
            label: `Cond B |X(f)| (FFT=${audioBundle.freqB.amplitudeSpectrum.fftSize}, ${audioBundle.freqB.amplitudeSpectrum.windowType})`,
            color: '#B45309',
            points: audioBundle.freqB.amplitudeSpectrum.points.map((p) => ({
              x: p.freq,
              y: p.amplitude,
            })),
          },
        ]}
        testId="inv4-audio-amplitude"
      />

      {/* Side-by-Side STFT Spectrograms */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SpectrogramCanvas
          title={`Condition A STFT Spectrogram (${audioBundle.freqA.spectrogram.windowType})`}
          spectrogram={audioBundle.freqA.spectrogram}
          bandHighlightHz={[effAudioBandMin, effAudioBandMax]}
          testId="inv4-audio-spec-a"
        />
        <SpectrogramCanvas
          title={`Condition B STFT Spectrogram (${audioBundle.freqB.spectrogram.windowType})`}
          spectrogram={audioBundle.freqB.spectrogram}
          bandHighlightHz={[effAudioBandMin, effAudioBandMax]}
          testId="inv4-audio-spec-b"
        />
      </div>

      {/* Interactive Frequency Cursor, Peak & Band-Power Inspector */}
      <div
        data-testid="inv4-audio-inspector"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-3.5 text-[16px] shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-[18px] font-semibold text-[#172B4D]">
              Frequency Cursor, Peak &amp; Band-Power Inspector
            </h4>
            <p className="text-[14px] text-[#52647A]">
              Click any detected spectral peak or scrub the frequency cursor to inspect Welch PSD (FS^2/Hz) vs Amplitude |X(f)| (FS) and Parseval band power.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md font-mono text-[14px] font-semibold border border-[#175CD3]/30 bg-[#EFF6FF] text-[#175CD3]">
            Nyquist fs/2 = {audioNyquist.toFixed(0)} Hz
          </span>
        </div>

        {(audioBundle.freqA.topPeaks.length > 0 || audioBundle.freqB.topPeaks.length > 0) && (
          <div className="space-y-2">
            {audioBundle.freqA.topPeaks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] text-[#175CD3] font-semibold mr-1">Cond A Peaks:</span>
                {audioBundle.freqA.topPeaks.map((pk) => (
                  <button
                    key={`a-${pk.bin}`}
                    type="button"
                    onClick={() => setAudioCursorHz(Math.round(pk.freq))}
                    className="px-2.5 py-1 rounded-md text-[14px] font-mono tabular-nums border bg-[#F5F7FA] text-[#172B4D] border-[#DCE3EB] hover:border-[#175CD3] hover:bg-[#EFF6FF] hover:text-[#175CD3] transition-colors"
                  >
                    {pk.freq.toFixed(1)} Hz ({pk.psdDb.toFixed(1)} dB/Hz)
                  </button>
                ))}
              </div>
            )}
            {audioBundle.freqB.topPeaks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] text-[#B45309] font-semibold mr-1">Cond B Peaks:</span>
                {audioBundle.freqB.topPeaks.map((pk) => (
                  <button
                    key={`b-${pk.bin}`}
                    type="button"
                    onClick={() => setAudioCursorHz(Math.round(pk.freq))}
                    className="px-2.5 py-1 rounded-md text-[14px] font-mono tabular-nums border bg-[#F5F7FA] text-[#172B4D] border-[#DCE3EB] hover:border-[#B45309] hover:bg-[#FFFBEB] hover:text-[#B45309] transition-colors"
                  >
                    {pk.freq.toFixed(1)} Hz ({pk.psdDb.toFixed(1)} dB/Hz)
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2.5 border-t border-[#DCE3EB]">
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="audio-cursor-freq" className="text-[15px] font-medium text-[#172B4D]">
                Frequency Cursor
              </label>
              <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
                {effAudioCursorHz.toFixed(0)} Hz
              </span>
            </div>
            <input
              id="audio-cursor-freq"
              type="range"
              min={0}
              max={audioNyquist}
              step={Math.max(1, Math.round(Math.min(audioBundle.freqA.welchPsd.df, audioBundle.freqB.welchPsd.df)))}
              value={effAudioCursorHz}
              onChange={(e) => setAudioCursorHz(Number(e.target.value))}
              className="w-full accent-[#175CD3]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="audio-band-min" className="block text-[15px] font-medium text-[#172B4D]">
              Band Min (Hz)
            </label>
            <input
              id="audio-band-min"
              type="number"
              min={0}
              max={audioNyquist}
              step={50}
              value={audioBandMinHz}
              onChange={(e) => setAudioBandMinHz(Math.max(0, Number(e.target.value) || 0))}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="audio-band-max" className="block text-[15px] font-medium text-[#172B4D]">
              Band Max (Hz)
            </label>
            <input
              id="audio-band-max"
              type="number"
              min={0}
              max={audioNyquist}
              step={50}
              value={audioBandMaxHz}
              onChange={(e) =>
                setAudioBandMaxHz(Math.min(audioNyquist, Number(e.target.value) || audioNyquist))
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums text-[15px]">
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">Cond A @ Cursor</div>
            <div className="text-[#175CD3] font-semibold">
              {audioCursorPsdA.psdDb.toFixed(1)} dB/Hz
            </div>
            <div className="text-[13px] text-[#52647A]">
              |X|={audioCursorAmpA.amplitude.toFixed(4)} FS
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">Cond B @ Cursor</div>
            <div className="text-[#B45309] font-semibold">
              {audioCursorPsdB.psdDb.toFixed(1)} dB/Hz
            </div>
            <div className="text-[13px] text-[#52647A]">
              |X|={audioCursorAmpB.amplitude.toFixed(4)} FS
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">
              Cond A Band Power ({effAudioBandMin.toFixed(0)}–{effAudioBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#175CD3] font-semibold">{audioBandPowerA.toFixed(4)} FS^2</div>
            <div className="text-[13px] text-[#52647A]">
              {((audioBandPowerA / Math.max(audioBundle.freqA.welchPsd.totalIntegratedPower, 1e-12)) * 100).toFixed(1)}% of total
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5">
            <div className="text-[13px] text-[#52647A]">
              Cond B Band Power ({effAudioBandMin.toFixed(0)}–{effAudioBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#B45309] font-semibold">{audioBandPowerB.toFixed(4)} FS^2</div>
            <div className="text-[13px] text-[#52647A]">
              {((audioBandPowerB / Math.max(audioBundle.freqB.welchPsd.totalIntegratedPower, 1e-12)) * 100).toFixed(1)}% of total
            </div>
          </div>
        </div>
      </div>

      {/* Plain-English Frequency Analysis Quick Guide */}
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 space-y-3 text-[15px]">
        <h4 className="text-[16px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Quick Guide: Frequency Resolution, Windows &amp; Spectrum Types
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[15px] text-[#52647A] leading-relaxed">
          <div>
            <strong className="text-[#172B4D]">Sample Rate &amp; Frequency Steps: </strong>
            The highest frequency we can see is <span className="font-mono font-semibold text-[#175CD3]">fs / 2</span>. Welch bin width{' '}
            <span className="font-mono font-semibold text-[#175CD3]">Δf = fs / N_seg</span> gets sharper when segments are longer, though fewer segments <span className="font-mono text-[#172B4D]">K</span> leave a bumpier noise floor.
          </div>
          <div>
            <strong className="text-[#172B4D]">Windows &amp; Leakage: </strong>
            When a tone sits between bins, a sharp{' '}
            <span className="font-mono font-semibold text-[#15803D]">Rectangular</span> cut spills side skirts (<span className="font-mono text-[#172B4D]">-13 dB</span>). A smooth{' '}
            <span className="font-mono font-semibold text-[#175CD3]">Hann</span> window drops that spillover below <span className="font-mono text-[#172B4D]">-31 dB</span>.
          </div>
          <div>
            <strong className="text-[#172B4D]">Amplitude Spectrum vs. Welch PSD: </strong>
            Amplitude <span className="font-mono font-semibold text-[#B45309]">|X(f)|</span> tells you tone height (<span className="font-mono text-[#172B4D]">V</span> or <span className="font-mono text-[#172B4D]">FS</span>). Welch PSD{' '}
            <span className="font-mono font-semibold text-[#175CD3]">S_xx(f)</span> shows power per Hertz (<span className="font-mono text-[#172B4D]">V²/Hz</span>) so area under the curve equals signal variance.
          </div>
          <div>
            <strong className="text-[#172B4D]">Steady Sounds vs. Moving Sounds: </strong>
            Welch PSD averages the whole clip (great for steady tones and hiss). For rising chirps or speech formants, check the Spectrogram to see how frequencies move over time.
          </div>
        </div>
      </div>
    </div>
  );

  // Tab 3: Sensor Signal Frequency Analysis Controls & Plots
  const sensorControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-2">
        <span className="block text-[15px] text-[#172B4D] font-semibold">Sensor Diagnostic Scenarios</span>
        <div className="grid grid-cols-1 gap-1.5 bg-[#F5F7FA] p-2 rounded-lg border border-[#DCE3EB]">
          {[
            {
              id: 'mains-hum',
              label: 'A. 24 Hz Vibration + 60 Hz Mains Hum',
              patch: { signalFreqHz: 24, harmonicAmp: 0.35, noiseProfile: 'white' as SensorNoiseProfile, noiseStd: 0.35, interferenceEnabled: true, interferenceFreqHz: 60, interferenceAmp: 1.1, windowType: 'hann' as WindowType, nperseg: 256 },
            },
            {
              id: 'colored-drift',
              label: 'B. AR(1) Low-Frequency Drift + Hum',
              patch: { signalFreqHz: 24, harmonicAmp: 0.35, noiseProfile: 'correlated' as SensorNoiseProfile, noiseStd: 0.45, arCoef: 0.8, interferenceEnabled: true, interferenceFreqHz: 60, interferenceAmp: 1.0, windowType: 'hann' as WindowType, nperseg: 256 },
            },
            {
              id: 'rect-masking',
              label: 'C. Rectangular Leakage Masking 47.5 Hz',
              patch: { signalFreqHz: 47.5, harmonicAmp: 0.25, noiseProfile: 'white' as SensorNoiseProfile, noiseStd: 0.25, interferenceEnabled: true, interferenceFreqHz: 60, interferenceAmp: 1.8, windowType: 'rectangular' as WindowType, nperseg: 128 },
            },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => sensorCtrl.updateDraft(preset.patch)}
              className="text-left px-3 py-2 rounded-md text-[14px] font-medium bg-[#FFFFFF] border border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3] hover:bg-[#EFF6FF] hover:text-[#175CD3] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <label htmlFor="sens-sig-freq" className="text-[15px] font-medium text-[#172B4D]">
            Physical Sensor Oscillation
          </label>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#15803D]">
            {sensorDraft.signalFreqHz.toFixed(1)} Hz (+2f harmonic)
          </span>
        </div>
        <input
          id="sens-sig-freq"
          type="range"
          min={6}
          max={110}
          step={1.5}
          value={sensorDraft.signalFreqHz}
          onChange={(e) => sensorCtrl.updateDraft({ signalFreqHz: Number(e.target.value) })}
          className="w-full accent-[#15803D]"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="sens-noise-prof" className="block text-[15px] font-medium text-[#172B4D]">
          Condition B Sensor Noise Profile
        </label>
        <select
          id="sens-noise-prof"
          value={sensorDraft.noiseProfile}
          onChange={(e) => sensorCtrl.updateDraft({ noiseProfile: e.target.value as SensorNoiseProfile })}
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="white">White Gaussian Sensor Noise</option>
          <option value="uniform">Uniform ADC Quantization Noise</option>
          <option value="correlated">Correlated AR(1) Thermal / Low-Freq Tilt</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <label htmlFor="sens-noise-std" className="text-[15px] font-medium text-[#172B4D]">
            Sensor Noise Std (σ)
          </label>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
            {sensorDraft.noiseStd.toFixed(2)} V
          </span>
        </div>
        <input
          id="sens-noise-std"
          type="range"
          min={0.05}
          max={1.2}
          step={0.05}
          value={sensorDraft.noiseStd}
          onChange={(e) => sensorCtrl.updateDraft({ noiseStd: Number(e.target.value) })}
          className="w-full accent-[#175CD3]"
        />
      </div>

      {sensorDraft.noiseProfile === 'correlated' && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="sens-ar" className="text-[15px] font-medium text-[#172B4D]">
              AR(1) Memory Coefficient (a)
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#B45309]">
              {sensorDraft.arCoef.toFixed(2)}
            </span>
          </div>
          <input
            id="sens-ar"
            type="range"
            min={-0.85}
            max={0.9}
            step={0.05}
            value={sensorDraft.arCoef}
            onChange={(e) => sensorCtrl.updateDraft({ arCoef: Number(e.target.value) })}
            className="w-full accent-[#B45309]"
          />
        </div>
      )}

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3 space-y-2.5">
        <label className="flex items-center gap-2.5 text-[15px] text-[#172B4D] font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={sensorDraft.interferenceEnabled}
            onChange={(e) => sensorCtrl.updateDraft({ interferenceEnabled: e.target.checked })}
            className="w-4 h-4 rounded border-[#DCE3EB] accent-[#175CD3]"
          />
          <span>Inject Unwanted Frequency Component (Hum / Pickup)</span>
        </label>
        {sensorDraft.interferenceEnabled && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="sens-int-hz" className="text-[14px] font-medium text-[#172B4D]">
                  Unwanted Hz
                </label>
                <span className="font-mono text-[14px] font-semibold text-[#B45309]">
                  {sensorDraft.interferenceFreqHz} Hz
                </span>
              </div>
              <input
                id="sens-int-hz"
                type="range"
                min={15}
                max={240}
                step={5}
                value={sensorDraft.interferenceFreqHz}
                onChange={(e) => sensorCtrl.updateDraft({ interferenceFreqHz: Number(e.target.value) })}
                className="w-full accent-[#B45309]"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="sens-int-amp" className="text-[14px] font-medium text-[#172B4D]">
                  Strength
                </label>
                <span className="font-mono text-[14px] font-semibold text-[#B45309]">
                  {sensorDraft.interferenceAmp.toFixed(2)} V
                </span>
              </div>
              <input
                id="sens-int-amp"
                type="range"
                min={0.1}
                max={2.4}
                step={0.1}
                value={sensorDraft.interferenceAmp}
                onChange={(e) => sensorCtrl.updateDraft({ interferenceAmp: Number(e.target.value) })}
                className="w-full accent-[#B45309]"
              />
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="sens-win" className="block text-[15px] font-medium text-[#172B4D]">
            Window
          </label>
          <select
            id="sens-win"
            value={sensorDraft.windowType}
            onChange={(e) => sensorCtrl.updateDraft({ windowType: e.target.value as WindowType })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
          >
            <option value="hann">Hann</option>
            <option value="rectangular">Rect</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="sens-nperseg" className="block text-[15px] font-medium text-[#172B4D]">
            Welch N_seg
          </label>
          <select
            id="sens-nperseg"
            value={sensorDraft.nperseg}
            onChange={(e) => sensorCtrl.updateDraft({ nperseg: Number(e.target.value) })}
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          >
            <option value={128}>128</option>
            <option value={256}>256</option>
            <option value={512}>512</option>
          </select>
        </div>
      </div>

      <label className="flex items-center gap-2.5 text-[15px] text-[#172B4D] font-medium cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={sensorDraft.showAmplitude}
          onChange={(e) => sensorCtrl.updateDraft({ showAmplitude: e.target.checked })}
          className="w-4 h-4 rounded border-[#DCE3EB] accent-[#175CD3]"
        />
        <span>Show Amplitude Spectrum |X(f)| (V)</span>
      </label>

      <ExperimentControlBar
        status={sensorCtrl.status}
        runNumber={sensorCtrl.runNumber}
        isDirty={sensorCtrl.isDirty}
        autoRun={sensorCtrl.autoRun}
        onToggleAutoRun={sensorCtrl.setAutoRun}
        onRun={sensorCtrl.runExperiment}
        onCancel={sensorCtrl.cancelOrRevert}
        onRestoreDefaults={sensorCtrl.restoreDefaults}
        onExportJson={handleExportSensorJson}
      />
    </div>
  );

  const sensorPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Time-Domain Sensor Output Snippet (White Baseline vs Unwanted Component + Noise)"
        xLabel="Time (s)"
        yLabel="Sensor Voltage (V)"
        height={210}
        series={[
          {
            id: 'sensClean',
            label: `Clean Physical Oscillation (${sensorExec.signalFreqHz} Hz)`,
            color: '#15803D',
            dashed: true,
            points: sensorData.condA.time.slice(0, 220).map((x, i) => ({
              x,
              y: sensorData.condA.cleanSensor[i],
            })),
          },
          {
            id: 'sensA',
            label: 'Cond A: White Sensor Baseline',
            color: '#175CD3',
            points: sensorData.condA.time.slice(0, 220).map((x, i) => ({
              x,
              y: sensorData.condA.noisySensor[i],
            })),
          },
          {
            id: 'sensB',
            label: `Cond B: ${sensorExec.noiseProfile} + ${sensorExec.interferenceEnabled ? `${sensorExec.interferenceFreqHz} Hz hum` : 'no hum'}`,
            color: '#B45309',
            points: sensorData.condB.time.slice(0, 220).map((x, i) => ({
              x,
              y: sensorData.condB.noisySensor[i],
            })),
          },
        ]}
        testId="inv4-sensor-waveform"
      />

      <LineSeriesPlot
        title={`Sensor Signal Welch PSD (fs = ${sensorExec.fs} Hz, nperseg = ${sensorData.condB.welchPsd.nperseg}, ${sensorData.condB.welchPsd.windowType}, K = ${sensorData.condB.welchPsd.numSegments})`}
        xLabel="Frequency (Hz)"
        yLabel="PSD (dB/Hz)"
        series={[
          {
            id: 'sensPsdA',
            label: 'Cond A: Clean White Baseline',
            color: '#175CD3',
            points: sensorData.condA.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'sensPsdB',
            label: `Cond B: ${sensorExec.noiseProfile}${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz} Hz hum` : ''}`,
            color: '#B45309',
            points: sensorData.condB.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-sensor-psd"
      />

      {sensorExec.showAmplitude && (
        <LineSeriesPlot
          title="Sensor Single-Sided Amplitude Spectrum |X(f)| (V)"
          xLabel="Frequency (Hz)"
          yLabel="Amplitude |X(f)| (V)"
          height={210}
          series={[
            {
              id: 'sensAmpA',
              label: 'Cond A |X(f)|',
              color: '#175CD3',
              points: sensorData.condA.amplitudeSpectrum.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
            {
              id: 'sensAmpB',
              label: 'Cond B |X(f)|',
              color: '#B45309',
              points: sensorData.condB.amplitudeSpectrum.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
          ]}
          testId="inv4-sensor-amplitude"
        />
      )}

      <div
        data-testid="inv4-sensor-inspector"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-3.5 text-[15px] shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h4 className="text-[17px] font-semibold text-[#172B4D]">
              Sensor Spectral Peak &amp; Frequency-Band Power Inspector
            </h4>
            <p className="text-[14px] text-[#52647A]">
              Click any detected sensor or interference peak, scrub frequencies, and integrate power over [f_min, f_max].
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md font-mono font-semibold text-[14px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]">
            SINR: Cond A {formatSnrDb(sensorData.condA.sinrDb)} dB vs Cond B {formatSnrDb(sensorData.condB.sinrDb)} dB
          </span>
        </div>

        {sensorData.condB.topPeaks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-[#52647A] mr-1">Cond B Peaks:</span>
            {sensorData.condB.topPeaks.map((pk) => (
              <button
                key={pk.bin}
                type="button"
                onClick={() => setSensorCursorHz(Math.round(pk.freq))}
                className={`px-2.5 py-1 rounded-md text-[14px] font-mono tabular-nums border transition-colors ${
                  Math.abs(effSensorCursorHz - pk.freq) <= sensorData.condB.welchPsd.df
                    ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] font-semibold'
                    : 'bg-[#F5F7FA] text-[#172B4D] border-[#DCE3EB] hover:border-[#175CD3]'
                }`}
              >
                {pk.freq.toFixed(1)} Hz ({pk.psdDb.toFixed(1)} dB/Hz)
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-3 border-t border-[#DCE3EB]">
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <label htmlFor="sens-cursor-freq" className="text-[#172B4D] font-medium">
                Frequency Cursor
              </label>
              <span className="font-mono font-semibold tabular-nums text-[#175CD3]">{effSensorCursorHz.toFixed(0)} Hz</span>
            </div>
            <input
              id="sens-cursor-freq"
              type="range"
              min={0}
              max={sensorNyquist}
              step={Math.max(1, Math.round(sensorData.condB.welchPsd.df))}
              value={effSensorCursorHz}
              onChange={(e) => setSensorCursorHz(Number(e.target.value))}
              className="w-full"
            />
            <div className="text-[14px] font-mono tabular-nums text-[#52647A]">
              A: {sensorCursorA.psdDb.toFixed(1)} dB/Hz · B: {sensorCursorB.psdDb.toFixed(1)} dB/Hz
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sens-band-min" className="block text-[#172B4D] font-medium">
              Band Min (Hz)
            </label>
            <input
              id="sens-band-min"
              type="number"
              min={0}
              max={sensorNyquist}
              step={5}
              value={sensorBandMinHz}
              onChange={(e) => setSensorBandMinHz(Math.max(0, Number(e.target.value) || 0))}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sens-band-max" className="block text-[#172B4D] font-medium">
              Band Max (Hz)
            </label>
            <input
              id="sens-band-max"
              type="number"
              min={0}
              max={sensorNyquist}
              step={5}
              value={sensorBandMaxHz}
              onChange={(e) => setSensorBandMaxHz(Math.min(sensorNyquist, Number(e.target.value) || sensorNyquist))}
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums text-[15px]">
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5">
            <div className="text-[13px] font-sans text-[#52647A]">
              Cond A Band Power ({effSensorBandMin.toFixed(0)}–{effSensorBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#175CD3] font-semibold">{sensorData.condA.bandPower.toFixed(4)} V^2</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5">
            <div className="text-[13px] font-sans text-[#52647A]">
              Cond B Band Power ({effSensorBandMin.toFixed(0)}–{effSensorBandMax.toFixed(0)} Hz)
            </div>
            <div className="text-[#B45309] font-semibold">{sensorData.condB.bandPower.toFixed(4)} V^2</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5">
            <div className="text-[13px] font-sans text-[#52647A]">Physical Signal Power</div>
            <div className="text-[#15803D] font-semibold">{sensorData.condB.signalPower.toFixed(4)} V^2</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5">
            <div className="text-[13px] font-sans text-[#52647A]">Noise / Unwanted Power</div>
            <div className="text-[#172B4D] font-semibold">
              {sensorData.condB.noisePower.toFixed(3)} / {sensorData.condB.interferencePower.toFixed(3)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Accessible Application Switcher (Section 2)
  const switcherHeader = (
    <div
      role="tablist"
      aria-label="Investigator 04 Real-World Engineering Applications"
      className="flex flex-wrap items-center gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-1.5"
      onKeyDown={(e) => {
        const order: ApplicationMode[] = ['audio', 'wireless', 'sensor'];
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
        id="inv4-tab-audio"
        type="button"
        role="tab"
        aria-selected={appMode === 'audio'}
        aria-controls="inv4-panel-audio"
        onClick={() => setAppMode('audio')}
        className={`px-4 py-2 rounded-lg text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'audio'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        1. Identify Unwanted Sound Frequencies Using PSD
      </button>
      <button
        id="inv4-tab-wireless"
        type="button"
        role="tab"
        aria-selected={appMode === 'wireless'}
        aria-controls="inv4-panel-wireless"
        onClick={() => setAppMode('wireless')}
        className={`px-4 py-2 rounded-lg text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'wireless'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        2. Wireless Interference Analysis
      </button>
      <button
        id="inv4-tab-sensor"
        type="button"
        role="tab"
        aria-selected={appMode === 'sensor'}
        aria-controls="inv4-panel-sensor"
        onClick={() => setAppMode('sensor')}
        className={`px-4 py-2 rounded-lg text-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          appMode === 'sensor'
            ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
            : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
        }`}
      >
        3. Sensor Signal Frequency Analysis
      </button>
      <span className="ml-auto text-[14px] text-[#52647A] px-2.5 hidden sm:inline">
        {appMode === 'audio'
          ? 'Welch PSD, unwanted interference peaks, STFT spectrogram & playback'
          : appMode === 'wireless'
            ? 'Desired signal, colored noise floor & narrowband interference PSD'
            : 'Sensor oscillation, broadband/AR(1) noise floor & unwanted mains hum PSD'}
      </span>
    </div>
  );

  const activeApplicationBanner =
    appMode === 'wireless'
      ? rxCtrl.isDirty && (
          <PendingResultsBanner
            runNumber={rxCtrl.runNumber}
            onRun={rxCtrl.runExperiment}
            onRevert={rxCtrl.cancelOrRevert}
          />
        )
      : appMode === 'sensor'
        ? sensorCtrl.isDirty && (
            <PendingResultsBanner
              runNumber={sensorCtrl.runNumber}
              onRun={sensorCtrl.runExperiment}
              onRevert={sensorCtrl.cancelOrRevert}
            />
          )
        : audioCtrl.status === 'running'
          ? (
              <RunningResultsBanner
                runNumber={audioCtrl.runNumber}
                label="Running Welch PSD, Amplitude Spectrum & STFT spectrogram worker..."
                onCancel={handleCancelOrRevertAudio}
              />
            )
          : audioCtrl.isDirty && (
              <PendingResultsBanner
                runNumber={audioCtrl.runNumber}
                onRun={() => void executeAudioFreqSimulation(audioDraft)}
                onRevert={handleCancelOrRevertAudio}
              />
            );

  const stage7Alerts = useMemo(
    () =>
      evaluateInv4Alerts({
        mode: appMode,
        thFs: thExec.thFs,
        thNperseg: thExec.nperseg,
        rxFs: rxExec.rxFs,
        rxNperseg: rxExec.rxNperseg,
        rxWindow: rxExec.rxWindow,
        rxK: wirelessData.condB.welchPsd.numSegments,
        rxSinrDb: wirelessData.condB.sinrDb,
        rxDesiredEnabled: rxExec.desiredSignalEnabled,
        rxFreq1Hz: rxExec.freq1Hz,
        rxFreq2Hz: rxExec.freq2Hz,
        audioWindowA: audioExec.windowA,
        audioWindowB: audioExec.windowB,
        audioNpersegA: audioExec.npersegA,
        audioNpersegB: audioExec.npersegB,
        audioKA: audioBundle.freqA.welchPsd.numSegments,
        audioKB: audioBundle.freqB.welchPsd.numSegments,
        audioFs: audioBundle.freqA.welchPsd.fs,
        audioIntEnabledB: audioExec.intEnabledB,
        audioIntFreqB: audioExec.intFreqB,
        sensorFs: sensorExec.fs,
        sensorNperseg: sensorExec.nperseg,
        sensorWindow: sensorExec.windowType,
        sensorK: sensorData.condB.welchPsd.numSegments,
        sensorIntEnabled: sensorExec.interferenceEnabled,
        sensorIntFreqHz: sensorExec.interferenceFreqHz,
        sensorSignalFreqHz: sensorExec.signalFreqHz,
        sensorSinrDb: sensorData.condB.sinrDb,
      }),
    [appMode, thExec, rxExec, wirelessData, audioExec, audioBundle, sensorExec, sensorData],
  );

  const handleApplyAdjustment = useCallback(
    (adj: ProposedAdjustment) => {
      if (adj.scope === 'theory') {
        pendingThRunRef.current = true;
        thCtrl.updateDraft(adj.patch as Partial<Inv4TheoryParams>);
        return;
      }
      if (appMode === 'wireless') {
        pendingRxRunRef.current = true;
        rxCtrl.updateDraft(adj.patch as Partial<Inv4RxParams>);
      } else if (appMode === 'sensor') {
        pendingSensorRunRef.current = true;
        sensorCtrl.updateDraft(adj.patch as Partial<Inv4SensorParams>);
      } else {
        const next = { ...audioDraft, ...(adj.patch as Partial<Inv4AudioParams>), presetId: 'custom' };
        audioCtrl.updateDraft(next);
        void executeAudioFreqSimulation(next);
      }
    },
    [appMode, thCtrl, rxCtrl, sensorCtrl, audioDraft, audioCtrl, executeAudioFreqSimulation],
  );

  const handleApplyChallengePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (appMode === 'wireless') {
        pendingRxRunRef.current = true;
        rxCtrl.updateDraft(patch as Partial<Inv4RxParams>);
      } else if (appMode === 'sensor') {
        pendingSensorRunRef.current = true;
        sensorCtrl.updateDraft(patch as Partial<Inv4SensorParams>);
      } else {
        const next = { ...audioDraft, ...(patch as Partial<Inv4AudioParams>), presetId: 'custom' };
        audioCtrl.updateDraft(next);
        void executeAudioFreqSimulation(next);
      }
    },
    [appMode, rxCtrl, sensorCtrl, audioDraft, audioCtrl, executeAudioFreqSimulation],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    return [
      {
        equationId: 'wiener-khinchin',
        liveSummary: `Theory AR(1) a = ${thExec.corrA.toFixed(2)}: total PSD area = ${theoretical.corrPsd.totalIntegratedPower.toFixed(4)} V², matching time variance ${theoretical.corrStats.unbiasedVariance.toFixed(4)} V².`,
      },
      {
        equationId: 'welch-psd',
        liveSummary:
          appMode === 'wireless'
            ? `Wireless Cond B: K = ${wirelessData.condB.welchPsd.numSegments} ${wirelessData.condB.welchPsd.windowType} blocks, step Δf = ${wirelessData.condB.welchPsd.df.toFixed(2)} Hz, Peak = ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${wirelessData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz).`
            : appMode === 'sensor'
              ? `Sensor Cond B: K = ${sensorData.condB.welchPsd.numSegments} ${sensorData.condB.welchPsd.windowType} blocks, step Δf = ${sensorData.condB.welchPsd.df.toFixed(2)} Hz, Peak = ${sensorData.condB.welchPsd.peakFreq.toFixed(1)} Hz.`
              : `Audio Cond A: K = ${audioBundle.freqA.welchPsd.numSegments} blocks (Δf = ${audioBundle.freqA.welchPsd.df.toFixed(1)} Hz) | Cond B: K = ${audioBundle.freqB.welchPsd.numSegments} blocks (Δf = ${audioBundle.freqB.welchPsd.df.toFixed(1)} Hz).`,
      },
      {
        equationId: 'amp-vs-psd',
        liveSummary:
          appMode === 'wireless'
            ? `Cond B Amplitude Peak |X| = ${wirelessData.condB.amplitudeSpectrum.reduce((m, p) => Math.max(m, p.amplitude), 0).toFixed(3)} V vs Welch PSD Peak = ${wirelessData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz.`
            : appMode === 'sensor'
              ? `Sensor Cond B Amplitude Peak |X| = ${sensorData.condB.amplitudeSpectrum.reduce((m, p) => Math.max(m, p.amplitude), 0).toFixed(3)} V vs Welch PSD Peak = ${sensorData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz.`
              : `Audio Cond B Amplitude Peak |X| = ${audioBundle.freqB.amplitudeSpectrum.peakAmplitude.toFixed(4)} FS vs Welch PSD Peak = ${audioBundle.freqB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz.`,
      },
    ];
  }, [thExec, theoretical, appMode, wirelessData, audioBundle, sensorData]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'wireless') {
      const sinrA = wirelessData.condA.snrDb;
      const sinrB = wirelessData.condB.sinrDb;
      return {
        objective: 'Spot interference spikes clearly while protecting the useful communication band',
        winnerLabel: `${sinrA >= sinrB ? 'Condition A (White Floor)' : 'Condition B'} had cleaner signal quality (${formatSnrDb(Math.max(sinrA, sinrB))} dB vs ${formatSnrDb(Math.min(sinrA, sinrB))} dB), and Welch PSD pinpointed the interference spike at ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz.`,
        supportingMetrics: `Cond A power = ${wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4)} V² | Cond B power = ${wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V², step Δf = ${wirelessData.condB.welchPsd.df.toFixed(2)} Hz`,
        limitations: 'Longer Welch blocks sharpen frequency spacing Δf but leave fewer averaged blocks K (slightly bumpier floor); Rectangular cuts spread off-bin jammers.',
        sensitivityToChange: 'Doubling segment length N_seg halves Δf but cuts K in half; a strong jammer pulls SINR down rapidly.',
      };
    }
    if (appMode === 'sensor') {
      const aWins = sensorData.condA.sinrDb >= sensorData.condB.sinrDb;
      return {
        objective: 'Isolate physical sensor oscillation from random noise color and unwanted periodic hum',
        winnerLabel: `${aWins ? 'Condition A (White Baseline)' : 'Condition B (Active Sensor)'} had higher SINR (${formatSnrDb(Math.max(sensorData.condA.sinrDb, sensorData.condB.sinrDb))} dB vs ${formatSnrDb(Math.min(sensorData.condA.sinrDb, sensorData.condB.sinrDb))} dB); Welch PSD resolved peak ${sensorData.condB.welchPsd.peakFreq.toFixed(1)} Hz.`,
        supportingMetrics: `Cond A power = ${sensorData.condA.welchPsd.totalIntegratedPower.toFixed(4)} V² | Cond B power = ${sensorData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V² (Δf = ${sensorData.condB.welchPsd.df.toFixed(2)} Hz)`,
        limitations: 'Welch PSD assumes steady sensor frequencies over the window and requires anti-aliasing below fs/2 = 250 Hz.',
        sensitivityToChange: 'Positive AR(1) correlation concentrates sensor noise below 50 Hz, while Rectangular windowing leaks strong 60 Hz hum across nearby bins.',
      };
    }
    return {
      objective: 'Keep frequency peaks sharp (small Δf) without smearing energy across neighbor bins',
      winnerLabel: `${audioBundle.labelA} measured at Δf = ${audioBundle.freqA.welchPsd.df.toFixed(1)} Hz (${audioBundle.freqA.welchPsd.windowType}) vs ${audioBundle.labelB} at Δf = ${audioBundle.freqB.welchPsd.df.toFixed(1)} Hz (${audioBundle.freqB.welchPsd.windowType}).`,
      supportingMetrics: `Cond A power = ${audioBundle.freqA.welchPsd.totalIntegratedPower.toFixed(4)} FS², center = ${audioBundle.freqA.spectralCentroidHz.toFixed(0)} Hz | Cond B power = ${audioBundle.freqB.welchPsd.totalIntegratedPower.toFixed(4)} FS², center = ${audioBundle.freqB.spectralCentroidHz.toFixed(0)} Hz`,
      limitations: 'Welch PSD averages the whole clip in time, so moving chirps or changing speech need the Spectrogram view.',
      sensitivityToChange: 'Switching from Hann to Rectangular narrows the peak slightly but jumps side leakage up by more than 18 dB.',
    };
  }, [appMode, wirelessData, audioBundle, sensorData]);

  const resultsEvidence: ResultsEvidenceData = useMemo(() => {
    if (appMode === 'wireless') {
      const df = wirelessData.condB.welchPsd.df;
      const kSeg = wirelessData.condB.welchPsd.numSegments;
      const peakHz = wirelessData.condB.welchPsd.peakFreq;
      const peakDb = wirelessData.condB.welchPsd.peakPsdDb;
      return {
        items: [
          {
            metric: 'Receiver SINR vs Noise/Interference',
            measuredValue: rxExec.desiredSignalEnabled
              ? `Cond A: ${formatSnrDb(wirelessData.condA.snrDb)} dB · Cond B: ${formatSnrDb(wirelessData.condB.sinrDb)} dB`
              : `Cond A Power: ${wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4)} V² · Cond B: ${wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V²`,
            whatItMeasures:
              'Ratio of useful carrier power to combined background noise plus narrowband jammer power: [[math:\\text{SINR}_{\\text{dB}} = 10\\log_{10}(P_s / (P_n + P_i))]].',
            whatChangedAndWhy:
              wirelessData.condB.interferencePower > 0.01
                ? `Interference added ${wirelessData.condB.interferencePower.toFixed(3)} V² of concentrated tone power on top of ${wirelessData.condB.noisePower.toFixed(3)} V² background noise.`
                : `With no jammer active, channel quality depends strictly on background noise variance (${wirelessData.condB.noisePower.toFixed(3)} V²).`,
            engineeringMeaning:
              'Even a single narrow jammer destroys total receiver SINR unless located and notched or avoided in frequency.',
          },
          {
            metric: 'Dominant Interference Peak & Integrated Power',
            measuredValue: `Peak: ${peakHz.toFixed(1)} Hz (${peakDb.toFixed(1)} dB/Hz) · Band [A: ${rxBandPowerA.toFixed(3)} | B: ${rxBandPowerB.toFixed(3)} V²]`,
            whatItMeasures:
              'Exact frequency coordinate of the strongest spectral emitter and power integrated via [[math:\\sum S_{xx}(f)\\Delta f]].',
            whatChangedAndWhy:
              'Flat white noise stays evenly spread near the baseline floor, while sine jammers pile high power onto one narrow bin.',
            engineeringMeaning:
              'Gives engineers the exact center frequency needed to configure a targeted notch filter or move channels.',
          },
          {
            metric: 'Welch Resolution & Window Leakage',
            measuredValue: `Δf = ${df.toFixed(2)} Hz · K = ${kSeg} ${wirelessData.condB.welchPsd.windowType} blocks`,
            whatItMeasures:
              'Frequency bin spacing [[math:\\Delta f = f_s / N_{\\text{seg}}]] and variance smoothing across K averaged blocks.',
            whatChangedAndWhy:
              rxExec.rxWindow === 'rectangular'
                ? 'Rectangular window creates higher −13 dB sidelobe skirts that leak strong jammer energy into nearby carrier frequencies.'
                : 'Hann tapering keeps sidelobes below −31 dB so faint signals remain visible next to strong emitters.',
            engineeringMeaning:
              'Choosing Hann windowing and balancing N_seg vs K prevents false floor clutter without hiding closely spaced peaks.',
          },
        ],
        canConclude: [
          `At [[math:f_s = ${rxExec.rxFs}\\text{ Hz}]] with ${kSeg} averaged ${wirelessData.condB.welchPsd.windowType} segments ([[math:\\Delta f = ${df.toFixed(2)}\\text{ Hz}]]), Welch PSD cleanly locates the dominant emitter at ${peakHz.toFixed(1)} Hz (${peakDb.toFixed(1)} dB/Hz).`,
          `Integrated PSD area matches total time-domain variance via Parseval’s relation ([[math:\\int S_{xx}(f)\\,df \\approx \\sigma_x^2]]).`,
          `Condition A stayed near a flat floor (${wirelessData.condA.theoreticalNoiseFloorDbHz.toFixed(1)} dB/Hz), while Condition B added ${rxExec.noiseModeB} tilt and/or jammer spikes.`,
        ],
        cannotConclude: [
          'Cannot resolve two tones separated by less than ≈ 1.5–2 bins ([[math:\\Delta f]]) without increasing Welch segment length N_seg.',
          'Cannot treat this real-valued baseband model as physical RF hardware with mixer phase noise, antenna multipath fading, or IQ imbalances.',
          'Cannot blindly apply a notch filter if the desired communication signal overlaps the exact jammer frequency.',
        ],
      };
    }

    if (appMode === 'sensor') {
      const df = sensorData.condB.welchPsd.df;
      const kSeg = sensorData.condB.welchPsd.numSegments;
      return {
        items: [
          {
            metric: 'Sensor Signal SINR vs Unwanted Hum & Noise',
            measuredValue: `Cond A: ${formatSnrDb(sensorData.condA.sinrDb)} dB · Cond B: ${formatSnrDb(sensorData.condB.sinrDb)} dB`,
            whatItMeasures:
              'Ratio of target physical sensor oscillation power to combined noise floor and unwanted tonal pickup power.',
            whatChangedAndWhy:
              sensorExec.interferenceEnabled
                ? `Unwanted tone at ${sensorExec.interferenceFreqHz} Hz injected ${sensorData.condB.interferencePower.toFixed(3)} V² alongside ${sensorExec.noiseProfile} noise (${sensorData.condB.noisePower.toFixed(3)} V²).`
                : `No narrowband interference injected; spectrum tracks ${sensorExec.signalFreqHz} Hz harmonics above ${sensorExec.noiseProfile} floor.`,
            engineeringMeaning:
              'Separates broadband thermal/ADC noise from deterministic 50/60 Hz mains or vibration pickups so the right filter is chosen.',
          },
          {
            metric: 'Welch Resolution & Parseval Band Power',
            measuredValue: `Δf = ${df.toFixed(2)} Hz (K=${kSeg}) · Band [${effSensorBandMin}–${effSensorBandMax} Hz] = ${sensorData.condB.bandPower.toFixed(3)} V² (${sensorData.condB.bandPowerSharePct.toFixed(1)}%)`,
            whatItMeasures:
              'Spectral density integrated over the selected sensor band via [[math:\\sum S_{xx}(f)\\Delta f]].',
            whatChangedAndWhy:
              'Integrating PSD quantifies exactly what fraction of total sensor variance sits inside a suspicious frequency band.',
            engineeringMeaning:
              'Proves energy conservation across White, Uniform, and AR(1) sensor noise profiles.',
          },
          {
            metric: 'Window Taper Control (Hann vs Rectangular)',
            measuredValue: `${sensorExec.windowType} window (Sidelobe floor ≈ ${(sensorExec.windowType === 'hann' ? sensorData.spectralComparison.hannSidelobeFloorDb : sensorData.spectralComparison.rectSidelobeFloorDb).toFixed(1)} dB/Hz)`,
            whatItMeasures:
              'Degree to which strong unwanted 60 Hz hum spills energy sideways into adjacent physical resonance bins.',
            whatChangedAndWhy:
              sensorExec.windowType === 'rectangular'
                ? 'Rectangular truncation creates tall −13 dB skirts around strong mains hum.'
                : 'Hann smoothing suppresses sidelobes below −31 dB, keeping weak sensor tones clean.',
            engineeringMeaning:
              'Always pair Welch PSD with Hann windowing before concluding a nearby sensor peak is weak or absent.',
          },
        ],
        canConclude: [
          `At [[math:f_s = ${sensorExec.fs}\\text{ Hz}]] (Nyquist ${sensorNyquist} Hz), Welch PSD cleanly resolves the ${sensorExec.signalFreqHz} Hz sensor oscillation (${sensorData.condB.signalPower.toFixed(3)} V²).`,
          `${sensorExec.noiseProfile === 'correlated' ? 'Positive AR(1) correlation concentrates broadband sensor noise below 50 Hz' : 'White/Uniform sensor noise spreads evenly across [0, 250 Hz]'} while total integrated power matches time variance.`,
          `Hann windowing suppresses off-bin interference leakage by >15 dB relative to Rectangular truncation.`,
        ],
        cannotConclude: [
          'Cannot observe frequencies above Nyquist (250 Hz) without raising sampling rate or applying analog anti-aliasing.',
          'Cannot identify physical cable shielding vs grounding faults solely from amplitude without hardware inspection.',
          'Cannot resolve fast transient impacts from a stationary clip-averaged Welch PSD without STFT time-frequency slicing.',
        ],
      };
    }

    return {
      items: [
        {
          metric: 'Welch Resolution & Block Count Trade-Off',
          measuredValue: `Cond A: Δf=${audioBundle.freqA.welchPsd.df.toFixed(1)} Hz (K=${audioBundle.freqA.welchPsd.numSegments}) · Cond B: Δf=${audioBundle.freqB.welchPsd.df.toFixed(1)} Hz (K=${audioBundle.freqB.welchPsd.numSegments})`,
          whatItMeasures:
            'Frequency step [[math:\\Delta f = f_s / N_{\\text{seg}}]] balanced against K averaged blocks.',
          whatChangedAndWhy:
            'Increasing segment length N_seg sharpens frequency peaks, while averaging more overlapping blocks K smooths random floor ripples.',
          engineeringMeaning:
            'Pick smaller N_seg when you need smoother broadband noise floors, and larger N_seg when separating tight musical harmonics.',
        },
        {
          metric: 'PSD S_xx(f) vs Amplitude Spectrum |X(f)|',
          measuredValue: `Cond A Peak: ${audioBundle.freqA.amplitudeSpectrum.peakAmplitude.toFixed(4)} FS (${audioBundle.freqA.welchPsd.peakPsdDb.toFixed(1)} dB/Hz) · Cond B: ${audioBundle.freqB.amplitudeSpectrum.peakAmplitude.toFixed(4)} FS`,
          whatItMeasures:
            'Per-Hertz power density [[math:S_{xx}(f)]] (whose integral equals variance) vs zero-padded single-tone peak height [[math:|X(f)|]].',
          whatChangedAndWhy:
            'Periodic tones stand tall in both views, while broadband noise changes vertical scale smoothly with frequency bandwidth.',
          engineeringMeaning:
            'Use Welch PSD to compare random noise floors accurately, and Amplitude |X(f)| to read individual sinusoid amplitudes.',
        },
        {
          metric: 'Spectral Centroid & Time-Frequency Tracking',
          measuredValue: `Centroids: Cond A ${audioBundle.freqA.spectralCentroidHz.toFixed(0)} Hz · Cond B ${audioBundle.freqB.spectralCentroidHz.toFixed(0)} Hz`,
          whatItMeasures:
            'Brightness balance (center of spectral energy) plus time evolution in the STFT spectrogram.',
          whatChangedAndWhy:
            'Positive AR(1) correlation pulls the centroid lower toward bass frequencies, while high-frequency tones or white noise lift it upward.',
          engineeringMeaning:
            'Combining Welch PSD with the STFT spectrogram ensures moving chirps and speech transitions are never misread as static spectra.',
        },
      ],
      canConclude: [
        `Welch PSD cleanly separates steady tones, white hiss, and AR(1) bass tilt across [[math:\\Delta f = ${audioBundle.freqA.welchPsd.df.toFixed(1)}\\text{ Hz}]] / [[math:${audioBundle.freqB.welchPsd.df.toFixed(1)}\\text{ Hz}]] steps.`,
        'Hann windowing reduces off-bin spectral leakage skirts compared with Rectangular windowing.',
        'STFT spectrograms show when frequencies change over time (such as chirps), avoiding clip-wide averaging confusion.',
      ],
      cannotConclude: [
        'Cannot measure instantaneous pitch changes (like chirps or spoken syllables) from a single clip-averaged Welch PSD plot alone.',
        'Cannot mix Amplitude |X(f)| units (FS) with Power Density S_xx(f) units (FS²/Hz) as if they measure the same physical quantity.',
        'Cannot overcome finite record duration limits without trading time resolution vs frequency sharpness.',
      ],
    };
  }, [appMode, wirelessData, rxExec, rxBandPowerA, rxBandPowerB, audioBundle, sensorData, sensorExec, sensorNyquist, effSensorBandMin, effSensorBandMax]);

  const finalAnswer: FinalInvestigationAnswerData = useMemo(() => {
    if (appMode === 'wireless') {
      const df = wirelessData.condB.welchPsd.df;
      const kSeg = wirelessData.condB.welchPsd.numSegments;
      return {
        question:
          'How can Welch Power Spectral Density separate hidden narrowband interference and colored noise from a noisy wireless receiver signal?',
        whatWeDid: `We analyzed Cond A (clean white floor) vs Cond B (${rxExec.noiseModeB} floor + ${rxExec.intModeB} interference) at [[math:f_s = ${rxExec.rxFs}\\text{ Hz}]] using ${kSeg} averaged ${rxExec.rxWindow} segments ([[math:\\Delta f = ${df.toFixed(2)}\\text{ Hz}]]).`,
        whatWeObserved: `Condition B total integrated power reached ${wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V² with dominant peak at ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${wirelessData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz)${rxExec.desiredSignalEnabled ? `, dropping SINR to ${formatSnrDb(wirelessData.condB.sinrDb)} dB` : ''}.`,
        whyItHappened:
          'By the Wiener-Khinchin theorem ([[math:S_{xx}(f) = \\mathcal{F}\\{R_{xx}[k]\\}]]), white noise spreads flatly, AR(1) correlation concentrates power into slow low frequencies, and periodic jammers pile power into sharp spectral spikes.',
        whatResultsMean:
          'Welch averaging smooths random noise variance across K blocks while keeping narrow emitters tall and accurately pinpointed in frequency.',
        recommendation:
          rxExec.rxWindow === 'rectangular'
            ? 'Switch to a Hann window with 50% overlap to curb −13 dB leakage skirts, then notch or tune away from the detected interference frequency.'
            : 'Keep Hann windowing with 50% overlap, use Δf to verify jammer frequency, and target a narrow notch filter only if the desired carrier sits outside that band.',
        limitations:
          'Baseband educational PSD model without analog RF selectivity, nonlinear ADC clipping, or frequency-hopping jammers.',
        finalConclusion: `Welch PSD turns noisy time waveforms into clear spectral evidence: pinpointing interference at ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${wirelessData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz) and confirming Parseval energy conservation across ${kSeg} averaged blocks.`,
        supportingFormulaLatex: String.raw`\hat{S}_{xx}^{\text{Welch}}(f) = \frac{1}{K}\sum_{m=1}^{K}\hat{P}_{m}(f), \qquad \Delta f = \frac{f_s}{N_{\text{seg}}}`,
        supportingFormulaCaption: 'Averaging K overlapping windowed blocks lowers noise floor variance while resolving narrow tones.',
      };
    }

    if (appMode === 'sensor') {
      const df = sensorData.condB.welchPsd.df;
      const kSeg = sensorData.condB.welchPsd.numSegments;
      return {
        question:
          'How do Welch PSD and band-power integration isolate unwanted frequency components and noise color in physical sensor signals?',
        whatWeDid: `We analyzed a ${sensorExec.fs} Hz sensor trace carrying a ${sensorExec.signalFreqHz} Hz physical oscillation (+2f harmonic) under White baseline (Cond A) vs ${sensorExec.noiseProfile} noise${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz} Hz unwanted interference` : ''} (Cond B) using K=${kSeg} ${sensorExec.windowType} segments.`,
        whatWeObserved: `Condition B yielded total PSD power ${sensorData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V², dominant peak at ${sensorData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${sensorData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz), and SINR = ${formatSnrDb(sensorData.condB.sinrDb)} dB.`,
        whyItHappened:
          'Periodic unwanted hum piles power into a single razor-sharp peak whereas random sensor noise forms a continuous broadband (or low-pass AR(1)) baseline; Hann tapering suppresses side-bin leakage by >18 dB.',
        whatResultsMean:
          'Engineers can pinpoint unwanted 50/60 Hz pickup frequencies exactly, verify Parseval band power, and remove hum without attenuating useful sensor bands.',
        recommendation:
          sensorExec.windowType === 'rectangular'
            ? 'Switch from Rectangular to Hann windowing to suppress sidelobe leakage skirts around unwanted tones, then apply a targeted notch filter at the interference frequency.'
            : 'Keep Hann windowing with 50% overlap, inspect Welch band power over target resonance bands, and notch out isolated unwanted hum spikes.',
        limitations:
          'Fixed 500 Hz educational sensor stream (Nyquist 250 Hz) assuming stationary periodic tones inside the window.',
        finalConclusion: `Welch PSD separates true ${sensorExec.signalFreqHz} Hz sensor oscillations from ${sensorExec.noiseProfile} noise and ${sensorExec.interferenceEnabled ? `${sensorExec.interferenceFreqHz} Hz unwanted pickup` : 'background floor'} with Δf = ${df.toFixed(2)} Hz precision.`,
        supportingFormulaLatex: String.raw`\text{SINR}_{\text{sensor}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{P_{\text{noise}} + P_{\text{unwanted}}}\right), \qquad \int_0^{f_s/2}\hat{S}_{xx}(f)\,df \approx \sigma_x^2`,
        supportingFormulaCaption: 'Separating narrowband unwanted power from broadband sensor noise enables targeted filtering.',
      };
    }

    return {
      question:
        'How do Welch segment size, windowing, and amplitude vs PSD plots work together to inspect audio frequencies clearly?',
      whatWeDid: `We compared ${audioBundle.labelA} (N_seg=${audioExec.npersegA}, ${audioExec.windowA}) vs ${audioBundle.labelB} (N_seg=${audioExec.npersegB}, ${audioExec.windowB}) using Welch PSD, Amplitude Spectrum |X(f)|, and STFT spectrograms.`,
      whatWeObserved: `${audioBundle.labelA} resolved Δf = ${audioBundle.freqA.welchPsd.df.toFixed(1)} Hz (peak ${audioBundle.freqA.welchPsd.peakFreq.toFixed(1)} Hz, centroid ${audioBundle.freqA.spectralCentroidHz.toFixed(0)} Hz) vs ${audioBundle.labelB} Δf = ${audioBundle.freqB.welchPsd.df.toFixed(1)} Hz (peak ${audioBundle.freqB.welchPsd.peakFreq.toFixed(1)} Hz, centroid ${audioBundle.freqB.spectralCentroidHz.toFixed(0)} Hz).`,
      whyItHappened:
        'Longer segments sharpen frequency spacing Δf at the expense of fewer averaged blocks K; Hann tapering suppresses side-bin leakage by over 18 dB relative to Rectangular truncation.',
      whatResultsMean:
        'Selecting the right segment size and Hann window keeps weak tones visible next to strong sounds, while STFT tracks moving chirps.',
      recommendation:
        'Default to Hann windowing with 50% overlap, inspect Welch PSD for noise floors/variance, Amplitude |X(f)| for tone heights, and STFT whenever frequencies sweep over time.',
      limitations:
        'Mono baseband analysis (≤ 24 kHz) without human perceptual loudness curves or spatial stereo phase.',
      finalConclusion: `Pairing Hann-windowed Welch PSD with Amplitude spectra and STFT spectrograms cleanly isolates steady audio tones (${audioBundle.freqB.welchPsd.peakFreq.toFixed(1)} Hz), noise color tilts, and time-varying sweeps.`,
      supportingFormulaLatex: String.raw`\int_0^{f_s/2} S_{xx}(f)\,df \approx \sigma_x^2, \qquad \Delta f = \frac{f_s}{N_{\text{seg}}}`,
      supportingFormulaCaption: 'Area under Welch PSD equals signal variance; N_seg trades bin resolution against block variance.',
    };
  }, [appMode, wirelessData, rxExec, audioBundle, audioExec, sensorData, sensorExec]);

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
          ? 'Identify Unwanted Sound Frequencies Using PSD'
          : appMode === 'wireless'
            ? spec.applicationTitle
            : 'Sensor Signal Frequency Analysis & Unwanted Component Lab'
      }
      applicationHeaderSlot={switcherHeader}
      disclaimer={
        appMode === 'wireless'
          ? 'This is a baseband educational simulation of signals, noise, and interference—not a live RF antenna or hardware spectrum analyzer.'
          : appMode === 'sensor'
            ? 'Educational 500 Hz synthetic sensor bench showing how Welch PSD isolates physical oscillations, noise color, and unwanted 50/60 Hz pickups.'
            : 'Welch PSD and STFT spectrograms are finite-sample estimates that depend on block size and window shape. Keep Amplitude |X(f)| (FS) separate from Power Density (FS²/Hz).'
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
        <div
          id={
            appMode === 'wireless'
              ? 'inv4-panel-wireless'
              : appMode === 'sensor'
                ? 'inv4-panel-sensor'
                : 'inv4-panel-audio'
          }
          role="tabpanel"
          aria-labelledby={
            appMode === 'wireless'
              ? 'inv4-tab-wireless'
              : appMode === 'sensor'
                ? 'inv4-tab-sensor'
                : 'inv4-tab-audio'
          }
        >
          {appMode === 'wireless'
            ? wirelessControls
            : appMode === 'sensor'
              ? sensorControls
              : audioControls}
        </div>
      }
      applicationBanner={activeApplicationBanner || undefined}
      executedSettingsSummary={
        appMode === 'wireless'
          ? `fs = ${rxExec.rxFs} Hz · Window: ${rxExec.rxWindow} · N_seg = ${rxExec.rxNperseg} (K = ${wirelessData.condB.welchPsd.numSegments}, ${(rxExec.rxOverlap * 100).toFixed(0)}% overlap, Δf = ${wirelessData.condB.welchPsd.df.toFixed(2)} Hz) · Cond B Noise: ${rxExec.noiseModeB} (σ = ${rxExec.noiseStd.toFixed(2)} V) · Jammer: ${rxExec.intModeB}`
          : appMode === 'sensor'
            ? `fs = ${sensorExec.fs} Hz · Physical Tone = ${sensorExec.signalFreqHz} Hz · Cond B: ${sensorExec.noiseProfile} (σ = ${sensorExec.noiseStd.toFixed(2)} V)${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz} Hz hum` : ''} · Welch: ${sensorExec.windowType} N_seg = ${sensorExec.nperseg} (K = ${sensorData.condB.welchPsd.numSegments}, Δf = ${sensorData.condB.welchPsd.df.toFixed(2)} Hz)`
            : `Source A/B: ${audioBundle.sourceLabelA} / ${audioBundle.sourceLabelB} · fs = ${audioBundle.freqA.sampleRate} Hz · N = ${audioBundle.freqA.analyzedLength.toLocaleString()} · Welch A: ${audioExec.windowA} N_seg=${audioExec.npersegA} (${Math.round(audioExec.overlapA * 100)}%) · Welch B: ${audioExec.windowB} N_seg=${audioExec.npersegB} (${Math.round(audioExec.overlapB * 100)}%)`
      }
      applicationWorkbench={
        <WirelessSpectrumBench
          mode={appMode}
          fs={
            appMode === 'wireless'
              ? rxExec.rxFs
              : appMode === 'sensor'
                ? sensorExec.fs
                : audioBundle.freqB.sampleRate
          }
          nperseg={
            appMode === 'wireless'
              ? wirelessData.condB.welchPsd.nperseg
              : appMode === 'sensor'
                ? sensorData.condB.welchPsd.nperseg
                : audioBundle.freqB.welchPsd.nperseg
          }
          overlapRatio={
            appMode === 'wireless'
              ? wirelessData.condB.welchPsd.overlapRatio
              : appMode === 'sensor'
                ? sensorData.condB.welchPsd.overlapRatio
                : audioBundle.freqB.welchPsd.overlapRatio
          }
          windowType={
            appMode === 'wireless'
              ? wirelessData.condB.welchPsd.windowType
              : appMode === 'sensor'
                ? sensorData.condB.welchPsd.windowType
                : audioBundle.freqB.welchPsd.windowType
          }
          spectralComparison={
            appMode === 'wireless'
              ? wirelessData.spectralComparison
              : appMode === 'sensor'
                ? sensorData.spectralComparison
                : audioSpectralComparison
          }
          desiredPower={
            appMode === 'sensor'
              ? sensorData.condB.signalPower
              : wirelessData.condB.desiredSignalPower
          }
          noisePower={
            appMode === 'sensor'
              ? sensorData.condB.noisePower
              : wirelessData.condB.noisePower
          }
          interferencePower={
            appMode === 'sensor'
              ? sensorData.condB.interferencePower
              : wirelessData.condB.interferencePower
          }
          sinrDb={
            appMode === 'sensor' ? sensorData.condB.sinrDb : wirelessData.condB.sinrDb
          }
          snrDb={
            appMode === 'sensor' ? sensorData.condB.snrDb : wirelessData.condB.snrDb
          }
          peakFreqHz={
            appMode === 'wireless'
              ? wirelessData.condB.welchPsd.peakFreq
              : appMode === 'sensor'
                ? sensorData.condB.welchPsd.peakFreq
                : audioBundle.freqB.welchPsd.peakFreq
          }
          peakPsdDb={
            appMode === 'wireless'
              ? wirelessData.condB.welchPsd.peakPsdDb
              : appMode === 'sensor'
                ? sensorData.condB.welchPsd.peakPsdDb
                : audioBundle.freqB.welchPsd.peakPsdDb
          }
          condALabel={
            appMode === 'wireless' || appMode === 'sensor'
              ? 'Cond A (Clean White)'
              : audioBundle.labelA
          }
          condBLabel={
            appMode === 'wireless'
              ? `Cond B (${rxExec.noiseModeB} / ${rxExec.intModeB})`
              : appMode === 'sensor'
                ? `Cond B (${sensorExec.noiseProfile}${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz}Hz` : ''})`
                : audioBundle.labelB
          }
          centroidA={audioBundle.freqA.spectralCentroidHz}
          centroidB={audioBundle.freqB.spectralCentroidHz}
          onApplyChallengePatch={handleApplyChallengePatch}
        />
      }
      applicationPlots={
        appMode === 'wireless'
          ? wirelessPlots
          : appMode === 'sensor'
            ? sensorPlots
            : audioPlots
      }
      numericalRows={
        appMode === 'wireless'
          ? wirelessNumericalRows
          : appMode === 'sensor'
            ? sensorNumericalRows
            : audioNumericalRows
      }
      conditionALabel={
        appMode === 'wireless' || appMode === 'sensor'
          ? 'Cond A (Clean White)'
          : audioBundle.labelA
      }
      conditionBLabel={
        appMode === 'wireless'
          ? `Cond B (${rxExec.noiseModeB} / ${rxExec.intModeB})`
          : appMode === 'sensor'
            ? `Cond B (${sensorExec.noiseProfile}${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz}Hz` : ''})`
            : audioBundle.labelB
      }
      comparisonAnalysis={
        appMode === 'wireless'
          ? {
              whatChanged: `Condition A carries${rxExec.desiredSignalEnabled ? ` our target signal (SNR = ${formatSnrDb(wirelessData.condA.snrDb)} dB) plus` : ''} flat white noise (power = ${wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4)} V²), while Condition B adds ${rxExec.noiseModeB} noise${rxExec.noiseModeB === 'correlated' ? ` (a = ${rxExec.rxCorrA.toFixed(2)})` : ''} and ${rxExec.intModeB} interference (total power = ${wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V²${rxExec.desiredSignalEnabled ? `, SINR = ${formatSnrDb(wirelessData.condB.sinrDb)} dB` : ''}).`,
              whyItChanged:
                'Smooth AR(1) noise tilts the floor toward low frequencies, while narrow interference tones pile huge power onto single frequencies—standing high above the flat noise floor and useful signal.',
              mathProperty:
                'The Wiener-Khinchin theorem links time memory directly to frequency shape: [[math:S_{xx}(f) = \\mathcal{F}\\{R_{xx}[k]\\}]]. Also by Parseval’s law, adding up the area under the PSD curve equals the signal’s total variance.',
              engineeringConclusion:
                'Raw time plots look like a messy squiggle when signals mix together; Welch PSD cleanly pinpoints exact jammer frequencies so engineers can notch them out or tune to cleaner channels.',
              whatToInvestigateNext:
                'Try switching the window from Hann to Rectangular (or drag the frequency cursor across the jammer peak) to see how leakage skirts behave.',
              whatEngineerShouldDo:
                rxExec.rxWindow === 'rectangular'
                  ? 'Switch to a Hann window to stop strong off-bin interference power from leaking over nearby weak carriers.'
                  : 'Use the exact jammer frequency peak from the Welch PSD to place a notch filter or shift your target channel away from it.',
            }
          : appMode === 'sensor'
            ? {
                whatChanged: `Condition A baseline mixes ${sensorExec.signalFreqHz} Hz physical signal with flat white noise (SINR = ${formatSnrDb(sensorData.condA.sinrDb)} dB), while Condition B uses ${sensorExec.noiseProfile} noise${sensorExec.interferenceEnabled ? ` plus ${sensorExec.interferenceFreqHz} Hz unwanted interference` : ''} (SINR = ${formatSnrDb(sensorData.condB.sinrDb)} dB).`,
                whyItChanged:
                  'Correlation (AR(1)) tilts random sensor noise power toward low frequencies, whereas unwanted powerline/machine pickup concentrates energy at one sharp frequency bin.',
                mathProperty:
                  'Welch PSD conserves total variance ([[math:\\int S_{xx}(f)\\,df \\approx \\sigma_x^2]]) while resolving closely spaced sensor and interference tones at spacing [[math:\\Delta f = f_s / N_{\\text{seg}}]].',
                engineeringConclusion:
                  'Frequency-domain PSD cleanly reveals unwanted hum and noise shape so engineers filter only the bad band instead of distorting physical sensor readings.',
                whatToInvestigateNext:
                  'Load Scenario C (47.5 Hz + 60 Hz Rectangular) and switch to Hann to watch leakage skirts collapse immediately.',
                whatEngineerShouldDo:
                  sensorExec.windowType === 'rectangular'
                    ? 'Switch to a Hann window so 60 Hz interference skirts stop hiding weak adjacent sensor oscillations.'
                    : 'Target a narrowband notch filter at the unwanted frequency peak identified in the Welch PSD.',
              }
            : {
                whatChanged: `${audioBundle.labelA} (total power = ${audioBundle.freqA.welchPsd.totalIntegratedPower.toFixed(4)} FS², peak = ${audioBundle.freqA.welchPsd.peakFreq.toFixed(1)} Hz) vs ${audioBundle.labelB} (total power = ${audioBundle.freqB.welchPsd.totalIntegratedPower.toFixed(4)} FS², peak = ${audioBundle.freqB.welchPsd.peakFreq.toFixed(1)} Hz).`,
                whyItChanged:
                  'Noise color (flat hiss vs low-frequency rumble), whistle tones, window choice (Hann vs Rectangular), and block size [[math:N_{\\text{seg}}]] directly control how clearly true audio harmonics stand out.',
                mathProperty:
                  'Welch PSD measures power per Hertz (area equals variance), while Amplitude Spectrum [[math:|X(f)|]] shows exact peak wave height in FS.',
                engineeringConclusion:
                  'Using Welch PSD for clean noise floors, Amplitude Spectrum for exact tone strength, and Spectrograms for moving pitch gives the complete picture of any sound.',
                whatToInvestigateNext:
                  'Compare a Harmonic tone against a Chirp in the controls above and look at why the Spectrogram shows the frequency sweep clearly.',
                whatEngineerShouldDo:
                  'Pick a Hann window with 50% overlap as your reliable default to prevent off-bin whistles from leaking across neighboring bins.',
              }
      }
      interpretationText={
        appMode === 'wireless'
          ? `At [[math:f_s = ${rxExec.rxFs}\\text{ Hz}]] with ${wirelessData.condB.welchPsd.numSegments} ${wirelessData.condB.welchPsd.windowType} segments (step [[math:\\Delta f = ${wirelessData.condB.welchPsd.df.toFixed(2)}\\text{ Hz}]]), Cond A stays near a flat ${wirelessData.condA.theoreticalNoiseFloorDbHz.toFixed(1)} dB/Hz floor while Cond B peaks at ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${wirelessData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz).`
          : appMode === 'sensor'
            ? `Sensor Cond A (White baseline) vs Cond B (${sensorExec.noiseProfile}${sensorExec.interferenceEnabled ? ` + ${sensorExec.interferenceFreqHz} Hz hum` : ''}) resolves Δf = ${sensorData.condB.welchPsd.df.toFixed(2)} Hz across K = ${sensorData.condB.welchPsd.numSegments} blocks, peaking at ${sensorData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${sensorData.condB.welchPsd.peakPsdDb.toFixed(1)} dB/Hz).`
            : `${audioBundle.labelA} measures frequencies in steps of [[math:\\Delta f = ${audioBundle.freqA.welchPsd.df.toFixed(1)}\\text{ Hz}]] (${audioBundle.freqA.welchPsd.numSegments} blocks), while ${audioBundle.labelB} uses [[math:\\Delta f = ${audioBundle.freqB.welchPsd.df.toFixed(1)}\\text{ Hz}]] (${audioBundle.freqB.welchPsd.numSegments} blocks).`
      }
      directAnswerText={`Time correlation shifts where random noise energy sits across frequency without changing total power: white noise (a = 0) spreads evenly everywhere, while positive correlation (a = ${thExec.corrA.toFixed(2)}) piles power at low frequencies (and negative a piles it at high frequencies), matching [[math:S_{xx}(f) = \\mathcal{F}\\{R_{xx}[k]\\}]].`}
    />
  );
};
