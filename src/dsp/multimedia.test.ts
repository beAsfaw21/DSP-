import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAudioFrequency,
  applyAudioNoise,
  applyImageNoise,
  applyVideoNoiseComparison,
  AudioBufferData,
  bitsToBytes,
  bytesToBits,
  computeAudioAutocorrelation,
  computeImageDifferenceRgba,
  computeImageQualityMetrics,
  computeSpectrogram,
  computeVideoTemporalAutocorrelation,
  decimateWaveformPoints,
  encodeWavBytes,
  estimatePitchFromAcf,
  extractLuminance,
  formatImageSnrDb,
  formatPsnrDb,
  formatSnrDb,
  generateSyntheticAudio,
  generateSyntheticTestImage,
  generateSyntheticVideoFrames,
  ImageBufferData,
  MEDIA_LIMITS,
  transmitAudioOverAwgn,
  transmitBytesOverAwgn,
  transmitImageOverAwgn,
  transmitVideoFramesOverAwgn,
} from './multimedia';
import {
  runAudioAutocorrelationAsync,
  runAudioFrequencyAnalysisAsync,
  runAudioNoiseAsync,
  runAudioTransmissionAsync,
  runImageNoiseAsync,
  runImageTransmissionAsync,
  runSpectrogramAsync,
  runVideoAutocorrelationAsync,
  runVideoNoiseComparisonAsync,
  runVideoTransmissionAsync,
} from './multimediaClient';
import { computeAutocorrelation } from './autocorrelation';
import { generateAR1Signal } from './signalGeneration';
import { computePearsonCorrelation, computeStatistics } from './statistics';
import { qFunction } from './prng';

test('audio: known sine wave SNR, noise mean/variance, immutability, and waveform decimation', () => {
  const fs = 8000;
  const n = 8000; // 1.0 second
  const clean = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    clean[i] = 0.5 * Math.cos((2 * Math.PI * 1000 * i) / fs);
  }
  const sourceSnapshot = clean.slice();
  const audio: AudioBufferData = {
    samples: clean,
    sampleRate: fs,
    durationSec: 1.0,
    label: '1kHz Cosine',
  };

  // Signal power = A^2 / 2 = 0.25 / 2 = 0.125; noise variance = 0.25^2 = 0.0625
  // Expected SNR = 10 * log10(0.125 / 0.0625) = 10 * log10(2) = 3.0103 dB
  const res = applyAudioNoise(audio, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0.25,
    correlated: false,
    correlationA: 0,
    seed: 123,
  });

  // Never mutate source
  assert.deepEqual(audio.samples, sourceSnapshot);
  assert.equal(res.sampleRate, 8000);
  assert.equal(res.durationSec, 1.0);
  assert.ok(Math.abs(res.noiseStats.sampleMean) < 0.02, `noise mean=${res.noiseStats.sampleMean}`);
  assert.ok(
    Math.abs(res.noiseStats.unbiasedVariance - 0.0625) < 0.005,
    `noise var=${res.noiseStats.unbiasedVariance}`,
  );
  assert.ok(Math.abs(res.snrDb - 3.0103) < 0.25, `expected ~3.0103 dB, got ${res.snrDb}`);

  // Waveform decimation caps at 2000 points and retains peak extrema
  const decimated = decimateWaveformPoints(res.noisySamples, fs, MEDIA_LIMITS.waveformMaxPlottedPoints);
  assert.ok(decimated.length <= MEDIA_LIMITS.waveformMaxPlottedPoints);
  assert.ok(decimated.length >= 1000);
});

test('audio: spectrogram frequency scaling places 1000 Hz tone at exact bin 32', () => {
  const fs = 8000;
  const n = 2048;
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    samples[i] = Math.cos((2 * Math.PI * 1000 * i) / fs);
  }

  const spec = computeSpectrogram(samples, fs, 256, 128);
  assert.equal(spec.fftSize, 256);
  assert.equal(spec.numBins, 129);
  assert.equal(spec.freqsHz[32], 1000);
  assert.equal(spec.freqsHz[spec.numBins - 1], 4000);

  // Verify peak bin in middle frame is bin 32 (1000 Hz)
  const midFrame = Math.floor(spec.numFrames / 2);
  let peakBin = 0;
  let peakDb = -Infinity;
  for (let b = 0; b < spec.numBins; b++) {
    const db = spec.magnitudesDb[midFrame * spec.numBins + b];
    if (db > peakDb) {
      peakDb = db;
      peakBin = b;
    }
  }
  assert.equal(peakBin, 32);
  assert.ok(peakDb > -8, `Expected near-0 dB tone peak, got ${peakDb}`);
});

test('audio: WAV encoder produces valid RIFF/WAVE header and faithful PCM16 samples', () => {
  const synth = generateSyntheticAudio('harmonic', 16000, 0.25, 42);
  const wav = encodeWavBytes(synth.samples, synth.sampleRate);
  assert.equal(wav.length, 44 + synth.samples.length * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(34, true), 16);
  const decoded0 = view.getInt16(44, true) / 32768;
  assert.ok(Math.abs(decoded0 - synth.samples[0]) < 1e-4);
});

