import {
  AcfNormalization,
  AutocorrelationResult,
  computeAutocorrelation,
  lagToFrequencyHz,
  lagToTimeMs,
  SymmetricAutocorrelationResult,
  toSymmetricAutocorrelation,
} from './autocorrelation';
import { qFunction, SeededRNG, uniformBoundsFromMoments } from './prng';
import {
  AmplitudeSpectrumResult,
  computeAmplitudeSpectrumDetailed,
  computeBandPower,
  computeWelchPsd,
  createWindow,
  extractSpectralPeaks,
  fftRadix2,
  SpectralPeak,
  WelchPsdResult,
  WindowType,
} from './psd';
import {
  computeNormalizedHistogram,
  computePearsonCorrelation,
  computeStatistics,
  HistogramBin,
  PdfCurvePoint,
  StatisticalSummary,
} from './statistics';
import { ConstellationStats, theoreticalSerAwgn } from './communication';
import { ModulationScheme, NoiseDistribution } from './index';

// ============================================================================
// PROCESSING LIMITS & ENGINEERING TARGETS
// ============================================================================
export const MEDIA_LIMITS = {
  audio: {
    maxBytes: 20 * 1024 * 1024, // 20 MB
    maxDurationSec: 8,
    maxSampleRate: 24000,
    maxSamples: 8 * 24000, // 192,000 mono samples
    acceptedExtensions: ['.wav', '.mp3', '.ogg', '.m4a', '.aac', '.webm'],
  },
  image: {
    maxBytes: 10 * 1024 * 1024, // 10 MB
    maxWidth: 1024,
    maxHeight: 1024,
    transmissionMaxWidth: 64,
    transmissionMaxHeight: 64,
    acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  },
  video: {
    maxBytes: 50 * 1024 * 1024, // 50 MB
    maxDurationSec: 10,
    maxFps: 15,
    maxFrames: 150,
    maxWidth: 320,
    maxHeight: 240,
    transmissionWidth: 48,
    transmissionHeight: 36,
    acceptedMimeTypes: ['video/mp4', 'video/webm'],
  },
  waveformMaxPlottedPoints: 2000,
} as const;

// ============================================================================
// 1. AUDIO SYNTHESIS, NOISE, WAV ENCODING & STFT SPECTROGRAM
// ============================================================================
export type SyntheticAudioPreset = 'harmonic' | 'speech_formant' | 'chirp' | 'nonperiodic_noise';

export interface AudioBufferData {
  samples: Float32Array; // Immutable mono normalized in [-1, 1]
  sampleRate: number;
  durationSec: number;
  label: string;
}

export interface AudioNoiseParams {
  distribution: NoiseDistribution;
  mean: number;
  noiseStd: number;
  correlated: boolean;
  correlationA: number;
  seed: number;
  maxSamples?: number;
  signalGain?: number;
  interferenceEnabled?: boolean;
  interferenceFreqHz?: number;
  interferenceAmp?: number;
  interferenceFreq2Hz?: number;
  interferenceAmp2?: number;
}

export interface AudioNoiseResult {
  cleanSamples: Float32Array;
  noisySamples: Float32Array;
  noiseOnly: Float32Array;
  interferenceOnly: Float32Array;
  sampleRate: number;
  durationSec: number;
  cleanStats: StatisticalSummary;
  noisyStats: StatisticalSummary;
  noiseStats: StatisticalSummary;
  noisePower: number;
  interferencePower: number;
  snrDb: number;
  expectedSnrDb: number;
  lag1Correlation: number;
  clippedCount: number;
  histogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
}

export function formatSnrDb(snrDb: number): string {
  if (snrDb === -Infinity) return '-Inf (Silence)';
  if (snrDb === Infinity) return '+Inf (Noiseless)';
  if (!Number.isFinite(snrDb)) return 'N/A';
  return snrDb.toFixed(2);
}

export interface SyntheticAudioOptions {
  fundamentalHz?: number;
  amplitude?: number;
}

/**
 * Generates deterministic synthetic mono audio signals for experimentation without uploads.
 */
export function generateSyntheticAudio(
  preset: SyntheticAudioPreset,
  sampleRate = 16000,
  durationSec = 2.0,
  seed = 101,
  options?: SyntheticAudioOptions,
): AudioBufferData {
  const clampedFs = Math.min(MEDIA_LIMITS.audio.maxSampleRate, Math.max(4000, Math.round(sampleRate)));
  const clampedDur = Math.min(MEDIA_LIMITS.audio.maxDurationSec, Math.max(0.25, durationSec));
  const length = Math.min(MEDIA_LIMITS.audio.maxSamples, Math.round(clampedFs * clampedDur));
  const samples = new Float32Array(length);
  const rng = new SeededRNG(seed);
  const nyquist = clampedFs * 0.45;
  const amp = Math.max(0, Math.min(1.0, options?.amplitude ?? 1.0));
  const defaultF0 = preset === 'speech_formant' ? 140 : preset === 'chirp' ? 180 : 220;
  const baseF0 = Math.max(50, Math.min(nyquist * 0.6, options?.fundamentalHz ?? defaultF0));

  for (let i = 0; i < length; i++) {
    const t = i / clampedFs;
    let val = 0;
    if (preset === 'harmonic') {
      // Musical harmonic stack (f0 + 2*f0 + 3*f0)
      val =
        0.52 * Math.sin(2 * Math.PI * baseF0 * t) +
        0.26 * Math.sin(2 * Math.PI * Math.min(nyquist, baseF0 * 2) * t + 0.3) +
        0.12 * Math.sin(2 * Math.PI * Math.min(nyquist, baseF0 * 3) * t + 0.8);
    } else if (preset === 'speech_formant') {
      // Glottal pulse train modulated by vocal formant resonances
      const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.2 * t);
      const glottal =
        Math.sin(2 * Math.PI * baseF0 * t) +
        0.6 * Math.sin(2 * Math.PI * Math.min(nyquist, baseF0 * 2) * t);
      const formantScale = baseF0 / 140;
      const formant =
        0.45 * Math.sin(2 * Math.PI * Math.min(nyquist, 560 * formantScale) * t) +
        0.25 * Math.sin(2 * Math.PI * Math.min(nyquist, 1400 * formantScale) * t);
      val = Math.max(-0.95, Math.min(0.95, 0.48 * env * (0.55 * glottal + 0.45 * formant)));
    } else if (preset === 'chirp') {
      // Linear frequency sweep from f0 up to min(nyquist, max(f0 * 4, 1800))
      const f0 = baseF0;
      const f1 = Math.min(nyquist, Math.max(f0 * 4, 1800));
      const k = (f1 - f0) / clampedDur;
      const phase = 2 * Math.PI * (f0 * t + 0.5 * k * t * t);
      val = 0.72 * Math.sin(phase);
    } else {
      // Nonperiodic colored transient burst + broadband stochastic texture
      const burst = Math.exp(-Math.pow((t - clampedDur * 0.45) / (clampedDur * 0.14), 2));
      val = Math.max(-0.95, Math.min(0.95, (0.25 + 0.55 * burst) * rng.gaussian(0, 0.55)));
    }
    samples[i] = Math.max(-0.98, Math.min(0.98, val * amp));
  }

  return {
    samples,
    sampleRate: clampedFs,
    durationSec: length / clampedFs,
    label: `Synthetic ${preset.replace('_', ' ')}`,
  };
}

/**
 * Adds deterministic temporal Gaussian, Uniform, or AR(1)-correlated noise
 * (plus optional narrowband sinusoidal interference) to an immutable audio buffer
 * without mutating the source array.
 */
