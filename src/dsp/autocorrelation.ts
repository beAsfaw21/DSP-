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

/**
 * Computes sample autocovariance / autocorrelation for non-negative lags k = 0..maxLag.
 * Mean-centered before lag summation so sample covariance reflects temporal dependence
 * rather than DC offset.
 *
 * Biased estimator:   R^(b)[k] = (1 / N) * sum_{n=0}^{N-1-k} (x[n]-xbar)(x[n+k]-xbar)
 * Unbiased estimator: R^(u)[k] = (1 / (N - k)) * sum_{n=0}^{N-1-k} (x[n]-xbar)(x[n+k]-xbar)
 */
export function computeAutocorrelation(
  samples: readonly number[],
  maxLag: number,
  normalization: AcfNormalization = 'biased',
  theoreticalA = 0,
): AutocorrelationResult {
  const n = samples.length;
  const clampedMaxLag = Math.max(1, Math.min(maxLag, n - 1));

  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i];
  const mean = n > 0 ? sum / n : 0;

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

  const r0 = raw[0] > 1e-15 ? raw[0] : 1;
  let effectiveDecayLag: number | null = null;
  const threshold = Math.exp(-1);

  for (let k = 0; k <= clampedMaxLag; k++) {
    const rho = raw[0] > 1e-15 ? raw[k] / r0 : k === 0 ? 1 : 0;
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
    confidenceBound95: n > 0 ? 1.96 / Math.sqrt(n) : 0,
    r0: raw[0],
    lag1Correlation: normalized[1] ?? 0,
    lag5Correlation: normalized[Math.min(5, clampedMaxLag)] ?? 0,
    effectiveDecayLag,
  };
}