test('image: pixel statistics, Gaussian/Uniform distributions, and exact PSNR calculation', () => {
  // Known 4x4 image: half pixels 100, half pixels 200 -> exact mean 150, sample var = 40000/15 = 2666.6667
  const rgba = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 16; i++) {
    const v = i < 8 ? 100 : 200;
    rgba[i * 4] = v;
    rgba[i * 4 + 1] = v;
    rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }
  const luma = extractLuminance(rgba);
  const lumaStats = computeStatistics(luma);
  assert.ok(Math.abs(lumaStats.sampleMean - 150) < 1e-6);
  assert.ok(Math.abs(lumaStats.unbiasedVariance - 40000 / 15) < 1e-4);

  // Known +10 shift on all RGB channels -> exact MSE = 100, PSNR = 10*log10(255^2/100) = 28.130813 dB
  const shifted = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 16; i++) {
    shifted[i * 4] = rgba[i * 4] + 10;
    shifted[i * 4 + 1] = rgba[i * 4 + 1] + 10;
    shifted[i * 4 + 2] = rgba[i * 4 + 2] + 10;
    shifted[i * 4 + 3] = 255;
  }
  const metrics = computeImageQualityMetrics(rgba, shifted);
  assert.ok(Math.abs(metrics.mse - 100) < 1e-9);
  assert.ok(Math.abs(metrics.psnrDb - 28.130813) < 1e-4);

  // Spatial noise on mid-gray 64x64 image (away from 0/255 clipping)
  const grayRgba = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) {
    grayRgba[i * 4] = 128;
    grayRgba[i * 4 + 1] = 128;
    grayRgba[i * 4 + 2] = 128;
    grayRgba[i * 4 + 3] = 255;
  }
  const graySnapshot = grayRgba.slice();
  const grayImg: ImageBufferData = { width: 64, height: 64, rgba: grayRgba, label: 'MidGray' };

  const gNoise = applyImageNoise(grayImg, 'gaussian', 12, 77, 0);
  assert.deepEqual(grayImg.rgba, graySnapshot); // Source untouched
  assert.ok(Math.abs(gNoise.measuredNoiseStats.sampleMean) < 0.8);
  assert.ok(Math.abs(gNoise.measuredNoiseStats.sampleStd - 12) < 0.8);

  const uNoise = applyImageNoise(grayImg, 'uniform', 12, 77, 0);
  const uniformBound = Math.ceil(Math.sqrt(3) * 12);
  assert.ok(uNoise.measuredNoiseStats.max <= uniformBound);
  assert.ok(uNoise.measuredNoiseStats.min >= -uniformBound);
});

test('communication: exact MSB-first bit ordering, deterministic BPSK/QPSK, BER, and image PSNR', () => {
  const sampleBytes = [0xa5, 0x3c]; // 10100101 00111100
  const bits = bytesToBits(sampleBytes);
  assert.deepEqual(
    Array.from(bits),
    [1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0],
  );
  assert.deepEqual(Array.from(bitsToBytes(bits)), sampleBytes);

  // High SNR noiseless recovery
  const cleanBpsk = transmitBytesOverAwgn(sampleBytes, { modulation: 'bpsk', snrDb: 25, seed: 1 });
  assert.equal(cleanBpsk.bitErrors, 0);
  assert.deepEqual(Array.from(cleanBpsk.rxBytes), sampleBytes);

  // 64x64 synthetic test image transmission (98,304 bits) at Eb/N0 = 4 dB
  const img = generateSyntheticTestImage(64, 64);
  const tx1 = transmitImageOverAwgn(img, { modulation: 'bpsk', snrDb: 4, seed: 909 });
  const tx2 = transmitImageOverAwgn(img, { modulation: 'bpsk', snrDb: 4, seed: 909 });
  assert.deepEqual(tx1.rxRgba, tx2.rxRgba); // Deterministic reproducibility

  const expectedBer = qFunction(Math.sqrt(2 * Math.pow(10, 4 / 10)));
  assert.ok(Math.abs(tx1.comm.theoreticalBer - expectedBer) < 1e-7);
  assert.ok(
    Math.abs(tx1.comm.empiricalBer - expectedBer) < 0.003,
    `BPSK empirical=${tx1.comm.empiricalBer}, theory=${expectedBer}`,
  );

  const qpskTx = transmitImageOverAwgn(img, { modulation: 'qpsk', snrDb: 4, seed: 909 });
  assert.ok(Math.abs(qpskTx.comm.empiricalBer - expectedBer) < 0.003);
  assert.ok(Number.isFinite(qpskTx.quality.psnrDb) && qpskTx.quality.psnrDb > 10);
});

test('video: synthetic frames, temporal frame-by-frame metrics, and immutability', () => {
  const frames = generateSyntheticVideoFrames(8, 12, 32, 24);
  assert.equal(frames.length, 8);
  assert.equal(frames[0].width, 32);
  assert.equal(frames[0].height, 24);
  const frame0Snapshot = frames[0].rgba.slice();

  const txVideo = transmitVideoFramesOverAwgn(frames, 12, {
    modulation: 'qpsk',
    snrDb: 4,
    seed: 555,
  });

  // Original frames untouched
  assert.deepEqual(frames[0].rgba, frame0Snapshot);
  assert.equal(txVideo.txFrames.length, 8);
  assert.equal(txVideo.rxFrames.length, 8);
  assert.equal(txVideo.frameMetrics.length, 8);

  const sumErrors = txVideo.frameMetrics.reduce((acc, m) => acc + m.bitErrors, 0);
  assert.equal(txVideo.totalBitErrors, sumErrors);
  assert.ok(Math.abs(txVideo.aggregateBer - sumErrors / txVideo.totalBits) < 1e-12);

  // Independent per-frame seeds mean frames do not experience identical error counts
  const distinctCounts = new Set(txVideo.frameMetrics.map((m) => m.bitErrors));
  assert.ok(distinctCounts.size > 1);
});