export function applyAudioNoise(
  source: AudioBufferData,
  params: AudioNoiseParams,
): AudioNoiseResult {
  const {
    distribution,
    mean,
    noiseStd,
    correlated,
    correlationA,
    seed,
    maxSamples,
    signalGain = 1.0,
    interferenceEnabled = false,
    interferenceFreqHz = 1200,
    interferenceAmp = 0,
    interferenceFreq2Hz = 0,
    interferenceAmp2 = 0,
  } = params;
  const limit = Math.max(
    1,
    Math.min(source.samples.length, maxSamples ?? MEDIA_LIMITS.audio.maxSamples),
  );
  const cleanSamples = source.samples.slice(0, limit);
  if (signalGain !== 1.0) {
    for (let i = 0; i < limit; i++) {
      cleanSamples[i] = Math.max(-1.0, Math.min(1.0, cleanSamples[i] * signalGain));
    }
  }
  const noisySamples = new Float32Array(limit);
  const noiseOnly = new Float32Array(limit);
  const interferenceOnly = new Float32Array(limit);
  const rng = new SeededRNG(seed);

  const safeStd = Math.max(0, noiseStd);
  const clampedA = Math.max(-0.95, Math.min(0.95, correlationA));
  const targetVar = safeStd * safeStd;
  const innovStd = correlated ? Math.sqrt(targetVar * (1 - clampedA * clampedA)) : safeStd;
  let prev = correlated ? rng.gaussian(0, safeStd) : 0;
  const { a: uMin, b: uMax } = uniformBoundsFromMoments(mean, targetVar);

  const nyquist = source.sampleRate * 0.49;
  const f1 = Math.max(20, Math.min(nyquist, interferenceFreqHz));
  const a1 = interferenceEnabled ? Math.max(0, interferenceAmp) : 0;
  const f2 = Math.max(20, Math.min(nyquist, interferenceFreq2Hz));
  const a2 = interferenceEnabled && interferenceAmp2 > 0 ? Math.max(0, interferenceAmp2) : 0;

  let cleanPowerSum = 0;
  let noisePowerSum = 0;
  let interferencePowerSum = 0;
  let totalDisturbancePowerSum = 0;
  let clippedCount = 0;

  for (let i = 0; i < limit; i++) {
    let nVal: number;
    if (correlated) {
      const innov =
        distribution === 'gaussian'
          ? rng.gaussian(0, innovStd)
          : rng.uniform(-Math.sqrt(3) * innovStd, Math.sqrt(3) * innovStd);
      const zeroMeanAr = clampedA * prev + innov;
      prev = zeroMeanAr;
      nVal = mean + zeroMeanAr;
    } else {
      nVal = distribution === 'gaussian' ? rng.gaussian(mean, safeStd) : rng.uniform(uMin, uMax);
    }

    let tone = 0;
    if (a1 > 0 || a2 > 0) {
      const t = i / source.sampleRate;
      if (a1 > 0) tone += a1 * Math.sin(2 * Math.PI * f1 * t);
      if (a2 > 0) tone += a2 * Math.sin(2 * Math.PI * f2 * t + 0.4);
    }

    noiseOnly[i] = nVal;
    interferenceOnly[i] = tone;
    const disturbance = nVal + tone;
    const mixed = cleanSamples[i] + disturbance;
    if (mixed < -1.0 || mixed > 1.0) {
      clippedCount++;
    }
    noisySamples[i] = Math.max(-1.0, Math.min(1.0, mixed));
    cleanPowerSum += cleanSamples[i] * cleanSamples[i];
    noisePowerSum += nVal * nVal;
    interferencePowerSum += tone * tone;
    totalDisturbancePowerSum += disturbance * disturbance;
  }

  const cleanArr = Array.from(cleanSamples);
  const noisyArr = Array.from(noisySamples);
  const noiseArr = Array.from(noiseOnly);

  const cleanStats = computeStatistics(cleanArr);
  const noisyStats = computeStatistics(noisyArr);
  const noiseStats = computeStatistics(noiseArr);

  const cleanPower = cleanPowerSum / limit;
  const noisePower = noisePowerSum / limit;
  const interferencePower = interferencePowerSum / limit;
  const measuredDisturbancePower = totalDisturbancePowerSum / limit;
  const expectedDisturbancePower = mean * mean + targetVar + 0.5 * a1 * a1 + 0.5 * a2 * a2;

  const snrDb =
    cleanPower <= 1e-12
      ? -Infinity
      : measuredDisturbancePower <= 1e-12
        ? Infinity
        : 10 * Math.log10(cleanPower / measuredDisturbancePower);

  const expectedSnrDb =
    cleanPower <= 1e-12
      ? -Infinity
      : expectedDisturbancePower <= 1e-12
        ? Infinity
        : 10 * Math.log10(cleanPower / expectedDisturbancePower);

  let cov1 = 0;
  let denom = 0;
  for (let i = 0; i < limit; i++) {
    const d = noiseOnly[i] - noiseStats.sampleMean;
    denom += d * d;
    if (i > 0) {
      cov1 += d * (noiseOnly[i - 1] - noiseStats.sampleMean);
    }
  }
  const lag1Correlation = denom > 1e-12 ? cov1 / denom : 0;

  const histDist: NoiseDistribution = correlated ? 'gaussian' : distribution;
  const histogram = computeNormalizedHistogram(
    noiseArr,
    28,
    histDist,
    mean,
    Math.max(targetVar, 1e-6),
  );

  return {
    cleanSamples,
    noisySamples,
    noiseOnly,
    interferenceOnly,
    sampleRate: source.sampleRate,
    durationSec: limit / source.sampleRate,
    cleanStats,
    noisyStats,
    noiseStats,
    noisePower,
    interferencePower,
    snrDb,
    expectedSnrDb,
    lag1Correlation,
    clippedCount,
    histogram,
  };
}

/**
 * Downsamples a waveform to at most maxPoints (default 2,000) using min/max bucket extrema
 * so sharp stochastic spikes remain visible without overloading SVG DOM nodes.
 */
export function decimateWaveformPoints(
  samples: ArrayLike<number>,
  sampleRate: number,
  maxPoints: number = MEDIA_LIMITS.waveformMaxPlottedPoints,
): { x: number; y: number }[] {
  const n = samples.length;
  if (n === 0) return [];
  if (n <= maxPoints) {
    const out = new Array<{ x: number; y: number }>(n);
    for (let i = 0; i < n; i++) {
      out[i] = { x: i / sampleRate, y: samples[i] };
    }
    return out;
  }

  const buckets = Math.max(1, Math.floor(maxPoints / 2));
  const step = n / buckets;
  const out: { x: number; y: number }[] = [];

  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(n, Math.floor((b + 1) * step));
    if (start >= end) continue;
    let minIdx = start;
    let maxIdx = start;
    let minVal = samples[start];
    let maxVal = samples[start];
    for (let i = start + 1; i < end; i++) {
      const v = samples[i];
      if (v < minVal) {
        minVal = v;
        minIdx = i;
      }
      if (v > maxVal) {
        maxVal = v;
        maxIdx = i;
      }
    }
    if (minIdx <= maxIdx) {
      out.push({ x: minIdx / sampleRate, y: minVal });
      if (maxIdx !== minIdx) out.push({ x: maxIdx / sampleRate, y: maxVal });
    } else {
      out.push({ x: maxIdx / sampleRate, y: maxVal });
      out.push({ x: minIdx / sampleRate, y: minVal });
    }
  }
  return out;
}

/**
 * Encodes a mono [-1, 1] Float32Array into standard 16-bit PCM RIFF/WAVE bytes.
 */
export function encodeWavBytes(samples: ArrayLike<number>, sampleRate: number): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, Math.round(sampleRate), true);
  view.setUint32(28, Math.round(sampleRate) * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const pcm = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(44 + i * 2, pcm, true);
  }

  return new Uint8Array(buffer);
}

export interface SpectrogramResult {
  numFrames: number;
  numBins: number;
  sampleRate: number;
  fftSize: number;
  hopSize: number;
  df: number;
  timeStepSec: number;
  windowType: WindowType;
  timesSec: Float32Array;
  freqsHz: Float32Array;
  magnitudesDb: Float32Array; // Row-major: frame * numBins + bin
  minDb: number;
  maxDb: number;
}

/**
 * Computes STFT Spectrogram using selectable windowing (Hann or Rectangular)
 * and Cooley-Tukey Radix-2 FFT.
 */
export function computeSpectrogram(
  samples: ArrayLike<number>,
  sampleRate: number,
  fftSize = 256,
  hopSize = 128,
  windowType: WindowType = 'hann',
): SpectrogramResult {
  const safeFs = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 1;
  // Ensure fftSize is a power of 2
  let nfft = 64;
  while (nfft * 2 <= fftSize) nfft *= 2;
  const hop = Math.min(nfft - 1, Math.max(16, Math.round(hopSize)));
  const n = samples.length;
  const numBins = nfft / 2 + 1;
  const numFrames = n >= nfft ? Math.floor((n - nfft) / hop) + 1 : 1;

  // Cap frames for rendering responsiveness if very long
  const frameStride = numFrames > 320 ? Math.ceil(numFrames / 320) : 1;
  const keptFrames = Math.ceil(numFrames / frameStride);

  const win = createWindow(nfft, windowType);
  let winSum = 0;
  for (let i = 0; i < nfft; i++) {
    winSum += win[i];
  }

  const timesSec = new Float32Array(keptFrames);
  const freqsHz = new Float32Array(numBins);
  for (let b = 0; b < numBins; b++) {
    freqsHz[b] = (b * safeFs) / nfft;
  }

  const magnitudesDb = new Float32Array(keptFrames * numBins);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  let minDb = Infinity;
  let maxDb = -Infinity;

  for (let kf = 0; kf < keptFrames; kf++) {
    const fIdx = kf * frameStride;
    const start = fIdx * hop;
    timesSec[kf] = (start + nfft / 2) / safeFs;

    for (let i = 0; i < nfft; i++) {
      const s = start + i < n ? samples[start + i] : 0;
      re[i] = s * win[i];
      im[i] = 0;
    }
    fftRadix2(re, im);

    for (let b = 0; b < numBins; b++) {
      const mag = Math.hypot(re[b], im[b]);
      const scale = b === 0 || b === numBins - 1 ? 1 : 2;
      const normMag = (scale * mag) / Math.max(winSum, 1e-9);
      const db = 20 * Math.log10(Math.max(normMag, 1e-6));
      magnitudesDb[kf * numBins + b] = db;
      if (db < minDb) minDb = db;
      if (db > maxDb) maxDb = db;
    }
  }

  const effHop = hop * frameStride;
  return {
    numFrames: keptFrames,
    numBins,
    sampleRate: safeFs,
    fftSize: nfft,
    hopSize: effHop,
    df: safeFs / nfft,
    timeStepSec: effHop / safeFs,
    windowType,
    timesSec,
    freqsHz,
    magnitudesDb,
    minDb: Number.isFinite(minDb) ? minDb : -120,
    maxDb: Number.isFinite(maxDb) ? maxDb : -120,
  };
}

export interface AudioFrequencyAnalysisParams {
  nperseg: number;
  overlapRatio: number;
  windowType: WindowType;
  fftSize: number;
  bandMinHz?: number;
  bandMaxHz?: number;
}

export interface AudioFrequencyAnalysisResult {
  sampleRate: number;
  analyzedLength: number;
  durationSec: number;
  signalRms: number;
  signalVariance: number;
  amplitudeSpectrum: AmplitudeSpectrumResult;
  welchPsd: WelchPsdResult;
  spectrogram: SpectrogramResult;
  bandMinHz: number;
  bandMaxHz: number;
  bandPower: number;
  bandPowerSharePct: number;
  spectralCentroidHz: number;
  topPeaks: SpectralPeak[];
}

/**
 * Runs complete frequency-domain analysis on actual mono audio samples:
 * - Single-sided Amplitude Spectrum |X(f)| (FS)
 * - Welch Power Spectral Density (FS^2/Hz & dB/Hz)
 * - STFT Time-Frequency Spectrogram
 * - Parseval variance check, band-power integration, spectral centroid & top peaks
 */
