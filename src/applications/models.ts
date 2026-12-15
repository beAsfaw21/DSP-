import {
  AcfNormalization,
  AmplitudeSpectrumPoint,
  AutocorrelationResult,
  CommSimResult,
  computeAmplitudeSpectrum,
  computeAutocorrelation,
  computeBandPower,
  computeNormalizedHistogram,
  computeStatistics,
  computeWelchPsd,
  extractSpectralPeaks,
  generateAR1Signal,
  generateRandomSignal,
  HistogramBin,
  ModulationScheme,
  NoiseDistribution,
  PdfCurvePoint,
  runDigitalCommSimulation,
  SeededRNG,
  SpectralPeak,
  StatisticalSummary,
  WelchPsdResult,
  WindowType,
} from '../dsp';

// ============================================================================
// 1. MEDICAL SENSOR MEASUREMENT SIMULATOR (NON-CLINICAL SYNTHETIC MODEL)
// ============================================================================
export interface MedicalSensorParams {
  noiseType: NoiseDistribution;
  noiseStd: number;
  dcOffset: number;
  numSamples: number;
  correlatedNoise: boolean;
  correlationA: number;
  seed: number;
}

export interface MedicalSensorOutput {
  time: number[];
  reference: number[];
  measured: number[];
  noise: number[];
  stats: StatisticalSummary;
  noiseStats: StatisticalSummary;
  histogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  rmse: number;
  snrDb: number;
}

export function simulateMedicalSensor(params: MedicalSensorParams): MedicalSensorOutput {
  const { noiseType, noiseStd, dcOffset, numSamples, correlatedNoise, correlationA, seed } = params;
  const fs = 100; // 100 Hz synthetic sensor acquisition rate
  const time = new Array<number>(numSamples);
  const reference = new Array<number>(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / fs;
    time[i] = t;
    // Synthetic non-clinical periodic test waveform (fundamental 1.2 Hz + 2nd harmonic)
    reference[i] =
      1.0 +
      0.55 * Math.sin(2 * Math.PI * 1.2 * t) +
      0.22 * Math.sin(2 * Math.PI * 2.4 * t + 0.6);
  }

  const targetVar = noiseStd * noiseStd;
  let noise: number[];
  if (correlatedNoise) {
    const clampedA = Math.max(-0.95, Math.min(0.95, correlationA));
    const innovVar = targetVar * (1 - clampedA * clampedA);
    noise = generateAR1Signal({
      length: numSamples,
      a: clampedA,
      innovationVariance: innovVar,
      seed,
      steadyStateInit: true,
    });
  } else {
    noise = generateRandomSignal({
      distribution: noiseType,
      length: numSamples,
      mean: 0,
      variance: targetVar,
      seed,
    });
  }

  const measured = new Array<number>(numSamples);
  let sqErrSum = 0;
  let refPowerSum = 0;
  for (let i = 0; i < numSamples; i++) {
    const m = reference[i] + dcOffset + noise[i];
    measured[i] = m;
    const err = m - reference[i];
    sqErrSum += err * err;
    refPowerSum += (reference[i] - 1.0) * (reference[i] - 1.0);
  }

  const stats = computeStatistics(measured);
  const noiseStats = computeStatistics(noise);
  const histDist: NoiseDistribution = correlatedNoise ? 'gaussian' : noiseType;
  const histogram = computeNormalizedHistogram(noise, 24, histDist, 0, Math.max(targetVar, 1e-6));
  const rmse = Math.sqrt(sqErrSum / numSamples);
  const sigPower = refPowerSum / numSamples;
  const noisePower = Math.max(noiseStats.unbiasedVariance, 1e-12);
  const snrDb = 10 * Math.log10(sigPower / noisePower);

  return {
    time,
    reference,
    measured,
    noise,
    stats,
    noiseStats,
    histogram,
    rmse,
    snrDb,
  };
}

// ============================================================================
// 2. INDUSTRIAL TEMPERATURE MONITORING SIMULATOR
// ============================================================================
export type TempRegime = 'stable' | 'gradual_drift' | 'step_change' | 'unstable';

export interface TempMonitorParams {
  regime: TempRegime;
  nominalTempC: number;
  noiseStd: number;
  sensorOffset: number;
  numObservations: number;
  seed: number;
}