test('stage2 audio: synthetic presets, AR(1) lag-1 correlation, seed reproducibility, and histogram normalization', () => {
  const presets = ['harmonic', 'speech_formant', 'chirp', 'nonperiodic_noise'] as const;
  for (const preset of presets) {
    const buf = generateSyntheticAudio(preset, 16000, 1.0, 101);
    assert.equal(buf.samples.length, 16000);
    assert.equal(buf.sampleRate, 16000);
    assert.ok(buf.samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0));
  }

  const source = generateSyntheticAudio('speech_formant', 16000, 1.5, 101);

  // Seed reproducibility: identical parameters and seed produce identical noisy buffers
  const run1 = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0.05,
    noiseStd: 0.15,
    correlated: false,
    correlationA: 0.78,
    seed: 101,
  });
  const run2 = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0.05,
    noiseStd: 0.15,
    correlated: false,
    correlationA: 0.78,
    seed: 101,
  });
  assert.deepEqual(run1.noisySamples, run2.noisySamples);
  assert.deepEqual(run1.noiseOnly, run2.noiseOnly);

  // Different seed produces distinct noise realization
  const runDiff = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0.05,
    noiseStd: 0.15,
    correlated: false,
    correlationA: 0.78,
    seed: 202,
  });
  assert.notDeepEqual(run1.noiseOnly, runDiff.noiseOnly);

  // Expected SNR accounts for mean^2 + sigma^2
  const cleanPower =
    source.samples.reduce((acc, v) => acc + v * v, 0) / source.samples.length;
  const expectedSnr = 10 * Math.log10(cleanPower / (0.05 * 0.05 + 0.15 * 0.15));
  assert.ok(Math.abs(run1.expectedSnrDb - expectedSnr) < 1e-9);
  assert.ok(Math.abs(run1.snrDb - run1.expectedSnrDb) < 0.2);

  // Histogram integrates to 1.0
  const histIntegral = run1.histogram.bins.reduce(
    (acc, b) => acc + b.density * run1.histogram.binWidth,
    0,
  );
  assert.ok(Math.abs(histIntegral - 1.0) < 1e-6, `histIntegral=${histIntegral}`);

  // White vs AR(1) correlated noise lag-1 verification
  assert.ok(Math.abs(run1.lag1Correlation) < 0.05);
  const arRun = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0.15,
    correlated: true,
    correlationA: 0.8,
    seed: 101,
  });
  assert.ok(
    Math.abs(arRun.lag1Correlation - 0.8) < 0.05,
    `Expected lag-1 ~0.80, got ${arRun.lag1Correlation}`,
  );
});

test('stage2 audio: silence and zero-noise edge cases + async client fallback', async () => {
  const silence: AudioBufferData = {
    samples: new Float32Array(4000), // all zeros
    sampleRate: 16000,
    durationSec: 0.25,
    label: 'Silence',
  };

  const silenceRes = await runAudioNoiseAsync(silence, {
    distribution: 'uniform',
    mean: 0,
    noiseStd: 0.1,
    correlated: false,
    correlationA: 0,
    seed: 55,
  });
  assert.equal(silenceRes.snrDb, -Infinity);
  assert.equal(silenceRes.expectedSnrDb, -Infinity);
  assert.equal(formatSnrDb(silenceRes.snrDb), '-Inf (Silence)');

  const tone = generateSyntheticAudio('chirp', 16000, 0.5, 11);
  const zeroNoiseRes = await runAudioNoiseAsync(tone, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0,
    correlated: false,
    correlationA: 0,
    seed: 11,
  });
  assert.equal(zeroNoiseRes.snrDb, Infinity);
  assert.equal(zeroNoiseRes.expectedSnrDb, Infinity);
  assert.equal(formatSnrDb(zeroNoiseRes.snrDb), '+Inf (Noiseless)');

  const spec = await runSpectrogramAsync(tone.samples, tone.sampleRate, 256, 128);
  assert.equal(spec.sampleRate, 16000);
  assert.ok(spec.numFrames > 10);
});