export function analyzeAudioFrequency(
  samples: ArrayLike<number>,
  sampleRate: number,
  params: AudioFrequencyAnalysisParams,
): AudioFrequencyAnalysisResult {
  const safeFs = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 16000;
  const n = samples.length;
  const nyquist = safeFs / 2;
  const bandMinHz = Math.max(0, Math.min(nyquist, params.bandMinHz ?? 0));
  const bandMaxHz = Math.max(bandMinHz, Math.min(nyquist, params.bandMaxHz ?? nyquist));

  let sum = 0;
  let sqSum = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    sum += v;
    sqSum += v * v;
  }
  const mean = n > 0 ? sum / n : 0;
  let acSqSum = 0;
  for (let i = 0; i < n; i++) {
    const d = samples[i] - mean;
    acSqSum += d * d;
  }
  const signalRms = n > 0 ? Math.sqrt(sqSum / n) : 0;
  const signalVariance = n > 1 ? acSqSum / (n - 1) : 0;

  const welchPsd = computeWelchPsd(
    samples,
    safeFs,
    params.nperseg,
    params.overlapRatio,
    undefined,
    params.windowType,
  );
  const amplitudeSpectrum = computeAmplitudeSpectrumDetailed(
    samples,
    safeFs,
    params.fftSize,
    params.windowType,
  );

  // Use STFT FFT size >= 64 and hop derived from (1 - overlapRatio)
  const stftFft = Math.max(64, Math.min(2048, params.fftSize));
  const clampedOverlap = Math.max(0, Math.min(0.9, params.overlapRatio));
  const stftHop = Math.max(16, Math.round(stftFft * (1 - clampedOverlap)));
  const spectrogram = computeSpectrogram(samples, safeFs, stftFft, stftHop, params.windowType);

  const bandPower = computeBandPower(welchPsd.points, welchPsd.df, bandMinHz, bandMaxHz);
  const bandPowerSharePct =
    welchPsd.totalIntegratedPower > 1e-15
      ? (bandPower / welchPsd.totalIntegratedPower) * 100
      : 0;

  let weightedFreqSum = 0;
  let psdSum = 0;
  for (const pt of welchPsd.points) {
    weightedFreqSum += pt.freq * pt.psd;
    psdSum += pt.psd;
  }
  const spectralCentroidHz = psdSum > 1e-18 ? weightedFreqSum / psdSum : 0;
  const topPeaks = extractSpectralPeaks(welchPsd.points, 5, 2);

  return {
    sampleRate: safeFs,
    analyzedLength: n,
    durationSec: safeFs > 0 ? n / safeFs : 0,
    signalRms,
    signalVariance,
    amplitudeSpectrum,
    welchPsd,
    spectrogram,
    bandMinHz,
    bandMaxHz,
    bandPower,
    bandPowerSharePct,
    spectralCentroidHz,
    topPeaks,
  };
}

export interface AudioAcfPeak {
  lag: number;
  timeMs: number;
  frequencyHz: number;
  normalizedAcf: number;
  rawAcf: number;
  prominence: number;
}

export interface PitchEstimateResult {
  reliable: boolean;
  reason: string;
  fundamentalLag: number | null;
  fundamentalPeriodMs: number | null;
  estimatedFreqHz: number | null;
  peakNormalizedAcf: number | null;
  peaks: AudioAcfPeak[];
  confidenceBound95: number;
}

export interface AudioAutocorrelationParams {
  maxLag: number;
  normalization: AcfNormalization;
  theoreticalA?: number;
  minPitchHz?: number;
  maxPitchHz?: number;
}

export interface AudioAutocorrelationResult {
  sampleRate: number;
  analyzedLength: number;
  durationSec: number;
  maxLag: number;
  normalization: AcfNormalization;
  signalRms: number;
  signalVariance: number;
  acf: AutocorrelationResult;
  symmetric: SymmetricAutocorrelationResult;
  pitch: PitchEstimateResult;
}

/**
 * Estimates periodicity and fundamental pitch from normalized autocorrelation peaks,
 * refusing to force an estimate for silence, constant signals, insufficient samples,
 * monotonic AR(1) decay, or broadband/non-stationary waveforms.
 */
export function estimatePitchFromAcf(
  acf: AutocorrelationResult,
  sampleRate: number,
  analyzedLength: number,
  signalVariance: number,
  minPitchHz = 50,
  maxPitchHz = 1200,
): PitchEstimateResult {
  const bound = acf.confidenceBound95;

  if (analyzedLength < 64) {
    return {
      reliable: false,
      reason: `Window too short (${analyzedLength} samples) for reliable pitch periodicity estimation.`,
      fundamentalLag: null,
      fundamentalPeriodMs: null,
      estimatedFreqHz: null,
      peakNormalizedAcf: null,
      peaks: [],
      confidenceBound95: bound,
    };
  }

  if (signalVariance <= 1e-12) {
    return {
      reliable: false,
      reason: 'Signal is silent or constant (zero AC variance); periodicity and pitch are undefined.',
      fundamentalLag: null,
      fundamentalPeriodMs: null,
      estimatedFreqHz: null,
      peakNormalizedAcf: null,
      peaks: [],
      confidenceBound95: bound,
    };
  }

  const maxAvailLag = acf.lags[acf.lags.length - 1] ?? 0;
  const minLag = Math.max(2, Math.floor(sampleRate / Math.max(100, maxPitchHz)));
  const maxSearchLag = Math.min(maxAvailLag - 1, Math.ceil(sampleRate / Math.max(20, minPitchHz)));

  if (maxSearchLag <= minLag + 1) {
    return {
      reliable: false,
      reason: `Max lag (${maxAvailLag} samples = ${lagToTimeMs(maxAvailLag, sampleRate).toFixed(2)} ms) is too short to resolve ${minPitchHz}–${maxPitchHz} Hz periodicity.`,
      fundamentalLag: null,
      fundamentalPeriodMs: null,
      estimatedFreqHz: null,
      peakNormalizedAcf: null,
      peaks: [],
      confidenceBound95: bound,
    };
  }

  const minStrength = Math.max(0.25, bound * 3);
  const minProminence = 0.15;

  let runningMin = 1.0;
  for (let k = 1; k < minLag; k++) {
    runningMin = Math.min(runningMin, acf.normalized[k]);
  }

  const candidates: AudioAcfPeak[] = [];
  for (let k = minLag; k <= maxSearchLag; k++) {
    const cur = acf.normalized[k];
    runningMin = Math.min(runningMin, cur);
    const prev = acf.normalized[k - 1];
    const next = acf.normalized[k + 1];
    if (cur > prev && cur >= next) {
      const prominence = cur - runningMin;
      if (cur >= Math.max(0.12, bound * 2.5) && prominence >= minProminence) {
        const freq = lagToFrequencyHz(k, sampleRate);
        if (freq !== null) {
          candidates.push({
            lag: k,
            timeMs: lagToTimeMs(k, sampleRate),
            frequencyHz: freq,
            normalizedAcf: cur,
            rawAcf: acf.raw[k],
            prominence,
          });
        }
      }
      runningMin = cur;
    }
  }

  const sortedByStrength = [...candidates].sort((a, b) => b.normalizedAcf - a.normalizedAcf);
  const strongest = sortedByStrength[0] ?? null;

  if (!strongest || strongest.normalizedAcf < minStrength) {
    const maxNonZeroRho =
      strongest?.normalizedAcf ??
      Math.max(...acf.normalized.slice(minLag, maxSearchLag + 1).map((v) => v));
    return {
      reliable: false,
      reason: `No dominant periodic peak exceeds reliability threshold (max rho = ${Number.isFinite(maxNonZeroRho) ? maxNonZeroRho.toFixed(3) : '0.000'}, threshold = ${minStrength.toFixed(3)}); signal behaves as broadband, AR(1) monotonic, or non-stationary audio.`,
      fundamentalLag: null,
      fundamentalPeriodMs: null,
      estimatedFreqHz: null,
      peakNormalizedAcf: null,
      peaks: sortedByStrength.slice(0, 6),
      confidenceBound95: bound,
    };
  }

  // Prefer the earliest lag peak achieving at least 85% of the strongest peak to avoid octave-doubling
  const fundamentalCutoff = Math.max(minStrength, 0.85 * strongest.normalizedAcf);
  const fundamentalPeak =
    candidates.find((p) => p.normalizedAcf >= fundamentalCutoff) ?? strongest;

  // Keep up to 6 peaks sorted by lag so harmonics T0, 2*T0, 3*T0 appear cleanly for inspection
  const peaks = [...candidates]
    .sort((a, b) => b.normalizedAcf - a.normalizedAcf)
    .slice(0, 6)
    .sort((a, b) => a.lag - b.lag);

  return {
    reliable: true,
    reason: `Detected periodic repetition at lag k = ${fundamentalPeak.lag} samples (${fundamentalPeak.timeMs.toFixed(2)} ms -> ${fundamentalPeak.frequencyHz.toFixed(1)} Hz, rho = ${fundamentalPeak.normalizedAcf.toFixed(3)}).`,
    fundamentalLag: fundamentalPeak.lag,
    fundamentalPeriodMs: fundamentalPeak.timeMs,
    estimatedFreqHz: fundamentalPeak.frequencyHz,
    peakNormalizedAcf: fundamentalPeak.normalizedAcf,
    peaks,
    confidenceBound95: bound,
  };
}

/**
 * Computes non-negative & symmetric two-sided autocorrelation and pitch periodicity metrics
 * for an immutable mono audio sample buffer.
 */
export function computeAudioAutocorrelation(
  samples: ArrayLike<number>,
  sampleRate: number,
  params: AudioAutocorrelationParams,
): AudioAutocorrelationResult {
  const n = samples.length;
  const maxLag = Math.max(1, Math.min(Math.round(params.maxLag), Math.max(1, n - 1)));
  const acf = computeAutocorrelation(
    samples,
    maxLag,
    params.normalization,
    params.theoreticalA ?? 0,
  );
  const symmetric = toSymmetricAutocorrelation(acf);

  let sqSum = 0;
  for (let i = 0; i < n; i++) sqSum += samples[i] * samples[i];
  const signalRms = n > 0 ? Math.sqrt(sqSum / n) : 0;
  const signalVariance = acf.r0;

  const pitch = estimatePitchFromAcf(
    acf,
    sampleRate,
    n,
    signalVariance,
    params.minPitchHz ?? 50,
    params.maxPitchHz ?? 1200,
  );

  return {
    sampleRate,
    analyzedLength: n,
    durationSec: sampleRate > 0 ? n / sampleRate : 0,
    maxLag: acf.lags[acf.lags.length - 1] ?? 0,
    normalization: params.normalization,
    signalRms,
    signalVariance,
    acf,
    symmetric,
    pitch,
  };
}

