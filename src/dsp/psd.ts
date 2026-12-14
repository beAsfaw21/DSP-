/**
 * Spectral analysis utilities:
 * - Cooley-Tukey Radix-2 FFT
 * - Hann & Rectangular windows with exact coherent gain sum(h[n]) and energy U = sum(h[n]^2)
 * - Welch's averaged modified periodogram (matching scipy.signal.welch scaling='density')
 * - Single-sided Amplitude Spectrum |X(f)| (in signal amplitude units, distinct from PSD)
 * - Theoretical AR(1) Wiener-Khinchin one-sided PSD
 */

export type WindowType = 'hann' | 'rectangular';

export interface PsdPoint {
  freq: number;
  psd: number; // V^2 / Hz or FS^2 / Hz (one-sided)
  psdDb: number; // 10 * log10(psd)
  theoreticalPsd?: number; // V^2 / Hz
  theoreticalPsdDb?: number;
}

export interface SpectralPeak {
  bin: number;
  freq: number;
  psd: number;
  psdDb: number;
}

export interface WelchPsdResult {
  points: PsdPoint[];
  fs: number;
  nperseg: number;
  noverlap: number;
  overlapRatio: number;
  numSegments: number;
  df: number;
  windowType: WindowType;
  enbwBins: number;
  enbwHz: number;
  totalIntegratedPower: number; // sum(psd * df), approximates signal variance via Parseval
  peakFreq: number;
  peakPsd: number;
  peakPsdDb: number;
}

export interface AmplitudeSpectrumPoint {
  freq: number;
  amplitude: number; // Single-sided amplitude |X(f)| (in signal units, e.g. V or FS)
}

export interface AmplitudeSpectrumResult {
  points: AmplitudeSpectrumPoint[];
  fs: number;
  fftSize: number;
  df: number;
  windowType: WindowType;
  enbwBins: number;
  peakFreq: number;
  peakAmplitude: number;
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

export function createWindow(length: number, windowType: WindowType = 'hann'): Float64Array {
  const w = new Float64Array(length);
  if (length <= 0) return w;
  if (length === 1 || windowType === 'rectangular') {
    w.fill(1);
    return w;
  }
  for (let n = 0; n < length; n++) {
    w[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (length - 1)));
  }
  return w;
}

export function computeWindowMetrics(win: ArrayLike<number>): {
  coherentGainSum: number;
  energySum: number;
  enbwBins: number;
} {
  const len = win.length;
  if (len === 0) {
    return { coherentGainSum: 0, energySum: 0, enbwBins: 1 };
  }
  let coherentGainSum = 0;
  let energySum = 0;
  for (let i = 0; i < len; i++) {
    const v = win[i];
    coherentGainSum += v;
    energySum += v * v;
  }
  const enbwBins =
    coherentGainSum > 1e-12 ? (len * energySum) / (coherentGainSum * coherentGainSum) : 1;
  return { coherentGainSum, energySum, enbwBins };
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
  const twoSided = innovationVariance / fs / Math.max(denom, 1e-12);
  const isEdge = freq <= 1e-9 || Math.abs(freq - fs / 2) <= 1e-9;
  return isEdge ? twoSided : 2 * twoSided;
}

/**
 * Computes one-sided Welch PSD estimate using selectable windowing (Hann or Rectangular),
 * segment mean removal, and configurable overlap (clamped to [0, 0.9]).
 */