test('stage3 image: synthetic presets, constant image, seed reproducibility, histograms, and clipping/SNR edge cases', async () => {
  const presets = ['calibration_chart', 'step_wedge', 'zone_plate', 'constant_gray'] as const;
  for (const preset of presets) {
    const img = generateSyntheticTestImage(64, 64, preset);
    assert.equal(img.width, 64);
    assert.equal(img.height, 64);
    assert.equal(img.rgba.length, 64 * 64 * 4);
    assert.equal(img.rgba[3], 255);
  }

  const constantImg = generateSyntheticTestImage(64, 64, 'constant_gray');
  const snapshot = constantImg.rgba.slice();

  // Zero-noise edge case: identical image -> MSE=0, PSNR=+Inf, SNR=+Inf, 0 clipped channels
  const zeroNoise = await runImageNoiseAsync(constantImg, 'gaussian', 0, 404, 0);
  assert.deepEqual(constantImg.rgba, snapshot);
  assert.ok(Math.abs(zeroNoise.originalLumaStats.sampleMean - 128) < 1e-12);
  assert.ok(zeroNoise.originalLumaStats.sampleStd < 1e-12);
  assert.equal(zeroNoise.quality.mse, 0);
  assert.equal(zeroNoise.quality.rmse, 0);
  assert.equal(zeroNoise.quality.psnrDb, Infinity);
  assert.equal(zeroNoise.quality.snrDb, Infinity);
  assert.equal(formatPsnrDb(zeroNoise.quality.psnrDb), '+Inf (Identical / Zero MSE)');
  assert.equal(formatImageSnrDb(zeroNoise.quality.snrDb), '+Inf (Zero Noise)');
  assert.equal(zeroNoise.clippedChannelCount, 0);

  // Seed reproducibility & distinct-seed variance
  const runA = await runImageNoiseAsync(constantImg, 'gaussian', 20, 404, 5);
  const runARepeat = await runImageNoiseAsync(constantImg, 'gaussian', 20, 404, 5);
  const runB = await runImageNoiseAsync(constantImg, 'gaussian', 20, 505, 5);
  assert.deepEqual(runA.noisyRgba, runARepeat.noisyRgba);
  assert.notDeepEqual(runA.noisyRgba, runB.noisyRgba);
  assert.ok(Math.abs(runA.measuredNoiseStats.sampleMean - 5) < 1.0);
  assert.ok(Math.abs(runA.measuredNoiseStats.sampleStd - 20) < 1.0);

  // Original luminance, noisy luminance, and noise histograms all integrate to 1.0
  for (const h of [runA.originalLumaHistogram, runA.lumaHistogram, runA.noiseHistogram]) {
    const integral = h.bins.reduce((acc, b) => acc + b.density * h.binWidth, 0);
    assert.ok(Math.abs(integral - 1.0) < 1e-6, `histogram integral=${integral}`);
  }

  // Zero-signal-power (all black) image edge cases
  const blackRgba = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) blackRgba[i * 4 + 3] = 255;
  const blackImg: ImageBufferData = { width: 32, height: 32, rgba: blackRgba, label: 'Black' };

  const blackNoiseless = applyImageNoise(blackImg, 'gaussian', 0, 1, 0);
  assert.equal(blackNoiseless.quality.psnrDb, Infinity);
  assert.ok(Number.isNaN(blackNoiseless.quality.snrDb));
  assert.equal(formatImageSnrDb(blackNoiseless.quality.snrDb), 'Undefined (0/0)');

  const blackWithPositiveNoise = applyImageNoise(blackImg, 'uniform', 5, 1, 15);
  assert.equal(blackWithPositiveNoise.quality.snrDb, -Infinity);
  assert.equal(formatImageSnrDb(blackWithPositiveNoise.quality.snrDb), '-Inf (Zero Signal Power)');

  // Pixel boundary clipping check (bright 250 image + positive noise)
  const brightRgba = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) {
    brightRgba[i * 4] = 250;
    brightRgba[i * 4 + 1] = 250;
    brightRgba[i * 4 + 2] = 250;
    brightRgba[i * 4 + 3] = 255;
  }
  const brightImg: ImageBufferData = { width: 32, height: 32, rgba: brightRgba, label: 'Bright' };
  const clippedRes = applyImageNoise(brightImg, 'gaussian', 25, 9, 10);
  assert.ok(clippedRes.clippedChannelCount > 0);
  assert.ok(clippedRes.measuredNoiseStats.unbiasedVariance < clippedRes.intendedNoiseStats.unbiasedVariance);
  for (let i = 0; i < 32 * 32 * 4; i++) {
    assert.ok(clippedRes.noisyRgba[i] >= 0 && clippedRes.noisyRgba[i] <= 255);
  }

  // Invalid buffer rejection in async worker/client wrapper
  await assert.rejects(
    async () =>
      runImageNoiseAsync(
        { width: 10, height: 10, rgba: new Uint8ClampedArray(16), label: 'Corrupt' },
        'gaussian',
        10,
        1,
        0,
      ),
    /Invalid image buffer/,
  );
});

test('stage4 audio ACF: detects harmonic & speech_formant pitch, preserves symmetry, and keeps peak ordering', async () => {
  const fs = 16000;
  const harmonic = generateSyntheticAudio('harmonic', fs, 1.0, 42);
  const harmonicSnapshot = harmonic.samples.slice();

  const res = await runAudioAutocorrelationAsync(harmonic.samples, fs, {
    maxLag: 240,
    normalization: 'biased',
    minPitchHz: 50,
    maxPitchHz: 1200,
  });

  // Never mutates input buffer
  assert.deepEqual(harmonic.samples, harmonicSnapshot);
  assert.equal(res.sampleRate, fs);
  assert.equal(res.analyzedLength, fs);
  assert.equal(res.acf.normalized[0], 1);
  assert.equal(res.symmetric.lags[0], -240);
  assert.equal(res.symmetric.lags[res.symmetric.zeroLagIndex], 0);
  assert.equal(res.symmetric.lags[res.symmetric.lags.length - 1], 240);

  // Harmonic fundamental is 220 Hz -> ~72.7 samples -> lag 73 (~219.18 Hz)
  assert.equal(res.pitch.reliable, true);
  assert.ok(
    res.pitch.fundamentalLag !== null && Math.abs(res.pitch.fundamentalLag - 73) <= 1,
    `Expected harmonic lag near 73, got ${res.pitch.fundamentalLag}`,
  );
  assert.ok(
    res.pitch.estimatedFreqHz !== null && Math.abs(res.pitch.estimatedFreqHz - 220) < 4,
    `Expected pitch near 220 Hz, got ${res.pitch.estimatedFreqHz}`,
  );
  assert.ok(res.pitch.peaks.length >= 2);
  for (let i = 1; i < res.pitch.peaks.length; i++) {
    assert.ok(res.pitch.peaks[i].lag > res.pitch.peaks[i - 1].lag);
  }

  // Speech formant preset has fundamental 140 Hz -> ~114.3 samples -> lag 114
  const speech = generateSyntheticAudio('speech_formant', fs, 1.0, 42);
  const speechRes = computeAudioAutocorrelation(speech.samples, fs, {
    maxLag: 240,
    normalization: 'unbiased',
  });
  assert.equal(speechRes.pitch.reliable, true);
  assert.ok(
    speechRes.pitch.fundamentalLag !== null && Math.abs(speechRes.pitch.fundamentalLag - 114) <= 1,
    `Expected speech lag near 114, got ${speechRes.pitch.fundamentalLag}`,
  );
  assert.ok(
    speechRes.pitch.estimatedFreqHz !== null && Math.abs(speechRes.pitch.estimatedFreqHz - 140) < 3,
    `Expected speech pitch near 140 Hz, got ${speechRes.pitch.estimatedFreqHz}`,
  );
});