// ============================================================================
// 2. SPATIAL IMAGE NOISE & QUALITY METRICS (MSE, PSNR, SNR)
// ============================================================================
export type SyntheticImagePreset =
  | 'calibration_chart'
  | 'step_wedge'
  | 'zone_plate'
  | 'constant_gray';

export interface ImageBufferData {
  width: number;
  height: number;
  rgba: Uint8ClampedArray; // Immutable RGBA [0..255]
  label: string;
}

export interface ImageQualityMetrics {
  mse: number; // Mean Squared Error across RGB channels [0..255^2]
  rmse: number;
  psnrDb: number; // 10 * log10(255^2 / MSE)
  snrDb: number; // 10 * log10(signalPower / MSE)
}

export interface ImageNoiseResult {
  noisyRgba: Uint8ClampedArray;
  width: number;
  height: number;
  originalLumaStats: StatisticalSummary;
  noisyLumaStats: StatisticalSummary;
  intendedNoiseStats: StatisticalSummary;
  measuredNoiseStats: StatisticalSummary;
  clippedChannelCount: number;
  totalChannels: number;
  quality: ImageQualityMetrics;
  originalLumaHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  lumaHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  noiseHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
}

export function formatPsnrDb(psnrDb: number): string {
  if (psnrDb === Infinity) return '+Inf (Identical / Zero MSE)';
  if (!Number.isFinite(psnrDb)) return 'N/A';
  return psnrDb.toFixed(2);
}

export function formatImageSnrDb(snrDb: number): string {
  if (snrDb === Infinity) return '+Inf (Zero Noise)';
  if (snrDb === -Infinity) return '-Inf (Zero Signal Power)';
  if (Number.isNaN(snrDb)) return 'Undefined (0/0)';
  if (!Number.isFinite(snrDb)) return 'N/A';
  return snrDb.toFixed(2);
}

/**
 * Generates a synthetic calibrated 2D test image so users can experiment
 * immediately without uploading a file.
 */
export function generateSyntheticTestImage(
  width = 256,
  height = 256,
  preset: SyntheticImagePreset = 'calibration_chart',
): ImageBufferData {
  const w = Math.min(MEDIA_LIMITS.image.maxWidth, Math.max(16, Math.round(width)));
  const h = Math.min(MEDIA_LIMITS.image.maxHeight, Math.max(16, Math.round(height)));
  const rgba = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      let red = 128;
      let green = 128;
      let blue = 128;

      if (preset === 'calibration_chart') {
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const r = Math.hypot(dx, dy);
        const ring = r < 0.34 && r > 0.24 ? 55 : 0;
        const checker = (Math.floor(nx * 8) + Math.floor(ny * 8)) % 2 === 0 ? 18 : -18;
        red = Math.max(0, Math.min(255, Math.round(40 + 170 * nx + ring + checker)));
        green = Math.max(0, Math.min(255, Math.round(55 + 150 * ny + ring * 0.7)));
        blue = Math.max(0, Math.min(255, Math.round(90 + 120 * (1 - nx) + (r < 0.14 ? 85 : 0))));
      } else if (preset === 'step_wedge') {
        // 8-step discrete luminance bars on top half, continuous RGB ramp on bottom half
        if (ny < 0.55) {
          const step = Math.floor(nx * 8);
          const v = Math.round((step / 7) * 255);
          red = v;
          green = v;
          blue = v;
        } else {
          red = Math.round(255 * nx);
          green = Math.round(255 * (1 - Math.abs(nx - 0.5) * 2));
          blue = Math.round(255 * (1 - nx));
        }
      } else if (preset === 'zone_plate') {
        // 2D radial chirp spatial frequency pattern
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const r2 = dx * dx + dy * dy;
        const wave = 0.5 + 0.5 * Math.cos(140 * Math.PI * r2);
        const base = Math.round(30 + 195 * wave);
        red = Math.min(255, Math.round(base * (0.85 + 0.15 * nx)));
        green = base;
        blue = Math.min(255, Math.round(base * (0.85 + 0.15 * (1 - ny))));
      } else {
        // Constant 128 mid-gray reference for isolated noise distribution verification
        red = 128;
        green = 128;
        blue = 128;
      }

      rgba[idx] = red;
      rgba[idx + 1] = green;
      rgba[idx + 2] = blue;
      rgba[idx + 3] = 255;
    }
  }

  const labelMap: Record<SyntheticImagePreset, string> = {
    calibration_chart: 'Synthetic Calibration Chart',
    step_wedge: 'Synthetic Luminance Step Wedge',
    zone_plate: 'Synthetic 2D Spatial Zone Plate',
    constant_gray: 'Constant Mid-Gray (128) Reference',
  };

  return { width: w, height: h, rgba, label: labelMap[preset] };
}

