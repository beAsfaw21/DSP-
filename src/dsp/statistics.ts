import { gaussianPdf, uniformBoundsFromMoments, uniformPdf } from './prng';
import { generateRandomSignal, NoiseDistribution } from './signalGeneration';

export interface StatisticalSummary {
  n: number;
  sampleMean: number;
  unbiasedVariance: number;
  sampleStd: number;
  standardErrorOfMean: number;
  min: number;
  max: number;
  skewness: number;
  excessKurtosis: number;
}

export interface HistogramBin {
  x0: number;
  x1: number;
  center: number;
  count: number;
  density: number; // count / (N * binWidth), integrates to 1.0
  theoreticalDensity: number;
}

export interface PdfCurvePoint {
  x: number;
  density: number;
}

export interface ConvergencePoint {
  n: number;
  sampleMean: number;
  unbiasedVariance: number;
  meanAbsError: number;
  varianceAbsError: number;
  theoreticalSE: number;
}

/** Computes sample Pearson linear correlation r(a, b) across equal-length numeric arrays. */
export function computePearsonCorrelation(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  return denom > 1e-15 ? num / denom : 0;
}

/** Computes sample mean, unbiased sample variance (ddof = 1), and higher-order moments. */
export function computeStatistics(samples: ArrayLike<number>): StatisticalSummary {
  const n = samples.length;
  if (n === 0) {
    return {
      n: 0,
      sampleMean: 0,
      unbiasedVariance: 0,
      sampleStd: 0,
      standardErrorOfMean: 0,
      min: 0,
      max: 0,
      skewness: 0,
      excessKurtosis: 0,
    };
  }

  let sum = 0;
  let min = samples[0];
  let max = samples[0];
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const sampleMean = sum / n;

  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = samples[i] - sampleMean;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }

  const unbiasedVariance = n > 1 ? m2 / (n - 1) : 0;
  const sampleStd = Math.sqrt(unbiasedVariance);
  const biasedStd = Math.sqrt(m2 / n);
  const skewness = biasedStd > 1e-12 ? m3 / n / Math.pow(biasedStd, 3) : 0;
  const excessKurtosis = biasedStd > 1e-12 ? m4 / n / Math.pow(biasedStd, 4) - 3 : 0;

  return {
    n,
    sampleMean,
    unbiasedVariance,
    sampleStd,
    standardErrorOfMean: sampleStd / Math.sqrt(n),
    min,
    max,
    skewness,
    excessKurtosis,
  };
}

/**
 * Computes a normalized probability-density histogram where:
 *   sum_k density_k * binWidth = 1.0
 */
export function computeNormalizedHistogram(
  samples: ArrayLike<number>,
  numBins: number,
  distribution: NoiseDistribution,
  theoreticalMean: number,
  theoreticalVariance: number,
  fixedRange?: [number, number],
): { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number } {
  const n = samples.length;
  if (n === 0) {
    return { bins: [], pdfCurve: [], binWidth: 1 };
  }

  let rangeMin: number;
  let rangeMax: number;
  if (fixedRange) {
    [rangeMin, rangeMax] = fixedRange;
  } else {
    let minVal = samples[0];
    let maxVal = samples[0];
    for (let i = 1; i < n; i++) {
      if (samples[i] < minVal) minVal = samples[i];
      if (samples[i] > maxVal) maxVal = samples[i];
    }
    if (distribution === 'uniform') {
      const { a, b } = uniformBoundsFromMoments(theoreticalMean, theoreticalVariance);
      minVal = Math.min(minVal, a);
      maxVal = Math.max(maxVal, b);
    } else {
      const sigma = Math.sqrt(Math.max(theoreticalVariance, 1e-12));
      minVal = Math.min(minVal, theoreticalMean - 3.5 * sigma);
      maxVal = Math.max(maxVal, theoreticalMean + 3.5 * sigma);
    }
    const pad = Math.max((maxVal - minVal) * 0.04, 1e-6);
    rangeMin = minVal - pad;
    rangeMax = maxVal + pad;
  }

  const span = Math.max(rangeMax - rangeMin, 1e-9);
  const binWidth = span / numBins;
  const counts = new Array<number>(numBins).fill(0);

  for (let i = 0; i < n; i++) {
    const idx = Math.floor((samples[i] - rangeMin) / binWidth);
    const clamped = Math.max(0, Math.min(numBins - 1, idx));
    counts[clamped]++;
  }

  const pdfFn = distribution === 'gaussian' ? gaussianPdf : uniformPdf;
  const bins: HistogramBin[] = new Array(numBins);
  for (let k = 0; k < numBins; k++) {
    const x0 = rangeMin + k * binWidth;
    const x1 = x0 + binWidth;
    const center = 0.5 * (x0 + x1);
    bins[k] = {
      x0,
      x1,
      center,
      count: counts[k],
      density: counts[k] / (n * binWidth),
      theoreticalDensity: pdfFn(center, theoreticalMean, theoreticalVariance),
    };
  }

  const curveSamples = 160;
  const pdfCurve: PdfCurvePoint[] = new Array(curveSamples);
  for (let i = 0; i < curveSamples; i++) {
    const x = rangeMin + (i / (curveSamples - 1)) * span;
    pdfCurve[i] = {
      x,
      density: pdfFn(x, theoreticalMean, theoreticalVariance),
    };
  }

  return { bins, pdfCurve, binWidth };
}

/** Evaluates convergence of sample mean and unbiased variance across sample lengths. */
export function computeSampleSizeConvergence(
  distribution: NoiseDistribution,
  theoreticalMean: number,
  theoreticalVariance: number,
  seed: number,
  sampleSizes: readonly number[] = [100, 1000, 10000],
): ConvergencePoint[] {
  const sigma = Math.sqrt(Math.max(theoreticalVariance, 0));
  return sampleSizes.map((n, idx) => {
    const sig = generateRandomSignal({
      distribution,
      length: n,
      mean: theoreticalMean,
      variance: theoreticalVariance,
      seed: seed + idx * 101,
    });
    const stats = computeStatistics(sig);
    return {
      n,
      sampleMean: stats.sampleMean,
      unbiasedVariance: stats.unbiasedVariance,
      meanAbsError: Math.abs(stats.sampleMean - theoreticalMean),
      varianceAbsError: Math.abs(stats.unbiasedVariance - theoreticalVariance),
      theoreticalSE: sigma / Math.sqrt(n),
    };
  });
}

export interface VarianceEstimatorComparison {
  n: number;
  sampleMean: number;
  unbiasedVariance: number;
  biasedVariance: number;
  besselRatio: number;
  relativeBiasPct: number;
}

/** Compares Bessel-corrected (N - 1) vs naive (N) variance estimators on the same sample vector. */
export function compareVarianceEstimators(samples: ArrayLike<number>): VarianceEstimatorComparison {
  const n = samples.length;
  if (n === 0) {
    return {
      n: 0,
      sampleMean: 0,
      unbiasedVariance: 0,
      biasedVariance: 0,
      besselRatio: 1,
      relativeBiasPct: 0,
    };
  }
  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i];
  const sampleMean = sum / n;
  let m2 = 0;
  for (let i = 0; i < n; i++) {
    const d = samples[i] - sampleMean;
    m2 += d * d;
  }
  const biasedVariance = m2 / n;
  const unbiasedVariance = n > 1 ? m2 / (n - 1) : biasedVariance;
  return {
    n,
    sampleMean,
    unbiasedVariance,
    biasedVariance,
    besselRatio: n > 1 ? n / (n - 1) : 1,
    relativeBiasPct: 100 / n,
  };
}

