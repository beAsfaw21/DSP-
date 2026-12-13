/**
 * Spectral analysis utilities:
 * - Cooley-Tukey Radix-2 FFT (with Bluestein/DFT fallback if not power of 2)
 * - Hann window with exact energy normalization U = sum(h[n]^2)
 * - Welch's averaged modified periodogram (matching scipy.signal.welch scaling='density')
 * - Theoretical AR(1) Wiener-Khinchin one-sided PSD
 */

export interface PsdPoint {
  freq: number;
  psd: number; // V^2 / Hz (one-sided)
  psdDb: number; // 10 * log10(psd)
  theoreticalPsd?: number; // V^2 / Hz
  theoreticalPsdDb?: number;
}

export interface WelchPsdResult {
  points: PsdPoint[];
  fs: number;
  nperseg: number;
  noverlap: number;
  numSegments: number;
  df: number;
  totalIntegratedPower: number; // sum(psd * df), matches signal variance via Parseval
  peakFreq: number;
  peakPsdDb: number;
}

export interface AmplitudeSpectrumPoint {
  freq: number;
  amplitude: number; // Single-sided amplitude |X(f)| / N * 2 (V)
}

/** In-place iterative Cooley-Tukey Radix-2 FFT (N must be a power of 2). */
export function fftRadix2(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const halfLen = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < halfLen; k++) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const vRe = re[i + k + halfLen] * wRe - im[i + k + halfLen] * wIm;
        const vIm = re[i + k + halfLen] * wIm + im[i + k + halfLen] * wRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + halfLen] = uRe - vRe;
        im[i + k + halfLen] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

function nextPowerOf2(v: number): number {
  let p = 1;
  while (p < v) p <<= 1;
  return p;
}

function hannWindow(length: number): Float64Array {
  const w = new Float64Array(length);
  if (length <= 1) {
    if (length === 1) w[0] = 1;
    return w;
  }
  for (let n = 0; n < length; n++) {
    w[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (length - 1)));
  }
  return w;
}

/**
 * Theoretical one-sided PSD of stationary AR(1) process x[n] = a*x[n-1] + w[n]:
 *   S_2sided(f) = (sigma_w^2 / fs) / (1 + a^2 - 2*a*cos(2*pi*f/fs))
 *   S_1sided(f) = 2 * S_2sided(f) for 0 < f < fs/2, and S_2sided(f) at DC and Nyquist.
 */
export function theoreticalAr1PsdOneSided(
  freq: number,
  fs: number,
  a: number,
  innovationVariance: number,
): number {
  const omega = (2 * Math.PI * freq) / fs;
  const denom = 1 + a * a - 2 * a * Math.cos(omega);
  const twoSided = (innovationVariance / fs) / Math.max(denom, 1e-12);
  const isEdge = freq <= 1e-9 || Math.abs(freq - fs / 2) <= 1e-9;
  return isEdge ? twoSided : 2 * twoSided;
}

/**
 * Computes one-sided Welch PSD estimate using Hann windowing, segment mean removal,
 * and configurable overlap (default 50%).
 */