export interface TempMonitorOutput {
  index: number[];
  trueTemp: number[];
  readings: number[];
  stats: StatisticalSummary;
  histogram: { bins: HistogramBin[]; pdfCurve: PdfCurvePoint[]; binWidth: number };
  theoreticalMean: number;
  theoreticalVariance: number;
  alarmThresholdC: number;
  exceedanceCount: number;
}

export function simulateTemperatureMonitoring(params: TempMonitorParams): TempMonitorOutput {
  const { regime, nominalTempC, noiseStd, sensorOffset, numObservations, seed } = params;
  const index = new Array<number>(numObservations);
  const trueTemp = new Array<number>(numObservations);
  const readings = new Array<number>(numObservations);

  const noise = generateRandomSignal({
    distribution: 'gaussian',
    length: numObservations,
    mean: 0,
    variance: noiseStd * noiseStd,
    seed,
  });

  const alarmThresholdC = nominalTempC + 3.0;
  let exceedanceCount = 0;
  let baselineSum = 0;

  for (let i = 0; i < numObservations; i++) {
    index[i] = i;
    const progress = numObservations > 1 ? i / (numObservations - 1) : 0;
    let base = nominalTempC;
    if (regime === 'gradual_drift') {
      base = nominalTempC + 4.5 * progress;
    } else if (regime === 'step_change') {
      base = i >= Math.floor(numObservations * 0.55) ? nominalTempC + 4.0 : nominalTempC;
    } else if (regime === 'unstable') {
      // Simulated abnormal operating condition: thermal controller hunting + quadratic overheat trend
      base =
        nominalTempC +
        2.5 * Math.sin(2 * Math.PI * 3.5 * progress) +
        3.2 * progress * progress;
    }
    trueTemp[i] = base;
    baselineSum += base;
    const reading = base + sensorOffset + noise[i];
    readings[i] = reading;
    if (reading > alarmThresholdC) exceedanceCount++;
  }

  const stats = computeStatistics(readings);
  const theoreticalMean =
    regime === 'stable'
      ? nominalTempC + sensorOffset
      : baselineSum / Math.max(1, numObservations) + sensorOffset;

  const theoreticalVariance =
    regime === 'stable'
      ? noiseStd * noiseStd
      : stats.unbiasedVariance; // Non-stationary regimes include deterministic trend variance

  const histogram = computeNormalizedHistogram(
    readings,
    28,
    'gaussian',
    stats.sampleMean,
    Math.max(stats.unbiasedVariance, 1e-6),
  );

  return {
    index,
    trueTemp,
    readings,
    stats,
    histogram,
    theoreticalMean,
    theoreticalVariance,
    alarmThresholdC,
    exceedanceCount,
  };
}

// ============================================================================
// 3. INDUSTRIAL MACHINE VIBRATION SIMULATOR
// ============================================================================
export type VibrationMode = 'normal' | 'periodic';

export interface VibrationParams {
  mode: VibrationMode;
  rpm: number;
  periodicAmplitude: number;
  correlationA: number;
  backgroundNoiseStd: number;
  fs: number;
  numSamples: number;
  maxLag: number;
  normalization: AcfNormalization;
  seed: number;
}

export interface VibrationOutput {
  time: number[];
  waveform: number[];
  acf: AutocorrelationResult;
  stats: StatisticalSummary;
  fundamentalHz: number;
  expectedPeriodSamples: number;
  rmsVibration: number;
}

export function simulateMachineVibration(params: VibrationParams): VibrationOutput {
  const {
    mode,
    rpm,
    periodicAmplitude,
    correlationA,
    backgroundNoiseStd,
    fs,
    numSamples,
    maxLag,
    normalization,
    seed,
  } = params;

  const fundamentalHz = rpm / 60;
  const expectedPeriodSamples = fs / Math.max(fundamentalHz, 0.1);

  const clampedA = Math.max(-0.95, Math.min(0.95, correlationA));
  const bg = generateAR1Signal({
    length: numSamples,
    a: clampedA,
    innovationVariance: backgroundNoiseStd * backgroundNoiseStd * (1 - clampedA * clampedA),
    seed,
    steadyStateInit: true,
  });

  const time = new Array<number>(numSamples);
  const waveform = new Array<number>(numSamples);
  let sqSum = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / fs;
    time[i] = t;
    const periodicTerm =
      mode === 'periodic'
        ? periodicAmplitude * Math.sin(2 * Math.PI * fundamentalHz * t) +
          0.35 * periodicAmplitude * Math.sin(2 * Math.PI * 2 * fundamentalHz * t + 0.4)
        : 0;
    const val = bg[i] + periodicTerm;
    waveform[i] = val;
    sqSum += val * val;
  }

  const acf = computeAutocorrelation(waveform, maxLag, normalization, clampedA);
  const stats = computeStatistics(waveform);

  return {
    time,
    waveform,
    acf,
    stats,
    fundamentalHz,
    expectedPeriodSamples,
    rmsVibration: Math.sqrt(sqSum / numSamples),
  };
}

