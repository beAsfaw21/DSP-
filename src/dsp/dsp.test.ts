import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareAcfEstimators,
  compareSpectralMethods,
  compareVarianceEstimators,
  computeAmplitudeSpectrumDetailed,
  computeAutocorrelation,
  computeBandPower,
  computeNormalizedHistogram,
  computeSampleSizeConvergence,
  computeStatistics,
  computeSymmetricAutocorrelation,
  computeWelchPsd,
  computeWindowMetrics,
  createWindow,
  extractSpectralPeaks,
  fftRadix2,
  formatObservedBer,
  generateAR1Signal,
  generateRandomSignal,
  lagToFrequencyHz,
  lagToTimeMs,
  qFunction,
  runDigitalCommSimulation,
  theoreticalBerAwgn,
  theoreticalSerAwgn,
  toSymmetricAutocorrelation,
} from './index';

test('seeded signal generation is bit-reproducible and distinct across seeds', () => {
  const s1 = generateRandomSignal({ distribution: 'gaussian', length: 64, mean: 2.5, variance: 4, seed: 42 });
  const s2 = generateRandomSignal({ distribution: 'gaussian', length: 64, mean: 2.5, variance: 4, seed: 42 });
  const s3 = generateRandomSignal({ distribution: 'gaussian', length: 64, mean: 2.5, variance: 4, seed: 99 });

  assert.deepEqual(s1, s2);
  assert.notDeepEqual(s1, s3);
});

test('Gaussian and Uniform generators match target mean and unbiased variance', () => {
  const g = generateRandomSignal({ distribution: 'gaussian', length: 10000, mean: 3.0, variance: 2.25, seed: 101 });
  const gStats = computeStatistics(g);
  assert.ok(Math.abs(gStats.sampleMean - 3.0) < 0.08, `Gaussian mean ${gStats.sampleMean}`);
  assert.ok(Math.abs(gStats.unbiasedVariance - 2.25) < 0.15, `Gaussian var ${gStats.unbiasedVariance}`);

  const u = generateRandomSignal({ distribution: 'uniform', length: 10000, mean: -1.5, variance: 1.5, seed: 202 });
  const uStats = computeStatistics(u);
  assert.ok(Math.abs(uStats.sampleMean - -1.5) < 0.06, `Uniform mean ${uStats.sampleMean}`);
  assert.ok(Math.abs(uStats.unbiasedVariance - 1.5) < 0.1, `Uniform var ${uStats.unbiasedVariance}`);
});

test('normalized histogram integrates to 1.0 and convergence improves with sample count', () => {
  const samples = generateRandomSignal({ distribution: 'gaussian', length: 4000, mean: 0, variance: 1, seed: 7 });
  const { bins, binWidth } = computeNormalizedHistogram(samples, 30, 'gaussian', 0, 1);
  const integral = bins.reduce((acc, b) => acc + b.density * binWidth, 0);
  assert.ok(Math.abs(integral - 1.0) < 1e-6, `Expected integral 1.0, got ${integral}`);

  const conv = computeSampleSizeConvergence('gaussian', 5, 4, 123, [100, 1000, 10000]);
  assert.equal(conv.length, 3);
  assert.ok(conv[2].theoreticalSE < conv[1].theoreticalSE);
  assert.ok(conv[1].theoreticalSE < conv[0].theoreticalSE);
});

test('AR(1) autocorrelation matches theoretical a^k decay while white noise stays bounded', () => {
  const a = 0.8;
  const ar1 = generateAR1Signal({ length: 4000, a, innovationVariance: 1, seed: 55, steadyStateInit: true });
  const acf = computeAutocorrelation(ar1, 20, 'biased', a);

  assert.equal(acf.normalized[0], 1);
  assert.ok(Math.abs(acf.normalized[1] - a) < 0.06, `lag 1 ${acf.normalized[1]} vs ${a}`);
  assert.ok(Math.abs(acf.normalized[2] - a * a) < 0.08, `lag 2 ${acf.normalized[2]} vs ${a * a}`);

  const white = generateAR1Signal({ length: 4000, a: 0, innovationVariance: 1, seed: 55 });
  const whiteAcf = computeAutocorrelation(white, 20, 'biased', 0);
  assert.ok(Math.abs(whiteAcf.normalized[1]) < whiteAcf.confidenceBound95 * 1.5);
  assert.ok(whiteAcf.normalized[1] !== 0, 'Finite-sample ACF at lag 1 is not identically zero');
});