/** Computes RGB luminance array [0..255] via ITU-R BT.601 weights */
export function extractLuminance(rgba: ArrayLike<number>): number[] {
  const numPixels = Math.floor(rgba.length / 4);
  const luma = new Array<number>(numPixels);
  for (let i = 0; i < numPixels; i++) {
    const o = i * 4;
    luma[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  return luma;
}

/** Computes exact RGB MSE, RMSE, PSNR (MAX=255), and SNR between two RGBA buffers */
export function computeImageQualityMetrics(
  originalRgba: ArrayLike<number>,
  processedRgba: ArrayLike<number>,
): ImageQualityMetrics {
  const numPixels = Math.min(Math.floor(originalRgba.length / 4), Math.floor(processedRgba.length / 4));
  if (numPixels === 0) {
    return { mse: 0, rmse: 0, psnrDb: Infinity, snrDb: NaN };
  }

  let errSqSum = 0;
  let sigSqSum = 0;
  const totalChannels = numPixels * 3;

  for (let i = 0; i < numPixels; i++) {
    const o = i * 4;
    for (let c = 0; c < 3; c++) {
      const orig = originalRgba[o + c];
      const proc = processedRgba[o + c];
      const diff = proc - orig;
      errSqSum += diff * diff;
      sigSqSum += orig * orig;
    }
  }

  const mse = errSqSum / totalChannels;
  const rmse = Math.sqrt(mse);
  const sigPower = sigSqSum / totalChannels;

  if (mse <= 1e-12) {
    return {
      mse,
      rmse,
      psnrDb: Infinity,
      snrDb: sigPower <= 1e-12 ? NaN : Infinity,
    };
  }

  const psnrDb = 10 * Math.log10((255 * 255) / mse);
  const snrDb = sigPower <= 1e-12 ? -Infinity : 10 * Math.log10(sigPower / mse);

  return { mse, rmse, psnrDb, snrDb };
}

/**
 * Applies independent 2D spatial noise (Gaussian or Uniform in [0..255] pixel scale)
 * across RGB channels while preserving alpha and never mutating the source buffer.
 */
export function applyImageNoise(
  source: ImageBufferData,
  distribution: NoiseDistribution,
  noiseStd: number,
  seed: number,
  mean = 0,
): ImageNoiseResult {
  if (
    !source ||
    source.width <= 0 ||
    source.height <= 0 ||
    source.rgba.length < source.width * source.height * 4
  ) {
    throw new Error('Invalid image buffer dimensions or RGBA payload.');
  }

  const numPixels = source.width * source.height;
  const totalChannels = numPixels * 3;
  const noisyRgba = new Uint8ClampedArray(numPixels * 4);
  const rng = new SeededRNG(seed);
  const safeStd = Math.max(0, noiseStd);
  const targetVar = safeStd * safeStd;
  const { a: uMin, b: uMax } = uniformBoundsFromMoments(mean, targetVar);

  const intendedNoise = new Array<number>(totalChannels);
  const realizedNoise = new Array<number>(totalChannels);
  let clippedChannelCount = 0;

  for (let i = 0; i < numPixels; i++) {
    const o = i * 4;
    for (let c = 0; c < 3; c++) {
      const nVal =
        distribution === 'gaussian' ? rng.gaussian(mean, safeStd) : rng.uniform(uMin, uMax);
      const raw = source.rgba[o + c] + nVal;
      const rounded = Math.round(raw);
      if (rounded < 0 || rounded > 255) {
        clippedChannelCount++;
      }
      const clamped = Math.max(0, Math.min(255, rounded));
      noisyRgba[o + c] = clamped;
      intendedNoise[i * 3 + c] = nVal;
      realizedNoise[i * 3 + c] = clamped - source.rgba[o + c];
    }
    noisyRgba[o + 3] = source.rgba[o + 3];
  }

  const origLuma = extractLuminance(source.rgba);
  const noisyLuma = extractLuminance(noisyRgba);

  const originalLumaStats = computeStatistics(origLuma);
  const noisyLumaStats = computeStatistics(noisyLuma);
  const intendedNoiseStats = computeStatistics(intendedNoise);
  const measuredNoiseStats = computeStatistics(realizedNoise);
  const quality = computeImageQualityMetrics(source.rgba, noisyRgba);

  const originalLumaHistogram = computeNormalizedHistogram(
    origLuma,
    32,
    'gaussian',
    originalLumaStats.sampleMean,
    Math.max(originalLumaStats.unbiasedVariance, 1e-4),
    [0, 255],
  );
  const lumaHistogram = computeNormalizedHistogram(
    noisyLuma,
    32,
    'gaussian',
    noisyLumaStats.sampleMean,
    Math.max(noisyLumaStats.unbiasedVariance, 1e-4),
    [0, 255],
  );
  const noiseHistogram = computeNormalizedHistogram(
    realizedNoise,
    28,
    distribution,
    mean,
    Math.max(targetVar, 1e-4),
  );

  return {
    noisyRgba,
    width: source.width,
    height: source.height,
    originalLumaStats,
    noisyLumaStats,
    intendedNoiseStats,
    measuredNoiseStats,
    clippedChannelCount,
    totalChannels,
    quality,
    originalLumaHistogram,
    lumaHistogram,
    noiseHistogram,
  };
}

// ============================================================================
// 3. DIGITAL BITSTREAM TRANSMISSION OVER SIMULATED AWGN (IMAGE & VIDEO)
// ============================================================================
export interface MediaTransmissionParams {
  modulation: ModulationScheme;
  snrDb: number;
  seed: number;
  maxConstellationPoints?: number;
}

export interface ByteTransmissionResult {
  txBytes: Uint8ClampedArray;
  rxBytes: Uint8ClampedArray;
  totalBits: number;
  numSymbols: number;
  bitErrors: number;
  symbolErrors: number;
  empiricalBer: number;
  theoreticalBer: number;
  empiricalSer: number;
  theoreticalSer: number;
  noiseVariancePerDim: number;
  signalPower: number;
  noisePower: number;
  measuredNoiseVarPerDim: number;
  constellationStats: ConstellationStats;
  txBitsPreview: number[];
  rxBitsPreview: number[];
  constellation: { i: number; q: number; txI: number; txQ: number; hasError: boolean }[];
}

/** Converts bytes to MSB-first binary array [0/1] */
export function bytesToBits(bytes: ArrayLike<number>): Uint8Array {
  const bits = new Uint8Array(bytes.length * 8);
  for (let b = 0; b < bytes.length; b++) {
    const val = bytes[b] & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      bits[b * 8 + bit] = (val >> (7 - bit)) & 1;
    }
  }
  return bits;
}

/** Reconstructs bytes from MSB-first binary array [0/1] */
export function bitsToBytes(bits: ArrayLike<number>): Uint8ClampedArray {
  const byteLen = Math.floor(bits.length / 8);
  const out = new Uint8ClampedArray(byteLen);
  for (let b = 0; b < byteLen; b++) {
    let acc = 0;
    for (let bit = 0; bit < 8; bit++) {
      acc = (acc << 1) | (bits[b * 8 + bit] ? 1 : 0);
    }
    out[b] = acc;
  }
  return out;
}

/**
 * Simulates coherent BPSK or Gray-QPSK transmission of an arbitrary byte array
 * over an AWGN channel calibrated by Eb/N0 (dB).
 */
export function transmitBytesOverAwgn(
  sourceBytes: ArrayLike<number>,
  params: MediaTransmissionParams,
): ByteTransmissionResult {
  const { modulation, snrDb, seed, maxConstellationPoints = 320 } = params;
  const txBytes = new Uint8ClampedArray(sourceBytes.length);
  for (let i = 0; i < sourceBytes.length; i++) txBytes[i] = sourceBytes[i];

  const txBits = bytesToBits(txBytes);
  const totalBits = txBits.length;
  const rxBits = new Uint8Array(totalBits);

  const ebN0Linear = Math.pow(10, snrDb / 10);
  const noiseVariancePerDim = 1 / (2 * ebN0Linear);
  const noiseStd = Math.sqrt(noiseVariancePerDim);
  const rng = new SeededRNG(seed);

  const constellation: { i: number; q: number; txI: number; txQ: number; hasError: boolean }[] = [];
  const totalSymbols = modulation === 'bpsk' ? totalBits : Math.floor(totalBits / 2);
  const sampleStride = Math.max(1, Math.floor(totalSymbols / maxConstellationPoints));

  let bitErrors = 0;
  let symbolErrors = 0;
  let signalPowerSum = 0;
  let noisePowerSum = 0;
  let errDistSum = 0;
  let iNoiseSum = 0;
  let qNoiseSum = 0;
  let iNoiseSqSum = 0;
  let qNoiseSqSum = 0;

  if (modulation === 'bpsk') {
    for (let k = 0; k < totalBits; k++) {
      const txI = txBits[k] === 1 ? 1 : -1;
      const nI = rng.gaussian(0, noiseStd);
      const rxI = txI + nI;
      const rxQ = rng.gaussian(0, noiseStd * 0.14);
      const dec = rxI >= 0 ? 1 : 0;
      rxBits[k] = dec;
      const err = dec !== txBits[k];
      if (err) {
        bitErrors++;
        symbolErrors++;
      }
      signalPowerSum += txI * txI;
      noisePowerSum += nI * nI;
      errDistSum += Math.abs(nI);
      iNoiseSum += nI;
      qNoiseSum += rxQ;
      iNoiseSqSum += nI * nI;
      qNoiseSqSum += rxQ * rxQ;
      if (k % sampleStride === 0 && constellation.length < maxConstellationPoints) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ: 0,
          hasError: err,
        });
      }
    }
  } else {
    for (let s = 0; s < totalSymbols; s++) {
      const b0 = txBits[s * 2];
      const b1 = txBits[s * 2 + 1];
      const txI = b0 === 1 ? 1 : -1;
      const txQ = b1 === 1 ? 1 : -1;
      const nI = rng.gaussian(0, noiseStd);
      const nQ = rng.gaussian(0, noiseStd);
      const rxI = txI + nI;
      const rxQ = txQ + nQ;
      const dec0 = rxI >= 0 ? 1 : 0;
      const dec1 = rxQ >= 0 ? 1 : 0;
      rxBits[s * 2] = dec0;
      rxBits[s * 2 + 1] = dec1;
      const err0 = dec0 !== b0;
      const err1 = dec1 !== b1;
      if (err0) bitErrors++;
      if (err1) bitErrors++;
      const symErr = err0 || err1;
      if (symErr) symbolErrors++;

      signalPowerSum += txI * txI + txQ * txQ;
      const symNoiseSq = nI * nI + nQ * nQ;
      noisePowerSum += symNoiseSq;
      errDistSum += Math.sqrt(symNoiseSq);
      iNoiseSum += nI;
      qNoiseSum += nQ;
      iNoiseSqSum += nI * nI;
      qNoiseSqSum += nQ * nQ;

      if (s % sampleStride === 0 && constellation.length < maxConstellationPoints) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ,
          hasError: symErr,
        });
      }
    }
  }

  const rxBytes = bitsToBytes(rxBits);
  const previewLen = Math.min(48, totalBits);
  const signalPower = signalPowerSum / Math.max(1, totalSymbols);
  const noisePower = noisePowerSum / Math.max(1, totalSymbols);
  const measuredNoiseVarI = iNoiseSqSum / Math.max(1, totalSymbols);
  const measuredNoiseVarQ = qNoiseSqSum / Math.max(1, totalSymbols);
  const measuredNoiseVarPerDim =
    modulation === 'qpsk' ? 0.5 * (measuredNoiseVarI + measuredNoiseVarQ) : measuredNoiseVarI;
  const constellationStats: ConstellationStats = {
    rmsEvmPct: Math.sqrt(noisePower / Math.max(1e-12, signalPower)) * 100,
    meanErrorDistance: errDistSum / Math.max(1, totalSymbols),
    inPhaseMean: iNoiseSum / Math.max(1, totalSymbols),
    quadMean: qNoiseSum / Math.max(1, totalSymbols),
    measuredNoiseVarI,
    measuredNoiseVarQ,
  };

  return {
    txBytes,
    rxBytes,
    totalBits,
    numSymbols: totalSymbols,
    bitErrors,
    symbolErrors,
    empiricalBer: totalBits > 0 ? bitErrors / totalBits : 0,
    theoreticalBer: qFunction(Math.sqrt(2 * ebN0Linear)),
    empiricalSer: totalSymbols > 0 ? symbolErrors / totalSymbols : 0,
    theoreticalSer: theoreticalSerAwgn(modulation, snrDb),
    noiseVariancePerDim,
    signalPower,
    noisePower,
    measuredNoiseVarPerDim,
    constellationStats,
    txBitsPreview: Array.from(txBits.slice(0, previewLen)),
    rxBitsPreview: Array.from(rxBits.slice(0, previewLen)),
    constellation,
  };
}

export interface ImageTransmissionResult {
  width: number;
  height: number;
  txRgba: Uint8ClampedArray;
  rxRgba: Uint8ClampedArray;
  differenceRgba: Uint8ClampedArray;
  corruptedPixels: number;
  corruptedChannels: number;
  quality: ImageQualityMetrics;
  comm: ByteTransmissionResult;
}

/**
 * Computes exact per-channel absolute pixel difference |rx - tx| (alpha = 255)
 * and counts affected RGB pixels/channels.
 */
export function computeImageDifferenceRgba(
  originalRgba: ArrayLike<number>,
  receivedRgba: ArrayLike<number>,
): {
  differenceRgba: Uint8ClampedArray;
  corruptedPixels: number;
  corruptedChannels: number;
} {
  const numPixels = Math.min(Math.floor(originalRgba.length / 4), Math.floor(receivedRgba.length / 4));
  const differenceRgba = new Uint8ClampedArray(numPixels * 4);
  let corruptedPixels = 0;
  let corruptedChannels = 0;

  for (let i = 0; i < numPixels; i++) {
    const o = i * 4;
    let pixelChanged = false;
    for (let c = 0; c < 3; c++) {
      const diff = Math.abs(receivedRgba[o + c] - originalRgba[o + c]);
      differenceRgba[o + c] = diff;
      if (diff > 0) {
        corruptedChannels++;
        pixelChanged = true;
      }
    }
    if (pixelChanged) corruptedPixels++;
    differenceRgba[o + 3] = 255;
  }

  return { differenceRgba, corruptedPixels, corruptedChannels };
}

/** Extracts compact RGB bytes from RGBA, transmits over AWGN, and reconstructs RGBA */
export function transmitImageOverAwgn(
  source: ImageBufferData,
  params: MediaTransmissionParams,
): ImageTransmissionResult {
  const numPixels = source.width * source.height;
  const rgbBytes = new Uint8ClampedArray(numPixels * 3);
  for (let i = 0; i < numPixels; i++) {
    const o4 = i * 4;
    const o3 = i * 3;
    rgbBytes[o3] = source.rgba[o4];
    rgbBytes[o3 + 1] = source.rgba[o4 + 1];
    rgbBytes[o3 + 2] = source.rgba[o4 + 2];
  }

  const comm = transmitBytesOverAwgn(rgbBytes, params);
  const rxRgba = new Uint8ClampedArray(numPixels * 4);
  for (let i = 0; i < numPixels; i++) {
    const o4 = i * 4;
    const o3 = i * 3;
    rxRgba[o4] = comm.rxBytes[o3];
    rxRgba[o4 + 1] = comm.rxBytes[o3 + 1];
    rxRgba[o4 + 2] = comm.rxBytes[o3 + 2];
    rxRgba[o4 + 3] = 255;
  }

  const txRgba = source.rgba.slice();
  const quality = computeImageQualityMetrics(txRgba, rxRgba);
  const { differenceRgba, corruptedPixels, corruptedChannels } = computeImageDifferenceRgba(
    txRgba,
    rxRgba,
  );

  return {
    width: source.width,
    height: source.height,
    txRgba,
    rxRgba,
    differenceRgba,
    corruptedPixels,
    corruptedChannels,
    quality,
    comm,
  };
}