export function computeWelchPsd(
  samples: ArrayLike<number>,
  fs: number,
  nperseg = 256,
  overlapRatio = 0.5,
  ar1Theory?: { a: number; innovationVariance: number },
  windowType: WindowType = 'hann',
): WelchPsdResult {
  const safeFs = Number.isFinite(fs) && fs > 0 ? fs : 1;
  const n = samples.length;
  const clampedOverlap = Math.max(0, Math.min(0.9, Number.isFinite(overlapRatio) ? overlapRatio : 0.5));

  if (n === 0) {
    const fallbackSeg = Math.max(16, nextPowerOf2(nperseg));
    const df = safeFs / fallbackSeg;
    const win = createWindow(fallbackSeg, windowType);
    const { enbwBins } = computeWindowMetrics(win);
    return {
      points: [{ freq: 0, psd: 0, psdDb: -180 }],
      fs: safeFs,
      nperseg: fallbackSeg,
      noverlap: 0,
      overlapRatio: clampedOverlap,
      numSegments: 0,
      df,
      windowType,
      enbwBins,
      enbwHz: enbwBins * df,
      totalIntegratedPower: 0,
      peakFreq: 0,
      peakPsd: 0,
      peakPsdDb: -180,
    };
  }

  // Ensure segLen is a power of 2 <= n (or fallback if n < 16)
  let actualSegLen = 16;
  const targetCap = Math.max(16, Math.min(n, nextPowerOf2(Math.max(16, nperseg))));
  while (actualSegLen * 2 <= targetCap) {
    actualSegLen *= 2;
  }

  const noverlap = Math.min(actualSegLen - 1, Math.max(0, Math.floor(actualSegLen * clampedOverlap)));
  const effectiveOverlapRatio = noverlap / actualSegLen;
  const step = Math.max(1, actualSegLen - noverlap);

  const win = createWindow(actualSegLen, windowType);
  const { energySum: winEnergy, enbwBins } = computeWindowMetrics(win);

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
      accum[k] += (oneSidedFactor * mag2) / (safeFs * Math.max(winEnergy, 1e-18));
    }
    numSegments++;
  }

  // Fallback if signal was shorter than actualSegLen
  if (numSegments === 0) {
    const paddedLen = nextPowerOf2(n);
    const padWin = createWindow(n, windowType);
    const { energySum: padEnergy, enbwBins: padEnbw } = computeWindowMetrics(padWin);
    const pRe = new Float64Array(paddedLen);
    const pIm = new Float64Array(paddedLen);
    let m = 0;
    for (let i = 0; i < n; i++) m += samples[i];
    m /= n;
    for (let i = 0; i < n; i++) pRe[i] = (samples[i] - m) * padWin[i];
    fftRadix2(pRe, pIm);
    const df = safeFs / paddedLen;
    const pts: PsdPoint[] = [];
    let totalIntegratedPower = 0;
    let peakFreq = 0;
    let peakPsd = 0;
    let peakPsdDb = -Infinity;
    const paddedHalf = paddedLen / 2 + 1;

    for (let k = 0; k < paddedHalf; k++) {
      const freq = k * df;
      const factor = k === 0 || k === paddedLen / 2 ? 1 : 2;
      const psd = (factor * (pRe[k] * pRe[k] + pIm[k] * pIm[k])) / (safeFs * Math.max(padEnergy, 1e-18));
      const psdDb = 10 * Math.log10(Math.max(psd, 1e-18));
      const weight = k === 0 || k === paddedHalf - 1 ? 0.5 : 1;
      totalIntegratedPower += psd * df * weight;
      if (k > 0 && psdDb > peakPsdDb) {
        peakPsdDb = psdDb;
        peakPsd = psd;
        peakFreq = freq;
      }
      pts.push({ freq, psd, psdDb });
    }
    if (peakPsdDb === -Infinity && pts.length > 0) {
      peakPsdDb = pts[0].psdDb;
      peakPsd = pts[0].psd;
    }
    return {
      points: pts,
      fs: safeFs,
      nperseg: n,
      noverlap: 0,
      overlapRatio: 0,
      numSegments: 1,
      df,
      windowType,
      enbwBins: padEnbw,
      enbwHz: padEnbw * df,
      totalIntegratedPower,
      peakFreq,
      peakPsd,
      peakPsdDb,
    };
  }

  const df = safeFs / actualSegLen;
  const points: PsdPoint[] = new Array(halfBins);
  let totalIntegratedPower = 0;
  let peakFreq = 0;
  let peakPsd = 0;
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
      peakPsd = psd;
      peakFreq = freq;
    }

    const pt: PsdPoint = { freq, psd, psdDb };
    if (ar1Theory) {
      const th = theoreticalAr1PsdOneSided(freq, safeFs, ar1Theory.a, ar1Theory.innovationVariance);
      pt.theoreticalPsd = th;
      pt.theoreticalPsdDb = 10 * Math.log10(Math.max(th, 1e-18));
    }
    points[k] = pt;
  }

  if (peakPsdDb === -Infinity && points.length > 0) {
    peakPsdDb = points[0].psdDb;
    peakPsd = points[0].psd;
  }

  return {
    points,
    fs: safeFs,
    nperseg: actualSegLen,
    noverlap,
    overlapRatio: effectiveOverlapRatio,
    numSegments,
    df,
    windowType,
    enbwBins,
    enbwHz: enbwBins * df,
    totalIntegratedPower,
    peakFreq,
    peakPsd,
    peakPsdDb,
  };
}

