import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Film, Image as ImageIcon, Radio, Volume2 } from 'lucide-react';
import { simulateDigitalCommunication } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  formatObservedBer,
  ModulationScheme,
  theoreticalBerAwgn,
  theoreticalSerAwgn,
} from '../../dsp';
import {
  applyImageNoise,
  AudioBufferData,
  AudioTransmissionResult,
  computeImageDifferenceRgba,
  formatImageSnrDb,
  formatPsnrDb,
  formatSnrDb,
  generateSyntheticAudio,
  generateSyntheticTestImage,
  generateSyntheticVideoFrames,
  ImageBufferData,
  ImageTransmissionResult,
  MEDIA_LIMITS,
  SyntheticAudioPreset,
  SyntheticImagePreset,
  transmitAudioOverAwgn,
  transmitImageOverAwgn,
  transmitVideoFramesOverAwgn,
  VideoFrameData,
  VideoTransmissionResult,
} from '../../dsp/multimedia';
import {
  runAudioTransmissionAsync,
  runImageTransmissionAsync,
  runVideoTransmissionAsync,
} from '../../dsp/multimediaClient';
import { useExperimentState } from '../../hooks/useExperimentState';
import {
  decodeUploadedAudioFile,
  decodeUploadedImageFile,
  downloadBlob,
  extractVideoFramesFromFile,
  formatBytes,
  resizeImageBuffer,
} from '../../utils/mediaBrowser';
import {
  FinalInvestigationAnswerData,
  ResultsEvidenceData,
} from '../../data/investigatorIntelligence';
import {
  ComparativeDecision,
  evaluateInv5Alerts,
  ProposedAdjustment,
} from '../../dsp/engineeringIntelligence';
import { ExperimentControlBar, PendingResultsBanner, RunningResultsBanner } from '../ExperimentControlBar';
import { LiveEquationBinding } from '../engineering/EquationsGuideGrid';
import { ComparisonAnalysis, InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { AudioPlayerBar } from '../multimedia/AudioPlayerBar';
import { ImageCanvasPair } from '../multimedia/ImageCanvasPair';
import { MediaUploadDropzone } from '../multimedia/MediaUploadDropzone';
import { VideoFrameComparer } from '../multimedia/VideoFrameComparer';
import { ConstellationPlot, LineSeriesPlot } from '../plots/ScientificPlot';
import { CommPipelineBench } from '../workbenches/CommPipelineBench';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
  onOpenUnifiedPresentation?: () => void;
}

type Inv5AppMode = 'comm' | 'image' | 'video' | 'audio';

interface Inv5CommParams {
  presetId: string;
  modulationA: ModulationScheme;
  modulationB: ModulationScheme;
  snrA: number;
  snrB: number;
  numBits: number;
  customBitPrefix: string;
  seedA: number;
  seedB: number;
}

interface Inv5ImageParams {
  presetId: string;
  imageSource: SyntheticImagePreset | 'uploaded';
  uploadVersion: number;
  modulationA: ModulationScheme;
  snrA: number;
  sourceNoiseStdA: number;
  seedA: number;
  modulationB: ModulationScheme;
  snrB: number;
  sourceNoiseStdB: number;
  seedB: number;
}

interface Inv5VideoParams {
  presetId: string;
  videoSource: 'synthetic' | 'uploaded';
  uploadVersion: number;
  targetFps: number;
  maxFrames: number;
  modulationA: ModulationScheme;
  snrA: number;
  seedA: number;
  modulationB: ModulationScheme;
  snrB: number;
  seedB: number;
}

interface Inv5AudioParams {
  presetId: string;
  audioSource: SyntheticAudioPreset | 'uploaded';
  uploadVersion: number;
  durationSec: number;
  modulationA: ModulationScheme;
  snrA: number;
  seedA: number;
  modulationB: ModulationScheme;
  snrB: number;
  seedB: number;
}

interface ImageLabBundle {
  params: Inv5ImageParams;
  sourceLabel: string;
  sourceRgba: Uint8ClampedArray;
  width: number;
  height: number;
  resA: ImageTransmissionResult;
  resB: ImageTransmissionResult;
  labelA: string;
  labelB: string;
}

interface VideoLabBundle {
  params: Inv5VideoParams;
  sourceLabel: string;
  resA: VideoTransmissionResult;
  resB: VideoTransmissionResult;
  labelA: string;
  labelB: string;
}

interface AudioLabBundle {
  params: Inv5AudioParams;
  sourceLabel: string;
  resA: AudioTransmissionResult;
  resB: AudioTransmissionResult;
  labelA: string;
  labelB: string;
}

const DEFAULT_COMM_PARAMS: Inv5CommParams = {
  presetId: 'snr_low_vs_high',
  modulationA: 'bpsk',
  modulationB: 'bpsk',
  snrA: 8.0,
  snrB: 2.0,
  numBits: 2000,
  customBitPrefix: '1011001011100101',
  seedA: 505,
  seedB: 505,
};

const DEFAULT_IMAGE_PARAMS: Inv5ImageParams = {
  presetId: 'img_snr_compare',
  imageSource: 'calibration_chart',
  uploadVersion: 0,
  modulationA: 'bpsk',
  snrA: 9.0,
  sourceNoiseStdA: 0,
  seedA: 601,
  modulationB: 'bpsk',
  snrB: 3.0,
  sourceNoiseStdB: 0,
  seedB: 602,
};

const DEFAULT_VIDEO_PARAMS: Inv5VideoParams = {
  presetId: 'vid_snr_compare',
  videoSource: 'synthetic',
  uploadVersion: 0,
  targetFps: 12,
  maxFrames: 18,
  modulationA: 'bpsk',
  snrA: 9.0,
  seedA: 701,
  modulationB: 'bpsk',
  snrB: 3.5,
  seedB: 702,
};

const DEFAULT_AUDIO_PARAMS: Inv5AudioParams = {
  presetId: 'aud_snr_compare',
  audioSource: 'speech_formant',
  uploadVersion: 0,
  durationSec: 1.5,
  modulationA: 'bpsk',
  snrA: 9.0,
  seedA: 801,
  modulationB: 'bpsk',
  snrB: 2.5,
  seedB: 802,
};

const BASELINE_SYNTH_IMAGE = generateSyntheticTestImage(64, 64, 'calibration_chart');
const BASELINE_SYNTH_VIDEO = generateSyntheticVideoFrames(
  18,
  12,
  MEDIA_LIMITS.video.transmissionWidth,
  MEDIA_LIMITS.video.transmissionHeight,
);
const BASELINE_SYNTH_AUDIO = generateSyntheticAudio('speech_formant', 8000, 1.5, 800);

function buildInitialImageBundle(): ImageLabBundle {
  const resA = transmitImageOverAwgn(BASELINE_SYNTH_IMAGE, {
    modulation: DEFAULT_IMAGE_PARAMS.modulationA,
    snrDb: DEFAULT_IMAGE_PARAMS.snrA,
    seed: DEFAULT_IMAGE_PARAMS.seedA,
  });
  const resB = transmitImageOverAwgn(BASELINE_SYNTH_IMAGE, {
    modulation: DEFAULT_IMAGE_PARAMS.modulationB,
    snrDb: DEFAULT_IMAGE_PARAMS.snrB,
    seed: DEFAULT_IMAGE_PARAMS.seedB,
  });
  return {
    params: DEFAULT_IMAGE_PARAMS,
    sourceLabel: BASELINE_SYNTH_IMAGE.label,
    sourceRgba: BASELINE_SYNTH_IMAGE.rgba,
    width: BASELINE_SYNTH_IMAGE.width,
    height: BASELINE_SYNTH_IMAGE.height,
    resA,
    resB,
    labelA: `Cond A (${DEFAULT_IMAGE_PARAMS.modulationA.toUpperCase()} ${DEFAULT_IMAGE_PARAMS.snrA.toFixed(1)} dB)`,
    labelB: `Cond B (${DEFAULT_IMAGE_PARAMS.modulationB.toUpperCase()} ${DEFAULT_IMAGE_PARAMS.snrB.toFixed(1)} dB)`,
  };
}

function buildInitialVideoBundle(): VideoLabBundle {
  const resA = transmitVideoFramesOverAwgn(BASELINE_SYNTH_VIDEO, DEFAULT_VIDEO_PARAMS.targetFps, {
    modulation: DEFAULT_VIDEO_PARAMS.modulationA,
    snrDb: DEFAULT_VIDEO_PARAMS.snrA,
    seed: DEFAULT_VIDEO_PARAMS.seedA,
  });
  const resB = transmitVideoFramesOverAwgn(BASELINE_SYNTH_VIDEO, DEFAULT_VIDEO_PARAMS.targetFps, {
    modulation: DEFAULT_VIDEO_PARAMS.modulationB,
    snrDb: DEFAULT_VIDEO_PARAMS.snrB,
    seed: DEFAULT_VIDEO_PARAMS.seedB,
  });
  return {
    params: DEFAULT_VIDEO_PARAMS,
    sourceLabel: 'Synthetic Moving Target (48×36)',
    resA,
    resB,
    labelA: `Cond A (${DEFAULT_VIDEO_PARAMS.modulationA.toUpperCase()} ${DEFAULT_VIDEO_PARAMS.snrA.toFixed(1)} dB)`,
    labelB: `Cond B (${DEFAULT_VIDEO_PARAMS.modulationB.toUpperCase()} ${DEFAULT_VIDEO_PARAMS.snrB.toFixed(1)} dB)`,
  };
}

function buildInitialAudioBundle(): AudioLabBundle {
  const resA = transmitAudioOverAwgn(BASELINE_SYNTH_AUDIO, {
    modulation: DEFAULT_AUDIO_PARAMS.modulationA,
    snrDb: DEFAULT_AUDIO_PARAMS.snrA,
    seed: DEFAULT_AUDIO_PARAMS.seedA,
    maxSamples: 12000,
  });
  const resB = transmitAudioOverAwgn(BASELINE_SYNTH_AUDIO, {
    modulation: DEFAULT_AUDIO_PARAMS.modulationB,
    snrDb: DEFAULT_AUDIO_PARAMS.snrB,
    seed: DEFAULT_AUDIO_PARAMS.seedB,
    maxSamples: 12000,
  });
  return {
    params: DEFAULT_AUDIO_PARAMS,
    sourceLabel: BASELINE_SYNTH_AUDIO.label,
    resA,
    resB,
    labelA: `Cond A (${DEFAULT_AUDIO_PARAMS.modulationA.toUpperCase()} ${DEFAULT_AUDIO_PARAMS.snrA.toFixed(1)} dB)`,
    labelB: `Cond B (${DEFAULT_AUDIO_PARAMS.modulationB.toUpperCase()} ${DEFAULT_AUDIO_PARAMS.snrB.toFixed(1)} dB)`,
  };
}

const DifferenceCanvasCard: React.FC<{
  title: string;
  txRgba: Uint8ClampedArray;
  rxRgba: Uint8ClampedArray;
  width: number;
  height: number;
  boost4x: boolean;
  corruptedPixels: number;
  corruptedChannels: number;
  accent: 'cyan' | 'amber';
}> = ({
  title,
  txRgba,
  rxRgba,
  width,
  height,
  boost4x,
  corruptedPixels,
  corruptedChannels,
  accent,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const totalPixels = width * height;
  const totalChannels = totalPixels * 3;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { differenceRgba } = computeImageDifferenceRgba(txRgba, rxRgba);
    if (boost4x) {
      const boosted = new Uint8ClampedArray(differenceRgba.length);
      for (let i = 0; i < width * height; i++) {
        const o = i * 4;
        boosted[o] = Math.min(255, differenceRgba[o] * 4);
        boosted[o + 1] = Math.min(255, differenceRgba[o + 1] * 4);
        boosted[o + 2] = Math.min(255, differenceRgba[o + 2] * 4);
        boosted[o + 3] = 255;
      }
      ctx.putImageData(new ImageData(boosted, width, height), 0, 0);
    } else {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(differenceRgba), width, height), 0, 0);
    }
  }, [txRgba, rxRgba, width, height, boost4x]);

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
        <span className={accent === 'cyan' ? 'font-semibold text-[#175CD3]' : 'font-semibold text-[#B45309]'}>
          {title}
        </span>
        <span className="font-mono tabular-nums text-[14px] text-[#52647A]">
          {corruptedPixels.toLocaleString()} / {totalPixels.toLocaleString()} px ·{' '}
          {corruptedChannels.toLocaleString()} / {totalChannels.toLocaleString()} ch
        </span>
      </div>
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-2.5 flex items-center justify-center min-h-[150px]">
        <canvas
          ref={canvasRef}
          aria-label={title}
          style={{ imageRendering: 'pixelated' }}
          className="max-w-full max-h-[210px] w-auto h-auto object-contain rounded-xs"
        />
      </div>
    </div>
  );
};