test('Welch PSD obeys Parseval variance conservation and detects narrowband tones', () => {
  const fs = 1000;
  const n = 4096;
  const noise = generateRandomSignal({ distribution: 'gaussian', length: n, mean: 0, variance: 2.0, seed: 11 });
  const stats = computeStatistics(noise);
  const psd = computeWelchPsd(noise, fs, 256, 0.5);

  // Integrated PSD over [0, fs/2] should approximate signal variance
  assert.ok(
    Math.abs(psd.totalIntegratedPower - stats.unbiasedVariance) / stats.unbiasedVariance < 0.15,
    `Parseval mismatch: integrated=${psd.totalIntegratedPower}, var=${stats.unbiasedVariance}`,
  );

  // Inject strong 125 Hz tone
  const toneSignal = noise.map((v, i) => v + 3.0 * Math.sin((2 * Math.PI * 125 * i) / fs));
  const tonePsd = computeWelchPsd(toneSignal, fs, 256, 0.5);
  assert.ok(Math.abs(tonePsd.peakFreq - 125) < 10, `Expected peak near 125 Hz, got ${tonePsd.peakFreq}`);
});

test('BPSK and QPSK communication simulations match theoretical AWGN BER curves', () => {
  assert.ok(Math.abs(qFunction(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(theoreticalBerAwgn(10) - 3.87e-6) < 2e-6);

  const bpskLowSnr = runDigitalCommSimulation({
    modulation: 'bpsk',
    numBits: 6000,
    snrDb: 4,
    seed: 12,
    customBitPrefix: '10110',
  });
  assert.deepEqual(bpskLowSnr.txBits.slice(0, 5), [1, 0, 1, 1, 0]);
  assert.ok(
    Math.abs(bpskLowSnr.empiricalBer - bpskLowSnr.theoreticalBer) < 0.01,
    `BPSK BER ${bpskLowSnr.empiricalBer} vs theory ${bpskLowSnr.theoreticalBer}`,
  );

  const qpskHighSnr = runDigitalCommSimulation({
    modulation: 'qpsk',
    numBits: 4000,
    snrDb: 12,
    seed: 21,
  });
  assert.ok(qpskHighSnr.empiricalBer < 0.001, `Expected near-zero BER at 12 dB, got ${qpskHighSnr.empiricalBer}`);
});

test('symmetric two-sided ACF preserves even symmetry, biased vs unbiased normalization, negative AR(1), and lag conversions', () => {
  const arNeg = generateAR1Signal({ length: 4000, a: -0.75, innovationVariance: 1, seed: 88, steadyStateInit: true });
  const biased = computeAutocorrelation(arNeg, 12, 'biased', -0.75);
  const unbiased = computeAutocorrelation(arNeg, 12, 'unbiased', -0.75);

  assert.equal(biased.normalized[0], 1);
  assert.equal(unbiased.normalized[0], 1);
  assert.ok(biased.normalized[1] < -0.65 && biased.normalized[1] > -0.85);
  assert.ok(biased.normalized[2] > 0.45 && biased.normalized[2] < 0.7);
  // Biased R^(b)[k] = ((N - k)/N) * R^(u)[k]
  assert.ok(Math.abs(biased.raw[5] - unbiased.raw[5] * ((4000 - 5) / 4000)) < 1e-12);

  const sym = toSymmetricAutocorrelation(biased);
  assert.equal(sym.lags.length, 25);
  assert.equal(sym.zeroLagIndex, 12);
  assert.equal(sym.lags[sym.zeroLagIndex], 0);
  for (let k = 1; k <= 12; k++) {
    assert.equal(sym.lags[sym.zeroLagIndex - k], -k);
    assert.equal(sym.lags[sym.zeroLagIndex + k], k);
    assert.equal(sym.raw[sym.zeroLagIndex - k], sym.raw[sym.zeroLagIndex + k]);
    assert.equal(sym.normalized[sym.zeroLagIndex - k], sym.normalized[sym.zeroLagIndex + k]);
  }

  const directSym = computeSymmetricAutocorrelation(arNeg, 12, 'biased', -0.75);
  assert.deepEqual(directSym, sym);

  assert.ok(Math.abs(lagToTimeMs(80, 16000) - 5) < 1e-12);
  assert.equal(lagToFrequencyHz(0, 16000), null);
  assert.ok(Math.abs((lagToFrequencyHz(73, 16000) ?? 0) - 16000 / 73) < 1e-9);
});

test('stage5 FFT scaling, exact bin mapping, and Amplitude Spectrum vs Welch PSD distinction', () => {
  const fs = 8000;
  const n = 1024;
  // Bin 64 exact tone: f0 = 64 * 8000 / 1024 = 500 Hz, amplitude A = 0.8
  const amp = 0.8;
  const f0 = 500;
  const sig = new Float64Array(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = amp * Math.cos((2 * Math.PI * f0 * i) / fs);
    sig[i] = v;
    re[i] = v;
  }

  // Raw FFT bin mapping: k = 64 -> magnitude N*A/2 = 409.6
  fftRadix2(re, im);
  assert.ok(Math.abs(Math.hypot(re[64], im[64]) - (n * amp) / 2) < 1e-9);

  // Amplitude Spectrum recovers amplitude ~ 0.8 (units: signal units)
  const ampSpec = computeAmplitudeSpectrumDetailed(sig, fs, 1024, 'hann');
  assert.equal(ampSpec.fftSize, 1024);
  assert.equal(ampSpec.df, 8000 / 1024);
  assert.equal(ampSpec.points[64].freq, 500);
  assert.ok(Math.abs(ampSpec.peakFreq - 500) < 1e-9);
  assert.ok(Math.abs(ampSpec.peakAmplitude - amp) < 0.01, `peakAmp=${ampSpec.peakAmplitude}`);

  // Welch PSD integrates to signal power A^2 / 2 = 0.32 (units: signal^2/Hz integrated over Hz)
  const welch = computeWelchPsd(sig, fs, 256, 0.5, undefined, 'hann');
  const expectedPower = (amp * amp) / 2;
  assert.ok(
    Math.abs(welch.totalIntegratedPower - expectedPower) < 0.02,
    `Welch integrated power ${welch.totalIntegratedPower} vs ${expectedPower}`,
  );
  // Peak PSD density > peak amplitude^2 because it scales by 1/df / ENBW
  assert.ok(welch.peakPsd !== ampSpec.peakAmplitude);
});

test('stage5 window normalization (Hann vs Rectangular ENBW), spectral leakage, overlap, and sampling rates', () => {
  const hann = createWindow(256, 'hann');
  const rect = createWindow(256, 'rectangular');
  const hannM = computeWindowMetrics(hann);
  const rectM = computeWindowMetrics(rect);

  assert.ok(Math.abs(rectM.coherentGainSum - 256) < 1e-9);
  assert.ok(Math.abs(rectM.enbwBins - 1.0) < 1e-9);
  assert.ok(Math.abs(hannM.enbwBins - 1.5) < 0.02, `Hann ENBW=${hannM.enbwBins}`);

  // Off-bin tone (bin 16.5 at fs=8000, nperseg=256 -> df=31.25 Hz -> f=515.625 Hz):
  // Rectangular window leaks much more far from the peak than Hann window
  const fs = 8000;
  const n = 2048;
  const offBinTone = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    offBinTone[i] = Math.sin((2 * Math.PI * 515.625 * i) / fs);
  }
  const psdHann = computeWelchPsd(offBinTone, fs, 256, 0.5, undefined, 'hann');
  const psdRect = computeWelchPsd(offBinTone, fs, 256, 0.5, undefined, 'rectangular');
  // Far-away bin (bin 64 = 2000 Hz) has vastly lower sidelobe floor under Hann than Rectangular
  assert.ok(
    psdHann.points[64].psdDb < psdRect.points[64].psdDb - 15,
    `Expected Hann sidelobe suppression: Hann=${psdHann.points[64].psdDb}, Rect=${psdRect.points[64].psdDb}`,
  );

  // Overlap averaging: K increases from 0% -> 50% -> 75% while df stays fixed
  const k0 = computeWelchPsd(offBinTone, fs, 256, 0.0, undefined, 'hann');
  const k50 = computeWelchPsd(offBinTone, fs, 256, 0.5, undefined, 'hann');
  const k75 = computeWelchPsd(offBinTone, fs, 256, 0.75, undefined, 'hann');
  assert.equal(k0.numSegments, 8);
  assert.equal(k50.numSegments, 15);
  assert.equal(k75.numSegments, 29);
  assert.equal(k0.df, k50.df);
  assert.equal(k50.df, k75.df);

  // Sampling-rate handling across 8k, 16k, 24k Hz
  for (const rate of [8000, 16000, 24000]) {
    const tone = new Float64Array(2048);
    for (let i = 0; i < tone.length; i++) {
      tone[i] = 0.6 * Math.sin((2 * Math.PI * 1000 * i) / rate);
    }
    const res = computeWelchPsd(tone, rate, 512, 0.5, undefined, 'hann');
    assert.equal(res.fs, rate);
    assert.equal(res.df, rate / 512);
    assert.ok(Math.abs(res.peakFreq - 1000) <= res.df);
    const bandP = computeBandPower(res.points, res.df, 800, 1200);
    assert.ok(Math.abs(bandP - 0.18) < 0.02, `fs=${rate} bandP=${bandP}`);
    const peaks = extractSpectralPeaks(res.points, 3, 2);
    assert.ok(peaks.length >= 1 && Math.abs(peaks[0].freq - 1000) <= res.df);
  }
});

test('stage5 silence, empty, and zero-power edge cases produce finite spectral outputs without NaN', () => {
  const silence = new Float64Array(1024);
  const psd = computeWelchPsd(silence, 16000, 256, 0.5, undefined, 'hann');
  const amp = computeAmplitudeSpectrumDetailed(silence, 16000, 512, 'hann');
  assert.equal(psd.totalIntegratedPower, 0);
  assert.equal(amp.peakAmplitude, 0);
  assert.ok(psd.points.every((p) => Number.isFinite(p.psd) && Number.isFinite(p.psdDb)));
  assert.equal(computeBandPower(psd.points, psd.df, 100, 1000), 0);

  const emptyPsd = computeWelchPsd([], 16000, 256, 0.5);
  assert.equal(emptyPsd.numSegments, 0);
  assert.equal(emptyPsd.totalIntegratedPower, 0);
});

test('stage6 digital comm: Gray-QPSK symbol mapping, power calibration, SER, and zero-error finite bound', () => {
  // Gray-coded QPSK symbol mapping verification at high SNR (25 dB -> zero channel errors)
  // Prefix: 00 -> (-1,-1), 01 -> (-1,+1), 11 -> (+1,+1), 10 -> (+1,-1)
  const qpskMap = runDigitalCommSimulation({
    modulation: 'qpsk',
    numBits: 8,
    snrDb: 25,
    seed: 101,
    customBitPrefix: '00011110',
  });
  assert.equal(qpskMap.numBits, 8);
  assert.equal(qpskMap.numSymbols, 4);
  assert.equal(qpskMap.bitErrors, 0);
  assert.equal(qpskMap.symbolErrors, 0);
  assert.deepEqual(qpskMap.rxBits, [0, 0, 0, 1, 1, 1, 1, 0]);
  assert.deepEqual(
    qpskMap.constellation.map((p) => [p.txI, p.txQ]),
    [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ],
  );
  assert.equal(qpskMap.signalPower, 2); // Es = 2*Eb = 2

  // Zero-error formatting must report upper bound and never claim true BER = 0
  const zeroFormatted = formatObservedBer(0, 2000, qpskMap.theoreticalBer);
  assert.match(zeroFormatted, /^0 \/ 2,000 \(< 5\.00e-4 bound/);

  // BPSK power & AWGN noise variance calibration: Es = 1, N0/2 = 1 / (2 * Eb/N0)
  const bpskCal = runDigitalCommSimulation({
    modulation: 'bpsk',
    numBits: 6000,
    snrDb: 3.0,
    seed: 707,
  });
  const expectedNoiseVar = 1 / (2 * Math.pow(10, 3.0 / 10));
  assert.equal(bpskCal.signalPower, 1);
  assert.ok(Math.abs(bpskCal.noiseVariancePerDim - expectedNoiseVar) < 1e-12);
  assert.ok(
    Math.abs(bpskCal.measuredNoiseVarPerDim - expectedNoiseVar) < 0.025,
    `Expected noise var ~${expectedNoiseVar}, got ${bpskCal.measuredNoiseVarPerDim}`,
  );
  assert.equal(bpskCal.theoreticalSer, bpskCal.theoreticalBer);

  // QPSK SER formula: Ps = 2*Pb - Pb^2 at 4 dB
  const pb4 = theoreticalBerAwgn(4);
  const ps4 = theoreticalSerAwgn('qpsk', 4);
  assert.ok(Math.abs(ps4 - (2 * pb4 - pb4 * pb4)) < 1e-12);
  const qpsk4 = runDigitalCommSimulation({ modulation: 'qpsk', numBits: 8000, snrDb: 4, seed: 808 });
  assert.ok(Math.abs(qpsk4.empiricalSer - ps4) < 0.02, `SER=${qpsk4.empiricalSer} vs ${ps4}`);
  assert.ok(qpsk4.constellationStats.rmsEvmPct > 10);
});

test('stage6 digital comm: statistical BER improvement across SNR sweeps averaged over multiple seeds', () => {
  const seeds = [11, 23, 37, 53, 71];
  const snrs = [0, 3, 6, 9];
  for (const modulation of ['bpsk', 'qpsk'] as const) {
    const meanBers = snrs.map((snrDb) => {
      const sum = seeds.reduce(
        (acc, seed) =>
          acc +
          runDigitalCommSimulation({ modulation, numBits: 3000, snrDb, seed }).empiricalBer,
        0,
      );
      return sum / seeds.length;
    });
    for (let i = 1; i < meanBers.length; i++) {
      assert.ok(
        meanBers[i] < meanBers[i - 1],
        `Expected ${modulation} mean BER at ${snrs[i]} dB (${meanBers[i]}) < ${snrs[i - 1]} dB (${meanBers[i - 1]})`,
      );
    }
  }

  const qpskSweepRun = runDigitalCommSimulation({
    modulation: 'qpsk',
    numBits: 4000,
    snrDb: 6,
    seed: 91,
  });
  assert.equal(qpskSweepRun.snrSweep.length, 7);
  assert.ok(qpskSweepRun.snrSweep[0].empiricalBer > qpskSweepRun.snrSweep[3].empiricalBer);
  assert.ok(qpskSweepRun.snrSweep.every((pt) => Number.isFinite(pt.empiricalBer) && Number.isFinite(pt.theoreticalBer)));
  assert.ok(theoreticalSerAwgn('qpsk', 4) > theoreticalSerAwgn('bpsk', 4));
});

test('comparative DSP helpers compute genuine estimator tradeoffs on shared signals', () => {
  const white = generateRandomSignal({ distribution: 'gaussian', length: 200, mean: 0, variance: 1.5, seed: 303 });
  const varCmp = compareVarianceEstimators(white);
  assert.equal(varCmp.n, 200);
  assert.ok(varCmp.unbiasedVariance > varCmp.biasedVariance);
  assert.ok(Math.abs(varCmp.besselRatio - 200 / 199) < 1e-12);

  const shortAr = generateAR1Signal({ length: 160, a: 0.7, innovationVariance: 0.51, seed: 404, steadyStateInit: true });
  const acfCmp = compareAcfEstimators(shortAr, 80, 0.7);
  assert.equal(acfCmp.tailLag, 80);
  assert.ok(acfCmp.unbiasedTailRms > acfCmp.biasedTailRms);

  const fs = 8000;
  const offBin = new Float64Array(2048);
  const bg = generateRandomSignal({ distribution: 'gaussian', length: 2048, mean: 0, variance: 0.1, seed: 505 });
  for (let i = 0; i < 2048; i++) {
    offBin[i] = bg[i] + 1.4 * Math.sin((2 * Math.PI * 515.625 * i) / fs);
  }
  const specCmp = compareSpectralMethods(offBin, fs, 256, 0.5, 'hann');
  assert.ok(specCmp.periodogramFloorRippleStdDb > specCmp.welchFloorRippleStdDb);
  assert.ok(specCmp.sidelobeSuppressionGainDb > 5, `Expected Hann sidelobe suppression > 5 dB, got ${specCmp.sidelobeSuppressionGainDb}`);
});




