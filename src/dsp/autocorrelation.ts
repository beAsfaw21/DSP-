export type AcfNormalization = 'biased' | 'unbiased';

export interface AutocorrelationResult {
  lags: number[];
  raw: number[]; // R_xx[k] in signal units^2
  normalized: number[]; // rho_xx[k] = R_xx[k] / R_xx[0]
  theoreticalNormalized: number[]; // a^|k| for AR(1) or delta[k] for white noise
  confidenceBound95: number; // 1.96 / sqrt(N) for white noise null hypothesis
  r0: number;
  lag1Correlation: number;
  lag5Correlation: number;
  effectiveDecayLag: number | null; // First lag where |rho| < 1/e
}

export interface SymmetricAutocorrelationResult {
  lags: number[]; // -clampedMaxLag .. 0 .. +clampedMaxLag
  raw: number[]; // R_xx[k] = R_xx[-k] in signal units^2
  normalized: number[]; // rho_xx[k] = rho_xx[-k]
  theoreticalNormalized: number[]; // a^|k|
  confidenceBound95: number; // 1.96 / sqrt(N)
  zeroLagIndex: number; // index where lags[idx] === 0
  r0: number;
}

/**
 * Computes sample autocovariance / autocorrelation for non-negative lags k = 0..maxLag.
 * Mean-centered before lag summation so sample covariance reflects temporal dependence
 * rather than DC offset.
 *
 * Biased estimator:   R^(b)[k] = (1 / N) * sum_{n=0}^{N-1-k} (x[n]-xbar)(x[n+k]-xbar)
 * Unbiased estimator: R^(u)[k] = (1 / (N - k)) * sum_{n=0}^{N-1-k} (x[n]-xbar)(x[n+k]-xbar)
 */
export function computeAutocorrelation(
  samples: ArrayLike<number>,
  maxLag: number,
  normalization: AcfNormalization = 'biased',
  theoreticalA = 0,
): AutocorrelationResult {
  const n = samples.length;
  if (n <= 1) {
    return {
      lags: [0],
      raw: [0],
      normalized: [n === 1 ? 1 : 0],
      theoreticalNormalized: [1],
      confidenceBound95: n === 1 ? 1.96 : 0,
      r0: 0,
      lag1Correlation: 0,
      lag5Correlation: 0,
      effectiveDecayLag: null,
    };
  }

  const clampedMaxLag = Math.max(1, Math.min(Math.round(maxLag), n - 1));

  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i];
  const mean = sum / n;

  const centered = new Float64Array(n);
  for (let i = 0; i < n; i++) centered[i] = samples[i] - mean;

  const lags = new Array<number>(clampedMaxLag + 1);
  const raw = new Array<number>(clampedMaxLag + 1);
  const normalized = new Array<number>(clampedMaxLag + 1);
  const theoreticalNormalized = new Array<number>(clampedMaxLag + 1);

  for (let k = 0; k <= clampedMaxLag; k++) {
    let acc = 0;
    const limit = n - k;
    for (let i = 0; i < limit; i++) {
      acc += centered[i] * centered[i + k];
    }
    const denom = normalization === 'biased' ? n : Math.max(1, n - k);
    lags[k] = k;
    raw[k] = acc / denom;
    theoreticalNormalized[k] = Math.pow(theoreticalA, k);
  }

  const hasVariance = raw[0] > 1e-15;
  const r0 = hasVariance ? raw[0] : 1;
  let effectiveDecayLag: number | null = null;
  const threshold = Math.exp(-1);

  for (let k = 0; k <= clampedMaxLag; k++) {
    const rho = hasVariance ? raw[k] / r0 : k === 0 ? 1 : 0;
    normalized[k] = rho;
    if (k > 0 && effectiveDecayLag === null && Math.abs(rho) <= threshold) {
      effectiveDecayLag = k;
    }
  }

  return {
    lags,
    raw,
    normalized,
    theoreticalNormalized,
    confidenceBound95: 1.96 / Math.sqrt(n),
    r0: raw[0],
    lag1Correlation: normalized[1] ?? 0,
    lag5Correlation: normalized[Math.min(5, clampedMaxLag)] ?? 0,
    effectiveDecayLag,
  };
}