export const Investigator05: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
  onOpenUnifiedPresentation,
}) => {
  const [appMode, setAppMode] = useState<Inv5AppMode>('image');

  // --- Controllers ---
  const commCtrl = useExperimentState<Inv5CommParams>(DEFAULT_COMM_PARAMS, false);
  const imgCtrl = useExperimentState<Inv5ImageParams>(DEFAULT_IMAGE_PARAMS, false);
  const vidCtrl = useExperimentState<Inv5VideoParams>(DEFAULT_VIDEO_PARAMS, false);
  const audCtrl = useExperimentState<Inv5AudioParams>(DEFAULT_AUDIO_PARAMS, false);

  const commDraft = commCtrl.draft;
  const commExec = commCtrl.executed;
  const imgDraft = imgCtrl.draft;
  const vidDraft = vidCtrl.draft;
  const audDraft = audCtrl.draft;

  // --- Uploaded Media State (Immutable source copies preserved separately) ---
  const [uploadedImage, setUploadedImage] = useState<ImageBufferData | null>(null);
  const [imgUploadLoading, setImgUploadLoading] = useState(false);
  const [imgUploadError, setImgUploadError] = useState<string | null>(null);
  const [imgUploadNotice, setImgUploadNotice] = useState<string | null>(null);
  const [imgWorkerError, setImgWorkerError] = useState<string | null>(null);
  const [diffBoost4x, setDiffBoost4x] = useState(true);
  const [waveformViewSide, setWaveformViewSide] = useState<'A' | 'B'>('B');

  const [uploadedVideoFrames, setUploadedVideoFrames] = useState<VideoFrameData[] | null>(null);
  const [uploadedVideoLabel, setUploadedVideoLabel] = useState<string | null>(null);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [vidUploadLoading, setVidUploadLoading] = useState(false);
  const [vidUploadError, setVidUploadError] = useState<string | null>(null);
  const [vidUploadNotice, setVidUploadNotice] = useState<string | null>(null);
  const [vidWorkerError, setVidWorkerError] = useState<string | null>(null);

  const [uploadedAudio, setUploadedAudio] = useState<AudioBufferData | null>(null);
  const [audUploadLoading, setAudUploadLoading] = useState(false);
  const [audUploadError, setAudUploadError] = useState<string | null>(null);
  const [audUploadNotice, setAudUploadNotice] = useState<string | null>(null);
  const [audWorkerError, setAudWorkerError] = useState<string | null>(null);

  const [imageBundle, setImageBundle] = useState<ImageLabBundle>(() => buildInitialImageBundle());
  const [videoBundle, setVideoBundle] = useState<VideoLabBundle>(() => buildInitialVideoBundle());
  const [audioBundle, setAudioBundle] = useState<AudioLabBundle>(() => buildInitialAudioBundle());

  // Sequence cancellation & single-dispatch tracking for async Web Workers
  const imgRunSeqRef = useRef(0);
  const imgLastDispatchedRef = useRef<Inv5ImageParams | null>(null);
  const vidRunSeqRef = useRef(0);
  const vidLastDispatchedRef = useRef<Inv5VideoParams | null>(null);
  const audRunSeqRef = useRef(0);
  const audLastDispatchedRef = useRef<Inv5AudioParams | null>(null);
  const pendingCommScenarioRef = useRef(false);

  useEffect(() => {
    if (pendingCommScenarioRef.current) {
      pendingCommScenarioRef.current = false;
      commCtrl.runExperiment();
    }
  }, [commCtrl, commDraft]);

  useEffect(() => {
    return () => {
      if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    };
  }, [uploadedVideoUrl]);

  // --- Core Digital Comm Simulation ---
  const commSim = useMemo(() => {
    const condA = simulateDigitalCommunication({
      modulation: commExec.modulationA,
      numBits: commExec.numBits,
      snrDb: commExec.snrA,
      seed: commExec.seedA,
      customBitPrefix: commExec.customBitPrefix,
    });
    const condB = simulateDigitalCommunication({
      modulation: commExec.modulationB,
      numBits: commExec.numBits,
      snrDb: commExec.snrB,
      seed: commExec.seedB,
      customBitPrefix: commExec.customBitPrefix,
    });
    return { condA, condB };
  }, [commExec]);

  // --- Image Lab Async Execution ---
  const resolveImageSource = useCallback(
    (sourceType: Inv5ImageParams['imageSource'], override?: ImageBufferData | null): ImageBufferData => {
      if (sourceType === 'uploaded') {
        const buf = override ?? uploadedImage;
        if (buf) return buf;
      }
      const preset: SyntheticImagePreset =
        sourceType === 'uploaded' ? 'calibration_chart' : sourceType;
      return generateSyntheticTestImage(64, 64, preset);
    },
    [uploadedImage],
  );

  const executeImageLab = useCallback(
    async (targetParams: Inv5ImageParams, uploadOverride?: ImageBufferData | null) => {
      imgLastDispatchedRef.current = targetParams;
      const reqId = ++imgRunSeqRef.current;
      const asyncToken = imgCtrl.beginAsyncRun();
      setImgWorkerError(null);

      try {
        const cleanSrc = resolveImageSource(targetParams.imageSource, uploadOverride);
        const srcA: ImageBufferData =
          targetParams.sourceNoiseStdA > 0
            ? {
                width: cleanSrc.width,
                height: cleanSrc.height,
                rgba: applyImageNoise(
                  cleanSrc,
                  'gaussian',
                  targetParams.sourceNoiseStdA,
                  targetParams.seedA + 313,
                ).noisyRgba,
                label: `${cleanSrc.label} + Spatial Noise (σ=${targetParams.sourceNoiseStdA})`,
              }
            : cleanSrc;

        const srcB: ImageBufferData =
          targetParams.sourceNoiseStdB > 0
            ? {
                width: cleanSrc.width,
                height: cleanSrc.height,
                rgba: applyImageNoise(
                  cleanSrc,
                  'gaussian',
                  targetParams.sourceNoiseStdB,
                  targetParams.seedB + 419,
                ).noisyRgba,
                label: `${cleanSrc.label} + Spatial Noise (σ=${targetParams.sourceNoiseStdB})`,
              }
            : cleanSrc;

        const [resA, resB] = await Promise.all([
          runImageTransmissionAsync(srcA, {
            modulation: targetParams.modulationA,
            snrDb: targetParams.snrA,
            seed: targetParams.seedA,
          }),
          runImageTransmissionAsync(srcB, {
            modulation: targetParams.modulationB,
            snrDb: targetParams.snrB,
            seed: targetParams.seedB,
          }),
        ]);

        if (imgRunSeqRef.current !== reqId) return;

        const labelA = `Cond A (${targetParams.modulationA.toUpperCase()} ${targetParams.snrA.toFixed(1)} dB${targetParams.sourceNoiseStdA > 0 ? `, Pre-Noise σ=${targetParams.sourceNoiseStdA}` : ''})`;
        const labelB = `Cond B (${targetParams.modulationB.toUpperCase()} ${targetParams.snrB.toFixed(1)} dB${targetParams.sourceNoiseStdB > 0 ? `, Pre-Noise σ=${targetParams.sourceNoiseStdB}` : ''})`;

        setImageBundle({
          params: targetParams,
          sourceLabel: cleanSrc.label,
          sourceRgba: cleanSrc.rgba.slice(),
          width: cleanSrc.width,
          height: cleanSrc.height,
          resA,
          resB,
          labelA,
          labelB,
        });
        imgCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (imgRunSeqRef.current !== reqId) return;
        imgCtrl.cancelAsyncRun();
        setImgWorkerError(err instanceof Error ? err.message : 'Image transmission simulation failed.');
      }
    },
    [imgCtrl, resolveImageSource],
  );

  useEffect(() => {
    if (appMode !== 'image' || !imgCtrl.autoRun) return;
    if (imgLastDispatchedRef.current === imgCtrl.draft || imageBundle.params === imgCtrl.draft) {
      return;
    }
    void executeImageLab(imgCtrl.draft);
  }, [appMode, imgCtrl.autoRun, imgCtrl.draft, imageBundle.params, executeImageLab]);

  // --- Video Lab Async Execution ---
  const resolveVideoFrames = useCallback(
    (
      targetParams: Inv5VideoParams,
      overrideFrames?: VideoFrameData[] | null,
      overrideLabel?: string | null,
    ): { frames: VideoFrameData[]; label: string } => {
      if (targetParams.videoSource === 'uploaded') {
        const fr = overrideFrames ?? uploadedVideoFrames;
        if (fr && fr.length > 0) {
          return { frames: fr, label: overrideLabel ?? uploadedVideoLabel ?? 'Uploaded Video' };
        }
      }
      const frames = generateSyntheticVideoFrames(
        targetParams.maxFrames,
        targetParams.targetFps,
        MEDIA_LIMITS.video.transmissionWidth,
        MEDIA_LIMITS.video.transmissionHeight,
      );
      return {
        frames,
        label: `Synthetic Moving Target (${targetParams.maxFrames} frames @ ${targetParams.targetFps} FPS)`,
      };
    },
    [uploadedVideoFrames, uploadedVideoLabel],
  );

  const executeVideoLab = useCallback(
    async (
      targetParams: Inv5VideoParams,
      overrideFrames?: VideoFrameData[] | null,
      overrideLabel?: string | null,
    ) => {
      vidLastDispatchedRef.current = targetParams;
      const reqId = ++vidRunSeqRef.current;
      const asyncToken = vidCtrl.beginAsyncRun();
      setVidWorkerError(null);

      try {
        const { frames, label } = resolveVideoFrames(targetParams, overrideFrames, overrideLabel);
        const [resA, resB] = await Promise.all([
          runVideoTransmissionAsync(frames, targetParams.targetFps, {
            modulation: targetParams.modulationA,
            snrDb: targetParams.snrA,
            seed: targetParams.seedA,
          }),
          runVideoTransmissionAsync(frames, targetParams.targetFps, {
            modulation: targetParams.modulationB,
            snrDb: targetParams.snrB,
            seed: targetParams.seedB,
          }),
        ]);

        if (vidRunSeqRef.current !== reqId) return;

        setVideoBundle({
          params: targetParams,
          sourceLabel: label,
          resA,
          resB,
          labelA: `Cond A (${targetParams.modulationA.toUpperCase()} ${targetParams.snrA.toFixed(1)} dB)`,
          labelB: `Cond B (${targetParams.modulationB.toUpperCase()} ${targetParams.snrB.toFixed(1)} dB)`,
        });
        vidCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (vidRunSeqRef.current !== reqId) return;
        vidCtrl.cancelAsyncRun();
        setVidWorkerError(err instanceof Error ? err.message : 'Video transmission simulation failed.');
      }
    },
    [vidCtrl, resolveVideoFrames],
  );

  useEffect(() => {
    if (appMode !== 'video' || !vidCtrl.autoRun) return;
    if (vidLastDispatchedRef.current === vidCtrl.draft || videoBundle.params === vidCtrl.draft) {
      return;
    }
    void executeVideoLab(vidCtrl.draft);
  }, [appMode, vidCtrl.autoRun, vidCtrl.draft, videoBundle.params, executeVideoLab]);

  // --- Audio Lab Async Execution ---
  const resolveAudioSource = useCallback(
    (targetParams: Inv5AudioParams, overrideAudio?: AudioBufferData | null): AudioBufferData => {
      if (targetParams.audioSource === 'uploaded') {
        const buf = overrideAudio ?? uploadedAudio;
        if (buf) return buf;
      }
      const preset: SyntheticAudioPreset =
        targetParams.audioSource === 'uploaded' ? 'speech_formant' : targetParams.audioSource;
      return generateSyntheticAudio(preset, 8000, targetParams.durationSec, 800);
    },
    [uploadedAudio],
  );

  const executeAudioLab = useCallback(
    async (targetParams: Inv5AudioParams, overrideAudio?: AudioBufferData | null) => {
      audLastDispatchedRef.current = targetParams;
      const reqId = ++audRunSeqRef.current;
      const asyncToken = audCtrl.beginAsyncRun();
      setAudWorkerError(null);

      try {
        const sourceAudio = resolveAudioSource(targetParams, overrideAudio);
        const maxSamples = 12000;
        const [resA, resB] = await Promise.all([
          runAudioTransmissionAsync(sourceAudio, {
            modulation: targetParams.modulationA,
            snrDb: targetParams.snrA,
            seed: targetParams.seedA,
            maxSamples,
          }),
          runAudioTransmissionAsync(sourceAudio, {
            modulation: targetParams.modulationB,
            snrDb: targetParams.snrB,
            seed: targetParams.seedB,
            maxSamples,
          }),
        ]);

        if (audRunSeqRef.current !== reqId) return;

        setAudioBundle({
          params: targetParams,
          sourceLabel: sourceAudio.label,
          resA,
          resB,
          labelA: `Cond A (${targetParams.modulationA.toUpperCase()} ${targetParams.snrA.toFixed(1)} dB)`,
          labelB: `Cond B (${targetParams.modulationB.toUpperCase()} ${targetParams.snrB.toFixed(1)} dB)`,
        });
        audCtrl.finishAsyncRun(asyncToken, targetParams);
      } catch (err) {
        if (audRunSeqRef.current !== reqId) return;
        audCtrl.cancelAsyncRun();
        setAudWorkerError(err instanceof Error ? err.message : 'Audio transmission simulation failed.');
      }
    },
    [audCtrl, resolveAudioSource],
  );

  useEffect(() => {
    if (appMode !== 'audio' || !audCtrl.autoRun) return;
    if (audLastDispatchedRef.current === audCtrl.draft || audioBundle.params === audCtrl.draft) {
      return;
    }
    void executeAudioLab(audCtrl.draft);
  }, [appMode, audCtrl.autoRun, audCtrl.draft, audioBundle.params, executeAudioLab]);

  // --- Upload Handlers ---
  const handleImageFileSelected = async (file: File) => {
    setImgUploadLoading(true);
    setImgUploadError(null);
    setImgUploadNotice(null);
    try {
      const decoded = await decodeUploadedImageFile(file);
      const txReady = resizeImageBuffer(
        decoded.image,
        MEDIA_LIMITS.image.transmissionMaxWidth,
        MEDIA_LIMITS.image.transmissionMaxHeight,
      );
      setUploadedImage(txReady);
      const nextParams: Inv5ImageParams = {
        ...imgDraft,
        presetId: 'custom_upload',
        imageSource: 'uploaded',
        uploadVersion: imgDraft.uploadVersion + 1,
      };
      imgCtrl.updateDraft(nextParams);
      setImgUploadNotice(
        `Loaded "${file.name}" (${decoded.originalWidth}×${decoded.originalHeight} px, ${formatBytes(file.size)}) -> scaled to immutable ${txReady.width}×${txReady.height} px RGB channel payload (${(txReady.width * txReady.height * 24).toLocaleString()} bits).`,
      );
      await executeImageLab(nextParams, txReady);
    } catch (err) {
      setImgUploadError(err instanceof Error ? err.message : 'Failed to decode uploaded image.');
    } finally {
      setImgUploadLoading(false);
    }
  };

  const handleVideoFileSelected = async (file: File) => {
    setVidUploadLoading(true);
    setVidUploadError(null);
    setVidUploadNotice(null);
    try {
      const extracted = await extractVideoFramesFromFile(
        file,
        vidDraft.targetFps,
        MEDIA_LIMITS.video.transmissionWidth,
        MEDIA_LIMITS.video.transmissionHeight,
        vidDraft.maxFrames,
      );
      const nextUrl = URL.createObjectURL(file);
      setUploadedVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setUploadedVideoFrames(extracted.frames);
      setUploadedVideoLabel(`${file.name} (${extracted.frames.length} frames)`);
      const nextParams: Inv5VideoParams = {
        ...vidDraft,
        presetId: 'custom_video',
        videoSource: 'uploaded',
        targetFps: extracted.fps,
        maxFrames: extracted.frames.length,
        uploadVersion: vidDraft.uploadVersion + 1,
      };
      vidCtrl.updateDraft(nextParams);
      setVidUploadNotice(
        `Loaded "${file.name}" (${formatBytes(file.size)}). ${extracted.notice ?? ''}`.trim(),
      );
      await executeVideoLab(nextParams, extracted.frames, `${file.name} (${extracted.frames.length} frames)`);
    } catch (err) {
      setVidUploadError(err instanceof Error ? err.message : 'Failed to extract frames from video.');
    } finally {
      setVidUploadLoading(false);
    }
  };

  const handleAudioFileSelected = async (file: File) => {
    setAudUploadLoading(true);
    setAudUploadError(null);
    setAudUploadNotice(null);
    try {
      const decoded = await decodeUploadedAudioFile(file);
      setUploadedAudio(decoded.audio);
      const nextParams: Inv5AudioParams = {
        ...audDraft,
        presetId: 'custom_audio',
        audioSource: 'uploaded',
        uploadVersion: audDraft.uploadVersion + 1,
      };
      audCtrl.updateDraft(nextParams);
      const analyzedCount = Math.min(decoded.audio.samples.length, 12000);
      setAudUploadNotice(
        `Loaded "${file.name}" (${decoded.audio.sampleRate} Hz). Transmitting first ${analyzedCount.toLocaleString()} samples (${(analyzedCount * 16).toLocaleString()} PCM bits) over AWGN.${decoded.notice ? ` ${decoded.notice}` : ''}`,
      );
      await executeAudioLab(nextParams, decoded.audio);
    } catch (err) {
      setAudUploadError(err instanceof Error ? err.message : 'Failed to decode uploaded audio.');
    } finally {
      setAudUploadLoading(false);
    }
  };

  // --- Scenario Presets (A–F) ---
  const triggerCommScenario = (next: Inv5CommParams) => {
    setAppMode('comm');
    if (!commCtrl.autoRun) {
      pendingCommScenarioRef.current = true;
    }
    commCtrl.updateDraft(next);
  };

  const runScenarioPreset = (scenario: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G') => {
    if (scenario === 'A') {
      triggerCommScenario({
        ...DEFAULT_COMM_PARAMS,
        presetId: 'bpsk_vs_qpsk',
        modulationA: 'bpsk',
        modulationB: 'qpsk',
        snrA: 4.0,
        snrB: 4.0,
        numBits: 4000,
        seedA: 511,
        seedB: 512,
      });
    } else if (scenario === 'B') {
      triggerCommScenario({
        ...DEFAULT_COMM_PARAMS,
        presetId: 'snr_low_vs_high',
        modulationA: 'bpsk',
        modulationB: 'bpsk',
        snrA: 1.5,
        snrB: 9.0,
        numBits: 3000,
        seedA: 505,
        seedB: 505,
      });
    } else if (scenario === 'C') {
      setAppMode('image');
      const next: Inv5ImageParams = {
        ...imgDraft,
        presetId: 'orig_vs_precorrupted',
        modulationA: 'bpsk',
        snrA: 7.5,
        sourceNoiseStdA: 0,
        seedA: 610,
        modulationB: 'bpsk',
        snrB: 7.5,
        sourceNoiseStdB: 24,
        seedB: 611,
      };
      imgCtrl.updateDraft(next);
      void executeImageLab(next);
    } else if (scenario === 'D') {
      setAppMode('image');
      const next: Inv5ImageParams = {
        ...imgDraft,
        presetId: 'img_snr_compare',
        modulationA: 'bpsk',
        snrA: 9.0,
        sourceNoiseStdA: 0,
        seedA: 601,
        modulationB: 'bpsk',
        snrB: 3.0,
        sourceNoiseStdB: 0,
        seedB: 602,
      };
      imgCtrl.updateDraft(next);
      void executeImageLab(next);
    } else if (scenario === 'E') {
      setAppMode('video');
      const next: Inv5VideoParams = {
        ...vidDraft,
        presetId: 'vid_snr_compare',
        modulationA: 'bpsk',
        snrA: 9.0,
        seedA: 701,
        modulationB: 'bpsk',
        snrB: 3.5,
        seedB: 702,
      };
      vidCtrl.updateDraft(next);
      void executeVideoLab(next);
    } else if (scenario === 'F') {
      triggerCommScenario({
        ...DEFAULT_COMM_PARAMS,
        presetId: 'theory_vs_sim',
        modulationA: 'qpsk',
        modulationB: 'qpsk',
        snrA: 4.0,
        snrB: 10.0,
        numBits: 10000,
        seedA: 530,
        seedB: 531,
      });
    } else if (scenario === 'G') {
      setAppMode('audio');
      const next: Inv5AudioParams = {
        ...audDraft,
        presetId: 'aud_snr_compare',
        modulationA: 'bpsk',
        snrA: 9.0,
        seedA: 801,
        modulationB: 'bpsk',
        snrB: 2.5,
        seedB: 802,
      };
      audCtrl.updateDraft(next);
      void executeAudioLab(next);
    }
  };

  const handleResetAll = () => {
    commCtrl.restoreDefaults();
    imgCtrl.restoreDefaults();
    vidCtrl.restoreDefaults();
    audCtrl.restoreDefaults();
    setUploadedImage(null);
    setUploadedVideoFrames(null);
    setUploadedVideoLabel(null);
    setUploadedVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setUploadedAudio(null);
    setImgUploadError(null);
    setImgUploadNotice(null);
    setVidUploadError(null);
    setVidUploadNotice(null);
    setAudUploadError(null);
    setAudUploadNotice(null);
    setImageBundle(buildInitialImageBundle());
    setVideoBundle(buildInitialVideoBundle());
    setAudioBundle(buildInitialAudioBundle());
  };

  const handleExportActiveJson = () => {
    if (appMode === 'comm') {
      downloadBlob(
        'inv05_digital_comm_awgn_results.json',
        new Blob(
          [
            JSON.stringify(
              {
                investigation: 'Investigator 05 — Digital Communication over AWGN',
                runNumber: commCtrl.runNumber,
                parameters: commExec,
                results: {
                  condA: {
                    numBits: commSim.condA.numBits,
                    numSymbols: commSim.condA.numSymbols,
                    bitErrors: commSim.condA.bitErrors,
                    symbolErrors: commSim.condA.symbolErrors,
                    empiricalBer: commSim.condA.empiricalBer,
                    theoreticalBer: commSim.condA.theoreticalBer,
                    empiricalSer: commSim.condA.empiricalSer,
                    theoreticalSer: commSim.condA.theoreticalSer,
                    signalPower: commSim.condA.signalPower,
                    noisePower: commSim.condA.noisePower,
                    noiseVariancePerDim: commSim.condA.noiseVariancePerDim,
                    constellationStats: commSim.condA.constellationStats,
                  },
                  condB: {
                    numBits: commSim.condB.numBits,
                    numSymbols: commSim.condB.numSymbols,
                    bitErrors: commSim.condB.bitErrors,
                    symbolErrors: commSim.condB.symbolErrors,
                    empiricalBer: commSim.condB.empiricalBer,
                    theoreticalBer: commSim.condB.theoreticalBer,
                    empiricalSer: commSim.condB.empiricalSer,
                    theoreticalSer: commSim.condB.theoreticalSer,
                    signalPower: commSim.condB.signalPower,
                    noisePower: commSim.condB.noisePower,
                    noiseVariancePerDim: commSim.condB.noiseVariancePerDim,
                    constellationStats: commSim.condB.constellationStats,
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
    } else if (appMode === 'image') {
      downloadBlob(
        'inv05_image_awgn_transmission.json',
        new Blob(
          [
            JSON.stringify(
              {
                investigation: 'Investigator 05 — Image Transmission over AWGN',
                runNumber: imgCtrl.runNumber,
                source: imageBundle.sourceLabel,
                dimensions: { width: imageBundle.width, height: imageBundle.height },
                parameters: imageBundle.params,
                conditionA: {
                  quality: imageBundle.resA.quality,
                  corruptedPixels: imageBundle.resA.corruptedPixels,
                  corruptedChannels: imageBundle.resA.corruptedChannels,
                  bitErrors: imageBundle.resA.comm.bitErrors,
                  totalBits: imageBundle.resA.comm.totalBits,
                  empiricalBer: imageBundle.resA.comm.empiricalBer,
                  theoreticalBer: imageBundle.resA.comm.theoreticalBer,
                  empiricalSer: imageBundle.resA.comm.empiricalSer,
                  constellationStats: imageBundle.resA.comm.constellationStats,
                },
                conditionB: {
                  quality: imageBundle.resB.quality,
                  corruptedPixels: imageBundle.resB.corruptedPixels,
                  corruptedChannels: imageBundle.resB.corruptedChannels,
                  bitErrors: imageBundle.resB.comm.bitErrors,
                  totalBits: imageBundle.resB.comm.totalBits,
                  empiricalBer: imageBundle.resB.comm.empiricalBer,
                  theoreticalBer: imageBundle.resB.comm.theoreticalBer,
                  empiricalSer: imageBundle.resB.comm.empiricalSer,
                  constellationStats: imageBundle.resB.comm.constellationStats,
                },
              },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
    } else if (appMode === 'video') {
      downloadBlob(
        'inv05_video_awgn_transmission.json',
        new Blob(
          [
            JSON.stringify(
              {
                investigation: 'Investigator 05 — Video Frame Transmission over AWGN',
                runNumber: vidCtrl.runNumber,
                source: videoBundle.sourceLabel,
                parameters: videoBundle.params,
                conditionA: {
                  aggregateBer: videoBundle.resA.aggregateBer,
                  theoreticalBer: videoBundle.resA.theoreticalBer,
                  meanSer: videoBundle.resA.meanSer,
                  meanPsnrDb: videoBundle.resA.meanPsnrDb,
                  minPsnrDb: videoBundle.resA.minPsnrDb,
                  maxPsnrDb: videoBundle.resA.maxPsnrDb,
                  totalBits: videoBundle.resA.totalBits,
                  totalBitErrors: videoBundle.resA.totalBitErrors,
                  frameMetrics: videoBundle.resA.frameMetrics,
                },
                conditionB: {
                  aggregateBer: videoBundle.resB.aggregateBer,
                  theoreticalBer: videoBundle.resB.theoreticalBer,
                  meanSer: videoBundle.resB.meanSer,
                  meanPsnrDb: videoBundle.resB.meanPsnrDb,
                  minPsnrDb: videoBundle.resB.minPsnrDb,
                  maxPsnrDb: videoBundle.resB.maxPsnrDb,
                  totalBits: videoBundle.resB.totalBits,
                  totalBitErrors: videoBundle.resB.totalBitErrors,
                  frameMetrics: videoBundle.resB.frameMetrics,
                },
              },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
    } else {
      downloadBlob(
        'inv05_audio_awgn_transmission.json',
        new Blob(
          [
            JSON.stringify(
              {
                investigation: 'Investigator 05 — Audio Transmission over AWGN',
                runNumber: audCtrl.runNumber,
                source: audioBundle.sourceLabel,
                parameters: audioBundle.params,
                conditionA: {
                  sampleRate: audioBundle.resA.sampleRate,
                  analyzedSamples: audioBundle.resA.analyzedSamples,
                  corruptedSamples: audioBundle.resA.corruptedSamples,
                  snrDb: audioBundle.resA.snrDb,
                  psnrDb: audioBundle.resA.psnrDb,
                  mse: audioBundle.resA.mse,
                  rmse: audioBundle.resA.rmse,
                  bitErrors: audioBundle.resA.comm.bitErrors,
                  totalBits: audioBundle.resA.comm.totalBits,
                  empiricalBer: audioBundle.resA.comm.empiricalBer,
                  theoreticalBer: audioBundle.resA.comm.theoreticalBer,
                  empiricalSer: audioBundle.resA.comm.empiricalSer,
                  constellationStats: audioBundle.resA.comm.constellationStats,
                },
                conditionB: {
                  sampleRate: audioBundle.resB.sampleRate,
                  analyzedSamples: audioBundle.resB.analyzedSamples,
                  corruptedSamples: audioBundle.resB.corruptedSamples,
                  snrDb: audioBundle.resB.snrDb,
                  psnrDb: audioBundle.resB.psnrDb,
                  mse: audioBundle.resB.mse,
                  rmse: audioBundle.resB.rmse,
                  bitErrors: audioBundle.resB.comm.bitErrors,
                  totalBits: audioBundle.resB.comm.totalBits,
                  empiricalBer: audioBundle.resB.comm.empiricalBer,
                  theoreticalBer: audioBundle.resB.comm.theoreticalBer,
                  empiricalSer: audioBundle.resB.comm.empiricalSer,
                  constellationStats: audioBundle.resB.comm.constellationStats,
                },
              },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
    }
  };

  // --- Theoretical Workbench (Core Digital Comm) ---
  const theoreticalControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-2">
        <label className="block text-[15px] text-[#172B4D] font-semibold">Condition A Modulation</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => commCtrl.updateDraft({ presetId: 'custom', modulationA: m })}
              className={`py-2 rounded-md text-[14px] font-semibold uppercase transition-colors ${
                commDraft.modulationA === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m} {m === 'bpsk' ? '(1 b/sym)' : '(2 b/sym)'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <label htmlFor="inv5-snra" className="text-[15px] font-medium text-[#172B4D]">
            Condition A SNR (Eb/N0)
          </label>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
            {commDraft.snrA.toFixed(1)} dB
          </span>
        </div>
        <input
          id="inv5-snra"
          type="range"
          min={0}
          max={12}
          step={0.5}
          value={commDraft.snrA}
          onChange={(e) => commCtrl.updateDraft({ presetId: 'custom', snrA: Number(e.target.value) })}
          className="w-full accent-[#175CD3]"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center">
          <label htmlFor="inv5-bits" className="text-[15px] font-medium text-[#172B4D]">
            Transmitted Bit Count (N)
          </label>
          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
            {commDraft.numBits.toLocaleString()}
          </span>
        </div>
        <input
          id="inv5-bits"
          type="range"
          min={500}
          max={10000}
          step={500}
          value={commDraft.numBits}
          onChange={(e) => commCtrl.updateDraft({ presetId: 'custom', numBits: Number(e.target.value) })}
          className="w-full accent-[#175CD3]"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="inv5-prefix" className="block text-[15px] font-medium text-[#172B4D]">
          Custom Binary Prefix (0/1)
        </label>
        <input
          id="inv5-prefix"
          type="text"
          value={commDraft.customBitPrefix}
          onChange={(e) =>
            commCtrl.updateDraft({
              presetId: 'custom',
              customBitPrefix: e.target.value.replace(/[^01]/g, '').slice(0, 32),
            })
          }
          placeholder="e.g. 10110010"
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
        />
      </div>

      <ExperimentControlBar
        status={commCtrl.status}
        runNumber={commCtrl.runNumber}
        isDirty={commCtrl.isDirty}
        autoRun={commCtrl.autoRun}
        onToggleAutoRun={commCtrl.setAutoRun}
        onRun={commCtrl.runExperiment}
        onCancel={commCtrl.cancelOrRevert}
        onRestoreDefaults={commCtrl.restoreDefaults}
        onExportJson={handleExportActiveJson}
      />
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      {/* Simulated Digital Communication Chain Architecture */}
      <div
        data-testid="inv5-comm-chain"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[17px] font-semibold text-[#172B4D] tracking-wide">
            Simulated End-to-End Digital Communication Chain (Condition A Snapshot)
          </h4>
          <span className="text-[14px] font-mono text-[#52647A]">
            Eb = 1.0 · N0/2 = {commSim.condA.noiseVariancePerDim.toFixed(4)}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-stretch text-[14px]">
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 space-y-1">
            <div className="font-semibold text-[#15803D]">1. Bit Source</div>
            <div className="font-mono text-[#172B4D] font-medium">
              {commSim.condA.numBits.toLocaleString()} bits
            </div>
            <div className="text-[#52647A]">PRNG (seed {commExec.seedA})</div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 space-y-1">
            <div className="font-semibold text-[#175CD3] flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5 text-[#52647A] hidden sm:inline" aria-hidden="true" />
              2. Modulator
            </div>
            <div className="font-mono text-[#172B4D] font-medium uppercase">
              {commExec.modulationA} ({commSim.condA.numSymbols.toLocaleString()} sym)
            </div>
            <div className="text-[#52647A]">Es = {commSim.condA.signalPower.toFixed(1)}</div>
          </div>
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3 space-y-1">
            <div className="font-semibold text-[#B45309] flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5 text-[#52647A] hidden sm:inline" aria-hidden="true" />
              3. AWGN Channel
            </div>
            <div className="font-mono text-[#172B4D] font-medium">Eb/N0 = {commExec.snrA.toFixed(1)} dB</div>
            <div className="text-[#52647A]">
              Meas. Pn = {commSim.condA.noisePower.toFixed(4)}
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 space-y-1">
            <div className="font-semibold text-[#175CD3] flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5 text-[#52647A] hidden sm:inline" aria-hidden="true" />
              4. Demodulator
            </div>
            <div className="font-mono text-[#172B4D] font-medium">Hard Slice (0)</div>
            <div className="text-[#52647A]">
              EVM = {commSim.condA.constellationStats.rmsEvmPct.toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 space-y-1">
            <div className="font-semibold text-[#172B4D] flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5 text-[#52647A] hidden sm:inline" aria-hidden="true" />
              5. Recovered Bits
            </div>
            <div className="font-mono font-semibold text-[#B42318]">
              {commSim.condA.bitErrors} bit err
            </div>
            <div className="text-[#52647A] font-mono truncate">
              {commSim.condA.bitErrors === 0
                ? `< ${(1 / commSim.condA.numBits).toExponential(1)} bound`
                : `BER ${commSim.condA.empiricalBer.toExponential(2)}`}
            </div>
          </div>
        </div>
      </div>

      <LineSeriesPlot
        title="AWGN Channel BER Waterfall Curve: Theoretical Q(sqrt(2*Eb/N0)) vs Cond A & Cond B"
        xLabel="Eb / N0 (dB)"
        yLabel="Bit Error Rate (log10 scale)"
        logY
        yDomain={[1e-5, 0.25]}
        series={[
          {
            id: 'berTheory',
            label: 'Theoretical Q(sqrt(2*Eb/N0))',
            color: '#15803D',
            dashed: true,
            points: commSim.condA.snrSweep.map((p) => ({
              x: p.snrDb,
              y: Math.max(p.theoreticalBer, 1e-6),
            })),
          },
          {
            id: 'berEmpA',
            label: `Cond A Empirical (${commExec.modulationA.toUpperCase()})`,
            color: '#175CD3',
            points: commSim.condA.snrSweep.map((p) => ({
              x: p.snrDb,
              y: Math.max(p.empiricalBer, 1e-6),
            })),
          },
          {
            id: 'berEmpB',
            label: `Cond B Empirical (${commExec.modulationB.toUpperCase()})`,
            color: '#B45309',
            points: commSim.condB.snrSweep.map((p) => ({
              x: p.snrDb,
              y: Math.max(p.empiricalBer, 1e-6),
            })),
          },
        ]}
        testId="inv5-ber-waterfall"
      />

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3.5 text-[15px] text-[#172B4D] leading-relaxed space-y-1.5">
        <div className="font-semibold text-[#172B4D]">
          Theoretical vs. Finite-Sample Empirical BER (Zero-Error Handling)
        </div>
        <p className="text-[#52647A]">
          In a finite Monte Carlo run of <span className="font-mono text-[#172B4D]">N</span> bits, the empirical error count{' '}
          <span className="font-mono text-[#172B4D]">K ~ Binomial(N, P_b)</span> fluctuates around the analytical expectation{' '}
          <span className="font-mono font-semibold text-[#15803D]">P_b = Q(sqrt(2·Eb/N0))</span>. When high SNR produces{' '}
          <span className="font-mono font-semibold text-[#175CD3]">0 observed errors</span>, the true channel BER is{' '}
          <strong className="text-[#172B4D]">never zero</strong>—observing zero errors in <span className="font-mono text-[#172B4D]">N</span> trials only bounds{' '}
          <span className="font-mono text-[#172B4D]">P_b &lt; 1/N</span> (e.g., at 10 dB <span className="font-mono text-[#172B4D]">P_b ≈ 3.87×10⁻⁶</span> requires ~260,000 bits to average one error).
        </p>
      </div>
    </div>
  );

  // --- Accessible Switcher & Scenarios Header Slot ---
  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const order: Inv5AppMode[] = ['image', 'video', 'audio', 'comm'];
    let nextMode: Inv5AppMode | null = null;
    if (e.key === 'ArrowRight') {
      nextMode = order[(idx + 1) % order.length];
    } else if (e.key === 'ArrowLeft') {
      nextMode = order[(idx - 1 + order.length) % order.length];
    } else if (e.key === 'Home') {
      nextMode = order[0];
    } else if (e.key === 'End') {
      nextMode = order[order.length - 1];
    }
    if (nextMode) {
      e.preventDefault();
      setAppMode(nextMode);
      const targetEl = document.getElementById(`inv5-tab-${nextMode}`);
      targetEl?.focus();
    }
  };

  const applicationHeaderSlot = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2">
        <div
          role="tablist"
          aria-label="Investigator 05 Simulation Laboratories"
          className="flex flex-wrap gap-1.5"
        >
          {[
            {
              id: 'image' as const,
              label: '1. Send and Reconstruct an Image',
              icon: ImageIcon,
            },
            {
              id: 'video' as const,
              label: '2. Video Transmission Lab',
              icon: Film,
            },
            {
              id: 'audio' as const,
              label: '3. Audio Transmission Lab',
              icon: Volume2,
            },
            {
              id: 'comm' as const,
              label: '4. Digital Link Simulator (BPSK / QPSK)',
              icon: Radio,
            },
          ].map((tab, idx) => {
            const active = appMode === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                id={`inv5-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setAppMode(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                    : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-[14px] font-mono text-[#52647A] px-2">
          Seeded AWGN · Independent A/B Channels
        </span>
      </div>

      {/* Interactive Experiments A–G Quick Launcher */}
      <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 flex flex-wrap items-center gap-2 text-[14px] shadow-xs">
        <span className="text-[14px] font-semibold uppercase tracking-wider text-[#52647A] mr-1">
          Interactive Experiments:
        </span>
        {[
          { id: 'A' as const, label: 'A: BPSK vs QPSK (4 dB)' },
          { id: 'B' as const, label: 'B: Low vs High SNR' },
          { id: 'C' as const, label: 'C: Orig vs Pre-Noisy Image' },
          { id: 'D' as const, label: 'D: Image Low vs High SNR' },
          { id: 'E' as const, label: 'E: Video Low vs High SNR' },
          { id: 'F' as const, label: 'F: Theory vs Simulated BER' },
          { id: 'G' as const, label: 'G: Audio Low vs High SNR' },
        ].map((exp) => (
          <button
            key={exp.id}
            type="button"
            onClick={() => runScenarioPreset(exp.id)}
            className="px-3 py-1.5 rounded-md text-[14px] font-medium bg-[#F5F7FA] text-[#172B4D] border border-[#DCE3EB] hover:border-[#175CD3] hover:bg-[#EFF6FF] hover:text-[#175CD3] transition-colors whitespace-nowrap"
          >
            {exp.label}
          </button>
        ))}
      </div>
    </div>
  );

  // --- Tab 1 Controls & Plots (Digital Communication) ---
  const bitPreviewCount = 24;
  const commApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-2">
        <span className="block text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Condition A Channel Settings
        </span>
        <div className="text-[14px] text-[#52647A]">
          Modulation &amp; SNR are linked with Theoretical Workbench ({commDraft.modulationA.toUpperCase()} @{' '}
          {commDraft.snrA.toFixed(1)} dB).
        </div>
        <div className="space-y-1.5">
          <label htmlFor="inv5-seeda" className="block text-[15px] font-medium text-[#172B4D]">
            Condition A Noise Seed
          </label>
          <input
            id="inv5-seeda"
            type="number"
            value={commDraft.seedA}
            onChange={(e) =>
              commCtrl.updateDraft({ presetId: 'custom', seedA: Number(e.target.value) || 1 })
            }
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
      </div>

      <div className="pt-3 border-t border-[#DCE3EB] space-y-3">
        <span className="block text-[14px] font-semibold uppercase tracking-wider text-[#B45309]">
          Condition B Channel Settings (Independent)
        </span>

        <div className="space-y-2">
          <label className="block text-[15px] text-[#172B4D] font-semibold">Condition B Modulation</label>
          <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
            {(['bpsk', 'qpsk'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => commCtrl.updateDraft({ presetId: 'custom', modulationB: m })}
                className={`py-2 rounded-md text-[14px] font-semibold uppercase transition-colors ${
                  commDraft.modulationB === m
                    ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                    : 'text-[#52647A] hover:text-[#172B4D]'
                }`}
              >
                {m} {m === 'bpsk' ? '(1 b/sym)' : '(2 b/sym)'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="inv5-snrb" className="text-[15px] font-medium text-[#172B4D]">
              Condition B SNR (Eb/N0)
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#B45309]">
              {commDraft.snrB.toFixed(1)} dB
            </span>
          </div>
          <input
            id="inv5-snrb"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={commDraft.snrB}
            onChange={(e) =>
              commCtrl.updateDraft({ presetId: 'custom', snrB: Number(e.target.value) })
            }
            className="w-full accent-[#B45309]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="inv5-seedb" className="block text-[15px] font-medium text-[#172B4D]">
            Condition B Noise Seed
          </label>
          <input
            id="inv5-seedb"
            type="number"
            value={commDraft.seedB}
            onChange={(e) =>
              commCtrl.updateDraft({ presetId: 'custom', seedB: Number(e.target.value) || 1 })
            }
            className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 font-mono text-[17px] text-[#172B4D]"
          />
        </div>
      </div>

      {/* Bit-by-Bit Verification Strip */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-semibold text-[#172B4D]">
            First {bitPreviewCount} Bits Verification (Cond B, {commExec.snrB.toFixed(1)} dB)
          </span>
        </div>
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 font-mono text-[14px] space-y-1.5 overflow-x-auto">
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-[#52647A] font-semibold w-8">TX:</span>
            {commSim.condB.txBits.slice(0, bitPreviewCount).map((b, i) => (
              <span key={i} className="w-4 text-center text-[#172B4D]">
                {b}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-[#52647A] font-semibold w-8">RX:</span>
            {commSim.condB.rxBits.slice(0, bitPreviewCount).map((b, i) => {
              const err = b !== commSim.condB.txBits[i];
              return (
                <span
                  key={i}
                  className={`w-4 text-center rounded ${
                    err ? 'bg-[#FEE2E2] text-[#B42318] font-bold' : 'text-[#175CD3] font-medium'
                  }`}
                >
                  {b}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <ExperimentControlBar
        status={commCtrl.status}
        runNumber={commCtrl.runNumber}
        isDirty={commCtrl.isDirty}
        autoRun={commCtrl.autoRun}
        onToggleAutoRun={commCtrl.setAutoRun}
        onRun={commCtrl.runExperiment}
        onCancel={commCtrl.cancelOrRevert}
        onRestoreDefaults={commCtrl.restoreDefaults}
        onExportJson={handleExportActiveJson}
      />
    </div>
  );

  const activeWaveformSim = waveformViewSide === 'A' ? commSim.condA : commSim.condB;
  const activeWaveformMod = waveformViewSide === 'A' ? commExec.modulationA : commExec.modulationB;
  const activeWaveformSnr = waveformViewSide === 'A' ? commExec.snrA : commExec.snrB;

  const commApplicationPlots = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-2.5 text-[15px]">
        <span className="text-[#172B4D] font-semibold">Passband Carrier Waveform Preview:</span>
        <div className="flex items-center gap-1.5">
          {(['A', 'B'] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => setWaveformViewSide(side)}
              className={`px-3 py-1.5 rounded-md text-[14px] font-semibold transition-colors ${
                waveformViewSide === side
                  ? side === 'A'
                    ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                    : 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D] hover:bg-[#FFFFFF]'
              }`}
            >
              Condition {side} ({(side === 'A' ? commExec.modulationA : commExec.modulationB).toUpperCase()}{' '}
              {(side === 'A' ? commExec.snrA : commExec.snrB).toFixed(1)} dB)
            </button>
          ))}
        </div>
      </div>

      <LineSeriesPlot
        title={`Modulated Passband Carrier Snippet (Cond ${waveformViewSide}: ${activeWaveformMod.toUpperCase()} at ${activeWaveformSnr.toFixed(1)} dB)`}
        xLabel="Bit Intervals"
        yLabel="Amplitude (V)"
        series={[
          {
            id: 'tx',
            label: 'Transmitted Signal',
            color: '#15803D',
            strokeWidth: 1.8,
            points: activeWaveformSim.waveform.map((w) => ({ x: w.timeBit, y: w.txClean })),
          },
          {
            id: 'rx',
            label: 'Noisy Received Signal',
            color: waveformViewSide === 'A' ? '#175CD3' : '#B45309',
            points: activeWaveformSim.waveform.map((w) => ({ x: w.timeBit, y: w.rxNoisy })),
          },
        ]}
        testId="inv5-passband-waveform"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Condition A: ${commExec.modulationA.toUpperCase()} @ ${commExec.snrA.toFixed(1)} dB (${commSim.condA.bitErrors} err)`}
          points={commSim.condA.constellation}
          modulation={commExec.modulationA}
          testId="inv5-constellation-a"
        />
        <ConstellationPlot
          title={`Condition B: ${commExec.modulationB.toUpperCase()} @ ${commExec.snrB.toFixed(1)} dB (${commSim.condB.bitErrors} err)`}
          points={commSim.condB.constellation}
          modulation={commExec.modulationB}
          testId="inv5-constellation-b"
        />
      </div>

      {/* Constellation Statistics Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[15px]">
        <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 shadow-xs">
          <div className="font-semibold text-[#175CD3]">Condition A Constellation &amp; Power Stats</div>
          <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums text-[14px]">
            <div>
              <span className="text-[#52647A]">Signal Es:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condA.signalPower.toFixed(3)}</span>
            </div>
            <div>
              <span className="text-[#52647A]">Meas Pn:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condA.noisePower.toFixed(4)}</span>
            </div>
            <div>
              <span className="text-[#52647A]">RMS EVM:</span>{' '}
              <span className="text-[#175CD3] font-semibold">{commSim.condA.constellationStats.rmsEvmPct.toFixed(2)}%</span>
            </div>
            <div>
              <span className="text-[#52647A]">SER:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condA.empiricalSer.toExponential(2)}</span>
            </div>
          </div>
        </div>
        <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 shadow-xs">
          <div className="font-semibold text-[#B45309]">Condition B Constellation &amp; Power Stats</div>
          <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums text-[14px]">
            <div>
              <span className="text-[#52647A]">Signal Es:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condB.signalPower.toFixed(3)}</span>
            </div>
            <div>
              <span className="text-[#52647A]">Meas Pn:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condB.noisePower.toFixed(4)}</span>
            </div>
            <div>
              <span className="text-[#52647A]">RMS EVM:</span>{' '}
              <span className="text-[#B45309] font-semibold">{commSim.condB.constellationStats.rmsEvmPct.toFixed(2)}%</span>
            </div>
            <div>
              <span className="text-[#52647A]">SER:</span>{' '}
              <span className="text-[#172B4D] font-semibold">{commSim.condB.empiricalSer.toExponential(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // --- Tab 2 Controls & Plots (Image Transmission Lab) ---
  const imageApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="inv5-img-source" className="block text-[15px] text-[#172B4D] font-semibold">
          Source Image Preset (64×64 RGB Payload)
        </label>
        <select
          id="inv5-img-source"
          value={imgDraft.imageSource === 'uploaded' && !uploadedImage ? 'calibration_chart' : imgDraft.imageSource}
          onChange={(e) =>
            imgCtrl.updateDraft({
              presetId: 'custom',
              imageSource: e.target.value as Inv5ImageParams['imageSource'],
            })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="calibration_chart">Calibration Chart (Rings &amp; Checker)</option>
          <option value="step_wedge">Luminance Step Wedge &amp; RGB Ramp</option>
          <option value="zone_plate">2D Spatial Zone Plate</option>
          <option value="constant_gray">Constant Mid-Gray (128) Reference</option>
          {uploadedImage && <option value="uploaded">Uploaded: {uploadedImage.label}</option>}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload PNG / JPEG / WebP Image"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        hint="Max 10 MB · Auto-scaled to <= 64×64 RGB for bit-level AWGN simulation"
        onFileSelected={handleImageFileSelected}
        loading={imgUploadLoading}
        error={imgUploadError}
        notice={imgUploadNotice}
      />

      {/* Condition A Image Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Condition A Channel &amp; Pre-Noise
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => imgCtrl.updateDraft({ presetId: 'custom', modulationA: m })}
              className={`py-1.5 rounded-md text-[14px] font-semibold uppercase transition-colors ${
                imgDraft.modulationA === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="inv5-img-snra" className="text-[15px] font-medium text-[#172B4D]">
              Cond A Channel SNR (Eb/N0)
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
              {imgDraft.snrA.toFixed(1)} dB
            </span>
          </div>
          <input
            id="inv5-img-snra"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={imgDraft.snrA}
            onChange={(e) => imgCtrl.updateDraft({ presetId: 'custom', snrA: Number(e.target.value) })}
            className="w-full accent-[#175CD3]"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="inv5-img-prenoisea" className="text-[15px] font-medium text-[#172B4D]">
              Cond A Source Pixel Noise σ
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#175CD3]">
              {imgDraft.sourceNoiseStdA}
            </span>
          </div>
          <input
            id="inv5-img-prenoisea"
            type="range"
            min={0}
            max={40}
            step={2}
            value={imgDraft.sourceNoiseStdA}
            onChange={(e) =>
              imgCtrl.updateDraft({ presetId: 'custom', sourceNoiseStdA: Number(e.target.value) })
            }
            className="w-full accent-[#175CD3]"
          />
        </div>
      </div>

      {/* Condition B Image Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#B45309]">
          Condition B Channel &amp; Pre-Noise
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => imgCtrl.updateDraft({ presetId: 'custom', modulationB: m })}
              className={`py-1.5 rounded-md text-[14px] font-semibold uppercase transition-colors ${
                imgDraft.modulationB === m
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="inv5-img-snrb" className="text-[15px] font-medium text-[#172B4D]">
              Cond B Channel SNR (Eb/N0)
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#B45309]">
              {imgDraft.snrB.toFixed(1)} dB
            </span>
          </div>
          <input
            id="inv5-img-snrb"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={imgDraft.snrB}
            onChange={(e) => imgCtrl.updateDraft({ presetId: 'custom', snrB: Number(e.target.value) })}
            className="w-full accent-[#B45309]"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="inv5-img-prenoiseb" className="text-[15px] font-medium text-[#172B4D]">
              Cond B Source Pixel Noise σ
            </label>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#B45309]">
              {imgDraft.sourceNoiseStdB}
            </span>
          </div>
          <input
            id="inv5-img-prenoiseb"
            type="range"
            min={0}
            max={40}
            step={2}
            value={imgDraft.sourceNoiseStdB}
            onChange={(e) =>
              imgCtrl.updateDraft({ presetId: 'custom', sourceNoiseStdB: Number(e.target.value) })
            }
            className="w-full accent-[#B45309]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="inv5-img-seeda" className="block text-[14px] font-medium text-[#172B4D] mb-1">
              Seed A
            </label>
            <input
              id="inv5-img-seeda"
              type="number"
              value={imgDraft.seedA}
              onChange={(e) =>
                imgCtrl.updateDraft({ presetId: 'custom', seedA: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
          <div>
            <label htmlFor="inv5-img-seedb" className="block text-[14px] font-medium text-[#172B4D] mb-1">
              Seed B
            </label>
            <input
              id="inv5-img-seedb"
              type="number"
              value={imgDraft.seedB}
              onChange={(e) =>
                imgCtrl.updateDraft({ presetId: 'custom', seedB: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-md px-3 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
        </div>
      </div>

      {imgWorkerError && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3.5 py-2.5 text-[15px] text-[#B42318]">
          {imgWorkerError}
        </div>
      )}

      <ExperimentControlBar
        status={imgCtrl.status}
        runNumber={imgCtrl.runNumber}
        isDirty={imgCtrl.isDirty}
        autoRun={imgCtrl.autoRun}
        onToggleAutoRun={imgCtrl.setAutoRun}
        onRun={() => void executeImageLab(imgDraft)}
        onCancel={() => {
          imgRunSeqRef.current += 1;
          if (imgCtrl.status === 'running') {
            imgCtrl.cancelAsyncRun();
          } else {
            imgCtrl.cancelOrRevert();
          }
        }}
        onRestoreDefaults={() => {
          imgCtrl.restoreDefaults();
          void executeImageLab(DEFAULT_IMAGE_PARAMS);
        }}
        onExportJson={handleExportActiveJson}
      />
    </div>
  );

  const imageApplicationPlots = (
    <div className="space-y-4">
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[14px] text-[#52647A] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[#172B4D]">Bitstream Pipeline:</strong>{' '}
          {imageBundle.width}×{imageBundle.height} px RGB → 8 bits/channel MSB-first (
          {imageBundle.resA.comm.totalBits.toLocaleString()} bits) → AWGN in Web Worker → Reconstructed RGBA
        </span>
        <span className="font-mono text-[#52647A]">
          Limits: ≤ {formatBytes(MEDIA_LIMITS.image.maxBytes)}, ≤ {MEDIA_LIMITS.image.transmissionMaxWidth}×
          {MEDIA_LIMITS.image.transmissionMaxHeight} px payload
        </span>
      </div>

      <ImageCanvasPair
        originalTitle={`Clean Reference (${imageBundle.sourceLabel})`}
        originalRgba={imageBundle.sourceRgba}
        processedTitle={imageBundle.labelA}
        processedRgba={imageBundle.resA.rxRgba}
        comparisonTitle={imageBundle.labelB}
        comparisonRgba={imageBundle.resB.rxRgba}
        width={imageBundle.width}
        height={imageBundle.height}
        pixelated
        processedDownloadName="inv05_image_cond_a_rx.png"
        comparisonDownloadName="inv05_image_cond_b_rx.png"
        testId="inv5-image-pair"
      />

      {/* Residual Difference Image |Rx - Tx| */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
          <span className="font-semibold text-[#172B4D]">
            Pixel-Level Bit-Corruption Difference Map (|Reconstructed − Transmitted|)
          </span>
          <label className="inline-flex items-center gap-2 text-[14px] text-[#172B4D] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={diffBoost4x}
              onChange={(e) => setDiffBoost4x(e.target.checked)}
              className="w-4 h-4 rounded border-[#DCE3EB] accent-[#175CD3]"
            />
            <span>4× Visual Contrast Boost (highlights LSB flips)</span>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="inv5-image-diff-grid">
          <DifferenceCanvasCard
            title={`Cond A Difference |Rx − Tx| (${imageBundle.resA.comm.bitErrors} bit err)`}
            txRgba={imageBundle.resA.txRgba}
            rxRgba={imageBundle.resA.rxRgba}
            width={imageBundle.width}
            height={imageBundle.height}
            boost4x={diffBoost4x}
            corruptedPixels={imageBundle.resA.corruptedPixels}
            corruptedChannels={imageBundle.resA.corruptedChannels}
            accent="cyan"
          />
          <DifferenceCanvasCard
            title={`Cond B Difference |Rx − Tx| (${imageBundle.resB.comm.bitErrors} bit err)`}
            txRgba={imageBundle.resB.txRgba}
            rxRgba={imageBundle.resB.rxRgba}
            width={imageBundle.width}
            height={imageBundle.height}
            boost4x={diffBoost4x}
            corruptedPixels={imageBundle.resB.corruptedPixels}
            corruptedChannels={imageBundle.resB.corruptedChannels}
            accent="amber"
          />
        </div>
      </div>

      {/* First 48 Bits TX vs RX Preview */}
      <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2.5 text-[16px] shadow-xs">
        <div className="font-semibold text-[#172B4D]">
          First 48 Image Pixel Bits (MSB-First RGB Bytes 0..5)
        </div>
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3 font-mono text-[14px] space-y-1.5 overflow-x-auto">
          <div className="flex items-center gap-0.5 whitespace-nowrap">
            <span className="text-[#52647A] font-semibold w-16 shrink-0">TX A/B:</span>
            {imageBundle.resA.comm.txBitsPreview.map((b, i) => (
              <span key={i} className={`w-3.5 text-center text-[#172B4D] ${i > 0 && i % 8 === 0 ? 'ml-1.5' : ''}`}>
                {b}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-0.5 whitespace-nowrap">
            <span className="text-[#175CD3] font-semibold w-16 shrink-0">RX (A):</span>
            {imageBundle.resA.comm.rxBitsPreview.map((b, i) => {
              const err = b !== imageBundle.resA.comm.txBitsPreview[i];
              return (
                <span
                  key={i}
                  className={`w-3.5 text-center rounded ${i > 0 && i % 8 === 0 ? 'ml-1.5' : ''} ${
                    err ? 'bg-[#FEE2E2] text-[#B42318] font-bold' : 'text-[#175CD3] font-medium'
                  }`}
                >
                  {b}
                </span>
              );
            })}
          </div>
          <div className="flex items-center gap-0.5 whitespace-nowrap">
            <span className="text-[#B45309] font-semibold w-16 shrink-0">RX (B):</span>
            {imageBundle.resB.comm.rxBitsPreview.map((b, i) => {
              const err = b !== imageBundle.resB.comm.txBitsPreview[i];
              return (
                <span
                  key={i}
                  className={`w-3.5 text-center rounded ${i > 0 && i % 8 === 0 ? 'ml-1.5' : ''} ${
                    err ? 'bg-[#FEE2E2] text-[#B42318] font-bold' : 'text-[#B45309] font-medium'
                  }`}
                >
                  {b}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Image Cond A: ${imageBundle.params.modulationA.toUpperCase()} @ ${imageBundle.params.snrA.toFixed(1)} dB`}
          points={imageBundle.resA.comm.constellation}
          modulation={imageBundle.params.modulationA}
          testId="inv5-img-constellation-a"
        />
        <ConstellationPlot
          title={`Image Cond B: ${imageBundle.params.modulationB.toUpperCase()} @ ${imageBundle.params.snrB.toFixed(1)} dB`}
          points={imageBundle.resB.comm.constellation}
          modulation={imageBundle.params.modulationB}
          testId="inv5-img-constellation-b"
        />
      </div>
    </div>
  );

  // --- Tab 3 Controls & Plots (Video Transmission Lab) ---
  const videoApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="inv5-vid-source" className="block text-[#172B4D] font-medium">
          Video Source Sequence
        </label>
        <select
          id="inv5-vid-source"
          value={
            vidDraft.videoSource === 'uploaded' && !uploadedVideoFrames
              ? 'synthetic'
              : vidDraft.videoSource
          }
          onChange={(e) =>
            vidCtrl.updateDraft({
              presetId: 'custom',
              videoSource: e.target.value as Inv5VideoParams['videoSource'],
            })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="synthetic">Built-in Synthetic Moving Target (48×36)</option>
          {uploadedVideoFrames && (
            <option value="uploaded">Uploaded: {uploadedVideoLabel ?? 'Video'}</option>
          )}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload MP4 / WebM Video"
        accept=".mp4,.webm,video/mp4,video/webm"
        hint="Max 50 MB, <= 10s, <= 15 FPS · Frames extracted & scaled to 48×36 px"
        onFileSelected={handleVideoFileSelected}
        loading={vidUploadLoading}
        error={vidUploadError}
        notice={vidUploadNotice}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-vid-fps" className="text-[#172B4D] font-medium">
              Extract FPS
            </label>
            <span className="font-mono font-semibold text-[#175CD3]">{vidDraft.targetFps}</span>
          </div>
          <input
            id="inv5-vid-fps"
            type="range"
            min={4}
            max={MEDIA_LIMITS.video.maxFps}
            step={1}
            value={vidDraft.targetFps}
            onChange={(e) =>
              vidCtrl.updateDraft({ presetId: 'custom', targetFps: Number(e.target.value) })
            }
            className="w-full"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-vid-frames" className="text-[#172B4D] font-medium">
              Frames
            </label>
            <span className="font-mono font-semibold text-[#175CD3]">{vidDraft.maxFrames}</span>
          </div>
          <input
            id="inv5-vid-frames"
            type="range"
            min={6}
            max={45}
            step={3}
            value={vidDraft.maxFrames}
            onChange={(e) =>
              vidCtrl.updateDraft({ presetId: 'custom', maxFrames: Number(e.target.value) })
            }
            className="w-full"
          />
        </div>
      </div>

      {/* Condition A Video Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Condition A Channel Settings
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => vidCtrl.updateDraft({ presetId: 'custom', modulationA: m })}
              className={`py-1.5 rounded-md text-[15px] font-semibold uppercase transition-colors ${
                vidDraft.modulationA === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-vid-snra" className="text-[#172B4D] font-medium">
              Cond A SNR (Eb/N0)
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#175CD3]">{vidDraft.snrA.toFixed(1)} dB</span>
          </div>
          <input
            id="inv5-vid-snra"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={vidDraft.snrA}
            onChange={(e) => vidCtrl.updateDraft({ presetId: 'custom', snrA: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </div>

      {/* Condition B Video Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#B45309]">
          Condition B Channel Settings
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => vidCtrl.updateDraft({ presetId: 'custom', modulationB: m })}
              className={`py-1.5 rounded-md text-[15px] font-semibold uppercase transition-colors ${
                vidDraft.modulationB === m
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-vid-snrb" className="text-[#172B4D] font-medium">
              Cond B SNR (Eb/N0)
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#B45309]">{vidDraft.snrB.toFixed(1)} dB</span>
          </div>
          <input
            id="inv5-vid-snrb"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={vidDraft.snrB}
            onChange={(e) => vidCtrl.updateDraft({ presetId: 'custom', snrB: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="inv5-vid-seeda" className="block text-[15px] text-[#52647A] mb-1">
              Seed A
            </label>
            <input
              id="inv5-vid-seeda"
              type="number"
              value={vidDraft.seedA}
              onChange={(e) =>
                vidCtrl.updateDraft({ presetId: 'custom', seedA: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
          <div>
            <label htmlFor="inv5-vid-seedb" className="block text-[15px] text-[#52647A] mb-1">
              Seed B
            </label>
            <input
              id="inv5-vid-seedb"
              type="number"
              value={vidDraft.seedB}
              onChange={(e) =>
                vidCtrl.updateDraft({ presetId: 'custom', seedB: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
        </div>
      </div>

      {vidWorkerError && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 text-[15px] text-[#B42318]">
          {vidWorkerError}
        </div>
      )}

      <ExperimentControlBar
        status={vidCtrl.status}
        runNumber={vidCtrl.runNumber}
        isDirty={vidCtrl.isDirty}
        autoRun={vidCtrl.autoRun}
        onToggleAutoRun={vidCtrl.setAutoRun}
        onRun={() => void executeVideoLab(vidDraft)}
        onCancel={() => {
          vidRunSeqRef.current += 1;
          if (vidCtrl.status === 'running') {
            vidCtrl.cancelAsyncRun();
          } else {
            vidCtrl.cancelOrRevert();
          }
        }}
        onRestoreDefaults={() => {
          vidCtrl.restoreDefaults();
          void executeVideoLab(DEFAULT_VIDEO_PARAMS);
        }}
        onExportJson={handleExportActiveJson}
      />
    </div>
  );

  const videoApplicationPlots = (
    <div className="space-y-4">
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl px-4 py-3 text-[15px] text-[#52647A] space-y-1 leading-relaxed">
        <div>
          <strong className="text-[#172B4D]">Frame-by-Frame Video Channel Scope:</strong>{' '}
          Extracted frames ({videoBundle.resA.width}×{videoBundle.resA.height} px RGB,{' '}
          {(videoBundle.resA.width * videoBundle.resA.height * 24).toLocaleString()} bits/frame) are modulated and corrupted per frame inside a Web Worker.
          <strong className="text-[#B45309]"> Reconstructed playback uses a synchronized HTML5 canvas frame sequence (not a re-encoded MP4/WebM muxer).</strong>
        </div>
      </div>

      {uploadedVideoUrl && videoBundle.params.videoSource === 'uploaded' && (
        <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-2.5">
          <div className="text-[16px] font-semibold text-[#15803D]">
            Original Uploaded Source Video ({uploadedVideoLabel})
          </div>
          <video
            src={uploadedVideoUrl}
            controls
            playsInline
            muted
            className="w-full max-h-[220px] rounded-lg bg-[#0F172A]"
          />
        </div>
      )}

      <VideoFrameComparer
        result={videoBundle.resA}
        comparisonResult={videoBundle.resB}
        primaryLabel={videoBundle.labelA}
        comparisonLabel={videoBundle.labelB}
        title={`Synchronized Video Frame Reconstruction (${videoBundle.sourceLabel})`}
        testId="inv5-video-comparer"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <LineSeriesPlot
          title="Per-Frame Bit Error Rate (BER) Across Video Sequence"
          xLabel="Frame Index"
          yLabel="Empirical BER"
          series={[
            {
              id: 'vidBerA',
              label: videoBundle.labelA,
              color: '#175CD3',
              points: videoBundle.resA.frameMetrics.map((m) => ({
                x: m.frameIndex,
                y: m.empiricalBer,
              })),
            },
            {
              id: 'vidBerB',
              label: videoBundle.labelB,
              color: '#B45309',
              points: videoBundle.resB.frameMetrics.map((m) => ({
                x: m.frameIndex,
                y: m.empiricalBer,
              })),
            },
          ]}
          testId="inv5-video-ber-plot"
        />
        <LineSeriesPlot
          title="Per-Frame Reconstructed PSNR (dB) (Capped at 65 dB when Lossless)"
          xLabel="Frame Index"
          yLabel="PSNR (dB)"
          series={[
            {
              id: 'vidPsnrA',
              label: videoBundle.labelA,
              color: '#175CD3',
              points: videoBundle.resA.frameMetrics.map((m) => ({
                x: m.frameIndex,
                y: Number.isFinite(m.psnrDb) ? m.psnrDb : 65,
              })),
            },
            {
              id: 'vidPsnrB',
              label: videoBundle.labelB,
              color: '#B45309',
              points: videoBundle.resB.frameMetrics.map((m) => ({
                x: m.frameIndex,
                y: Number.isFinite(m.psnrDb) ? m.psnrDb : 65,
              })),
            },
          ]}
          testId="inv5-video-psnr-plot"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Video Frame #0 Constellation: ${videoBundle.labelA}`}
          points={videoBundle.resA.sampleConstellation}
          modulation={videoBundle.params.modulationA}
          testId="inv5-vid-constellation-a"
        />
        <ConstellationPlot
          title={`Video Frame #0 Constellation: ${videoBundle.labelB}`}
          points={videoBundle.resB.sampleConstellation}
          modulation={videoBundle.params.modulationB}
          testId="inv5-vid-constellation-b"
        />
      </div>
    </div>
  );

  // --- Tab 4 Controls & Plots (Audio Transmission Lab) ---
  const audioApplicationControls = (
    <div className="space-y-4 text-[16px]">
      <div className="space-y-1.5">
        <label htmlFor="inv5-aud-source" className="block text-[#172B4D] font-medium">
          Audio Signal Source (16-Bit PCM Payload)
        </label>
        <select
          id="inv5-aud-source"
          value={audDraft.audioSource === 'uploaded' && !uploadedAudio ? 'speech_formant' : audDraft.audioSource}
          onChange={(e) =>
            audCtrl.updateDraft({
              presetId: 'custom',
              audioSource: e.target.value as Inv5AudioParams['audioSource'],
            })
          }
          className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-2 text-[17px] text-[#172B4D]"
        >
          <option value="speech_formant">Synthetic Speech-Like Formant Signal</option>
          <option value="harmonic">Synthetic Musical Harmonic Chord (220 Hz)</option>
          <option value="chirp">Synthetic Frequency Chirp Sweep</option>
          {uploadedAudio && <option value="uploaded">Uploaded: {uploadedAudio.label}</option>}
        </select>
      </div>

      <MediaUploadDropzone
        label="Upload WAV / MP3 / OGG / M4A Audio"
        accept=".wav,.mp3,.ogg,.m4a,.aac,.webm,audio/*"
        hint="Max 20 MB · First 12,000 samples (192,000 16-bit PCM bits) transmitted over AWGN"
        onFileSelected={handleAudioFileSelected}
        loading={audUploadLoading}
        error={audUploadError}
        notice={audUploadNotice}
      />

      {audDraft.audioSource !== 'uploaded' && (
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-aud-dur" className="text-[#172B4D] font-medium">
              Clip Duration (at 8 kHz)
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#175CD3]">{audDraft.durationSec.toFixed(1)} s</span>
          </div>
          <input
            id="inv5-aud-dur"
            type="range"
            min={0.5}
            max={1.5}
            step={0.25}
            value={audDraft.durationSec}
            onChange={(e) =>
              audCtrl.updateDraft({ presetId: 'custom', durationSec: Number(e.target.value) })
            }
            className="w-full"
          />
        </div>
      )}

      {/* Condition A Audio Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
          Condition A Channel Settings
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => audCtrl.updateDraft({ presetId: 'custom', modulationA: m })}
              className={`py-1.5 rounded-md text-[15px] font-semibold uppercase transition-colors ${
                audDraft.modulationA === m
                  ? 'bg-[#175CD3] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-aud-snra" className="text-[#172B4D] font-medium">
              Cond A SNR (Eb/N0)
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#175CD3]">{audDraft.snrA.toFixed(1)} dB</span>
          </div>
          <input
            id="inv5-aud-snra"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={audDraft.snrA}
            onChange={(e) => audCtrl.updateDraft({ presetId: 'custom', snrA: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </div>

      {/* Condition B Audio Channel */}
      <div className="pt-3 border-t border-[#DCE3EB] space-y-2.5">
        <div className="text-[14px] font-semibold uppercase tracking-wider text-[#B45309]">
          Condition B Channel Settings
        </div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-lg border border-[#DCE3EB]">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => audCtrl.updateDraft({ presetId: 'custom', modulationB: m })}
              className={`py-1.5 rounded-md text-[15px] font-semibold uppercase transition-colors ${
                audDraft.modulationB === m
                  ? 'bg-[#B45309] text-[#FFFFFF] shadow-xs'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor="inv5-aud-snrb" className="text-[#172B4D] font-medium">
              Cond B SNR (Eb/N0)
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#B45309]">{audDraft.snrB.toFixed(1)} dB</span>
          </div>
          <input
            id="inv5-aud-snrb"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={audDraft.snrB}
            onChange={(e) => audCtrl.updateDraft({ presetId: 'custom', snrB: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="inv5-aud-seeda" className="block text-[15px] text-[#52647A] mb-1">
              Seed A
            </label>
            <input
              id="inv5-aud-seeda"
              type="number"
              value={audDraft.seedA}
              onChange={(e) =>
                audCtrl.updateDraft({ presetId: 'custom', seedA: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
          <div>
            <label htmlFor="inv5-aud-seedb" className="block text-[15px] text-[#52647A] mb-1">
              Seed B
            </label>
            <input
              id="inv5-aud-seedb"
              type="number"
              value={audDraft.seedB}
              onChange={(e) =>
                audCtrl.updateDraft({ presetId: 'custom', seedB: Number(e.target.value) || 1 })
              }
              className="w-full bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-2.5 py-1.5 font-mono text-[16px] text-[#172B4D]"
            />
          </div>
        </div>
      </div>

      {audWorkerError && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 text-[15px] text-[#B42318]">
          {audWorkerError}
        </div>
      )}

      <ExperimentControlBar
        status={audCtrl.status}
        runNumber={audCtrl.runNumber}
        isDirty={audCtrl.isDirty}
        autoRun={audCtrl.autoRun}
        onToggleAutoRun={audCtrl.setAutoRun}
        onRun={() => void executeAudioLab(audDraft)}
        onCancel={() => {
          audRunSeqRef.current += 1;
          if (audCtrl.status === 'running') {
            audCtrl.cancelAsyncRun();
          } else {
            audCtrl.cancelOrRevert();
          }
        }}
        onRestoreDefaults={() => {
          audCtrl.restoreDefaults();
          void executeAudioLab(DEFAULT_AUDIO_PARAMS);
        }}
        onExportJson={handleExportActiveJson}
      />
    </div>
  );

  const audioTracks = useMemo(
    () => [
      {
        id: 'tx_orig',
        label: `Original TX (${audioBundle.sourceLabel})`,
        samples: audioBundle.resA.txSamples,
        sampleRate: audioBundle.resA.sampleRate,
        filename: 'inv05_audio_original_tx.wav',
        accent: 'emerald' as const,
      },
      {
        id: 'rx_cond_a',
        label: `Received ${audioBundle.labelA}`,
        samples: audioBundle.resA.rxSamples,
        sampleRate: audioBundle.resA.sampleRate,
        filename: 'inv05_audio_rx_cond_a.wav',
        accent: 'cyan' as const,
      },
      {
        id: 'rx_cond_b',
        label: `Received ${audioBundle.labelB}`,
        samples: audioBundle.resB.rxSamples,
        sampleRate: audioBundle.resB.sampleRate,
        filename: 'inv05_audio_rx_cond_b.wav',
        accent: 'amber' as const,
      },
    ],
    [audioBundle],
  );

  const audioApplicationPlots = (
    <div className="space-y-4">
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl px-4 py-3 text-[15px] text-[#52647A] flex flex-wrap items-center justify-between gap-2 leading-relaxed">
        <span>
          <strong className="text-[#172B4D]">16-Bit PCM Audio Link:</strong>{' '}
          {audioBundle.resA.analyzedSamples.toLocaleString()} samples @ {audioBundle.resA.sampleRate} Hz (
          {audioBundle.resA.comm.totalBits.toLocaleString()} bits) → AWGN in Web Worker → Reconstructed WAV
        </span>
        <span className="font-mono text-[14px] text-[#B45309] font-medium">
          MSB flips cause full-scale ±0.5/±1.0 pops
        </span>
      </div>

      <AudioPlayerBar tracks={audioTracks} />

      <LineSeriesPlot
        title={`Original TX vs. Received Cond B Waveform (${audioBundle.labelB})`}
        xLabel="Time (s)"
        yLabel="Amplitude (FS)"
        series={[
          {
            id: 'audTx',
            label: 'Original TX Audio',
            color: '#15803D',
            strokeWidth: 1.5,
            points: audioBundle.resA.txWaveformPts,
          },
          {
            id: 'audRxB',
            label: `Received ${audioBundle.labelB}`,
            color: '#B45309',
            points: audioBundle.resB.rxWaveformPts,
          },
        ]}
        testId="inv5-audio-waveform-plot"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Audio Cond A: ${audioBundle.params.modulationA.toUpperCase()} @ ${audioBundle.params.snrA.toFixed(1)} dB`}
          points={audioBundle.resA.comm.constellation}
          modulation={audioBundle.params.modulationA}
          testId="inv5-aud-constellation-a"
        />
        <ConstellationPlot
          title={`Audio Cond B: ${audioBundle.params.modulationB.toUpperCase()} @ ${audioBundle.params.snrB.toFixed(1)} dB`}
          points={audioBundle.resB.comm.constellation}
          modulation={audioBundle.params.modulationB}
          testId="inv5-aud-constellation-b"
        />
      </div>
    </div>
  );

  // --- Active Metrics, Labels, Comparison Analysis & Direct Answers ---
  const activeMeta = useMemo<{
    applicationTitle: string;
    conditionALabel: string;
    conditionBLabel: string;
    numericalRows: NumericalRow[];
    comparisonAnalysis: ComparisonAnalysis;
    interpretationText: string;
    directAnswerText: string;
    appBanner?: React.ReactNode;
  }>(() => {
    if (appMode === 'comm') {
      const a = commSim.condA;
      const b = commSim.condB;
      const rows: NumericalRow[] = [
        {
          metric: 'Modulation Scheme & Spectral Efficiency',
          theoretical: 'BPSK 1 b/sym · Gray QPSK 2 b/sym',
          conditionA: `${commExec.modulationA.toUpperCase()} (${commExec.modulationA === 'qpsk' ? '2' : '1'} b/sym)`,
          conditionB: `${commExec.modulationB.toUpperCase()} (${commExec.modulationB === 'qpsk' ? '2' : '1'} b/sym)`,
          unit: 'scheme',
        },
        {
          metric: 'Eb / N0 (Channel SNR)',
          theoretical: 'User Configured',
          conditionA: commExec.snrA.toFixed(1),
          conditionB: commExec.snrB.toFixed(1),
          unit: 'dB',
        },
        {
          metric: 'Theoretical Noise Variance (N0/2) vs Measured',
          theoretical: `A: ${a.noiseVariancePerDim.toFixed(5)} | B: ${b.noiseVariancePerDim.toFixed(5)}`,
          conditionA: a.measuredNoiseVarPerDim.toFixed(5),
          conditionB: b.measuredNoiseVarPerDim.toFixed(5),
          unit: 'linear',
        },
        {
          metric: 'Signal Energy Es / Measured Noise Power',
          theoretical: 'BPSK Es=1 · QPSK Es=2',
          conditionA: `Es=${a.signalPower.toFixed(2)} | Pn=${a.noisePower.toFixed(4)}`,
          conditionB: `Es=${b.signalPower.toFixed(2)} | Pn=${b.noisePower.toFixed(4)}`,
          unit: 'power',
        },
        {
          metric: 'Transmitted Bits / Symbols',
          theoretical: `${a.numBits.toLocaleString()} bits`,
          conditionA: `${a.numBits.toLocaleString()} b / ${a.numSymbols.toLocaleString()} sym`,
          conditionB: `${b.numBits.toLocaleString()} b / ${b.numSymbols.toLocaleString()} sym`,
          unit: 'count',
        },
        {
          metric: 'Observed Bit Errors & Empirical BER',
          theoretical: `A: ${a.theoreticalBer.toExponential(2)} | B: ${b.theoreticalBer.toExponential(2)}`,
          conditionA: formatObservedBer(a.bitErrors, a.numBits, a.theoreticalBer),
          conditionB: formatObservedBer(b.bitErrors, b.numBits, b.theoreticalBer),
          unit: 'ratio',
        },
        {
          metric: 'Observed Symbol Error Rate (SER)',
          theoretical: `A: ${theoreticalSerAwgn(commExec.modulationA, commExec.snrA).toExponential(2)} | B: ${theoreticalSerAwgn(commExec.modulationB, commExec.snrB).toExponential(2)}`,
          conditionA: `${a.empiricalSer.toExponential(3)} (${a.symbolErrors} sym err)`,
          conditionB: `${b.empiricalSer.toExponential(3)} (${b.symbolErrors} sym err)`,
          unit: 'ratio',
        },
        {
          metric: 'Constellation RMS Error Vector Magnitude (EVM)',
          theoretical: 'sqrt(Pn / Es) * 100%',
          conditionA: `${a.constellationStats.rmsEvmPct.toFixed(2)}%`,
          conditionB: `${b.constellationStats.rmsEvmPct.toFixed(2)}%`,
          unit: '%',
        },
      ];

      return {
        applicationTitle: 'Digital Communication Link Simulator (BPSK / Gray QPSK)',
        conditionALabel: `Cond A (${commExec.modulationA.toUpperCase()} ${commExec.snrA.toFixed(1)} dB)`,
        conditionBLabel: `Cond B (${commExec.modulationB.toUpperCase()} ${commExec.snrB.toFixed(1)} dB)`,
        numericalRows: rows,
        comparisonAnalysis: {
          whatChanged: `Condition A uses ${commExec.modulationA.toUpperCase()} at [[math:E_b/N_0 = ${commExec.snrA.toFixed(1)}\\text{ dB}]] (${a.bitErrors} bit errors, ${a.symbolErrors} symbol errors), while Condition B uses ${commExec.modulationB.toUpperCase()} at [[math:E_b/N_0 = ${commExec.snrB.toFixed(1)}\\text{ dB}]] (${b.bitErrors} bit errors, ${b.symbolErrors} symbol errors).`,
          whyItChanged:
            'Lowering [[math:E_b/N_0]] increases channel noise variance [[math:N_0/2]] relative to bit strength, spreading constellation dots across zero decision lines so bits flip. Gray-QPSK sends 2 bits per symbol using double symbol energy [[math:E_s = 2E_b]], keeping each bit equally safe at the same [[math:E_b/N_0]].',
          mathProperty:
            'Both BPSK and Gray-QPSK share the bit-error formula [[math:P_b = Q(\\sqrt{2E_b/N_0})]]. For QPSK, symbol errors occur roughly twice as often ([[math:P_s \\approx 2P_b]]) because either the I or Q axis can cross zero.',
          engineeringConclusion:
            'Gray-QPSK doubles data speed at the same bit energy without hurting BER. Engineers must keep enough SNR margin on the steep waterfall curve rather than trusting zero errors in a short test.',
          whatToInvestigateNext:
            'Set both Condition A (BPSK) and Condition B (QPSK) to the same SNR (such as 5.0 dB) to verify that bit error rates match while QPSK carries 2× bits per symbol.',
          whatEngineerShouldDo:
            b.bitErrors > 20
              ? 'Raise channel SNR (above 7 dB for uncoded links) or add error-correction coding (FEC) in a real radio link to lower bit errors.'
              : 'Use Gray-QPSK when bandwidth is tight since it doubles bit rate at identical [[math:E_b/N_0]].',
        },
        interpretationText: `Over ${a.numBits.toLocaleString()} bits, Cond A (${commExec.modulationA.toUpperCase()}, ${commExec.snrA.toFixed(1)} dB) gave ${formatObservedBer(a.bitErrors, a.numBits, a.theoreticalBer)} and Cond B (${commExec.modulationB.toUpperCase()}, ${commExec.snrB.toFixed(1)} dB) gave ${formatObservedBer(b.bitErrors, b.numBits, b.theoreticalBer)}. Seeing zero errors in a short clip just means error rate is below [[math:1/N]], not literally zero.`,
        directAnswerText: `Channel noise flips digital bits exponentially faster as SNR drops: moving from ${commExec.snrA.toFixed(1)} dB to ${commExec.snrB.toFixed(1)} dB changes noise power [[math:N_0/2]] from ${a.noiseVariancePerDim.toFixed(4)} to ${b.noiseVariancePerDim.toFixed(4)}, constellation blur (EVM) from ${a.constellationStats.rmsEvmPct.toFixed(1)}% to ${b.constellationStats.rmsEvmPct.toFixed(1)}%, and bit errors from ${a.bitErrors} to ${b.bitErrors}. Gray-QPSK matches BPSK bit error rate while sending twice the bits per symbol.`,
        appBanner: commCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={commCtrl.runNumber}
            onRun={commCtrl.runExperiment}
            onRevert={commCtrl.cancelOrRevert}
          />
        ) : undefined,
      };
    }

    if (appMode === 'image') {
      const a = imageBundle.resA;
      const b = imageBundle.resB;
      const rows: NumericalRow[] = [
        {
          metric: 'Payload Size & Bitstream Length',
          theoretical: `${imageBundle.width}×${imageBundle.height}×24 bpp`,
          conditionA: `${a.comm.totalBits.toLocaleString()} bits`,
          conditionB: `${b.comm.totalBits.toLocaleString()} bits`,
          unit: 'bits',
        },
        {
          metric: 'Pre-Transmission Spatial Noise σ',
          theoretical: '0 = clean source',
          conditionA: `${imageBundle.params.sourceNoiseStdA}`,
          conditionB: `${imageBundle.params.sourceNoiseStdB}`,
          unit: 'pixel std',
        },
        {
          metric: 'Bit Errors & Empirical BER',
          theoretical: `A: ${a.comm.theoreticalBer.toExponential(2)} | B: ${b.comm.theoreticalBer.toExponential(2)}`,
          conditionA: formatObservedBer(a.comm.bitErrors, a.comm.totalBits, a.comm.theoreticalBer),
          conditionB: formatObservedBer(b.comm.bitErrors, b.comm.totalBits, b.comm.theoreticalBer),
          unit: 'ratio',
        },
        {
          metric: 'Corrupted Pixels (out of total)',
          theoretical: 'Any flipped bit alters RGB byte',
          conditionA: `${a.corruptedPixels.toLocaleString()} / ${(imageBundle.width * imageBundle.height).toLocaleString()}`,
          conditionB: `${b.corruptedPixels.toLocaleString()} / ${(imageBundle.width * imageBundle.height).toLocaleString()}`,
          unit: 'pixels',
        },
        {
          metric: 'Mean Squared Error (MSE vs Tx)',
          theoretical: '0 (lossless)',
          conditionA: a.quality.mse.toFixed(2),
          conditionB: b.quality.mse.toFixed(2),
          unit: 'lvl^2',
        },
        {
          metric: 'Root Mean Squared Error (RMSE vs Tx)',
          theoretical: '0 (lossless)',
          conditionA: a.quality.rmse.toFixed(2),
          conditionB: b.quality.rmse.toFixed(2),
          unit: 'levels',
        },
        {
          metric: 'Peak Signal-to-Noise Ratio (PSNR)',
          theoretical: '+Inf (zero MSE)',
          conditionA: formatPsnrDb(a.quality.psnrDb),
          conditionB: formatPsnrDb(b.quality.psnrDb),
          unit: 'dB',
        },
        {
          metric: 'Image Signal-to-Noise Ratio (SNR)',
          theoretical: '+Inf (zero MSE)',
          conditionA: formatImageSnrDb(a.quality.snrDb),
          conditionB: formatImageSnrDb(b.quality.snrDb),
          unit: 'dB',
        },
      ];

      return {
        applicationTitle: 'Send and Reconstruct an Image Through a Noisy Channel',
        conditionALabel: imageBundle.labelA,
        conditionBLabel: imageBundle.labelB,
        numericalRows: rows,
        comparisonAnalysis: {
          whatChanged: `${imageBundle.labelA} sent ${a.comm.totalBits.toLocaleString()} RGB pixel bits with ${a.comm.bitErrors} bit errors (PSNR = ${formatPsnrDb(a.quality.psnrDb)} dB), while ${imageBundle.labelB} had ${b.comm.bitErrors} bit errors (PSNR = ${formatPsnrDb(b.quality.psnrDb)} dB).`,
          whyItChanged:
            'Each color byte sends its biggest bit (worth 128 levels) first down to its smallest bit (worth 1). When noise flips high bits, bright and dark RGB dots speckle across the picture.',
          mathProperty:
            'Uncoded 8-bit color errors amplify MSE sharply by [[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]], making bit flips far harsher visually than smooth analog grain at the same average energy.',
          engineeringConclusion:
            'Real wireless image links protect important header and MSB bits with Error-Correcting Codes (FEC) and keep [[math:\\text{BER} < 10^{-5}]] so pictures arrive clean.',
          whatToInvestigateNext:
            'Turn on the 4× difference image view or change SNR between 3 dB and 9 dB to watch how quickly high-bit speckles vanish.',
          whatEngineerShouldDo:
            b.quality.psnrDb < 26
              ? 'Raise channel SNR (≥ 8 dB for uncoded links) so MSB color speckles drop below visible annoyance.'
              : 'Compare BPSK vs. Gray-QPSK at this SNR to see that QPSK sends the image twice as fast with nearly identical PSNR.',
        },
        interpretationText: `On "${imageBundle.sourceLabel}" (${imageBundle.width}×${imageBundle.height} px), Cond A had ${a.corruptedPixels.toLocaleString()} corrupted pixels (PSNR = ${formatPsnrDb(a.quality.psnrDb)} dB) and Cond B had ${b.corruptedPixels.toLocaleString()} corrupted pixels (PSNR = ${formatPsnrDb(b.quality.psnrDb)} dB).`,
        directAnswerText: `In uncoded digital image links, dropping SNR from ${imageBundle.params.snrA.toFixed(1)} dB to ${imageBundle.params.snrB.toFixed(1)} dB flips high pixel bits ([[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]]), dropping PSNR from ${formatPsnrDb(a.quality.psnrDb)} dB to ${formatPsnrDb(b.quality.psnrDb)} dB and creating ${b.corruptedPixels.toLocaleString()} speckled pixels.`,
        appBanner:
          imgCtrl.status === 'running' ? (
            <RunningResultsBanner
              runNumber={imgCtrl.runNumber}
              label="Running 24-bit RGB modulation & AWGN channel worker..."
              onCancel={() => {
                imgRunSeqRef.current += 1;
                imgCtrl.cancelAsyncRun();
              }}
            />
          ) : imgCtrl.isDirty ? (
            <PendingResultsBanner
              runNumber={imgCtrl.runNumber}
              onRun={() => void executeImageLab(imgDraft)}
              onRevert={() => {
                imgRunSeqRef.current += 1;
                imgCtrl.cancelOrRevert();
              }}
            />
          ) : undefined,
      };
    }

    if (appMode === 'video') {
      const a = videoBundle.resA;
      const b = videoBundle.resB;
      const rows: NumericalRow[] = [
        {
          metric: 'Video Payload & Dimensions',
          theoretical: `${a.txFrames.length} frames @ ${a.fps} FPS`,
          conditionA: `${a.width}×${a.height} (${a.totalBits.toLocaleString()} bits)`,
          conditionB: `${b.width}×${b.height} (${b.totalBits.toLocaleString()} bits)`,
          unit: 'sequence',
        },
        {
          metric: 'Aggregate Bit Errors & BER',
          theoretical: `A: ${a.theoreticalBer.toExponential(2)} | B: ${b.theoreticalBer.toExponential(2)}`,
          conditionA: formatObservedBer(a.totalBitErrors, a.totalBits, a.theoreticalBer),
          conditionB: formatObservedBer(b.totalBitErrors, b.totalBits, b.theoreticalBer),
          unit: 'ratio',
        },
        {
          metric: 'Aggregate Symbol Error Rate (SER)',
          theoretical: `A: ${theoreticalSerAwgn(videoBundle.params.modulationA, videoBundle.params.snrA).toExponential(2)} | B: ${theoreticalSerAwgn(videoBundle.params.modulationB, videoBundle.params.snrB).toExponential(2)}`,
          conditionA: `${a.meanSer.toExponential(3)} (${a.totalSymbolErrors} sym err)`,
          conditionB: `${b.meanSer.toExponential(3)} (${b.totalSymbolErrors} sym err)`,
          unit: 'ratio',
        },
        {
          metric: 'Mean Frame PSNR (Finite Frames)',
          theoretical: '+Inf (lossless)',
          conditionA: formatPsnrDb(a.meanPsnrDb),
          conditionB: formatPsnrDb(b.meanPsnrDb),
          unit: 'dB',
        },
        {
          metric: 'PSNR Range Across Frames (Min .. Max)',
          theoretical: 'Constant channel',
          conditionA: `${formatPsnrDb(a.minPsnrDb)} .. ${formatPsnrDb(a.maxPsnrDb)}`,
          conditionB: `${formatPsnrDb(b.minPsnrDb)} .. ${formatPsnrDb(b.maxPsnrDb)}`,
          unit: 'dB',
        },
      ];

      return {
        applicationTitle: 'Video Frame Sequence Transmission Laboratory (AWGN)',
        conditionALabel: videoBundle.labelA,
        conditionBLabel: videoBundle.labelB,
        numericalRows: rows,
        comparisonAnalysis: {
          whatChanged: `${videoBundle.labelA} sent ${a.txFrames.length} frames with ${a.totalBitErrors.toLocaleString()} bit errors (avg PSNR = ${formatPsnrDb(a.meanPsnrDb)} dB), while ${videoBundle.labelB} had ${b.totalBitErrors.toLocaleString()} bit errors (avg PSNR = ${formatPsnrDb(b.meanPsnrDb)} dB).`,
          whyItChanged:
            'Each video frame sends raw RGB pixel bits separately through random AWGN noise, so frame clarity wobbles slightly around the channel error rate from frame to frame.',
          mathProperty:
            'Sending each frame on its own keeps bit errors localized to single frames instead of freezing or smearing later video frames.',
          engineeringConclusion:
            'Compressed video streams (like H.264) need strong FEC and packet recovery because even one corrupted frame header can break many frames in a row.',
          whatToInvestigateNext:
            'Step through the video frames or compare Min vs. Max frame PSNR to see how random noise bursts vary over time.',
          whatEngineerShouldDo:
            b.meanPsnrDb < 28
              ? 'Increase Cond B SNR to ≥ 8 dB so frame-to-frame RGB sparkles disappear across playback.'
              : 'Notice how Gray-QPSK doubles video throughput at the same Eb/N0 once SNR clears ~8 dB.',
        },
        interpretationText: `Across ${a.txFrames.length} frames of "${videoBundle.sourceLabel}", Cond A averaged ${formatPsnrDb(a.meanPsnrDb)} dB PSNR and Cond B averaged ${formatPsnrDb(b.meanPsnrDb)} dB PSNR.`,
        directAnswerText: `Lowering SNR across a video stream raises bit errors on every frame: Cond A held ${formatPsnrDb(a.meanPsnrDb)} dB average PSNR while Cond B dropped to ${formatPsnrDb(b.meanPsnrDb)} dB with flashing RGB pixel speckles.`,
        appBanner:
          vidCtrl.status === 'running' ? (
            <RunningResultsBanner
              runNumber={vidCtrl.runNumber}
              label="Running frame-by-frame video modulation & AWGN worker..."
              onCancel={() => {
                vidRunSeqRef.current += 1;
                vidCtrl.cancelAsyncRun();
              }}
            />
          ) : vidCtrl.isDirty ? (
            <PendingResultsBanner
              runNumber={vidCtrl.runNumber}
              onRun={() => void executeVideoLab(vidDraft)}
              onRevert={() => {
                vidRunSeqRef.current += 1;
                vidCtrl.cancelOrRevert();
              }}
            />
          ) : undefined,
      };
    }

    // Audio mode
    const a = audioBundle.resA;
    const b = audioBundle.resB;
    const rows: NumericalRow[] = [
      {
        metric: 'Audio PCM Payload',
        theoretical: '16 bits/sample (MSB first)',
        conditionA: `${a.analyzedSamples.toLocaleString()} smp (${a.comm.totalBits.toLocaleString()} b)`,
        conditionB: `${b.analyzedSamples.toLocaleString()} smp (${b.comm.totalBits.toLocaleString()} b)`,
        unit: 'stream',
      },
      {
        metric: 'Channel Bit Errors & Empirical BER',
        theoretical: `A: ${a.comm.theoreticalBer.toExponential(2)} | B: ${b.comm.theoreticalBer.toExponential(2)}`,
        conditionA: formatObservedBer(a.comm.bitErrors, a.comm.totalBits, a.comm.theoreticalBer),
        conditionB: formatObservedBer(b.comm.bitErrors, b.comm.totalBits, b.comm.theoreticalBer),
        unit: 'ratio',
      },
      {
        metric: 'Corrupted Audio Samples (out of total)',
        theoretical: 'Any flipped PCM bit alters sample',
        conditionA: `${a.corruptedSamples.toLocaleString()} / ${a.analyzedSamples.toLocaleString()}`,
        conditionB: `${b.corruptedSamples.toLocaleString()} / ${b.analyzedSamples.toLocaleString()}`,
        unit: 'samples',
      },
      {
        metric: 'Reconstructed Audio SNR',
        theoretical: '+Inf (lossless)',
        conditionA: formatSnrDb(a.snrDb),
        conditionB: formatSnrDb(b.snrDb),
        unit: 'dB',
      },
      {
        metric: 'Waveform MSE / RMSE',
        theoretical: '0 (lossless)',
        conditionA: `MSE=${a.mse.toExponential(2)} | RMSE=${a.rmse.toFixed(4)}`,
        conditionB: `MSE=${b.mse.toExponential(2)} | RMSE=${b.rmse.toFixed(4)}`,
        unit: 'FS',
      },
      {
        metric: 'Audio Peak Signal-to-Noise Ratio (PSNR)',
        theoretical: '+Inf (lossless)',
        conditionA: formatPsnrDb(a.psnrDb),
        conditionB: formatPsnrDb(b.psnrDb),
        unit: 'dB',
      },
    ];

    return {
      applicationTitle: 'Audio Bitstream Transmission Laboratory (16-Bit PCM over AWGN)',
      conditionALabel: audioBundle.labelA,
      conditionBLabel: audioBundle.labelB,
      numericalRows: rows,
      comparisonAnalysis: {
        whatChanged: `${audioBundle.labelA} sent ${a.comm.totalBits.toLocaleString()} PCM audio bits with ${a.comm.bitErrors.toLocaleString()} errors (Audio SNR = ${formatSnrDb(a.snrDb)} dB), whereas ${audioBundle.labelB} suffered ${b.comm.bitErrors.toLocaleString()} errors (Audio SNR = ${formatSnrDb(b.snrDb)} dB).`,
        whyItChanged:
          'Each 16-bit audio sample transmits its sign/top bits first down to its smallest bit. Flipping an upper bit creates a huge ±0.5 or ±1.0 full-scale click spike on the waveform.',
        mathProperty:
          'In uncoded PCM, MSB flips inject large impulse outliers so waveform MSE scales sharply with BER rather than sounding like smooth low-level hiss.',
        engineeringConclusion:
          'Real wireless voice/audio radios protect compressed AAC/Opus frames with FEC and CRC concealment so bit errors do not trigger harsh audible clicks.',
        whatToInvestigateNext:
          'Press Play on Original TX, Cond A, and Cond B to hear the exact difference between clean audio and impulsive MSB bit-flip clicks.',
        whatEngineerShouldDo:
          b.snrDb < 35
            ? 'Increase Cond B Eb/N0 to ≥ 8.5 dB so BER drops below 10⁻⁴ and impulsive clicks disappear.'
            : 'Compare BPSK vs. Gray-QPSK at ≥ 8.5 dB to confirm QPSK doubles audio bitrate at matched audio SNR.',
      },
      interpretationText: `On "${audioBundle.sourceLabel}" (${a.analyzedSamples.toLocaleString()} samples @ ${a.sampleRate} Hz), Cond A held Audio SNR = ${formatSnrDb(a.snrDb)} dB (${a.corruptedSamples} corrupted samples) vs. Cond B = ${formatSnrDb(b.snrDb)} dB (${b.corruptedSamples} corrupted samples).`,
      directAnswerText: `Lowering channel SNR flips high-order 16-bit PCM bits into sharp waveform spikes: ${audioBundle.labelA} preserved ${formatSnrDb(a.snrDb)} dB audio SNR, whereas ${audioBundle.labelB} dropped to ${formatSnrDb(b.snrDb)} dB with ${b.corruptedSamples.toLocaleString()} corrupted audio samples.`,
      appBanner:
        audCtrl.status === 'running' ? (
          <RunningResultsBanner
            runNumber={audCtrl.runNumber}
            label="Running 16-bit PCM audio modulation & AWGN worker..."
            onCancel={() => {
              audRunSeqRef.current += 1;
              audCtrl.cancelAsyncRun();
            }}
          />
        ) : audCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={audCtrl.runNumber}
            onRun={() => void executeAudioLab(audDraft)}
            onRevert={() => {
              audRunSeqRef.current += 1;
              audCtrl.cancelOrRevert();
            }}
          />
        ) : undefined,
    };
  }, [
    appMode,
    commSim,
    commExec,
    commCtrl,
    imageBundle,
    imgCtrl,
    imgDraft,
    executeImageLab,
    videoBundle,
    vidCtrl,
    vidDraft,
    executeVideoLab,
    audioBundle,
    audCtrl,
    audDraft,
    executeAudioLab,
  ]);

  const commPendingBanner = commCtrl.isDirty ? (
    <PendingResultsBanner
      runNumber={commCtrl.runNumber}
      onRun={commCtrl.runExperiment}
      onRevert={commCtrl.cancelOrRevert}
    />
  ) : undefined;

  const stage7Alerts = useMemo(() => {
    if (appMode === 'comm') {
      return evaluateInv5Alerts({
        mode: 'comm',
        snrA: commExec.snrA,
        snrB: commExec.snrB,
        modA: commExec.modulationA,
        modB: commExec.modulationB,
        numBitsA: commSim.condA.numBits,
        numBitsB: commSim.condB.numBits,
        bitErrorsA: commSim.condA.bitErrors,
        bitErrorsB: commSim.condB.bitErrors,
        theoBerA: commSim.condA.theoreticalBer,
        theoBerB: commSim.condB.theoreticalBer,
      });
    }
    if (appMode === 'image') {
      return evaluateInv5Alerts({
        mode: 'image',
        snrA: imageBundle.params.snrA,
        snrB: imageBundle.params.snrB,
        modA: imageBundle.params.modulationA,
        modB: imageBundle.params.modulationB,
        imgPsnrA: imageBundle.resA.quality.psnrDb,
        imgPsnrB: imageBundle.resB.quality.psnrDb,
      });
    }
    if (appMode === 'video') {
      return evaluateInv5Alerts({
        mode: 'video',
        snrA: videoBundle.params.snrA,
        snrB: videoBundle.params.snrB,
        modA: videoBundle.params.modulationA,
        modB: videoBundle.params.modulationB,
        vidMeanPsnrA: videoBundle.resA.meanPsnrDb,
        vidMeanPsnrB: videoBundle.resB.meanPsnrDb,
      });
    }
    return evaluateInv5Alerts({
      mode: 'audio',
      snrA: audioBundle.params.snrA,
      snrB: audioBundle.params.snrB,
      modA: audioBundle.params.modulationA,
      modB: audioBundle.params.modulationB,
      audioSnrADb: audioBundle.resA.snrDb,
      audioSnrBDb: audioBundle.resB.snrDb,
      audioCorruptedSamplesB: audioBundle.resB.corruptedSamples,
      audioTotalSamples: audioBundle.resB.analyzedSamples,
    });
  }, [appMode, commExec, commSim, imageBundle, videoBundle, audioBundle]);

  const handleApplyAdjustment = useCallback(
    (adj: ProposedAdjustment) => {
      if (appMode === 'comm') {
        pendingCommScenarioRef.current = true;
        commCtrl.updateDraft({ presetId: 'custom', ...(adj.patch as Partial<Inv5CommParams>) });
        return;
      }
      if (appMode === 'image') {
        const next = { ...imgDraft, presetId: 'custom', ...(adj.patch as Partial<Inv5ImageParams>) };
        imgCtrl.updateDraft(next);
        void executeImageLab(next);
        return;
      }
      if (appMode === 'video') {
        const next = { ...vidDraft, presetId: 'custom', ...(adj.patch as Partial<Inv5VideoParams>) };
        vidCtrl.updateDraft(next);
        void executeVideoLab(next);
        return;
      }
      const next = { ...audDraft, presetId: 'custom', ...(adj.patch as Partial<Inv5AudioParams>) };
      audCtrl.updateDraft(next);
      void executeAudioLab(next);
    },
    [appMode, commCtrl, imgDraft, imgCtrl, executeImageLab, vidDraft, vidCtrl, executeVideoLab, audDraft, audCtrl, executeAudioLab],
  );

  const handleApplyChallengePatch = useCallback(
    (patch: Record<string, unknown>) => {
      if (appMode === 'comm') {
        pendingCommScenarioRef.current = true;
        commCtrl.updateDraft({ presetId: 'custom', ...(patch as Partial<Inv5CommParams>) });
        return;
      }
      if (appMode === 'image') {
        const next = { ...imgDraft, presetId: 'custom', ...(patch as Partial<Inv5ImageParams>) };
        imgCtrl.updateDraft(next);
        void executeImageLab(next);
        return;
      }
      if (appMode === 'video') {
        const next = { ...vidDraft, presetId: 'custom', ...(patch as Partial<Inv5VideoParams>) };
        vidCtrl.updateDraft(next);
        void executeVideoLab(next);
        return;
      }
      const next = { ...audDraft, presetId: 'custom', ...(patch as Partial<Inv5AudioParams>) };
      audCtrl.updateDraft(next);
      void executeAudioLab(next);
    },
    [appMode, commCtrl, imgDraft, imgCtrl, executeImageLab, vidDraft, vidCtrl, executeVideoLab, audDraft, audCtrl, executeAudioLab],
  );

  const liveEquationBindings: LiveEquationBinding[] = useMemo(() => {
    if (appMode === 'comm') {
      return [
        {
          equationId: 'awgn-noise-cal',
          liveSummary: `Cond A (${commExec.snrA.toFixed(1)} dB): [[math:N_0/2 = ${commSim.condA.noiseVariancePerDim.toFixed(5)}]] | Cond B (${commExec.snrB.toFixed(1)} dB): [[math:N_0/2 = ${commSim.condB.noiseVariancePerDim.toFixed(5)}]].`,
        },
        {
          equationId: 'theoretical-ber',
          liveSummary: `Cond A expected [[math:P_b = ${commSim.condA.theoreticalBer.toExponential(2)}]] (${commSim.condA.bitErrors} err) | Cond B = [[math:${commSim.condB.theoreticalBer.toExponential(2)}]] (${commSim.condB.bitErrors} err).`,
        },
        {
          equationId: 'pcm-image-mse',
          liveSummary: `Open Image, Video, or Audio tabs to watch [[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]] turn flipped MSBs into pixel speckles or PCM clicks.`,
        },
      ];
    }
    if (appMode === 'image') {
      return [
        {
          equationId: 'awgn-noise-cal',
          liveSummary: `Image Cond A (${imageBundle.params.snrA.toFixed(1)} dB, ${imageBundle.params.modulationA.toUpperCase()}) vs Cond B (${imageBundle.params.snrB.toFixed(1)} dB, ${imageBundle.params.modulationB.toUpperCase()}).`,
        },
        {
          equationId: 'theoretical-ber',
          liveSummary: `Cond A BER = ${formatObservedBer(imageBundle.resA.comm.bitErrors, imageBundle.resA.comm.totalBits, imageBundle.resA.comm.theoreticalBer)} | Cond B BER = ${formatObservedBer(imageBundle.resB.comm.bitErrors, imageBundle.resB.comm.totalBits, imageBundle.resB.comm.theoreticalBer)}.`,
        },
        {
          equationId: 'pcm-image-mse',
          liveSummary: `Cond A MSE = ${imageBundle.resA.quality.mse.toFixed(1)} (PSNR ${formatPsnrDb(imageBundle.resA.quality.psnrDb)} dB) | Cond B MSE = ${imageBundle.resB.quality.mse.toFixed(1)} (PSNR ${formatPsnrDb(imageBundle.resB.quality.psnrDb)} dB).`,
        },
      ];
    }
    if (appMode === 'video') {
      return [
        {
          equationId: 'awgn-noise-cal',
          liveSummary: `Video Cond A (${videoBundle.params.snrA.toFixed(1)} dB) vs Cond B (${videoBundle.params.snrB.toFixed(1)} dB) over ${videoBundle.resA.txFrames.length} frames.`,
        },
        {
          equationId: 'theoretical-ber',
          liveSummary: `Cond A BER = ${formatObservedBer(videoBundle.resA.totalBitErrors, videoBundle.resA.totalBits, videoBundle.resA.theoreticalBer)} | Cond B BER = ${formatObservedBer(videoBundle.resB.totalBitErrors, videoBundle.resB.totalBits, videoBundle.resB.theoreticalBer)}.`,
        },
        {
          equationId: 'pcm-image-mse',
          liveSummary: `Average Frame PSNR: Cond A = ${formatPsnrDb(videoBundle.resA.meanPsnrDb)} dB vs Cond B = ${formatPsnrDb(videoBundle.resB.meanPsnrDb)} dB.`,
        },
      ];
    }
    return [
      {
        equationId: 'awgn-noise-cal',
        liveSummary: `Audio Cond A (${audioBundle.params.snrA.toFixed(1)} dB, ${audioBundle.params.modulationA.toUpperCase()}) vs Cond B (${audioBundle.params.snrB.toFixed(1)} dB, ${audioBundle.params.modulationB.toUpperCase()}).`,
      },
      {
        equationId: 'theoretical-ber',
        liveSummary: `Cond A BER = ${formatObservedBer(audioBundle.resA.comm.bitErrors, audioBundle.resA.comm.totalBits, audioBundle.resA.comm.theoreticalBer)} | Cond B BER = ${formatObservedBer(audioBundle.resB.comm.bitErrors, audioBundle.resB.comm.totalBits, audioBundle.resB.comm.theoreticalBer)}.`,
      },
      {
        equationId: 'pcm-image-mse',
        liveSummary: `Audio SNR: Cond A = ${formatSnrDb(audioBundle.resA.snrDb)} dB (${audioBundle.resA.corruptedSamples} smp err) | Cond B = ${formatSnrDb(audioBundle.resB.snrDb)} dB (${audioBundle.resB.corruptedSamples} smp err).`,
      },
    ];
  }, [appMode, commExec, commSim, imageBundle, videoBundle, audioBundle]);

  const comparativeDecision: ComparativeDecision = useMemo(() => {
    if (appMode === 'comm') {
      const aWins = commSim.condA.bitErrors <= commSim.condB.bitErrors;
      return {
        objective: 'Keep bit errors rare while getting high speed (1 vs 2 bits per symbol)',
        winnerLabel: `${aWins ? 'Condition A' : 'Condition B'} had fewer bit errors (${Math.min(commSim.condA.bitErrors, commSim.condB.bitErrors)} vs ${Math.max(commSim.condA.bitErrors, commSim.condB.bitErrors)}); remember Gray-QPSK sends 2× bits per symbol at the same Eb/N0 BER.`,
        supportingMetrics: `Cond A (${commExec.modulationA.toUpperCase()} ${commExec.snrA.toFixed(1)} dB): blur EVM = ${commSim.condA.constellationStats.rmsEvmPct.toFixed(1)}% | Cond B (${commExec.modulationB.toUpperCase()} ${commExec.snrB.toFixed(1)} dB): EVM = ${commSim.condB.constellationStats.rmsEvmPct.toFixed(1)}%`,
        limitations: 'Uncoded link test with ideal sync and no error-correction coding (FEC); zero observed errors at high SNR just means < 1/N.',
        sensitivityToChange: 'Because the BER curve drops steeply, even a 2–3 dB SNR drop multiplies bit errors by 10× or more.',
      };
    }
    if (appMode === 'image') {
      const aWins = imageBundle.resA.quality.psnrDb >= imageBundle.resB.quality.psnrDb;
      return {
        objective: 'Keep reconstructed RGB photos crisp without colored speckles',
        winnerLabel: `${aWins ? imageBundle.labelA : imageBundle.labelB} kept higher photo clarity (PSNR = ${formatPsnrDb(Math.max(imageBundle.resA.quality.psnrDb, imageBundle.resB.quality.psnrDb))} dB vs ${formatPsnrDb(Math.min(imageBundle.resA.quality.psnrDb, imageBundle.resB.quality.psnrDb))} dB).`,
        supportingMetrics: `Cond A speckled pixels = ${imageBundle.resA.corruptedPixels} | Cond B speckled pixels = ${imageBundle.resB.corruptedPixels}`,
        limitations: 'Raw 24-bit pixels show isolated colored specks; compressed JPEG/PNG files would scramble or fail to open if headers broke.',
        sensitivityToChange: 'High-bit (MSB) flips drive almost all visible speckles; pushing BER below 10⁻⁴ makes the image look clean again.',
      };
    }
    if (appMode === 'video') {
      const aWins = videoBundle.resA.meanPsnrDb >= videoBundle.resB.meanPsnrDb;
      return {
        objective: 'Keep every video frame steady and clear across the link',
        winnerLabel: `${aWins ? videoBundle.labelA : videoBundle.labelB} kept higher average video clarity (${formatPsnrDb(Math.max(videoBundle.resA.meanPsnrDb, videoBundle.resB.meanPsnrDb))} dB vs ${formatPsnrDb(Math.min(videoBundle.resA.meanPsnrDb, videoBundle.resB.meanPsnrDb))} dB).`,
        supportingMetrics: `Cond A range = ${formatPsnrDb(videoBundle.resA.minPsnrDb)}..${formatPsnrDb(videoBundle.resA.maxPsnrDb)} dB | Cond B range = ${formatPsnrDb(videoBundle.resB.minPsnrDb)}..${formatPsnrDb(videoBundle.resB.maxPsnrDb)} dB`,
        limitations: 'Frames are sent independently without MP4 inter-frame prediction so you can see direct channel BER clearly.',
        sensitivityToChange: 'Even a moderate SNR drop adds constant flashing speckles across every frame.',
      };
    }
    const aWins = audioBundle.resA.snrDb >= audioBundle.resB.snrDb;
    return {
      objective: 'Keep reconstructed 16-bit PCM speech/audio clean without harsh MSB clicks',
      winnerLabel: `${aWins ? audioBundle.labelA : audioBundle.labelB} preserved higher audio clarity (SNR = ${formatSnrDb(Math.max(audioBundle.resA.snrDb, audioBundle.resB.snrDb))} dB vs ${formatSnrDb(Math.min(audioBundle.resA.snrDb, audioBundle.resB.snrDb))} dB).`,
      supportingMetrics: `Cond A corrupted samples = ${audioBundle.resA.corruptedSamples.toLocaleString()} | Cond B corrupted samples = ${audioBundle.resB.corruptedSamples.toLocaleString()}`,
      limitations: 'Uncoded 16-bit PCM transmission over baseband AWGN without Opus compression or forward error correction.',
      sensitivityToChange: 'Below ~6 dB Eb/N0, upper PCM bit flips inject ±0.5/±1.0 full-scale clicks that ruin audio SNR immediately.',
    };
  }, [appMode, commExec, commSim, imageBundle, videoBundle, audioBundle]);

  const resultsEvidence: ResultsEvidenceData = useMemo(() => {
    if (appMode === 'comm') {
      const a = commSim.condA;
      const b = commSim.condB;
      return {
        items: [
          {
            metric: 'Observed vs Theoretical BER',
            measuredValue: `Cond A: ${formatObservedBer(a.bitErrors, a.numBits, a.theoreticalBer)} · Cond B: ${formatObservedBer(b.bitErrors, b.numBits, b.theoreticalBer)}`,
            whatItMeasures:
              'Fraction of flipped decoded bits versus the AWGN Q-function prediction [[math:P_b = Q(\\sqrt{2E_b/N_0})]].',
            whatChangedAndWhy:
              `Moving [[math:E_b/N_0]] from ${commExec.snrA.toFixed(1)} dB to ${commExec.snrB.toFixed(1)} dB shifted theoretical BER from ${a.theoreticalBer.toExponential(2)} to ${b.theoreticalBer.toExponential(2)} and observed flips from ${a.bitErrors} to ${b.bitErrors}.`,
            engineeringMeaning:
              'Because the waterfall curve decays super-exponentially, just a 2–3 dB link margin change transforms a clean stream into heavy corruption.',
          },
          {
            metric: 'Noise Variance (N0/2) & Constellation EVM',
            measuredValue: `Cond A: N0/2=${a.noiseVariancePerDim.toFixed(4)}, EVM=${a.constellationStats.rmsEvmPct.toFixed(1)}% · Cond B: N0/2=${b.noiseVariancePerDim.toFixed(4)}, EVM=${b.constellationStats.rmsEvmPct.toFixed(1)}%`,
            whatItMeasures:
              'Gaussian noise energy per I/Q axis [[math:N_0/2 = \\sigma^2]] and normalized symbol cloud spread [[math:\\text{EVM} = \\sqrt{P_n/E_s}\\times 100\\%]].',
            whatChangedAndWhy:
              'Larger noise variance pushes received I/Q symbols outward from ideal ±1 constellation targets until points cross zero decision thresholds.',
            engineeringMeaning:
              'EVM lets field engineers spot link degradation directly on an I/Q constellation monitor before bit errors spiral out of control.',
          },
          {
            metric: 'Modulation Efficiency & Symbol Error Rate',
            measuredValue: `Cond A (${commExec.modulationA.toUpperCase()}): SER=${a.empiricalSer.toExponential(2)} (${a.symbolErrors} err) · Cond B (${commExec.modulationB.toUpperCase()}): SER=${b.empiricalSer.toExponential(2)} (${b.symbolErrors} err)`,
            whatItMeasures:
              'Spectral efficiency (1 bit/sym BPSK vs 2 bits/sym Gray-QPSK) and symbol error probability [[math:P_s \\approx 2P_b]] for QPSK.',
            whatChangedAndWhy:
              'Gray-coded QPSK doubles symbol energy [[math:E_s = 2E_b]] across orthogonal I and Q axes, preserving identical BER to BPSK while doubling throughput.',
            engineeringMeaning:
              'Choose Gray-QPSK whenever channel bandwidth is limited and carrier phase synchronization is accurate.',
          },
        ],
        canConclude: [
          `Empirical BER over [[math:N = ${a.numBits.toLocaleString()}]] bits tracks [[math:P_b = Q(\\sqrt{2E_b/N_0})]] closely across both ${commExec.modulationA.toUpperCase()} and ${commExec.modulationB.toUpperCase()} links.`,
          `At equal [[math:E_b/N_0]], Gray-QPSK achieves twice the bits per symbol of BPSK with virtually identical bit error probability.`,
          `Higher channel SNR shrinks per-dimension noise [[math:N_0/2]] and constellation EVM %, tightening clusters away from decision boundaries.`,
        ],
        cannotConclude: [
          `Cannot conclude true BER is zero when 0 errors appear in ${a.numBits.toLocaleString()} bits—a finite block only bounds [[math:P_b < 1/N]].`,
          'Cannot equate uncoded AWGN bit error rates with real cellular/Wi-Fi performance that includes LDPC/Turbo FEC, multipath fading, or carrier phase offset.',
          'Cannot ignore symbol error growth ([[math:P_s \\approx 2P_b]]) when evaluating QPSK packet or frame loss without forward error correction.',
        ],
      };
    }

    if (appMode === 'image') {
      const a = imageBundle.resA;
      const b = imageBundle.resB;
      return {
        items: [
          {
            metric: 'Image Bitstream Errors & BER',
            measuredValue: `Cond A: ${formatObservedBer(a.comm.bitErrors, a.comm.totalBits, a.comm.theoreticalBer)} · Cond B: ${formatObservedBer(b.comm.bitErrors, b.comm.totalBits, b.comm.theoreticalBer)}`,
            whatItMeasures:
              'Total flipped bits across all 24-bit RGB pixels ([[math:W\\times H\\times 24]] bits) compared to [[math:Q(\\sqrt{2E_b/N_0})]].',
            whatChangedAndWhy:
              `Lowering SNR from ${imageBundle.params.snrA.toFixed(1)} dB to ${imageBundle.params.snrB.toFixed(1)} dB changed raw channel flips from ${a.comm.bitErrors} to ${b.comm.bitErrors} out of ${a.comm.totalBits.toLocaleString()} transmitted bits.`,
            engineeringMeaning:
              'Even a seemingly small bit error rate touches thousands of image bytes once frame sizes scale up.',
          },
          {
            metric: 'Reconstructed PSNR & Corrupted Pixels',
            measuredValue: `Cond A: ${formatPsnrDb(a.quality.psnrDb)} dB (${a.corruptedPixels.toLocaleString()} px) · Cond B: ${formatPsnrDb(b.quality.psnrDb)} dB (${b.corruptedPixels.toLocaleString()} px)`,
            whatItMeasures:
              'Visual distortion [[math:\\text{PSNR} = 10\\log_{10}(255^2/\\text{MSE})]] driven by [[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]].',
            whatChangedAndWhy:
              'When AWGN flips an 8-bit color MSB (worth ±128 levels), a single bit error jumps MSE by 16,384, creating harsh colored speckles.',
            engineeringMeaning:
              'Proves why digital media requires Unequal Error Protection / FEC rather than relying on raw link SNR alone.',
          },
          {
            metric: 'Constellation EVM & Pre-Tx Source Noise',
            measuredValue: `Cond A: EVM ${a.comm.constellationStats.rmsEvmPct.toFixed(1)}%, σ_src=${imageBundle.params.sourceNoiseStdA} · Cond B: EVM ${b.comm.constellationStats.rmsEvmPct.toFixed(1)}%, σ_src=${imageBundle.params.sourceNoiseStdB}`,
            whatItMeasures:
              'Separates smooth pre-transmission camera grain ([[math:\\sigma_{\\text{src}}]]) from harsh radio channel bit-flip speckles.',
            whatChangedAndWhy:
              'Camera sensor grain blurs pixel intensity smoothly, whereas post-modulation bit flips scatter isolated bright RGB outliers.',
            engineeringMeaning:
              'Helps engineers diagnose whether blurry/grainy media came from the camera sensor or from RF link bit errors.',
          },
        ],
        canConclude: [
          `On "${imageBundle.sourceLabel}" (${imageBundle.width}×${imageBundle.height}), Cond A delivered ${formatPsnrDb(a.quality.psnrDb)} dB PSNR vs ${formatPsnrDb(b.quality.psnrDb)} dB on Cond B.`,
          'MSB flips dominate pixel MSE ([[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]]), producing salt-and-pepper RGB speckles whenever BER exceeds ~[[math:10^{-4}]].',
          'Gray-QPSK doubles pixel transmission speed over BPSK at the same [[math:E_b/N_0]] with comparable reconstructed PSNR.',
        ],
        cannotConclude: [
          'Cannot assume compressed JPEG/PNG/WebP images degrade cleanly into isolated dots—a single flipped file-header bit often prevents decoding altogether.',
          'Cannot blame RF channel SNR for pre-transmission camera noise ([[math:\\sigma_{\\text{src}}]]) that entered before bit encoding.',
          'Cannot obtain perfect FEC reliability purely by inspecting visual speckles without adding channel coding overhead.',
        ],
      };
    }

    if (appMode === 'video') {
      const a = videoBundle.resA;
      const b = videoBundle.resB;
      return {
        items: [
          {
            metric: 'Aggregate Stream Bit Errors & BER',
            measuredValue: `Cond A: ${formatObservedBer(a.totalBitErrors, a.totalBits, a.theoreticalBer)} · Cond B: ${formatObservedBer(b.totalBitErrors, b.totalBits, b.theoreticalBer)}`,
            whatItMeasures:
              `Combined channel bit errors across all [[math:F = ${a.txFrames.length}]] frames (${a.totalBits.toLocaleString()} bits total).`,
            whatChangedAndWhy:
              `Changing link parameters shifted total stream errors from ${a.totalBitErrors.toLocaleString()} in Cond A to ${b.totalBitErrors.toLocaleString()} in Cond B.`,
            engineeringMeaning:
              'Tracks total video link health across sustained playback rather than trusting a single clean frame.',
          },
          {
            metric: 'Mean Frame PSNR & Min–Max Variation',
            measuredValue: `Cond A: ${formatPsnrDb(a.meanPsnrDb)} dB (${formatPsnrDb(a.minPsnrDb)}..${formatPsnrDb(a.maxPsnrDb)}) · Cond B: ${formatPsnrDb(b.meanPsnrDb)} dB (${formatPsnrDb(b.minPsnrDb)}..${formatPsnrDb(b.maxPsnrDb)})`,
            whatItMeasures:
              'Average per-frame fidelity plus frame-to-frame random fluctuation caused by finite sample noise variance.',
            whatChangedAndWhy:
              'Each frame encounters an independent AWGN noise draw, so PSNR varies slightly from frame to frame around the average [[math:P_b]] distortion level.',
            engineeringMeaning:
              'Frame-level Min PSNR catches sudden flicker drops that clip-wide averages might hide.',
          },
          {
            metric: 'Frame-Independent Uncoded Modulation',
            measuredValue: `${videoBundle.params.modulationA.toUpperCase()} (${videoBundle.params.snrA.toFixed(1)} dB) vs ${videoBundle.params.modulationB.toUpperCase()} (${videoBundle.params.snrB.toFixed(1)} dB) @ ${a.fps} FPS`,
            whatItMeasures:
              'Direct RGB frame transmission efficiency (1 vs 2 bits/sym) without temporal inter-frame prediction error cascades.',
            whatChangedAndWhy:
              'Sending frames independently keeps random speckles localized to single frames instead of freezing downstream video frames.',
            engineeringMeaning:
              'Shows baseline uncoded channel vulnerability before H.264/HEVC compression multiplies header sensitivity.',
          },
        ],
        canConclude: [
          `Across ${a.txFrames.length} frames of "${videoBundle.sourceLabel}", Cond A held ${formatPsnrDb(a.meanPsnrDb)} dB average PSNR vs ${formatPsnrDb(b.meanPsnrDb)} dB for Cond B.`,
          'Per-frame BER fluctuates around theoretical [[math:Q(\\sqrt{2E_b/N_0})]] due to random AWGN draws, causing flashing RGB speckles below ~8 dB.',
          'Independent frame transmission isolates bit flips to single frames rather than propagating glitches forward.',
        ],
        cannotConclude: [
          'Cannot extrapolate isolated single-frame speckles to predict how compressed H.264/HEVC streams freeze or smear across motion-predicted P/B frames.',
          'Cannot treat synchronized HTML5 canvas frame playback as an encoded MP4/WebM container bitstream.',
          'Cannot guarantee real-time streaming reliability without ARQ packet retransmission and forward error correction.',
        ],
      };
    }

    const a = audioBundle.resA;
    const b = audioBundle.resB;
    return {
      items: [
        {
          metric: 'Audio Bitstream Errors & BER',
          measuredValue: `Cond A: ${formatObservedBer(a.comm.bitErrors, a.comm.totalBits, a.comm.theoreticalBer)} · Cond B: ${formatObservedBer(b.comm.bitErrors, b.comm.totalBits, b.comm.theoreticalBer)}`,
          whatItMeasures:
            'Total flipped bits across the 16-bit offset-binary PCM audio stream compared with [[math:Q(\\sqrt{2E_b/N_0})]].',
          whatChangedAndWhy:
            `Moving SNR from ${audioBundle.params.snrA.toFixed(1)} dB to ${audioBundle.params.snrB.toFixed(1)} dB shifted channel flips from ${a.comm.bitErrors.toLocaleString()} to ${b.comm.bitErrors.toLocaleString()} bits.`,
          engineeringMeaning:
            'Shows how channel bit errors directly corrupt discrete audio sample words.',
        },
        {
          metric: 'Reconstructed Audio SNR & Waveform MSE',
          measuredValue: `Cond A: ${formatSnrDb(a.snrDb)} dB (MSE ${a.mse.toExponential(2)}) · Cond B: ${formatSnrDb(b.snrDb)} dB (MSE ${b.mse.toExponential(2)})`,
          whatItMeasures:
            'Ratio of clean audio signal power to reconstruction error power [[math:\\text{SNR} = 10\\log_{10}(\\sum x_{\\text{tx}}^2 / \\sum(x_{\\text{rx}}-x_{\\text{tx}})^2)]].',
          whatChangedAndWhy:
            'Flipping high-order PCM bits (sign/MSB) injects ±0.5 to ±1.0 full-scale impulse spikes that dominate waveform MSE and drop audio SNR sharply.',
          engineeringMeaning:
            'Explains why uncoded wireless digital audio sounds clicky rather than softly hissy under weak SNR.',
        },
        {
          metric: 'Corrupted Samples & Audible Click Rate',
          measuredValue: `Cond A: ${a.corruptedSamples.toLocaleString()} smp · Cond B: ${b.corruptedSamples.toLocaleString()} smp (out of ${a.analyzedSamples.toLocaleString()})`,
          whatItMeasures:
            'Count of reconstructed PCM audio samples containing at least one flipped bit.',
          whatChangedAndWhy:
            'Even small BER touches hundreds of 16-bit audio samples across a 1.5 s speech burst.',
          engineeringMeaning:
            'Demonstrates why Bluetooth/Wi-Fi audio links layer FEC, CRC checks, and packet loss concealment over raw physical modulation.',
        },
      ],
      canConclude: [
        `On "${audioBundle.sourceLabel}", Cond A kept Audio SNR = ${formatSnrDb(a.snrDb)} dB vs ${formatSnrDb(b.snrDb)} dB on Cond B.`,
        'Upper 16-bit PCM bit flips produce full-scale impulsive waveform pops rather than gentle wideband noise.',
        'Gray-QPSK doubles PCM audio throughput over BPSK at equal [[math:E_b/N_0]] with comparable reconstructed audio SNR.',
      ],
      cannotConclude: [
        'Cannot assume compressed Opus/MP3 streams degrade smoothly with isolated pops—broken frame headers drop whole audio frames.',
        'Cannot ignore FEC and packet concealment when deploying real wireless microphones or digital voice channels below 7 dB.',
        'Cannot judge full-clip intelligibility on very short uncoded segments without listening to MSB spike frequency.',
      ],
    };
  }, [appMode, commSim, commExec, imageBundle, videoBundle, audioBundle]);

  const finalAnswer: FinalInvestigationAnswerData = useMemo(() => {
    if (appMode === 'comm') {
      const a = commSim.condA;
      const b = commSim.condB;
      return {
        question:
          'How does channel noise power (Eb/N0) control bit errors and constellation spread across BPSK and Gray-QPSK digital links?',
        whatWeDid: `We simulated ${a.numBits.toLocaleString()} bits comparing Cond A (${commExec.modulationA.toUpperCase()} at [[math:E_b/N_0 = ${commExec.snrA.toFixed(1)}\\text{ dB}]]) against Cond B (${commExec.modulationB.toUpperCase()} at [[math:E_b/N_0 = ${commExec.snrB.toFixed(1)}\\text{ dB}]]) over baseband AWGN.`,
        whatWeObserved: `Condition A produced ${a.bitErrors} bit errors (BER = ${a.empiricalBer.toExponential(2)}, EVM = ${a.constellationStats.rmsEvmPct.toFixed(1)}%), whereas Condition B produced ${b.bitErrors} bit errors (BER = ${b.empiricalBer.toExponential(2)}, EVM = ${b.constellationStats.rmsEvmPct.toFixed(1)}%).`,
        whyItHappened:
          'Lowering [[math:E_b/N_0]] raises per-dimension noise variance [[math:N_0/2]], expanding I/Q clouds across decision axes exponentially according to [[math:P_b = Q(\\sqrt{2E_b/N_0})]]; Gray-QPSK keeps identical bit error rate by doubling symbol energy [[math:E_s = 2E_b]] across orthogonal I and Q channels.',
        whatResultsMean:
          'A modest 2–3 dB link margin loss rapidly increases errors, whereas Gray-QPSK delivers 2× spectral efficiency at no bit-error penalty once carrier synchronization is sound.',
        recommendation:
          b.bitErrors > 20
            ? 'Increase link SNR above ~7–8 dB (or add forward error correction) to push uncoded BER onto the safe lower edge of the waterfall curve, then use Gray-QPSK for 2× data rate.'
            : 'Keep sufficient SNR margin above the BER waterfall knee and use Gray-QPSK when spectral bandwidth is constrained.',
        limitations:
          `Uncoded baseband AWGN model with ideal timing/carrier recovery; observing zero errors in ${a.numBits.toLocaleString()} bits only confirms [[math:P_b < 1/N]].`,
        finalConclusion: `Random Gaussian channel noise drives digital BER via [[math:P_b = Q(\\sqrt{2E_b/N_0})]]: Condition A (${commExec.snrA.toFixed(1)} dB) achieved ${a.bitErrors} bit errors while Condition B (${commExec.snrB.toFixed(1)} dB) suffered ${b.bitErrors} errors, confirming Gray-QPSK doubles throughput at matched [[math:E_b/N_0]].`,
        supportingFormulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad \text{EVM}_{\text{rms}} = \sqrt{\frac{P_n}{E_s}} \times 100\%`,
        supportingFormulaCaption: 'Both BPSK and Gray-QPSK follow the same Q-function waterfall curve while constellation EVM scales with noise-to-signal ratio.',
      };
    }

    if (appMode === 'image') {
      const a = imageBundle.resA;
      const b = imageBundle.resB;
      return {
        question:
          'How do AWGN channel bit flips degrade transmitted digital image quality (PSNR) compared with clean transmission?',
        whatWeDid: `We modulated "${imageBundle.sourceLabel}" (${imageBundle.width}×${imageBundle.height} px, ${a.comm.totalBits.toLocaleString()} bits) under ${imageBundle.labelA} vs ${imageBundle.labelB} in a Web Worker AWGN pipeline.`,
        whatWeObserved: `Condition A recorded ${a.comm.bitErrors.toLocaleString()} bit errors (${a.corruptedPixels.toLocaleString()} speckled pixels, PSNR = ${formatPsnrDb(a.quality.psnrDb)} dB), compared with Condition B at ${b.comm.bitErrors.toLocaleString()} bit errors (${b.corruptedPixels.toLocaleString()} speckled pixels, PSNR = ${formatPsnrDb(b.quality.psnrDb)} dB).`,
        whyItHappened:
          'Because uncompressed 8-bit color channels transmit high-weight MSBs (±128 levels) alongside low-weight LSBs (±1 level), random bit flips amplify distortion by [[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]], turning small BERs into visible bright/dark RGB speckles.',
        whatResultsMean:
          'Image quality collapses rapidly below ~7 dB SNR on uncoded links, proving why visual payloads need far lower BER than voice or raw telemetry.',
        recommendation:
          b.quality.psnrDb < 26
            ? 'Raise channel SNR above ~8–9 dB (or apply forward error correction / MSB protection) until PSNR exceeds ~35 dB and MSB speckles vanish.'
            : 'Maintain channel SNR margin so BER stays below [[math:10^{-5}]], and use Gray-QPSK to transmit images twice as fast at identical [[math:E_b/N_0]].',
        limitations:
          'Models uncompressed 24-bit RGB bitstreams; compressed JPEG/PNG payloads would experience catastrophic frame decode failure from a single broken header bit.',
        finalConclusion: `Uncoded bit flips severely amplify image MSE via high-order color bits ([[math:\\mathbb{E}[\\text{MSE}] \\approx 21{,}845\\cdot P_b]]): ${imageBundle.labelA} held ${formatPsnrDb(a.quality.psnrDb)} dB PSNR while ${imageBundle.labelB} dropped to ${formatPsnrDb(b.quality.psnrDb)} dB with ${b.corruptedPixels.toLocaleString()} corrupted pixels.`,
        supportingFormulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right), \qquad \mathbb{E}[\text{MSE}] \approx \frac{255^2}{3}\,P_b \approx 21{,}845\,P_b`,
        supportingFormulaCaption: 'Bit flips in 8-bit color MSBs weight MSE heavily, explaining harsh RGB speckles at moderate BER.',
      };
    }

    if (appMode === 'video') {
      const a = videoBundle.resA;
      const b = videoBundle.resB;
      return {
        question:
          'How does channel SNR impact frame-by-frame bit errors and PSNR consistency across a streaming digital video sequence?',
        whatWeDid: `We transmitted ${a.txFrames.length} RGB frames (${a.width}×${a.height} px @ ${a.fps} FPS, ${a.totalBits.toLocaleString()} bits) comparing ${videoBundle.labelA} vs ${videoBundle.labelB} over AWGN.`,
        whatWeObserved: `Condition A held ${formatPsnrDb(a.meanPsnrDb)} dB mean PSNR (range ${formatPsnrDb(a.minPsnrDb)}..${formatPsnrDb(a.maxPsnrDb)} dB, ${a.totalBitErrors.toLocaleString()} bit errors), while Condition B yielded ${formatPsnrDb(b.meanPsnrDb)} dB mean PSNR (range ${formatPsnrDb(b.minPsnrDb)}..${formatPsnrDb(b.maxPsnrDb)} dB, ${b.totalBitErrors.toLocaleString()} bit errors).`,
        whyItHappened:
          'Each video frame undergoes independent AWGN draws over raw 24-bit RGB payloads, causing per-frame BER and PSNR to fluctuate statistically around [[math:P_b = Q(\\sqrt{2E_b/N_0})]] while MSB bit flips flash bright RGB sparkles across playback.',
        whatResultsMean:
          'Tracking mean plus minimum frame PSNR exposes worst-case flicker moments and establishes the link margin required for clean streaming.',
        recommendation:
          b.meanPsnrDb < 28
            ? 'Raise link SNR ≥ 8 dB (or enable packet FEC/retransmission in real codecs) to eliminate flashing MSB speckles across all frames.'
            : 'Maintain ≥ 8 dB margin and use Gray-QPSK to double frame throughput without losing per-frame PSNR stability.',
        limitations:
          'Independent uncompressed frame sequence rendered via canvas (not a compressed MP4/H.264 stream with motion-compensated inter-frame propagation).',
        finalConclusion: `Across ${a.txFrames.length} video frames, preserving SNR margin prevents flashing RGB speckles: ${videoBundle.labelA} sustained ${formatPsnrDb(a.meanPsnrDb)} dB mean PSNR versus ${formatPsnrDb(b.meanPsnrDb)} dB on ${videoBundle.labelB}.`,
        supportingFormulaLatex: String.raw`\overline{\text{PSNR}} = \frac{1}{F}\sum_{t=1}^{F} 10\log_{10}\!\left(\frac{255^2}{\text{MSE}_t}\right), \qquad P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right)`,
        supportingFormulaCaption: 'Frame-by-frame AWGN noise fluctuates around expected Q-function BER, driving temporal PSNR jitter.',
      };
    }

    const a = audioBundle.resA;
    const b = audioBundle.resB;
    return {
      question:
        'How do AWGN channel noise and modulation scheme affect reconstructed PCM audio SNR, waveform pops, and listening clarity?',
      whatWeDid: `We quantized "${audioBundle.sourceLabel}" (${a.analyzedSamples.toLocaleString()} samples @ ${a.sampleRate} Hz, ${a.comm.totalBits.toLocaleString()} bits) into 16-bit offset-binary PCM and transmitted it under ${audioBundle.labelA} vs ${audioBundle.labelB} in a Web Worker.`,
      whatWeObserved: `Condition A recorded ${a.comm.bitErrors.toLocaleString()} bit errors (${a.corruptedSamples.toLocaleString()} altered samples, Audio SNR = ${formatSnrDb(a.snrDb)} dB), whereas Condition B suffered ${b.comm.bitErrors.toLocaleString()} bit errors (${b.corruptedSamples.toLocaleString()} altered samples, Audio SNR = ${formatSnrDb(b.snrDb)} dB).`,
      whyItHappened:
        'Because 16-bit PCM places sign and most-significant amplitude weights in upper bits, channel bit flips at low [[math:E_b/N_0]] create sudden ±0.5 to ±1.0 full-scale spikes that sound like sharp pops and collapse audio SNR.',
      whatResultsMean:
        'Audio playback makes raw digital bit errors immediately audible while showing why wireless voice links rely on FEC and packet concealment.',
      recommendation:
        b.snrDb < 35
          ? 'Raise channel SNR to ≥ 8.5 dB (or protect upper PCM bits with FEC) so BER falls below 10⁻⁴ and sharp clicks disappear.'
          : 'Maintain ≥ 8.5 dB margin and select Gray-QPSK to send twice as much audio per symbol without hurting SNR.',
      limitations:
        'Uncoded 16-bit PCM simulation clipped to 12,000 samples without Opus compression, CRC framing, or error correction.',
      finalConclusion: `Uncoded AWGN bit flips in upper 16-bit PCM positions inject impulsive clicks that collapse audio quality: ${audioBundle.labelA} held ${formatSnrDb(a.snrDb)} dB audio SNR while ${audioBundle.labelB} dropped to ${formatSnrDb(b.snrDb)} dB.`,
      supportingFormulaLatex: String.raw`\text{SNR}_{\text{audio}} = 10\log_{10}\!\left(\frac{\sum x_{\text{tx}}[n]^2}{\sum (x_{\text{rx}}[n] - x_{\text{tx}}[n])^2}\right)`,
      supportingFormulaCaption: 'Upper-bit PCM errors dominate denominator MSE, driving sharp audio SNR drops below ~6 dB.',
    };
  }, [appMode, commSim, commExec, imageBundle, videoBundle, audioBundle]);

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onOpenUnifiedPresentation={onOpenUnifiedPresentation}
      onReset={handleResetAll}
      activeAppBriefKey={appMode}
      onSelectAppBriefKey={(k) => setAppMode(k as Inv5AppMode)}
      alerts={stage7Alerts}
      onApplyAdjustment={handleApplyAdjustment}
      liveEquationBindings={liveEquationBindings}
      comparativeDecision={comparativeDecision}
      resultsEvidence={resultsEvidence}
      finalAnswer={finalAnswer}
      theoreticalControls={theoreticalControls}
      theoreticalBanner={commPendingBanner}
      theoreticalPlots={theoreticalPlots}
      applicationTitleOverride={activeMeta.applicationTitle}
      applicationHeaderSlot={applicationHeaderSlot}
      applicationControls={
        appMode === 'comm'
          ? commApplicationControls
          : appMode === 'image'
            ? imageApplicationControls
            : appMode === 'video'
              ? videoApplicationControls
              : audioApplicationControls
      }
      applicationBanner={activeMeta.appBanner}
      executedSettingsSummary={
        appMode === 'comm'
          ? `Cond A: ${commExec.modulationA.toUpperCase()} @ ${commExec.snrA.toFixed(1)} dB · Cond B: ${commExec.modulationB.toUpperCase()} @ ${commExec.snrB.toFixed(1)} dB · Bits = ${commExec.numBits.toLocaleString()} · Seeds ${commExec.seedA}/${commExec.seedB}`
          : appMode === 'image'
            ? `Source: ${imageBundle.sourceLabel} (${imageBundle.width}×${imageBundle.height} px) · Cond A: ${imageBundle.params.modulationA.toUpperCase()} @ ${imageBundle.params.snrA.toFixed(1)} dB (pre-σ=${imageBundle.params.sourceNoiseStdA}) · Cond B: ${imageBundle.params.modulationB.toUpperCase()} @ ${imageBundle.params.snrB.toFixed(1)} dB (pre-σ=${imageBundle.params.sourceNoiseStdB})`
            : appMode === 'video'
              ? `Source: ${videoBundle.sourceLabel} (${videoBundle.resA.txFrames.length} frames @ ${videoBundle.resA.fps} FPS) · Cond A: ${videoBundle.params.modulationA.toUpperCase()} @ ${videoBundle.params.snrA.toFixed(1)} dB · Cond B: ${videoBundle.params.modulationB.toUpperCase()} @ ${videoBundle.params.snrB.toFixed(1)} dB`
              : `Source: ${audioBundle.sourceLabel} (${audioBundle.resA.analyzedSamples.toLocaleString()} smp @ ${audioBundle.resA.sampleRate} Hz) · Cond A: ${audioBundle.params.modulationA.toUpperCase()} @ ${audioBundle.params.snrA.toFixed(1)} dB · Cond B: ${audioBundle.params.modulationB.toUpperCase()} @ ${audioBundle.params.snrB.toFixed(1)} dB`
      }
      applicationWorkbench={
        <CommPipelineBench
          mode={appMode}
          modulationA={
            appMode === 'comm'
              ? commExec.modulationA
              : appMode === 'image'
                ? imageBundle.params.modulationA
                : appMode === 'video'
                  ? videoBundle.params.modulationA
                  : audioBundle.params.modulationA
          }
          modulationB={
            appMode === 'comm'
              ? commExec.modulationB
              : appMode === 'image'
                ? imageBundle.params.modulationB
                : appMode === 'video'
                  ? videoBundle.params.modulationB
                  : audioBundle.params.modulationB
          }
          snrA={
            appMode === 'comm'
              ? commExec.snrA
              : appMode === 'image'
                ? imageBundle.params.snrA
                : appMode === 'video'
                  ? videoBundle.params.snrA
                  : audioBundle.params.snrA
          }
          snrB={
            appMode === 'comm'
              ? commExec.snrB
              : appMode === 'image'
                ? imageBundle.params.snrB
                : appMode === 'video'
                  ? videoBundle.params.snrB
                  : audioBundle.params.snrB
          }
          noiseVarA={
            appMode === 'comm'
              ? commSim.condA.noiseVariancePerDim
              : appMode === 'image'
                ? imageBundle.resA.comm.noiseVariancePerDim
                : appMode === 'audio'
                  ? audioBundle.resA.comm.noiseVariancePerDim
                  : 1 / (2 * Math.pow(10, videoBundle.params.snrA / 10))
          }
          noiseVarB={
            appMode === 'comm'
              ? commSim.condB.noiseVariancePerDim
              : appMode === 'image'
                ? imageBundle.resB.comm.noiseVariancePerDim
                : appMode === 'audio'
                  ? audioBundle.resB.comm.noiseVariancePerDim
                  : 1 / (2 * Math.pow(10, videoBundle.params.snrB / 10))
          }
          evmPctA={
            appMode === 'comm'
              ? commSim.condA.constellationStats.rmsEvmPct
              : appMode === 'image'
                ? imageBundle.resA.comm.constellationStats.rmsEvmPct
                : appMode === 'audio'
                  ? audioBundle.resA.comm.constellationStats.rmsEvmPct
                  : 100 / Math.sqrt(2 * Math.pow(10, videoBundle.params.snrA / 10))
          }
          evmPctB={
            appMode === 'comm'
              ? commSim.condB.constellationStats.rmsEvmPct
              : appMode === 'image'
                ? imageBundle.resB.comm.constellationStats.rmsEvmPct
                : appMode === 'audio'
                  ? audioBundle.resB.comm.constellationStats.rmsEvmPct
                  : 100 / Math.sqrt(2 * Math.pow(10, videoBundle.params.snrB / 10))
          }
          berSummaryA={
            appMode === 'comm'
              ? formatObservedBer(commSim.condA.bitErrors, commSim.condA.numBits, commSim.condA.theoreticalBer)
              : appMode === 'image'
                ? formatObservedBer(imageBundle.resA.comm.bitErrors, imageBundle.resA.comm.totalBits, imageBundle.resA.comm.theoreticalBer)
                : appMode === 'video'
                  ? formatObservedBer(videoBundle.resA.totalBitErrors, videoBundle.resA.totalBits, videoBundle.resA.theoreticalBer)
                  : formatObservedBer(audioBundle.resA.comm.bitErrors, audioBundle.resA.comm.totalBits, audioBundle.resA.comm.theoreticalBer)
          }
          berSummaryB={
            appMode === 'comm'
              ? formatObservedBer(commSim.condB.bitErrors, commSim.condB.numBits, commSim.condB.theoreticalBer)
              : appMode === 'image'
                ? formatObservedBer(imageBundle.resB.comm.bitErrors, imageBundle.resB.comm.totalBits, imageBundle.resB.comm.theoreticalBer)
                : appMode === 'video'
                  ? formatObservedBer(videoBundle.resB.totalBitErrors, videoBundle.resB.totalBits, videoBundle.resB.theoreticalBer)
                  : formatObservedBer(audioBundle.resB.comm.bitErrors, audioBundle.resB.comm.totalBits, audioBundle.resB.comm.theoreticalBer)
          }
          txBitsSample={appMode === 'comm' ? commSim.condA.txBits : undefined}
          rxBitsSampleA={appMode === 'comm' ? commSim.condA.rxBits : undefined}
          rxBitsSampleB={appMode === 'comm' ? commSim.condB.rxBits : undefined}
          mediaQualitySummaryA={
            appMode === 'image'
              ? `MSE = ${imageBundle.resA.quality.mse.toFixed(1)} · PSNR = ${formatPsnrDb(imageBundle.resA.quality.psnrDb)} dB`
              : appMode === 'video'
                ? `Mean PSNR = ${formatPsnrDb(videoBundle.resA.meanPsnrDb)} dB`
                : appMode === 'audio'
                  ? `Audio SNR = ${formatSnrDb(audioBundle.resA.snrDb)} dB`
                  : undefined
          }
          mediaQualitySummaryB={
            appMode === 'image'
              ? `MSE = ${imageBundle.resB.quality.mse.toFixed(1)} · PSNR = ${formatPsnrDb(imageBundle.resB.quality.psnrDb)} dB`
              : appMode === 'video'
                ? `Mean PSNR = ${formatPsnrDb(videoBundle.resB.meanPsnrDb)} dB`
                : appMode === 'audio'
                  ? `Audio SNR = ${formatSnrDb(audioBundle.resB.snrDb)} dB`
                  : undefined
          }
          onApplyChallengePatch={handleApplyChallengePatch}
        />
      }
      applicationPlots={
        appMode === 'comm'
          ? commApplicationPlots
          : appMode === 'image'
            ? imageApplicationPlots
            : appMode === 'video'
              ? videoApplicationPlots
              : audioApplicationPlots
      }
      numericalRows={activeMeta.numericalRows}
      conditionALabel={activeMeta.conditionALabel}
      conditionBLabel={activeMeta.conditionBLabel}
      comparisonAnalysis={activeMeta.comparisonAnalysis}
      interpretationText={activeMeta.interpretationText}
      directAnswerText={activeMeta.directAnswerText}
      disclaimer="This simulator models uncoded BPSK and Gray-QPSK links over Gaussian channel noise without error-correction coding (FEC), audio codecs, or video compression."
    />
  );
};