// ============================================================================
// 4. WIRELESS COMMUNICATION INTERFERENCE ANALYZER
// ============================================================================
export type InterferenceMode = 'none' | 'single' | 'multi';

export interface WirelessInterferenceParams {
  noiseType: 'white' | 'correlated';
  correlationA: number;
  noiseVariance: number;
  interferenceMode: InterferenceMode;
  freq1Hz: number;
  amp1: number;
  freq2Hz: number;
  amp2: number;
  fs: number;
  nperseg: number;
  numSamples: number;
  seed: number;
  desiredSignalEnabled?: boolean;
  desiredCenterFreqHz?: number;
  desiredSymbolRateHz?: number;
  desiredSignalAmp?: number;
  windowType?: WindowType;
  overlapRatio?: number;
  bandMinHz?: number;
  bandMaxHz?: number;
}

export interface WirelessInterferenceOutput {
  time: number[];
  signal: number[];
  desiredSignal: number[];
  welchPsd: WelchPsdResult;
  amplitudeSpectrum: AmplitudeSpectrumPoint[];
  stats: StatisticalSummary;
  theoreticalNoiseFloorDbHz: number;
  interferenceToNoiseRatioDb: number;
  desiredSignalPower: number;
  noisePower: number;
  interferencePower: number;
  snrDb: number;
  sinrDb: number;
  bandPower: number;
  topPeaks: SpectralPeak[];
}