test('stage4 audio ACF: rejects pitch on broadband noise, monotonic AR(1), silence, constant DC, and short windows', () => {
  const fs = 16000;

  // 1. Broadband nonperiodic noise
  const noise = generateSyntheticAudio('nonperiodic_noise', fs, 1.0, 77);
  const noiseRes = computeAudioAutocorrelation(noise.samples, fs, {
    maxLag: 240,
    normalization: 'biased',
  });
  assert.equal(noiseRes.pitch.reliable, false);
  assert.equal(noiseRes.pitch.estimatedFreqHz, null);

  // 2. Monotonic AR(1) random signal (a = 0.85) has high lag-1..5 correlation but no periodic peak
  const ar1 = generateAR1Signal({ length: 8000, a: 0.85, innovationVariance: 0.04, seed: 31, steadyStateInit: true });
  const ar1Res = computeAudioAutocorrelation(ar1, fs, {
    maxLag: 240,
    normalization: 'biased',
    theoreticalA: 0.85,
  });
  assert.ok(ar1Res.acf.lag1Correlation > 0.75);
  assert.equal(ar1Res.pitch.reliable, false);

  // 3. Pure silence and constant DC signal
  const silence = new Float32Array(2048);
  const silenceRes = computeAudioAutocorrelation(silence, fs, { maxLag: 200, normalization: 'biased' });
  assert.equal(silenceRes.pitch.reliable, false);
  assert.equal(silenceRes.signalRms, 0);

  const constantDc = new Float32Array(2048).fill(0.42);
  const dcRes = computeAudioAutocorrelation(constantDc, fs, { maxLag: 200, normalization: 'biased' });
  assert.equal(dcRes.pitch.reliable, false);
  assert.ok(dcRes.signalVariance < 1e-12);

  // 4. Short window (< 64 samples) and maxLag too short for minPitchHz
  const shortBuf = new Float32Array(40).fill(0).map((_, i) => Math.sin((2 * Math.PI * 220 * i) / fs));
  const shortRes = computeAudioAutocorrelation(shortBuf, fs, { maxLag: 30, normalization: 'biased' });
  assert.equal(shortRes.pitch.reliable, false);

  const acfLowLag = computeAutocorrelation(noise.samples.slice(0, 512), 10, 'biased', 0);
  const shortLagPitch = estimatePitchFromAcf(acfLowLag, fs, 512, 0.1, 50, 1200);
  assert.equal(shortLagPitch.reliable, false);
});

test('stage4 audio ACF: noise A/B comparison (white vs AR(1)) is seed-reproducible and reflects SNR degradation', () => {
  const fs = 16000;
  const source = generateSyntheticAudio('harmonic', fs, 0.75, 101);
  const whiteA = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0.2,
    correlated: false,
    correlationA: 0,
    seed: 505,
  });
  const whiteB = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0.2,
    correlated: false,
    correlationA: 0,
    seed: 505,
  });
  assert.deepEqual(whiteA.noisySamples, whiteB.noisySamples);

  const arNoise = applyAudioNoise(source, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: 0.2,
    correlated: true,
    correlationA: 0.85,
    seed: 505,
  });

  const whiteAcf = computeAudioAutocorrelation(whiteA.noisySamples, fs, { maxLag: 240, normalization: 'biased' });
  const arAcf = computeAudioAutocorrelation(arNoise.noisySamples, fs, {
    maxLag: 240,
    normalization: 'biased',
    theoreticalA: 0.85,
  });
  const noiseOnlyWhiteAcf = computeAudioAutocorrelation(whiteA.noiseOnly, fs, { maxLag: 60, normalization: 'biased' });
  const noiseOnlyArAcf = computeAudioAutocorrelation(arNoise.noiseOnly, fs, {
    maxLag: 60,
    normalization: 'biased',
    theoreticalA: 0.85,
  });

  // Both noisy mixtures preserve harmonic periodicity while AR(1) noise elevates lag-1 noise autocorrelation
  assert.equal(whiteAcf.pitch.reliable, true);
  assert.equal(arAcf.pitch.reliable, true);
  assert.ok(Math.abs(noiseOnlyWhiteAcf.acf.lag1Correlation) < 0.08);
  assert.ok(noiseOnlyArAcf.acf.lag1Correlation > 0.75);
});