export interface VideoFrameData {
  frameIndex: number;
  timestampSec: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface VideoFrameMetric {
  frameIndex: number;
  timestampSec: number;
  bitErrors: number;
  symbolErrors: number;
  empiricalBer: number;
  empiricalSer: number;
  mse: number;
  rmse: number;
  psnrDb: number;
  snrDb: number;
}

export interface VideoTransmissionResult {
  width: number;
  height: number;
  fps: number;
  txFrames: VideoFrameData[];
  rxFrames: VideoFrameData[];
  frameMetrics: VideoFrameMetric[];
  aggregateBer: number;
  theoreticalBer: number;
  meanSer: number;
  meanPsnrDb: number;
  minPsnrDb: number;
  maxPsnrDb: number;
  totalBits: number;
  totalBitErrors: number;
  totalSymbols: number;
  totalSymbolErrors: number;
  sampleConstellation: { i: number; q: number; txI: number; txQ: number; hasError: boolean }[];
}

/**
 * Generates a deterministic synthetic multi-frame video test sequence
 * (moving luminous target + rotating phase bar over calibrated gradient).
 */
export function generateSyntheticVideoFrames(
  numFrames = 18,
  fps = 12,
  width: number = MEDIA_LIMITS.video.transmissionWidth,
  height: number = MEDIA_LIMITS.video.transmissionHeight,
  cycles = 1,
): VideoFrameData[] {
  const count = Math.min(MEDIA_LIMITS.video.maxFrames, Math.max(2, Math.round(numFrames)));
  const w = Math.min(MEDIA_LIMITS.video.maxWidth, Math.max(16, Math.round(width)));
  const h = Math.min(MEDIA_LIMITS.video.maxHeight, Math.max(16, Math.round(height)));
  const safeCycles = Math.max(0.5, cycles);
  const frames: VideoFrameData[] = [];

  for (let f = 0; f < count; f++) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    const cycleFrac = (f / count) * safeCycles;
    const phase = cycleFrac * 2 * Math.PI;
    const cx = 0.5 + 0.28 * Math.cos(phase);
    const cy = 0.5 + 0.25 * Math.sin(phase);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const nx = x / w;
        const ny = y / h;
        const d = Math.hypot(nx - cx, ny - cy);
        const disk = d < 0.17 ? 1 : 0;
        const sweepBand = Math.abs(nx - (cycleFrac % 1)) < 0.06 ? 65 : 0;

        rgba[idx] = Math.min(255, Math.round(30 + 135 * nx + disk * 180));
        rgba[idx + 1] = Math.min(255, Math.round(45 + 115 * ny + sweepBand + disk * 95));
        rgba[idx + 2] = Math.min(255, Math.round(85 + 110 * (1 - ny) + disk * 40));
        rgba[idx + 3] = 255;
      }
    }

    frames.push({
      frameIndex: f,
      timestampSec: f / fps,
      width: w,
      height: h,
      rgba,
    });
  }

  return frames;
}

/**
 * Transmits a sequence of video frames through a simulated AWGN channel
 * using deterministic per-frame seeded noise (seed + frameIndex * 97),
 * cleanly separating spatial pixel corruption from temporal frame-to-frame variation.
 */
export function transmitVideoFramesOverAwgn(
  frames: readonly VideoFrameData[],
  fps: number,
  params: MediaTransmissionParams,
): VideoTransmissionResult {
  const rxFrames: VideoFrameData[] = [];
  const txFrames: VideoFrameData[] = [];
  const frameMetrics: VideoFrameMetric[] = [];

  let totalBits = 0;
  let totalBitErrors = 0;
  let totalSymbols = 0;
  let totalSymbolErrors = 0;
  let psnrSum = 0;
  let finitePsnrCount = 0;
  let minPsnrDb = Infinity;
  let maxPsnrDb = -Infinity;
  let sampleConstellation: { i: number; q: number; txI: number; txQ: number; hasError: boolean }[] = [];

  for (let f = 0; f < frames.length; f++) {
    const src = frames[f];
    const txCopy = src.rgba.slice();
    txFrames.push({
      frameIndex: src.frameIndex,
      timestampSec: src.timestampSec,
      width: src.width,
      height: src.height,
      rgba: txCopy,
    });

    const res = transmitImageOverAwgn(
      { width: src.width, height: src.height, rgba: txCopy, label: `Frame ${src.frameIndex}` },
      { ...params, seed: params.seed + f * 97, maxConstellationPoints: 240 },
    );

    rxFrames.push({
      frameIndex: src.frameIndex,
      timestampSec: src.timestampSec,
      width: src.width,
      height: src.height,
      rgba: res.rxRgba,
    });

    frameMetrics.push({
      frameIndex: src.frameIndex,
      timestampSec: src.timestampSec,
      bitErrors: res.comm.bitErrors,
      symbolErrors: res.comm.symbolErrors,
      empiricalBer: res.comm.empiricalBer,
      empiricalSer: res.comm.empiricalSer,
      mse: res.quality.mse,
      rmse: res.quality.rmse,
      psnrDb: res.quality.psnrDb,
      snrDb: res.quality.snrDb,
    });

    totalBits += res.comm.totalBits;
    totalBitErrors += res.comm.bitErrors;
    totalSymbols += res.comm.numSymbols;
    totalSymbolErrors += res.comm.symbolErrors;
    if (Number.isFinite(res.quality.psnrDb)) {
      psnrSum += res.quality.psnrDb;
      finitePsnrCount++;
      if (res.quality.psnrDb < minPsnrDb) minPsnrDb = res.quality.psnrDb;
      if (res.quality.psnrDb > maxPsnrDb) maxPsnrDb = res.quality.psnrDb;
    }
    if (f === 0) sampleConstellation = res.comm.constellation;
  }

  const ebN0Linear = Math.pow(10, params.snrDb / 10);
  return {
    width: frames[0]?.width ?? 0,
    height: frames[0]?.height ?? 0,
    fps,
    txFrames,
    rxFrames,
    frameMetrics,
    aggregateBer: totalBits > 0 ? totalBitErrors / totalBits : 0,
    theoreticalBer: qFunction(Math.sqrt(2 * ebN0Linear)),
    meanSer: totalSymbols > 0 ? totalSymbolErrors / totalSymbols : 0,
    meanPsnrDb: finitePsnrCount > 0 ? psnrSum / finitePsnrCount : Infinity,
    minPsnrDb: finitePsnrCount > 0 ? minPsnrDb : Infinity,
    maxPsnrDb: finitePsnrCount > 0 ? maxPsnrDb : Infinity,
    totalBits,
    totalBitErrors,
    totalSymbols,
    totalSymbolErrors,
    sampleConstellation,
  };
}

// ============================================================================
// 4. VIDEO TEMPORAL AUTOCORRELATION (INVESTIGATOR 03)
// ============================================================================
export type VideoTemporalFeatureMode = 'roi_luma' | 'mean_luma' | 'frame_motion' | 'ar1_drift';

export interface VideoTemporalAcfParams {
  maxLag: number;
  normalization: AcfNormalization;
  featureMode?: VideoTemporalFeatureMode;
  noiseStd?: number;
  correlationA?: number;
  seed?: number;
}

export interface VideoTemporalAcfResult {
  numFrames: number;
  fps: number;
  frameIndices: number[];
  temporalTrace: number[];
  traceStats: StatisticalSummary;
  acf: AutocorrelationResult;
  symmetric: SymmetricAutocorrelationResult;
  detectedPeriodFrames: number | null;
  detectedPeriodSec: number | null;
  detectedFreqHz: number | null;
  peakNormalizedAcf: number | null;
  periodicReliable: boolean;
  reason: string;
}

/**
 * Extracts a per-frame luminance / motion temporal trace from a video frame sequence
 * and runs autocorrelation to detect periodic motion, random noise, or AR(1) temporal drift.
 */