export function simulateWirelessInterference(
  params: WirelessInterferenceParams,
): WirelessInterferenceOutput {
  const {
    noiseType,
    correlationA,
    noiseVariance,
    interferenceMode,
    freq1Hz,
    amp1,
    freq2Hz,
    amp2,
    fs,
    nperseg,
    numSamples,
    seed,
    desiredSignalEnabled = false,
    desiredCenterFreqHz = 360,
    desiredSymbolRateHz = 90,
    desiredSignalAmp = 0.85,
    windowType = 'hann',
    overlapRatio = 0.5,
    bandMinHz = 0,
    bandMaxHz = fs / 2,
  } = params;

  const effA = noiseType === 'correlated' ? Math.max(-0.95, Math.min(0.95, correlationA)) : 0;
  const safeNoiseVar = Math.max(0, noiseVariance);
  const innovVar = safeNoiseVar * (1 - effA * effA);

  const noise = generateAR1Signal({
    length: numSamples,
    a: effA,
    innovationVariance: innovVar,
    seed,
    steadyStateInit: true,
  });

  const time = new Array<number>(numSamples);
  const signal = new Array<number>(numSamples);
  const desiredSignal = new Array<number>(numSamples);

  const sigRng = new SeededRNG(seed + 104729);
  const samplesPerSym = Math.max(4, Math.round(fs / Math.max(10, desiredSymbolRateHz)));
  const clampedCarrierHz = Math.max(20, Math.min(fs * 0.45, desiredCenterFreqHz));
  let curSymbol = sigRng.next() >= 0.5 ? 1 : -1;

  let desiredPowerSum = 0;
  let noisePowerSum = 0;
  let intPowerSum = 0;
  let disturbancePowerSum = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / fs;
    time[i] = t;

    let desired = 0;
    if (desiredSignalEnabled && desiredSignalAmp > 0) {
      const symPhase = i % samplesPerSym;
      if (symPhase === 0) {
        curSymbol = sigRng.next() >= 0.5 ? 1 : -1;
      }
      // Half-sine pulse-shaped BPSK IF carrier produces a realistic bandlimited communication lobe
      const pulseEnv = Math.sin((Math.PI * (symPhase + 0.5)) / samplesPerSym);
      desired = desiredSignalAmp * curSymbol * pulseEnv * Math.cos(2 * Math.PI * clampedCarrierHz * t);
    }
    desiredSignal[i] = desired;

    let tone = 0;
    if (interferenceMode === 'single' || interferenceMode === 'multi') {
      tone += amp1 * Math.sin(2 * Math.PI * freq1Hz * t);
    }
    if (interferenceMode === 'multi') {
      tone += amp2 * Math.sin(2 * Math.PI * freq2Hz * t + 0.5);
    }

    const disturbance = noise[i] + tone;
    desiredPowerSum += desired * desired;
    noisePowerSum += noise[i] * noise[i];
    intPowerSum += tone * tone;
    disturbancePowerSum += disturbance * disturbance;
    signal[i] = desired + disturbance;
  }

  const desiredSignalPower = desiredPowerSum / Math.max(1, numSamples);
  const noisePower = noisePowerSum / Math.max(1, numSamples);
  const interferencePower = intPowerSum / Math.max(1, numSamples);
  const disturbancePower = disturbancePowerSum / Math.max(1, numSamples);

  const welchPsd = computeWelchPsd(
    signal,
    fs,
    nperseg,
    overlapRatio,
    desiredSignalEnabled ? undefined : { a: effA, innovationVariance: innovVar },
    windowType,
  );
  const amplitudeSpectrum = computeAmplitudeSpectrum(
    signal,
    fs,
    Math.min(1024, numSamples),
    windowType,
  );
  const stats = computeStatistics(signal);

  // Average one-sided white noise floor density = 2 * noiseVariance / fs
  const theoreticalNoiseFloorDbHz = 10 * Math.log10(Math.max((2 * safeNoiseVar) / fs, 1e-18));
  const interferenceToNoiseRatioDb =
    interferencePower > 1e-12
      ? 10 * Math.log10(interferencePower / Math.max(noisePower, 1e-12))
      : -Infinity;
  const snrDb =
    desiredSignalPower <= 1e-12
      ? -Infinity
      : noisePower <= 1e-12
        ? Infinity
        : 10 * Math.log10(desiredSignalPower / noisePower);
  const sinrDb =
    desiredSignalPower <= 1e-12
      ? -Infinity
      : disturbancePower <= 1e-12
        ? Infinity
        : 10 * Math.log10(desiredSignalPower / disturbancePower);

  const bandPower = computeBandPower(welchPsd.points, welchPsd.df, bandMinHz, bandMaxHz);
  const topPeaks = extractSpectralPeaks(welchPsd.points, 5, 2);

  return {
    time,
    signal,
    desiredSignal,
    welchPsd,
    amplitudeSpectrum,
    stats,
    theoreticalNoiseFloorDbHz,
    interferenceToNoiseRatioDb,
    desiredSignalPower,
    noisePower,
    interferencePower,
    snrDb,
    sinrDb,
    bandPower,
    topPeaks,
  };
}

// ============================================================================
// 5. DIGITAL COMMUNICATION SYSTEM SIMULATOR
// ============================================================================
export interface DigitalCommAppParams {
  modulation: ModulationScheme;
  numBits: number;
  snrDb: number;
  seed: number;
  customBitPrefix?: string;
}

export function simulateDigitalCommunication(params: DigitalCommAppParams): CommSimResult {
  return runDigitalCommSimulation(params);
}

// ============================================================================
// 6. SENSOR SIGNAL FREQUENCY-DOMAIN & UNWANTED COMPONENT ANALYZER (INV 04)
// ============================================================================
export type SensorNoiseProfile = 'white' | 'uniform' | 'correlated';

export interface SensorFreqAnalysisParams {
  sensorSignalFreqHz: number;
  sensorHarmonicAmp: number;
  noiseProfile: SensorNoiseProfile;
  noiseStd: number;
  correlationA: number;
  interferenceEnabled: boolean;
  interferenceFreqHz: number;
  interferenceAmp: number;
  fs: number;
  nperseg: number;
  numSamples: number;
  windowType: WindowType;
  overlapRatio: number;
  bandMinHz?: number;
  bandMaxHz?: number;
  seed: number;
}