test('stage5 audio frequency lab: narrowband interference, Hann vs Rectangular spectrogram, Parseval & sampling rates', async () => {
  for (const fs of [8000, 16000, 24000]) {
    const src = generateSyntheticAudio('harmonic', fs, 1.0, 401);
    const snapshot = src.samples.slice();

    // Add Gaussian noise + 1250 Hz narrowband tone interference
    const mixedA = applyAudioNoise(src, {
      distribution: 'gaussian',
      mean: 0,
      noiseStd: 0.05,
      correlated: false,
      correlationA: 0,
      seed: 401,
      interferenceEnabled: true,
      interferenceFreqHz: 1250,
      interferenceAmp: 0.45,
    });
    const mixedRepeat = applyAudioNoise(src, {
      distribution: 'gaussian',
      mean: 0,
      noiseStd: 0.05,
      correlated: false,
      correlationA: 0,
      seed: 401,
      interferenceEnabled: true,
      interferenceFreqHz: 1250,
      interferenceAmp: 0.45,
    });

    // Source immutability + exact seed reproducibility + tone power ~ A^2 / 2 = 0.10125
    assert.deepEqual(src.samples, snapshot);
    assert.deepEqual(mixedA.noisySamples, mixedRepeat.noisySamples);
    assert.ok(Math.abs(mixedA.interferencePower - 0.5 * 0.45 * 0.45) < 0.005);

    const freqRes = await runAudioFrequencyAnalysisAsync(mixedA.noisySamples, fs, {
      nperseg: 512,
      overlapRatio: 0.5,
      windowType: 'hann',
      fftSize: 512,
      bandMinHz: 1100,
      bandMaxHz: 1400,
    });

    assert.equal(freqRes.sampleRate, fs);
    assert.equal(freqRes.welchPsd.df, fs / 512);
    assert.equal(freqRes.spectrogram.windowType, 'hann');
    assert.ok(
      Math.abs(freqRes.welchPsd.totalIntegratedPower - freqRes.signalVariance) /
        Math.max(freqRes.signalVariance, 1e-6) <
        0.15,
    );
    // Band [1100, 1400] captures the 1250 Hz narrowband interferer (~0.101 FS^2)
    assert.ok(freqRes.bandPower > 0.08, `fs=${fs} bandPower=${freqRes.bandPower}`);
  }

  // Silence / zero-power edge case for analyzeAudioFrequency and computeSpectrogram
  const silence = new Float32Array(4096);
  const silentSpec = computeSpectrogram(silence, 16000, 256, 128, 'rectangular');
  assert.equal(silentSpec.windowType, 'rectangular');
  assert.ok(Number.isFinite(silentSpec.minDb) && Number.isFinite(silentSpec.maxDb));
  const silentAnalysis = analyzeAudioFrequency(silence, 16000, {
    nperseg: 512,
    overlapRatio: 0.5,
    windowType: 'hann',
    fftSize: 512,
  });
  assert.equal(silentAnalysis.signalVariance, 0);
  assert.equal(silentAnalysis.welchPsd.totalIntegratedPower, 0);
  assert.equal(silentAnalysis.bandPower, 0);
});

test('stage5 async audio frequency stale-result cancellation guard discards superseded requests', async () => {
  let latestSeq = 0;
  let committedLabel = '';

  const dispatchGuarded = async (label: string, samples: Float32Array, delayMs: number) => {
    const seq = ++latestSeq;
    const res = await runAudioFrequencyAnalysisAsync(samples, 16000, {
      nperseg: 256,
      overlapRatio: 0.5,
      windowType: 'hann',
      fftSize: 256,
    });
    await new Promise((r) => setTimeout(r, delayMs));
    if (seq !== latestSeq) return null; // Stale result discarded
    committedLabel = label;
    return res;
  };

  const audio1 = generateSyntheticAudio('harmonic', 16000, 0.5, 1);
  const audio2 = generateSyntheticAudio('chirp', 16000, 0.5, 2);

  // Request 1 finishes later than Request 2, so Request 1 must be ignored
  const p1 = dispatchGuarded('first-stale', audio1.samples, 30);
  const p2 = dispatchGuarded('second-latest', audio2.samples, 5);
  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(r1, null);
  assert.ok(r2 !== null);
  assert.equal(committedLabel, 'second-latest');
});