/**
 * Computes single-sided Amplitude Spectrum |X(f)| (in signal amplitude units, e.g. Volts or FS)
 * with window coherent-gain normalization sum(w[n]) so a bin-centered cosine A*cos(...) has peak A.
 */
export function computeAmplitudeSpectrumDetailed(
  samples: ArrayLike<number>,
  fs: number,
  maxFftSize = 1024,
  windowType: WindowType = 'hann',
): AmplitudeSpectrumResult {
  const safeFs = Number.isFinite(fs) && fs > 0 ? fs : 1;
  if (samples.length === 0) {
    const fftSize = Math.max(16, nextPowerOf2(maxFftSize));
    return {
      points: [{ freq: 0, amplitude: 0 }],
      fs: safeFs,
      fftSize,
      df: safeFs / fftSize,
      windowType,
      enbwBins: windowType === 'hann' ? 1.5 : 1.0,
      peakFreq: 0,
      peakAmplitude: 0,
    };
  }

  let n = 16;
  const targetCap = Math.max(16, Math.min(samples.length, nextPowerOf2(Math.max(16, maxFftSize))));
  while (n * 2 <= targetCap) n *= 2;

  // If signal is shorter than 16 samples, zero-pad up to 16
  const validLen = Math.min(n, samples.length);
  const win = createWindow(validLen, windowType);
  const { coherentGainSum, enbwBins } = computeWindowMetrics(win);

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  let mean = 0;
  for (let i = 0; i < validLen; i++) mean += samples[i];
  mean /= Math.max(1, validLen);

  for (let i = 0; i < validLen; i++) {
    re[i] = (samples[i] - mean) * win[i];
  }
  fftRadix2(re, im);

  const half = n / 2 + 1;
  const df = safeFs / n;
  const points: AmplitudeSpectrumPoint[] = new Array(half);
  let peakFreq = 0;
  let peakAmplitude = 0;

  for (let k = 0; k < half; k++) {
    const mag = Math.hypot(re[k], im[k]);
    const scale = k === 0 || k === half - 1 ? 1 : 2;
    const amplitude = (scale * mag) / Math.max(coherentGainSum, 1e-12);
    const freq = k * df;
    points[k] = { freq, amplitude };
    if (k > 0 && amplitude > peakAmplitude) {
      peakAmplitude = amplitude;
      peakFreq = freq;
    }
  }

  return {
    points,
    fs: safeFs,
    fftSize: n,
    df,
    windowType,
    enbwBins,
    peakFreq,
    peakAmplitude,
  };
}

/**
 * Backwards-compatible helper returning only the AmplitudeSpectrumPoint[] array.
 */
export function computeAmplitudeSpectrum(
  samples: ArrayLike<number>,
  fs: number,
  maxFftSize = 1024,
  windowType: WindowType = 'hann',
): AmplitudeSpectrumPoint[] {
  return computeAmplitudeSpectrumDetailed(samples, fs, maxFftSize, windowType).points;
}

/**
 * Integrates one-sided Welch PSD over a selected frequency band [minHz, maxHz].
 */
export function computeBandPower(
  points: readonly PsdPoint[],
  df: number,
  minHz: number,
  maxHz: number,
): number {
  if (points.length === 0 || df <= 0) return 0;
  const lo = Math.min(minHz, maxHz);
  const hi = Math.max(minHz, maxHz);
  let sum = 0;
  const last = points.length - 1;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.freq >= lo - 1e-9 && p.freq <= hi + 1e-9) {
      const weight = i === 0 || i === last ? 0.5 : 1;
      sum += p.psd * df * weight;
    }
  }
  return sum;
}

/**
 * Extracts top local spectral peaks from a Welch PSD array.
 */