export interface SensorFreqAnalysisOutput {
  time: number[];
  cleanSensor: number[];
  noisySensor: number[];
  noiseComponent: number[];
  welchPsd: WelchPsdResult;
  amplitudeSpectrum: AmplitudeSpectrumPoint[];
  stats: StatisticalSummary;
  signalPower: number;
  noisePower: number;
  interferencePower: number;
  snrDb: number;
  sinrDb: number;
  bandPower: number;
  bandPowerSharePct: number;
  topPeaks: SpectralPeak[];
}

export function simulateSensorFrequencyAnalysis(
  params: SensorFreqAnalysisParams,
): SensorFreqAnalysisOutput {
  const {
    sensorSignalFreqHz,
    sensorHarmonicAmp,
    noiseProfile,
    noiseStd,
    correlationA,
    interferenceEnabled,
    interferenceFreqHz,
    interferenceAmp,
    fs,
    nperseg,
    numSamples,
    windowType,
    overlapRatio,
    bandMinHz = 0,
    bandMaxHz = fs / 2,
    seed,
  } = params;

  const safeVar = Math.max(0, noiseStd * noiseStd);
  const effA = noiseProfile === 'correlated' ? Math.max(-0.95, Math.min(0.95, correlationA)) : 0;
  const innovVar = safeVar * (1 - effA * effA);

  const noiseComponent =
    noiseProfile === 'correlated'
      ? generateAR1Signal({
          length: numSamples,
          a: effA,
          innovationVariance: innovVar,
          seed,
          steadyStateInit: true,
        })
      : generateRandomSignal({
          distribution: noiseProfile === 'uniform' ? 'uniform' : 'gaussian',
          length: numSamples,
          mean: 0,
          variance: safeVar,
          seed,
        });

  const time = new Array<number>(numSamples);
  const cleanSensor = new Array<number>(numSamples);
  const noisySensor = new Array<number>(numSamples);

  let sigPowSum = 0;
  let noisePowSum = 0;
  let intPowSum = 0;
  let distPowSum = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / fs;
    time[i] = t;
    const clean =
      0.85 * Math.sin(2 * Math.PI * sensorSignalFreqHz * t) +
      sensorHarmonicAmp * Math.sin(2 * Math.PI * (2 * sensorSignalFreqHz) * t + 0.35);
    const tone = interferenceEnabled
      ? interferenceAmp * Math.sin(2 * Math.PI * interferenceFreqHz * t + 0.2)
      : 0;
    const dist = noiseComponent[i] + tone;
    cleanSensor[i] = clean;
    noisySensor[i] = clean + dist;

    sigPowSum += clean * clean;
    noisePowSum += noiseComponent[i] * noiseComponent[i];
    intPowSum += tone * tone;
    distPowSum += dist * dist;
  }

  const signalPower = sigPowSum / Math.max(1, numSamples);
  const noisePower = noisePowSum / Math.max(1, numSamples);
  const interferencePower = intPowSum / Math.max(1, numSamples);
  const distPower = distPowSum / Math.max(1, numSamples);

  const snrDb =
    signalPower <= 1e-12
      ? -Infinity
      : noisePower <= 1e-12
        ? Infinity
        : 10 * Math.log10(signalPower / noisePower);
  const sinrDb =
    signalPower <= 1e-12
      ? -Infinity
      : distPower <= 1e-12
        ? Infinity
        : 10 * Math.log10(signalPower / distPower);

  const welchPsd = computeWelchPsd(
    noisySensor,
    fs,
    nperseg,
    overlapRatio,
    undefined,
    windowType,
  );
  const amplitudeSpectrum = computeAmplitudeSpectrum(
    noisySensor,
    fs,
    Math.min(1024, numSamples),
    windowType,
  );
  const stats = computeStatistics(noisySensor);
  const bandPower = computeBandPower(welchPsd.points, welchPsd.df, bandMinHz, bandMaxHz);
  const bandPowerSharePct =
    welchPsd.totalIntegratedPower > 1e-15
      ? (bandPower / welchPsd.totalIntegratedPower) * 100
      : 0;
  const topPeaks = extractSpectralPeaks(welchPsd.points, 5, 2);

  return {
    time,
    cleanSensor,
    noisySensor,
    noiseComponent,
    welchPsd,
    amplitudeSpectrum,
    stats,
    signalPower,
    noisePower,
    interferencePower,
    snrDb,
    sinrDb,
    bandPower,
    bandPowerSharePct,
    topPeaks,
  };
}