test('stage6 image & video transmission: difference image, SER/PSNR bounds, worker async, cancellation & immutability', async () => {
  const srcImg = generateSyntheticTestImage(48, 48, 'step_wedge');
  const imgSnapshot = srcImg.rgba.slice();

  const imgLowSnr = await runImageTransmissionAsync(srcImg, {
    modulation: 'qpsk',
    snrDb: 2.5,
    seed: 1201,
  });
  const imgHighSnr = await runImageTransmissionAsync(srcImg, {
    modulation: 'qpsk',
    snrDb: 18.0,
    seed: 1201,
  });

  // Source image never mutated
  assert.deepEqual(srcImg.rgba, imgSnapshot);
  assert.equal(imgLowSnr.differenceRgba.length, srcImg.rgba.length);
  assert.ok(imgLowSnr.corruptedPixels > 0);
  assert.ok(imgLowSnr.corruptedChannels >= imgLowSnr.corruptedPixels);
  assert.ok(imgHighSnr.quality.psnrDb > imgLowSnr.quality.psnrDb || imgHighSnr.quality.psnrDb === Infinity);

  // Difference map matches exact |rx - tx| pixel values
  const diffCheck = computeImageDifferenceRgba(imgLowSnr.txRgba, imgLowSnr.rxRgba);
  assert.deepEqual(diffCheck.differenceRgba, imgLowSnr.differenceRgba);
  assert.equal(diffCheck.corruptedPixels, imgLowSnr.corruptedPixels);

  // Video transmission preserves frames and calculates frame SER / min / max PSNR
  const frames = generateSyntheticVideoFrames(6, 12, 32, 24);
  const frame0Snap = frames[0].rgba.slice();
  const vidA = await runVideoTransmissionAsync(frames, 12, {
    modulation: 'bpsk',
    snrDb: 3.0,
    seed: 1301,
  });
  const vidARepeat = await runVideoTransmissionAsync(frames, 12, {
    modulation: 'bpsk',
    snrDb: 3.0,
    seed: 1301,
  });

  assert.deepEqual(frames[0].rgba, frame0Snap);
  assert.deepEqual(vidA.rxFrames[0].rgba, vidARepeat.rxFrames[0].rgba);
  assert.equal(vidA.frameMetrics.length, 6);
  assert.ok(vidA.meanSer > 0);
  assert.ok(vidA.minPsnrDb <= vidA.meanPsnrDb && vidA.meanPsnrDb <= vidA.maxPsnrDb);

  // Stale-result cancellation pattern for image transmission worker
  let latestToken = 0;
  let committedSnr = -1;
  const runGuardedImg = async (snrDb: number, delayMs: number) => {
    const token = ++latestToken;
    const out = await runImageTransmissionAsync(srcImg, { modulation: 'bpsk', snrDb, seed: 55 });
    await new Promise((r) => setTimeout(r, delayMs));
    if (token !== latestToken) return null;
    committedSnr = snrDb;
    return out;
  };
  const [staleImg, freshImg] = await Promise.all([runGuardedImg(2.0, 25), runGuardedImg(9.0, 5)]);
  assert.equal(staleImg, null);
  assert.ok(freshImg !== null);
  assert.equal(committedSnr, 9.0);
});

test('synthetic audio options: respects custom fundamentalHz and amplitude scaling', () => {
  const fs = 16000;
  const full = generateSyntheticAudio('harmonic', fs, 0.75, 42, {
    fundamentalHz: 330,
    amplitude: 1.0,
  });
  const half = generateSyntheticAudio('harmonic', fs, 0.75, 42, {
    fundamentalHz: 330,
    amplitude: 0.4,
  });

  const acfFull = computeAudioAutocorrelation(full.samples, fs, {
    maxLag: 240,
    normalization: 'biased',
  });
  assert.equal(acfFull.pitch.reliable, true);
  assert.ok(
    acfFull.pitch.estimatedFreqHz !== null && Math.abs(acfFull.pitch.estimatedFreqHz - 330) < 6,
    `Expected pitch near 330 Hz, got ${acfFull.pitch.estimatedFreqHz}`,
  );
  assert.ok(
    Math.abs(acfFull.signalRms * 0.4 - computeAudioAutocorrelation(half.samples, fs, { maxLag: 120, normalization: 'biased' }).signalRms) < 0.01,
  );
});

test('video temporal ACF: detects periodic scene rotation vs AR(1) temporal drift', async () => {
  const frames = generateSyntheticVideoFrames(60, 12, 48, 36, 3);
  const periodicRes = await runVideoAutocorrelationAsync(frames, 12, {
    maxLag: 40,
    normalization: 'biased',
    featureMode: 'roi_luma',
    noiseStd: 0,
    seed: 303,
  });

  assert.equal(periodicRes.numFrames, 60);
  assert.equal(periodicRes.periodicReliable, true);
  assert.ok(
    periodicRes.detectedPeriodFrames !== null && Math.abs(periodicRes.detectedPeriodFrames - 20) <= 2,
    `Expected period near 20 frames (60/3), got ${periodicRes.detectedPeriodFrames}`,
  );

  const driftRes = computeVideoTemporalAutocorrelation(frames, 12, {
    maxLag: 40,
    normalization: 'biased',
    featureMode: 'ar1_drift',
    noiseStd: 10,
    correlationA: 0.85,
    seed: 303,
  });
  assert.equal(driftRes.periodicReliable, false);
  assert.ok(driftRes.acf.lag1Correlation > 0.45, `Expected positive AR(1) lag-1 ACF, got ${driftRes.acf.lag1Correlation}`);
});

test('audio PCM AWGN transmission: preserves immutability and improves SNR/PSNR with higher Eb/N0', async () => {
  const audio = generateSyntheticAudio('speech_formant', 8000, 1.0, 77);
  const snapshot = audio.samples.slice();

  const lowSnr = transmitAudioOverAwgn(audio, {
    modulation: 'qpsk',
    snrDb: 2.0,
    seed: 515,
    maxSamples: 8000,
  });
  const highSnr = await runAudioTransmissionAsync(audio, {
    modulation: 'qpsk',
    snrDb: 9.5,
    seed: 515,
    maxSamples: 8000,
  });

  assert.deepEqual(audio.samples, snapshot);
  assert.equal(lowSnr.analyzedSamples, 8000);
  assert.ok(lowSnr.corruptedSamples > highSnr.corruptedSamples);
  assert.ok(highSnr.snrDb > lowSnr.snrDb || highSnr.snrDb === Infinity);
  assert.ok(highSnr.psnrDb > lowSnr.psnrDb || highSnr.psnrDb === Infinity);
  assert.ok(lowSnr.comm.empiricalBer > highSnr.comm.empiricalBer);
});