/**
 * Expands non-negative autocorrelation lags [0..K] into symmetric two-sided lags [-K..+K]
 * using real-signal even symmetry R_xx[-k] = R_xx[k].
 */
export function toSymmetricAutocorrelation(
  acf: AutocorrelationResult,
): SymmetricAutocorrelationResult {
  const maxPosIdx = acf.lags.length - 1;
  const total = maxPosIdx * 2 + 1;
  const lags = new Array<number>(total);
  const raw = new Array<number>(total);
  const normalized = new Array<number>(total);
  const theoreticalNormalized = new Array<number>(total);

  for (let i = 0; i < total; i++) {
    const k = i - maxPosIdx;
    const absIdx = Math.abs(k);
    lags[i] = k;
    raw[i] = acf.raw[absIdx] ?? 0;
    normalized[i] = acf.normalized[absIdx] ?? 0;
    theoreticalNormalized[i] = acf.theoreticalNormalized[absIdx] ?? 0;
  }

  return {
    lags,
    raw,
    normalized,
    theoreticalNormalized,
    confidenceBound95: acf.confidenceBound95,
    zeroLagIndex: maxPosIdx,
    r0: acf.r0,
  };
}

export function computeSymmetricAutocorrelation(
  samples: ArrayLike<number>,
  maxLag: number,
  normalization: AcfNormalization = 'biased',
  theoreticalA = 0,
): SymmetricAutocorrelationResult {
  return toSymmetricAutocorrelation(
    computeAutocorrelation(samples, maxLag, normalization, theoreticalA),
  );
}

/** Converts integer lag k (samples) and sample rate (Hz) to lag time in milliseconds. */
export function lagToTimeMs(lagSamples: number, sampleRate: number): number {
  if (sampleRate <= 0) return 0;
  return (lagSamples / sampleRate) * 1000;
}

/** Converts nonzero lag |k| (samples) and sample rate (Hz) to fundamental frequency in Hz. */
export function lagToFrequencyHz(lagSamples: number, sampleRate: number): number | null {
  const absLag = Math.abs(lagSamples);
  if (absLag <= 0 || sampleRate <= 0) return null;
  return sampleRate / absLag;
}

export interface AcfEstimatorComparison {
  biased: AutocorrelationResult;
  unbiased: AutocorrelationResult;
  tailLag: number;
  biasedTailRms: number;
  unbiasedTailRms: number;
  tailAmplificationFactor: number;
}

/** Computes biased (1/N) and unbiased (1/(N-k)) ACF side-by-side on the exact same signal. */
export function compareAcfEstimators(
  samples: ArrayLike<number>,
  maxLag: number,
  theoreticalA = 0,
): AcfEstimatorComparison {
  const biased = computeAutocorrelation(samples, maxLag, 'biased', theoreticalA);
  const unbiased = computeAutocorrelation(samples, maxLag, 'unbiased', theoreticalA);
  const kEnd = biased.lags.length - 1;
  const kStart = Math.max(1, Math.floor(kEnd * 0.65));
  let sumB = 0;
  let sumU = 0;
  let count = 0;
  for (let k = kStart; k <= kEnd; k++) {
    const rb = biased.normalized[k] ?? 0;
    const ru = unbiased.normalized[k] ?? 0;
    sumB += rb * rb;
    sumU += ru * ru;
    count++;
  }
  const biasedTailRms = count > 0 ? Math.sqrt(sumB / count) : 0;
  const unbiasedTailRms = count > 0 ? Math.sqrt(sumU / count) : 0;
  return {
    biased,
    unbiased,
    tailLag: kEnd,
    biasedTailRms,
    unbiasedTailRms,
    tailAmplificationFactor: biasedTailRms > 1e-12 ? unbiasedTailRms / biasedTailRms : 1,
  };
}

