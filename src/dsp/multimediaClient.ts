import {
  analyzeAudioFrequency,
  applyAudioNoise,
  applyImageNoise,
  applyVideoNoiseComparison,
  AudioAutocorrelationParams,
  AudioAutocorrelationResult,
  AudioBufferData,
  AudioFrequencyAnalysisParams,
  AudioFrequencyAnalysisResult,
  AudioNoiseParams,
  AudioNoiseResult,
  AudioTransmissionResult,
  computeAudioAutocorrelation,
  computeSpectrogram,
  computeVideoTemporalAutocorrelation,
  ImageBufferData,
  ImageNoiseResult,
  ImageTransmissionResult,
  MediaTransmissionParams,
  SpectrogramResult,
  transmitAudioOverAwgn,
  transmitImageOverAwgn,
  transmitVideoFramesOverAwgn,
  VideoFrameData,
  VideoNoiseComparisonResult,
  VideoNoiseParams,
  VideoTemporalAcfParams,
  VideoTemporalAcfResult,
  VideoTransmissionResult,
} from './multimedia';
import type { MultimediaWorkerRequest } from './multimediaWorker';
import { WindowType } from './psd';
import { NoiseDistribution } from './signalGeneration';

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<
  number,
  { resolve: (val: unknown) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./multimediaWorker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
      const entry = pending.get(ev.data.id);
      if (!entry) return;
      pending.delete(ev.data.id);
      if (ev.data.ok) {
        entry.resolve(ev.data.result);
      } else {
        entry.reject(new Error(ev.data.error || 'Worker computation error'));
      }
    };
    sharedWorker.onerror = (err) => {
      for (const [, entry] of pending) {
        entry.reject(new Error(err.message || 'Multimedia Web Worker error'));
      }
      pending.clear();
      sharedWorker?.terminate();
      sharedWorker = null;
    };
  }
  return sharedWorker;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function dispatchWorker<T>(
  payload: DistributiveOmit<MultimediaWorkerRequest, 'id'>,
  fallback: () => T,
): Promise<T> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(fallback());
  }
  const id = nextRequestId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (val: unknown) => void,
      reject,
    });
    worker.postMessage({ ...payload, id });
  });
}

export function runAudioNoiseAsync(
  source: AudioBufferData,
  params: AudioNoiseParams,
): Promise<AudioNoiseResult> {
  return dispatchWorker(
    { type: 'audio_noise', source, params },
    () => applyAudioNoise(source, params),
  );
}

export function runAudioAutocorrelationAsync(
  samples: Float32Array,
  sampleRate: number,
  params: AudioAutocorrelationParams,
): Promise<AudioAutocorrelationResult> {
  return dispatchWorker(
    { type: 'audio_acf', samples, sampleRate, params },
    () => computeAudioAutocorrelation(samples, sampleRate, params),
  );
}

export function runAudioFrequencyAnalysisAsync(
  samples: Float32Array,
  sampleRate: number,
  params: AudioFrequencyAnalysisParams,
): Promise<AudioFrequencyAnalysisResult> {
  return dispatchWorker(
    { type: 'audio_freq_analysis', samples, sampleRate, params },
    () => analyzeAudioFrequency(samples, sampleRate, params),
  );
}

export function runSpectrogramAsync(
  samples: Float32Array,
  sampleRate: number,
  fftSize = 256,
  hopSize = 128,
  windowType: WindowType = 'hann',
): Promise<SpectrogramResult> {
  return dispatchWorker(
    { type: 'spectrogram', samples, sampleRate, fftSize, hopSize, windowType },
    () => computeSpectrogram(samples, sampleRate, fftSize, hopSize, windowType),
  );
}

export function runImageNoiseAsync(
  source: ImageBufferData,
  distribution: NoiseDistribution,
  noiseStd: number,
  seed: number,
  mean = 0,
): Promise<ImageNoiseResult> {
  return dispatchWorker(
    { type: 'image_noise', source, distribution, noiseStd, seed, mean },
    () => applyImageNoise(source, distribution, noiseStd, seed, mean),
  );
}

export function runImageTransmissionAsync(
  source: ImageBufferData,
  params: MediaTransmissionParams,
): Promise<ImageTransmissionResult> {
  return dispatchWorker(
    { type: 'image_tx', source, params },
    () => transmitImageOverAwgn(source, params),
  );
}

export function runVideoTransmissionAsync(
  frames: VideoFrameData[],
  fps: number,
  params: MediaTransmissionParams,
): Promise<VideoTransmissionResult> {
  return dispatchWorker(
    { type: 'video_tx', frames, fps, params },
    () => transmitVideoFramesOverAwgn(frames, fps, params),
  );
}

export function runVideoAutocorrelationAsync(
  frames: VideoFrameData[],
  fps: number,
  params: VideoTemporalAcfParams,
): Promise<VideoTemporalAcfResult> {
  return dispatchWorker(
    { type: 'video_acf', frames, fps, params },
    () => computeVideoTemporalAutocorrelation(frames, fps, params),
  );
}

export function runAudioTransmissionAsync(
  source: AudioBufferData,
  params: MediaTransmissionParams & { maxSamples?: number },
): Promise<AudioTransmissionResult> {
  return dispatchWorker(
    { type: 'audio_tx', source, params },
    () => transmitAudioOverAwgn(source, params),
  );
}

export function runVideoNoiseComparisonAsync(
  frames: VideoFrameData[],
  fps: number,
  params: VideoNoiseParams,
): Promise<VideoNoiseComparisonResult> {
  return dispatchWorker(
    { type: 'video_noise', frames, fps, params },
    () => applyVideoNoiseComparison(frames, fps, params),
  );
}