export function extractSpectralPeaks(
  points: readonly PsdPoint[],
  maxPeaks = 5,
  minBinSeparation = 2,
): SpectralPeak[] {
  if (points.length < 3) return [];
  const candidates: SpectralPeak[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const cur = points[i].psd;
    if (cur > 1e-15 && cur >= points[i - 1].psd && cur >= points[i + 1].psd) {
      candidates.push({
        bin: i,
        freq: points[i].freq,
        psd: cur,
        psdDb: points[i].psdDb,
      });
    }
  }
  candidates.sort((a, b) => b.psd - a.psd);

  const picked: SpectralPeak[] = [];
  for (const c of candidates) {
    if (picked.every((p) => Math.abs(p.bin - c.bin) >= minBinSeparation)) {
      picked.push(c);
      if (picked.length >= maxPeaks) break;
    }
  }
  return picked;
}

export interface SpectralMethodComparison {
  welchActive: WelchPsdResult;
  singlePeriodogram: WelchPsdResult;
  welchHann: WelchPsdResult;
  welchRect: WelchPsdResult;
  welchFloorRippleStdDb: number;
  periodogramFloorRippleStdDb: number;
  hannSidelobeFloorDb: number;
  rectSidelobeFloorDb: number;
  sidelobeSuppressionGainDb: number;
}

function computeFloorRippleStdDb(points: readonly PsdPoint[], peakFreq: number, df: number): number {
  if (points.length < 6) return 0;
  const bg = points.filter((p) => p.freq > 0 && Math.abs(p.freq - peakFreq) > Math.max(df * 4, 25));
  const subset = bg.length >= 4 ? bg : points;
  let mean = 0;
  for (let i = 0; i < subset.length; i++) mean += subset[i].psdDb;
  mean /= subset.length;
  let m2 = 0;
  for (let i = 0; i < subset.length; i++) {
    const d = subset[i].psdDb - mean;
    m2 += d * d;
  }
  return Math.sqrt(m2 / subset.length);
}

function medianSidelobeNearPeakDb(points: readonly PsdPoint[], peakFreq: number, df: number): number {
  if (points.length < 8) return -180;
  // Inspect spectral skirt 4..10 bins away from dominant peak to capture window leakage
  const skirt = points.filter((p) => {
    const distBins = Math.abs(p.freq - peakFreq) / Math.max(df, 1e-9);
    return distBins >= 4 && distBins <= 10;
  });
  if (skirt.length === 0) return computeFloorRippleStdDb(points, peakFreq, df);
  const vals = skirt.map((p) => p.psdDb).sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)];
}

/**
 * Computes real computational alternatives on the exact same signal:
 * 1) Active Welch PSD vs Single-Segment Unaveraged Periodogram (K=1)
 * 2) Hann Window vs Rectangular Window spectral leakage & ENBW comparison
 */
export function compareSpectralMethods(
  samples: ArrayLike<number>,
  fs: number,
  nperseg = 256,
  overlapRatio = 0.5,
  activeWindow: WindowType = 'hann',
): SpectralMethodComparison {
  const welchHann = computeWelchPsd(samples, fs, nperseg, overlapRatio, undefined, 'hann');
  const welchRect = computeWelchPsd(samples, fs, nperseg, overlapRatio, undefined, 'rectangular');
  const welchActive = activeWindow === 'hann' ? welchHann : welchRect;
  const singleSegLen = Math.min(Math.max(16, samples.length), 2048);
  const singlePeriodogram = computeWelchPsd(samples, fs, singleSegLen, 0, undefined, activeWindow);

  const welchFloorRippleStdDb = computeFloorRippleStdDb(
    welchActive.points,
    welchActive.peakFreq,
    welchActive.df,
  );
  const periodogramFloorRippleStdDb = computeFloorRippleStdDb(
    singlePeriodogram.points,
    singlePeriodogram.peakFreq,
    singlePeriodogram.df,
  );

  const hannSidelobeFloorDb = medianSidelobeNearPeakDb(
    welchHann.points,
    welchHann.peakFreq,
    welchHann.df,
  );
  const rectSidelobeFloorDb = medianSidelobeNearPeakDb(
    welchRect.points,
    welchRect.peakFreq,
    welchRect.df,
  );

  return {
    welchActive,
    singlePeriodogram,
    welchHann,
    welchRect,
    welchFloorRippleStdDb,
    periodogramFloorRippleStdDb,
    hannSidelobeFloorDb,
    rectSidelobeFloorDb,
    sidelobeSuppressionGainDb: rectSidelobeFloorDb - hannSidelobeFloorDb,
  };
}