test('audio equal-variance Gaussian vs Uniform noise: clipping count, kurtosis separation, and independent RNG streams', () => {
  const fs = 16000;
  const audio = generateSyntheticAudio('harmonic', fs, 1.0, 101, {
    fundamentalHz: 440,
    amplitude: 0.75,
  });

  const std = 0.25;
  const gauss = applyAudioNoise(audio, {
    distribution: 'gaussian',
    mean: 0,
    noiseStd: std,
    correlated: false,
    correlationA: 0,
    seed: 202,
  });
  const unif = applyAudioNoise(audio, {
    distribution: 'uniform',
    mean: 0,
    noiseStd: std,
    correlated: false,
    correlationA: 0,
    seed: 203,
  });

  // Variance and noise power match closely despite different fourth moments
  assert.ok(Math.abs(gauss.noiseStats.unbiasedVariance - std * std) < 0.005);
  assert.ok(Math.abs(unif.noiseStats.unbiasedVariance - std * std) < 0.005);
  assert.ok(Math.abs(gauss.noisePower - unif.noisePower) < 0.005);

  // Excess kurtosis clearly separates Gaussian (~0) from Uniform (~-1.2)
  assert.ok(Math.abs(gauss.noiseStats.excessKurtosis) < 0.15);
  assert.ok(Math.abs(unif.noiseStats.excessKurtosis - -1.2) < 0.12);

  // Gaussian tails (> +/- 1.732 sigma) trigger more 0 dBFS peak clipping on 0.75-amplitude sine + sigma=0.25 noise
  let expectedGaussClips = 0;
  for (let i = 0; i < audio.samples.length; i++) {
    const raw = audio.samples[i] + gauss.noiseOnly[i];
    if (raw < -1.0 || raw > 1.0) expectedGaussClips++;
  }
  assert.equal(gauss.clippedCount, expectedGaussClips);
  assert.ok(gauss.clippedCount >= unif.clippedCount);

  // Cross-stream correlation is near zero
  const corr = computePearsonCorrelation(gauss.noiseOnly, unif.noiseOnly);
  assert.ok(Math.abs(corr) < 0.04, `Expected near-zero cross-stream correlation, got ${corr}`);
});

test('video noise comparison: immutability, seed separation, and temporal models (independent, AR(1), static)', async () => {
  const frames = generateSyntheticVideoFrames(18, 12, 40, 30, 2);
  const frame0Snap = frames[0].rgba.slice();

  // 1. Independent frame-to-frame noise even if identical seeds are passed
  const indep = applyVideoNoiseComparison(frames, 12, {
    noiseStd: 18,
    mean: 0,
    temporalModel: 'independent',
    correlationA: 0.85,
    seedGaussian: 500,
    seedUniform: 500,
  });

  // Source immutable and automatic seed separation applied
  assert.deepEqual(frames[0].rgba, frame0Snap);
  assert.notEqual(indep.gaussian.seedUsed, indep.uniform.seedUsed);
  assert.ok(Math.abs(indep.crossNoiseCorrelation) < 0.05);

  // Equal variance / PSNR / SNR across both branches, distinct excess kurtosis
  assert.ok(Math.abs(indep.gaussian.intendedNoiseStats.unbiasedVariance - 324) < 12);
  assert.ok(Math.abs(indep.uniform.intendedNoiseStats.unbiasedVariance - 324) < 12);
  assert.ok(Math.abs(indep.gaussian.aggregatePsnrDb - indep.uniform.aggregatePsnrDb) < 0.35);
  assert.ok(Math.abs(indep.gaussian.intendedNoiseStats.excessKurtosis) < 0.12);
  assert.ok(Math.abs(indep.uniform.intendedNoiseStats.excessKurtosis - -1.2) < 0.1);
  assert.ok(Math.abs(indep.gaussian.realizedTemporalLag1Corr) < 0.08);
  assert.ok(Math.abs(indep.uniform.realizedTemporalLag1Corr) < 0.08);

  // 2. AR(1) temporal noise preserves target marginal variance while producing positive lag-1 correlation
  const ar1 = await runVideoNoiseComparisonAsync(frames, 12, {
    noiseStd: 18,
    mean: 0,
    temporalModel: 'ar1_temporal',
    correlationA: 0.85,
    seedGaussian: 701,
    seedUniform: 702,
  });
  assert.ok(ar1.gaussian.realizedTemporalLag1Corr > 0.72 && ar1.gaussian.realizedTemporalLag1Corr < 0.92);
  assert.ok(ar1.uniform.realizedTemporalLag1Corr > 0.72 && ar1.uniform.realizedTemporalLag1Corr < 0.92);
  assert.ok(Math.abs(ar1.gaussian.intendedNoiseStats.unbiasedVariance - 324) < 25);
  assert.ok(Math.abs(ar1.uniform.intendedNoiseStats.unbiasedVariance - 324) < 25);

  // 3. Static spatial FPN freezes exact spatial pattern across all frames (lag-1 ~ 1.0) while preserving marginal kurtosis
  const staticRes = applyVideoNoiseComparison(frames, 12, {
    noiseStd: 18,
    mean: 0,
    temporalModel: 'static_pattern',
    correlationA: 0.85,
    seedGaussian: 801,
    seedUniform: 802,
  });
  assert.ok(staticRes.gaussian.realizedTemporalLag1Corr > 0.999);
  assert.ok(staticRes.uniform.realizedTemporalLag1Corr > 0.999);
  assert.ok(Math.abs(staticRes.gaussian.intendedNoiseStats.excessKurtosis) < 0.25);
  assert.ok(Math.abs(staticRes.uniform.intendedNoiseStats.excessKurtosis - -1.2) < 0.18);
});