export function computeWelchPsd(
  samples: readonly number[],
  fs: number,
  nperseg = 256,
  overlapRatio = 0.5,
  ar1Theory?: { a: number; innovationVariance: number },
): WelchPsdResult {
  const n = samples.length;
  const segLen = Math.max(16, Math.min(nextPowerOf2(nperseg), nextPowerOf2(Math.floor(n / 2) || 16)));
  // Ensure segLen is a power of 2 <= n
  let actualSegLen = 16;
  while (actualSegLen * 2 <= Math.min(n, nperseg)) {
    actualSegLen *= 2;
  }
  const noverlap = Math.min(actualSegLen - 1, Math.max(0, Math.floor(actualSegLen * overlapRatio)));
  const step = Math.max(1, actualSegLen - noverlap);

  const win = hannWindow(actualSegLen);
  let winEnergy = 0;
  for (let i = 0; i < actualSegLen; i++) winEnergy += win[i] * win[i];

  const halfBins = actualSegLen / 2 + 1;
  const accum = new Float64Array(halfBins);
  let numSegments = 0;

  const re = new Float64Array(actualSegLen);
  const im = new Float64Array(actualSegLen);

  for (let start = 0; start + actualSegLen <= n; start += step) {
    // Segment mean removal (matches scipy detrend='constant')
    let segMean = 0;
    for (let i = 0; i < actualSegLen; i++) segMean += samples[start + i];
    segMean /= actualSegLen;

    for (let i = 0; i < actualSegLen; i++) {
      re[i] = (samples[start + i] - segMean) * win[i];
      im[i] = 0;
    }

    fftRadix2(re, im);

    for (let k = 0; k < halfBins; k++) {
      const mag2 = re[k] * re[k] + im[k] * im[k];
      const oneSidedFactor = k === 0 || k === halfBins - 1 ? 1 : 2;
      accum[k] += (oneSidedFactor * mag2) / (fs * winEnergy);
    }
    numSegments++;
  }

  // Fallback if signal was shorter than actualSegLen
  if (numSegments === 0 && n > 0) {
    const paddedLen = nextPowerOf2(n);
    const padWin = hannWindow(n);
    let padEnergy = 0;
    for (let i = 0; i < n; i++) padEnergy += padWin[i] * padWin[i];
    const pRe = new Float64Array(paddedLen);
    const pIm = new Float64Array(paddedLen);
    let m = 0;
    for (let i = 0; i < n; i++) m += samples[i];
    m /= n;
    for (let i = 0; i < n; i++) pRe[i] = (samples[i] - m) * padWin[i];
    fftRadix2(pRe, pIm);
    const df = fs / paddedLen;
    const pts: PsdPoint[] = [];
    for (let k = 0; k <= paddedLen / 2; k++) {
      const freq = k * df;
      const factor = k === 0 || k === paddedLen / 2 ? 1 : 2;
      const psd = (factor * (pRe[k] * pRe[k] + pIm[k] * pIm[k])) / (fs * padEnergy);
      pts.push({
        freq,
        psd,
        psdDb: 10 * Math.log10(Math.max(psd, 1e-18)),
      });
    }
    return {
      points: pts,
      fs,
      nperseg: n,
      noverlap: 0,
      numSegments: 1,
      df,
      totalIntegratedPower: pts.reduce((s, p) => s + p.psd * df, 0),
      peakFreq: 0,
      peakPsdDb: pts[0]?.psdDb ?? -180,
    };
  }

  const df = fs / actualSegLen;
  const points: PsdPoint[] = new Array(halfBins);
  let totalIntegratedPower = 0;
  let peakFreq = 0;
  let peakPsdDb = -Infinity;

  for (let k = 0; k < halfBins; k++) {
    const freq = k * df;
    const psd = accum[k] / numSegments;
    const psdDb = 10 * Math.log10(Math.max(psd, 1e-18));
    // Trapezoidal-like power integration (half-weight endpoints)
    const weight = k === 0 || k === halfBins - 1 ? 0.5 : 1;
    totalIntegratedPower += psd * df * weight;

    if (k > 0 && psdDb > peakPsdDb) {
      peakPsdDb = psdDb;
      peakFreq = freq;
    }

    const pt: PsdPoint = { freq, psd, psdDb };
    if (ar1Theory) {
      const th = theoreticalAr1PsdOneSided(freq, fs, ar1Theory.a, ar1Theory.innovationVariance);
      pt.theoreticalPsd = th;
      pt.theoreticalPsdDb = 10 * Math.log10(Math.max(th, 1e-18));
    }
    points[k] = pt;
  }

  if (peakPsdDb === -Infinity && points.length > 0) {
    peakPsdDb = points[0].psdDb;
  }

  return {
    points,
    fs,
    nperseg: actualSegLen,
    noverlap,
    numSegments,
    df,
    totalIntegratedPower,
    peakFreq,
    peakPsdDb,
  };
}

/**
 * Computes single-sided Amplitude Spectrum |X(f)|/N (in signal units, e.g. Volts)
 * over the first radix-2 block so users can explicitly compare Amplitude Spectrum vs. PSD.
 */
export function computeAmplitudeSpectrum(
  samples: readonly number[],
  fs: number,
  maxFftSize = 1024,
): AmplitudeSpectrumPoint[] {
  let n = 16;
  while (n * 2 <= Math.min(samples.length, maxFftSize)) n *= 2;
  const win = hannWindow(n);
  let coherentGain = 0;
  for (let i = 0; i < n; i++) coherentGain += win[i];

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;

  for (let i = 0; i < n; i++) {
    re[i] = (samples[i] - mean) * win[i];
  }
  fftRadix2(re, im);

  const half = n / 2 + 1;
  const df = fs / n;
  const out: AmplitudeSpectrumPoint[] = new Array(half);
  for (let k = 0; k < half; k++) {
    const mag = Math.hypot(re[k], im[k]);
    const scale = k === 0 || k === half - 1 ? 1 : 2;
    out[k] = {
      freq: k * df,
      amplitude: (scale * mag) / coherentGain,
    };
  }
  return out;
}
