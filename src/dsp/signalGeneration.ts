import { SeededRNG, uniformBoundsFromMoments } from './prng';

export type NoiseDistribution = 'gaussian' | 'uniform';

export interface SignalGenerationParams {
  distribution: NoiseDistribution;
  length: number;
  mean: number;
  variance: number;
  seed: number;
}

export interface AR1Params {
  length: number;
  a: number; // |a| < 1 for wide-sense stationarity
  innovationVariance: number;
  seed: number;
  steadyStateInit?: boolean; // true: x[-1] ~ N(0, sigma_w^2 / (1 - a^2)), false: x[-1] = 0
}

/**
 * Generates an i.i.d. random signal realization from either Gaussian N(mu, sigma^2)
 * or Uniform U(a, b) parameterized by target mean and variance.
 */
export function generateRandomSignal(params: SignalGenerationParams): number[] {
  const { distribution, length, mean, variance, seed } = params;
  const rng = new SeededRNG(seed);
  const std = Math.sqrt(Math.max(variance, 0));
  const out = new Array<number>(length);

  if (distribution === 'gaussian') {
    for (let i = 0; i < length; i++) {
      out[i] = rng.gaussian(mean, std);
    }
  } else {
    const { a, b } = uniformBoundsFromMoments(mean, variance);
    for (let i = 0; i < length; i++) {
      out[i] = rng.uniform(a, b);
    }
  }
  return out;
}

/**
 * Generates a first-order autoregressive (AR(1)) correlated random process:
 *   x[n] = a * x[n - 1] + w[n],  where w[n] ~ N(0, sigma_w^2) and |a| < 1.
 * Stationary variance is sigma_x^2 = sigma_w^2 / (1 - a^2).
 */
export function generateAR1Signal(params: AR1Params): number[] {
  const { length, a, innovationVariance, seed, steadyStateInit = true } = params;
  const clampedA = Math.max(-0.99, Math.min(0.99, a));
  const rng = new SeededRNG(seed);
  const sigmaW = Math.sqrt(Math.max(innovationVariance, 0));
  const out = new Array<number>(length);

  let prev = 0;
  if (steadyStateInit && Math.abs(clampedA) < 1) {
    const stationaryStd = sigmaW / Math.sqrt(1 - clampedA * clampedA);
    prev = rng.gaussian(0, stationaryStd);
  }

  for (let i = 0; i < length; i++) {
    const w = rng.gaussian(0, sigmaW);
    const current = clampedA * prev + w;
    out[i] = current;
    prev = current;
  }
  return out;
}
