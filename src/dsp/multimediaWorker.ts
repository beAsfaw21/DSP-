import {
  analyzeAudioFrequency,
  applyAudioNoise,
  applyImageNoise,
  applyVideoNoiseComparison,
  AudioAutocorrelationParams,
  AudioBufferData,
  AudioFrequencyAnalysisParams,
  AudioNoiseParams,
  computeAudioAutocorrelation,
  computeSpectrogram,
  computeVideoTemporalAutocorrelation,
  ImageBufferData,
  MediaTransmissionParams,
  transmitAudioOverAwgn,
  transmitImageOverAwgn,
  transmitVideoFramesOverAwgn,
  VideoFrameData,
  VideoNoiseParams,
  VideoTemporalAcfParams,
} from './multimedia';
import { WindowType } from './psd';
import { NoiseDistribution } from './signalGeneration';

export type MultimediaWorkerRequest =
  | {
      id: number;
      type: 'audio_noise';
      source: AudioBufferData;
      params: AudioNoiseParams;
    }
  | {
      id: number;
      type: 'audio_acf';
      samples: Float32Array;
      sampleRate: number;
      params: AudioAutocorrelationParams;
    }
  | {
      id: number;
      type: 'audio_freq_analysis';
      samples: Float32Array;
      sampleRate: number;
      params: AudioFrequencyAnalysisParams;
    }
  | {
      id: number;
      type: 'spectrogram';
      samples: Float32Array;
      sampleRate: number;
      fftSize: number;
      hopSize: number;
      windowType?: WindowType;
    }
  | {
      id: number;
      type: 'image_noise';
      source: ImageBufferData;
      distribution: NoiseDistribution;
      noiseStd: number;
      seed: number;
      mean: number;
    }
  | {
      id: number;
      type: 'image_tx';
      source: ImageBufferData;
      params: MediaTransmissionParams;
    }
  | {
      id: number;
      type: 'video_tx';
      frames: VideoFrameData[];
      fps: number;
      params: MediaTransmissionParams;
    }
  | {
      id: number;
      type: 'video_acf';
      frames: VideoFrameData[];
      fps: number;
      params: VideoTemporalAcfParams;
    }
  | {
      id: number;
      type: 'video_noise';
      frames: VideoFrameData[];
      fps: number;
      params: VideoNoiseParams;
    }
  | {
      id: number;
      type: 'audio_tx';
      source: AudioBufferData;
      params: MediaTransmissionParams & { maxSamples?: number };
    };

self.onmessage = (e: MessageEvent<MultimediaWorkerRequest>) => {
  const req = e.data;
  try {
    if (req.type === 'audio_noise') {
      const result = applyAudioNoise(req.source, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'audio_acf') {
      const result = computeAudioAutocorrelation(req.samples, req.sampleRate, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'audio_freq_analysis') {
      const result = analyzeAudioFrequency(req.samples, req.sampleRate, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'spectrogram') {
      const result = computeSpectrogram(
        req.samples,
        req.sampleRate,
        req.fftSize,
        req.hopSize,
        req.windowType ?? 'hann',
      );
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'image_noise') {
      const result = applyImageNoise(req.source, req.distribution, req.noiseStd, req.seed, req.mean);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'image_tx') {
      const result = transmitImageOverAwgn(req.source, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'video_tx') {
      const result = transmitVideoFramesOverAwgn(req.frames, req.fps, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'video_acf') {
      const result = computeVideoTemporalAutocorrelation(req.frames, req.fps, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'video_noise') {
      const result = applyVideoNoiseComparison(req.frames, req.fps, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    } else if (req.type === 'audio_tx') {
      const result = transmitAudioOverAwgn(req.source, req.params);
      self.postMessage({ id: req.id, ok: true, result });
    }
  } catch (err) {
    self.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker processing failed',
    });
  }
};