export function computeVideoTemporalAutocorrelation(
  frames: readonly VideoFrameData[],
  fps: number,
  params: VideoTemporalAcfParams,
): VideoTemporalAcfResult {
  const numFrames = frames.length;
  const safeFps = Math.max(1, fps);
  const featureMode = params.featureMode ?? 'roi_luma';
  const noiseStd = Math.max(0, params.noiseStd ?? 0);
  const clampedA = Math.max(-0.95, Math.min(0.95, params.correlationA ?? 0.78));
  const rng = new SeededRNG(params.seed ?? 303);

  const frameIndices = new Array<number>(numFrames);
  const rawTrace = new Array<number>(numFrames);

  for (let f = 0; f < numFrames; f++) {
    frameIndices[f] = f;
    const fr = frames[f];
    const w = fr.width;
    const h = fr.height;

    if (featureMode === 'ar1_drift') {
      // Pure AR(1) temporal correlation trace centered near mid-luma for comparison
      const innovStd = Math.sqrt(Math.max(0.01, (noiseStd || 12) ** 2 * (1 - clampedA * clampedA)));
      const prev = f > 0 ? rawTrace[f - 1] - 128 : rng.gaussian(0, noiseStd || 12);
      rawTrace[f] = 128 + clampedA * prev + rng.gaussian(0, innovStd);
      continue;
    }

    let sum = 0;
    let count = 0;
    const xEnd = featureMode === 'roi_luma' ? Math.max(1, Math.floor(w * 0.45)) : w;
    const yStart = featureMode === 'roi_luma' ? Math.floor(h * 0.2) : 0;
    const yEnd = featureMode === 'roi_luma' ? Math.max(yStart + 1, Math.floor(h * 0.8)) : h;

    if (featureMode === 'frame_motion') {
      const prevFr = f > 0 ? frames[f - 1] : fr;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4;
          const lCur = 0.299 * fr.rgba[o] + 0.587 * fr.rgba[o + 1] + 0.114 * fr.rgba[o + 2];
          const lPrev = 0.299 * prevFr.rgba[o] + 0.587 * prevFr.rgba[o + 1] + 0.114 * prevFr.rgba[o + 2];
          sum += Math.abs(lCur - lPrev);
          count++;
        }
      }
      rawTrace[f] = (count > 0 ? sum / count : 0) + (noiseStd > 0 ? rng.gaussian(0, noiseStd) : 0);
    } else {
      for (let y = yStart; y < yEnd; y++) {
        for (let x = 0; x < xEnd; x++) {
          const o = (y * w + x) * 4;
          sum += 0.299 * fr.rgba[o] + 0.587 * fr.rgba[o + 1] + 0.114 * fr.rgba[o + 2];
          count++;
        }
      }
      rawTrace[f] = (count > 0 ? sum / count : 0) + (noiseStd > 0 ? rng.gaussian(0, noiseStd) : 0);
    }
  }

  const traceStats = computeStatistics(rawTrace);
  const maxLag = Math.max(2, Math.min(Math.round(params.maxLag), Math.max(2, numFrames - 2)));
  const acf = computeAutocorrelation(
    rawTrace,
    maxLag,
    params.normalization,
    featureMode === 'ar1_drift' ? clampedA : 0,
  );
  const symmetric = toSymmetricAutocorrelation(acf);

  // Detect repeating lag peak across frame indices (>= 3 frames)
  const minLag = 3;
  const bound = acf.confidenceBound95;
  const minStrength = Math.max(0.25, bound * 1.5);
  let bestLag: number | null = null;
  let bestVal = -Infinity;
  const candidates: { lag: number; val: number }[] = [];
  for (let k = minLag; k < acf.lags.length - 1; k++) {
    const cur = acf.normalized[k];
    if (cur > acf.normalized[k - 1] && cur >= acf.normalized[k + 1] && cur >= minStrength) {
      candidates.push({ lag: k, val: cur });
      if (cur > bestVal) {
        bestVal = cur;
        bestLag = k;
      }
    }
  }

  const firstStrong =
    bestLag !== null
      ? candidates.find((c) => c.val >= Math.max(minStrength, 0.85 * bestVal)) ?? {
          lag: bestLag,
          val: bestVal,
        }
      : null;

  const detectedPeriodFrames = firstStrong ? firstStrong.lag : null;
  const detectedPeriodSec = detectedPeriodFrames !== null ? detectedPeriodFrames / safeFps : null;
  const detectedFreqHz = detectedPeriodSec !== null ? 1 / detectedPeriodSec : null;
  const periodicReliable = detectedPeriodFrames !== null;

  return {
    numFrames,
    fps: safeFps,
    frameIndices,
    temporalTrace: rawTrace,
    traceStats,
    acf,
    symmetric,
    detectedPeriodFrames,
    detectedPeriodSec,
    detectedFreqHz,
    peakNormalizedAcf: firstStrong ? firstStrong.val : null,
    periodicReliable,
    reason: periodicReliable
      ? `Detected repeating visual cycle every ${detectedPeriodFrames} frames (${detectedPeriodSec!.toFixed(2)} s · ${detectedFreqHz!.toFixed(2)} Hz, ρ = ${firstStrong!.val.toFixed(3)}).`
      : featureMode === 'ar1_drift'
        ? `Monotonic AR(1) temporal drift decays exponentially (ρ[1] = ${acf.lag1Correlation.toFixed(3)}) without a periodic cycle.`
        : 'No reliable repeating frame cycle stood above the random noise threshold.',
  };
}

// ============================================================================
// 4B. 2D+TIME VIDEO ADDITIVE NOISE COMPARISON (GAUSSIAN VS UNIFORM)
// ============================================================================
export type VideoTemporalNoiseModel = 'independent' | 'ar1_temporal' | 'static_pattern';

export interface VideoNoiseParams {
  noiseStd: number;
  mean?: number;
  temporalModel: VideoTemporalNoiseModel;
  correlationA?: number;
  seedGaussian: number;
  seedUniform: number;
}

export interface VideoNoiseFrameMetric {
  frameIndex: number;
  timestampSec: number;
  mse: number;
  rmse: number;
  psnrDb: number;
  snrDb: number;
  clippedChannels: number;
}

export interface VideoNoiseBranchResult {
  distribution: NoiseDistribution;
  frames: VideoFrameData[];
  frameMetrics: VideoNoiseFrameMetric[];
  aggregateMse: number;
  aggregateRmse: number;
  aggregatePsnrDb: number;
  aggregateSnrDb: number;
  totalClippedChannels: number;
  totalChannels: number;
  intendedNoiseStats: StatisticalSummary;
  measuredNoiseStats: StatisticalSummary;
  noisyLumaStats: StatisticalSummary;
  realizedTemporalLag1Corr: number;
  noiseHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  lumaHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  generatorLabel: string;
  seedUsed: number;
}

export interface VideoNoiseComparisonResult {
  width: number;
  height: number;
  fps: number;
  numFrames: number;
  temporalModel: VideoTemporalNoiseModel;
  correlationA: number;
  targetNoiseStd: number;
  targetNoiseVariance: number;
  meanOffset: number;
  originalFrames: VideoFrameData[];
  originalLumaStats: StatisticalSummary;
  originalLumaHistogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  gaussian: VideoNoiseBranchResult;
  uniform: VideoNoiseBranchResult;
  crossNoiseCorrelation: number;
}

function buildVideoNoiseBranch(
  originalFrames: readonly VideoFrameData[],
  distribution: NoiseDistribution,
  safeStd: number,
  mean: number,
  temporalModel: VideoTemporalNoiseModel,
  clampedA: number,
  seed: number,
  generatorLabel: string,
): { branch: VideoNoiseBranchResult; intendedNoise: Float32Array } {
  const numFrames = originalFrames.length;
  const width = originalFrames[0]?.width ?? 0;
  const height = originalFrames[0]?.height ?? 0;
  const pixelsPerFrame = width * height;
  const channelsPerFrame = pixelsPerFrame * 3;
  const totalChannels = numFrames * channelsPerFrame;
  const totalPixels = numFrames * pixelsPerFrame;

  const targetVar = safeStd * safeStd;
  const innovStd = temporalModel === 'ar1_temporal'
    ? Math.sqrt(targetVar * (1 - clampedA * clampedA))
    : safeStd;
  const { a: uMin, b: uMax } = uniformBoundsFromMoments(mean, targetVar);
  const { a: uInnovMin, b: uInnovMax } = uniformBoundsFromMoments(0, innovStd * innovStd);
  const { a: uZeroMin, b: uZeroMax } = uniformBoundsFromMoments(0, targetVar);

  const rng = new SeededRNG(seed);
  const drawZeroMean = (stdVal: number, uA: number, uB: number) =>
    distribution === 'gaussian' ? rng.gaussian(0, stdVal) : rng.uniform(uA, uB);

  const intendedNoise = new Float32Array(totalChannels);
  const realizedNoise = new Float32Array(totalChannels);
  const noisyLuma = new Float32Array(totalPixels);
  const frames: VideoFrameData[] = [];
  const frameMetrics: VideoNoiseFrameMetric[] = [];

  // Persistent buffer for static_pattern or AR(1) temporal state across frames
  const temporalState = temporalModel === 'independent' ? null : new Float32Array(channelsPerFrame);
  if (temporalState) {
    for (let c = 0; c < channelsPerFrame; c++) {
      temporalState[c] = drawZeroMean(safeStd, uZeroMin, uZeroMax);
    }
  }

  let totalErrSq = 0;
  let totalSigSq = 0;
  let totalClippedChannels = 0;

  for (let f = 0; f < numFrames; f++) {
    const src = originalFrames[f];
    const outRgba = new Uint8ClampedArray(pixelsPerFrame * 4);
    const frameOffset = f * channelsPerFrame;
    const lumaOffset = f * pixelsPerFrame;
    let frameErrSq = 0;
    let frameSigSq = 0;
    let frameClipped = 0;

    for (let p = 0; p < pixelsPerFrame; p++) {
      const o4 = p * 4;
      const o3 = p * 3;
      for (let ch = 0; ch < 3; ch++) {
        const idx3 = o3 + ch;
        let nVal: number;
        if (temporalModel === 'independent') {
          nVal = distribution === 'gaussian' ? rng.gaussian(mean, safeStd) : rng.uniform(uMin, uMax);
        } else if (temporalModel === 'static_pattern') {
          nVal = mean + temporalState![idx3];
        } else {
          // AR(1) temporal model across frames: frame 0 starts at stationary sample; t>=1 updates
          if (f > 0) {
            const innov = drawZeroMean(innovStd, uInnovMin, uInnovMax);
            temporalState![idx3] = clampedA * temporalState![idx3] + innov;
          }
          nVal = mean + temporalState![idx3];
        }

        const origVal = src.rgba[o4 + ch];
        const raw = origVal + nVal;
        const rounded = Math.round(raw);
        if (rounded < 0 || rounded > 255) {
          frameClipped++;
        }
        const clamped = Math.max(0, Math.min(255, rounded));
        outRgba[o4 + ch] = clamped;

        const diff = clamped - origVal;
        intendedNoise[frameOffset + idx3] = nVal;
        realizedNoise[frameOffset + idx3] = diff;
        frameErrSq += diff * diff;
        frameSigSq += origVal * origVal;
      }
      outRgba[o4 + 3] = src.rgba[o4 + 3];
      noisyLuma[lumaOffset + p] =
        0.299 * outRgba[o4] + 0.587 * outRgba[o4 + 1] + 0.114 * outRgba[o4 + 2];
    }

    const frameMse = channelsPerFrame > 0 ? frameErrSq / channelsPerFrame : 0;
    const frameRmse = Math.sqrt(frameMse);
    const frameSigPower = channelsPerFrame > 0 ? frameSigSq / channelsPerFrame : 0;
    const framePsnr = frameMse <= 1e-12 ? Infinity : 10 * Math.log10((255 * 255) / frameMse);
    const frameSnr =
      frameMse <= 1e-12
        ? frameSigPower <= 1e-12
          ? NaN
          : Infinity
        : frameSigPower <= 1e-12
          ? -Infinity
          : 10 * Math.log10(frameSigPower / frameMse);

    frames.push({
      frameIndex: src.frameIndex,
      timestampSec: src.timestampSec,
      width,
      height,
      rgba: outRgba,
    });
    frameMetrics.push({
      frameIndex: src.frameIndex,
      timestampSec: src.timestampSec,
      mse: frameMse,
      rmse: frameRmse,
      psnrDb: framePsnr,
      snrDb: frameSnr,
      clippedChannels: frameClipped,
    });

    totalErrSq += frameErrSq;
    totalSigSq += frameSigSq;
    totalClippedChannels += frameClipped;
  }

  const aggregateMse = totalChannels > 0 ? totalErrSq / totalChannels : 0;
  const aggregateRmse = Math.sqrt(aggregateMse);
  const aggregateSigPower = totalChannels > 0 ? totalSigSq / totalChannels : 0;
  const aggregatePsnrDb =
    aggregateMse <= 1e-12 ? Infinity : 10 * Math.log10((255 * 255) / aggregateMse);
  const aggregateSnrDb =
    aggregateMse <= 1e-12
      ? aggregateSigPower <= 1e-12
        ? NaN
        : Infinity
      : aggregateSigPower <= 1e-12
        ? -Infinity
        : 10 * Math.log10(aggregateSigPower / aggregateMse);

  const intendedNoiseStats = computeStatistics(intendedNoise);
  const measuredNoiseStats = computeStatistics(realizedNoise);
  const noisyLumaStats = computeStatistics(noisyLuma);

  // Sample temporal lag-1 correlation across identical pixel channels between consecutive frames (t-1, t)
  let covNum = 0;
  let varPrev = 0;
  let varCurr = 0;
  if (numFrames > 1 && channelsPerFrame > 0) {
    const mu = intendedNoiseStats.sampleMean;
    for (let f = 1; f < numFrames; f++) {
      const prevOff = (f - 1) * channelsPerFrame;
      const curOff = f * channelsPerFrame;
      for (let c = 0; c < channelsPerFrame; c++) {
        const dp = intendedNoise[prevOff + c] - mu;
        const dc = intendedNoise[curOff + c] - mu;
        covNum += dp * dc;
        varPrev += dp * dp;
        varCurr += dc * dc;
      }
    }
  }
  const lagDenom = Math.sqrt(varPrev * varCurr);
  const realizedTemporalLag1Corr = lagDenom > 1e-15 ? covNum / lagDenom : 0;

  const noiseHistogram = computeNormalizedHistogram(
    realizedNoise,
    28,
    distribution,
    mean,
    Math.max(targetVar, 1e-4),
  );
  const lumaHistogram = computeNormalizedHistogram(
    noisyLuma,
    32,
    'gaussian',
    noisyLumaStats.sampleMean,
    Math.max(noisyLumaStats.unbiasedVariance, 1e-4),
    [0, 255],
  );

  return {
    branch: {
      distribution,
      frames,
      frameMetrics,
      aggregateMse,
      aggregateRmse,
      aggregatePsnrDb,
      aggregateSnrDb,
      totalClippedChannels,
      totalChannels,
      intendedNoiseStats,
      measuredNoiseStats,
      noisyLumaStats,
      realizedTemporalLag1Corr,
      noiseHistogram,
      lumaHistogram,
      generatorLabel,
      seedUsed: seed,
    },
    intendedNoise,
  };
}

