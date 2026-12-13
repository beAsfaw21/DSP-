/**
 * Deterministic 32-bit seeded PRNG (Mulberry32) and analytical probability functions.
 * Every simulation uses an explicit integer seed so realizations are bit-reproducible.
 */

export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    // Mix initial seed using MurmurHash3 finalizer avalanche
    let s = (Math.floor(seed) | 0) ^ 0x9e3779b9;
    s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
    s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
    this.state = (s ^ (s >>> 16)) >>> 0;
  }

  /** Uniform floating-point variate in [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform variate in [min, max) */
  uniform(min = 0, max = 1): number {
    return min + (max - min) * this.next();
  }

  /** Standard normal variate N(0, 1) via Box-Muller transform */
  gaussian(mean = 0, std = 1): number {
    let u1 = this.next();
    while (u1 <= 1e-12) {
      u1 = this.next();
    }
    const u2 = this.next();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + std * z0;
  }
}

/** Complementary error function erfc(x) via Abramowitz & Stegun 7.1.26 (max error ~1.5e-7) */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1.0 / (1.0 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? ans : 2.0 - ans;
}

/** Gaussian tail probability Q(x) = P(Z > x) = 0.5 * erfc(x / sqrt(2)) */
export function qFunction(x: number): number {
  return 0.5 * erfc(x / Math.SQRT2);
}

/** Analytical Gaussian PDF f(x) = (1 / (sigma * sqrt(2*pi))) * exp(-0.5 * ((x - mu)/sigma)^2) */
export function gaussianPdf(x: number, mean: number, variance: number): number {
  const sigma = Math.sqrt(Math.max(variance, 1e-12));
  const z = (x - mean) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

/** Analytical Uniform PDF on [a, b] where mean = (a+b)/2 and variance = (b-a)^2 / 12 */
export function uniformPdf(x: number, mean: number, variance: number): number {
  const halfWidth = Math.sqrt(3 * Math.max(variance, 1e-12));
  const a = mean - halfWidth;
  const b = mean + halfWidth;
  if (x >= a && x <= b) {
    return 1 / (b - a);
  }
  return 0;
}

export function uniformBoundsFromMoments(mean: number, variance: number): { a: number; b: number } {
  const halfWidth = Math.sqrt(3 * Math.max(variance, 1e-12));
  return { a: mean - halfWidth, b: mean + halfWidth };
}