/**
 * Applies equal-variance Gaussian and Uniform additive 2D+time noise side by side
 * to identical immutable source video frames under the chosen temporal correlation model.
 */
export function applyVideoNoiseComparison(
  frames: readonly VideoFrameData[],
  fps: number,
  params: VideoNoiseParams,
): VideoNoiseComparisonResult {
  if (!frames || frames.length === 0) {
    throw new Error('At least one video frame is required for noise comparison.');
  }

  const width = frames[0].width;
  const height = frames[0].height;
  const numFrames = frames.length;
  const safeStd = Math.max(0, params.noiseStd);
  const meanOffset = params.mean ?? 0;
  const clampedA = Math.max(-0.95, Math.min(0.95, params.correlationA ?? 0.8));
  const seedG = Math.round(params.seedGaussian);
  const seedU =
    Math.round(params.seedUniform) !== seedG ? Math.round(params.seedUniform) : seedG + 1009;

  // Immutable defensive copy of source frames and original luminance extraction
  const pixelsPerFrame = width * height;
  const origLuma = new Float32Array(numFrames * pixelsPerFrame);
  const originalFrames: VideoFrameData[] = frames.map((fr, f) => {
    const copy = fr.rgba.slice();
    const offset = f * pixelsPerFrame;
    for (let p = 0; p < pixelsPerFrame; p++) {
      const o4 = p * 4;
      origLuma[offset + p] = 0.299 * copy[o4] + 0.587 * copy[o4 + 1] + 0.114 * copy[o4 + 2];
    }
    return {
      frameIndex: fr.frameIndex,
      timestampSec: fr.timestampSec,
      width: fr.width,
      height: fr.height,
      rgba: copy,
    };
  });

  const originalLumaStats = computeStatistics(origLuma);
  const originalLumaHistogram = computeNormalizedHistogram(
    origLuma,
    32,
    'gaussian',
    originalLumaStats.sampleMean,
    Math.max(originalLumaStats.unbiasedVariance, 1e-4),
    [0, 255],
  );

  const gRes = buildVideoNoiseBranch(
    originalFrames,
    'gaussian',
    safeStd,
    meanOffset,
    params.temporalModel,
    clampedA,
    seedG,
    'Mulberry32 + Box-Muller N(μ, σ²)',
  );
  const uRes = buildVideoNoiseBranch(
    originalFrames,
    'uniform',
    safeStd,
    meanOffset,
    params.temporalModel,
    clampedA,
    seedU,
    'Mulberry32 + Inverse-CDF U(μ ± √3σ)',
  );

  const crossNoiseCorrelation = computePearsonCorrelation(
    gRes.intendedNoise,
    uRes.intendedNoise,
  );

  return {
    width,
    height,
    fps: Math.max(1, fps),
    numFrames,
    temporalModel: params.temporalModel,
    correlationA: clampedA,
    targetNoiseStd: safeStd,
    targetNoiseVariance: safeStd * safeStd,
    meanOffset,
    originalFrames,
    originalLumaStats,
    originalLumaHistogram,
    gaussian: gRes.branch,
    uniform: uRes.branch,
    crossNoiseCorrelation,
  };
}

// ============================================================================
// 5. DIGITAL AUDIO TRANSMISSION OVER SIMULATED AWGN (INVESTIGATOR 05)
// ============================================================================
export interface AudioTransmissionResult {
  sampleRate: number;
  durationSec: number;
  analyzedSamples: number;
  txSamples: Float32Array;
  rxSamples: Float32Array;
  mse: number;
  rmse: number;
  snrDb: number;
  psnrDb: number;
  corruptedSamples: number;
  comm: ByteTransmissionResult;
  txWaveformPts: { x: number; y: number }[];
  rxWaveformPts: { x: number; y: number }[];
}

/**
 * Quantizes mono audio [-1, 1] into 16-bit offset-binary PCM bytes (MSB-first),
 * modulates & transmits over BPSK/QPSK AWGN, and reconstructs the received audio waveform.
 */
export function transmitAudioOverAwgn(
  source: AudioBufferData,
  params: MediaTransmissionParams & { maxSamples?: number },
): AudioTransmissionResult {
  const limit = Math.max(
    1,
    Math.min(source.samples.length, params.maxSamples ?? 24000, MEDIA_LIMITS.audio.maxSamples),
  );
  const txSamples = source.samples.slice(0, limit);
  const pcmBytes = new Uint8ClampedArray(limit * 2);

  for (let i = 0; i < limit; i++) {
    const clamped = Math.max(-1, Math.min(1, txSamples[i]));
    const offsetInt = Math.max(0, Math.min(65535, Math.round((clamped + 1) * 32767.5)));
    pcmBytes[i * 2] = (offsetInt >> 8) & 0xff; // High byte (MSB affects large pops)
    pcmBytes[i * 2 + 1] = offsetInt & 0xff; // Low byte (LSB affects faint hiss)
  }

  const comm = transmitBytesOverAwgn(pcmBytes, params);
  const rxSamples = new Float32Array(limit);

  let errSqSum = 0;
  let sigSqSum = 0;
  let corruptedSamples = 0;

  for (let i = 0; i < limit; i++) {
    const offsetInt = (comm.rxBytes[i * 2] << 8) | comm.rxBytes[i * 2 + 1];
    const rxVal = Math.max(-1, Math.min(1, offsetInt / 32767.5 - 1));
    rxSamples[i] = rxVal;
    const diff = rxVal - txSamples[i];
    errSqSum += diff * diff;
    sigSqSum += txSamples[i] * txSamples[i];
    if (comm.rxBytes[i * 2] !== pcmBytes[i * 2] || comm.rxBytes[i * 2 + 1] !== pcmBytes[i * 2 + 1]) {
      corruptedSamples++;
    }
  }

  const mse = errSqSum / limit;
  const rmse = Math.sqrt(mse);
  const sigPower = sigSqSum / limit;
  const psnrDb = mse <= 1e-12 ? Infinity : 10 * Math.log10((2.0 * 2.0) / mse);
  const snrDb =
    sigPower <= 1e-12 ? -Infinity : mse <= 1e-12 ? Infinity : 10 * Math.log10(sigPower / mse);

  return {
    sampleRate: source.sampleRate,
    durationSec: limit / source.sampleRate,
    analyzedSamples: limit,
    txSamples,
    rxSamples,
    mse,
    rmse,
    snrDb,
    psnrDb,
    corruptedSamples,
    comm,
    txWaveformPts: decimateWaveformPoints(txSamples, source.sampleRate, 1200),
    rxWaveformPts: decimateWaveformPoints(rxSamples, source.sampleRate, 1200),
  };
}

