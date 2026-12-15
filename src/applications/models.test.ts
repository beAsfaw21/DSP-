import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simulateDigitalCommunication,
  simulateMachineVibration,
  simulateMedicalSensor,
  simulateSensorFrequencyAnalysis,
  simulateTemperatureMonitoring,
  simulateWirelessInterference,
} from './models';
import { INVESTIGATORS } from '../data/investigators';

test('medical sensor simulator isolates correlated vs white measurement noise', () => {
  const lowNoise = simulateMedicalSensor({
    noiseType: 'gaussian',
    noiseStd: 0.05,
    dcOffset: 0,
    numSamples: 500,
    correlatedNoise: false,
    correlationA: 0.7,
    seed: 1,
  });
  const highNoise = simulateMedicalSensor({
    noiseType: 'gaussian',
    noiseStd: 0.5,
    dcOffset: 0.3,
    numSamples: 500,
    correlatedNoise: false,
    correlationA: 0.7,
    seed: 1,
  });

  assert.ok(highNoise.rmse > lowNoise.rmse);
  assert.ok(lowNoise.snrDb > highNoise.snrDb);
});

test('temperature monitoring simulator captures drift and exceedance alarms', () => {
  const stable = simulateTemperatureMonitoring({
    regime: 'stable',
    nominalTempC: 75,
    noiseStd: 0.4,
    sensorOffset: 0,
    numObservations: 1000,
    seed: 10,
  });
  const drift = simulateTemperatureMonitoring({
    regime: 'gradual_drift',
    nominalTempC: 75,
    noiseStd: 0.4,
    sensorOffset: 0,
    numObservations: 1000,
    seed: 10,
  });
  const unstable = simulateTemperatureMonitoring({
    regime: 'unstable',
    nominalTempC: 75,
    noiseStd: 0.4,
    sensorOffset: 0,
    numObservations: 1000,
    seed: 10,
  });
  assert.ok(drift.stats.sampleMean > stable.stats.sampleMean + 1.5);
  assert.ok(drift.exceedanceCount > stable.exceedanceCount);
  assert.ok(unstable.stats.unbiasedVariance > stable.stats.unbiasedVariance * 5);
  assert.ok(unstable.exceedanceCount > stable.exceedanceCount);
  assert.ok(Math.abs(unstable.stats.sampleMean - unstable.theoreticalMean) < 0.15);
});

test('machine vibration simulator detects periodicity in autocorrelation', () => {
  const normal = simulateMachineVibration({
    mode: 'normal',
    rpm: 1800,
    periodicAmplitude: 1.5,
    correlationA: 0.2,
    backgroundNoiseStd: 0.5,
    fs: 600,
    numSamples: 1200,
    maxLag: 60,
    normalization: 'biased',
    seed: 5,
  });
  const periodic = simulateMachineVibration({
    mode: 'periodic',
    rpm: 1800, // 30 Hz => period = 20 samples at 600 Hz
    periodicAmplitude: 1.5,
    correlationA: 0.2,
    backgroundNoiseStd: 0.5,
    fs: 600,
    numSamples: 1200,
    maxLag: 60,
    normalization: 'biased',
    seed: 5,
  });
  assert.ok(periodic.acf.normalized[20] > 0.6, `Expected strong lag-20 ACF, got ${periodic.acf.normalized[20]}`);
  assert.ok(Math.abs(normal.acf.normalized[20]) < 0.2);
});

test('wireless interference analyzer resolves single-tone and multi-tone peaks in Welch PSD', () => {
  const res = simulateWirelessInterference({
    noiseType: 'white',
    correlationA: 0.7,
    noiseVariance: 0.25,
    interferenceMode: 'multi',
    freq1Hz: 250,
    amp1: 2.0,
    freq2Hz: 600,
    amp2: 1.5,
    fs: 2000,
    nperseg: 256,
    numSamples: 4096,
    seed: 8,
  });
  assert.ok(Math.abs(res.welchPsd.peakFreq - 250) < 15);
  assert.ok(res.interferenceToNoiseRatioDb > 5);
});

test('digital communication simulator computes valid BER, SER, power, and constellation stats', () => {
  const lowSnr = simulateDigitalCommunication({
    modulation: 'qpsk',
    numBits: 4000,
    snrDb: 2,
    seed: 33,
  });
  const highSnr = simulateDigitalCommunication({
    modulation: 'qpsk',
    numBits: 4000,
    snrDb: 9,
    seed: 33,
  });
  assert.equal(lowSnr.txBits.length, 4000);
  assert.equal(lowSnr.numSymbols, 2000);
  assert.equal(lowSnr.signalPower, 2);
  assert.ok(lowSnr.empiricalBer > highSnr.empiricalBer);
  assert.ok(lowSnr.empiricalSer > highSnr.empiricalSer);
  assert.ok(lowSnr.constellationStats.rmsEvmPct > highSnr.constellationStats.rmsEvmPct);
});

test('stage5 wireless interference analyzer models desired BPSK signal, SNR/SINR, windowing, and band power', () => {
  const baseline = simulateWirelessInterference({
    noiseType: 'white',
    correlationA: 0,
    noiseVariance: 0.16,
    interferenceMode: 'none',
    freq1Hz: 220,
    amp1: 1.5,
    freq2Hz: 680,
    amp2: 1.0,
    fs: 2000,
    nperseg: 256,
    numSamples: 4096,
    seed: 901,
    desiredSignalEnabled: true,
    desiredCenterFreqHz: 420,
    desiredSymbolRateHz: 80,
    desiredSignalAmp: 1.0,
    windowType: 'hann',
    overlapRatio: 0.5,
    bandMinHz: 320,
    bandMaxHz: 520,
  });

  const interfered = simulateWirelessInterference({
    noiseType: 'correlated',
    correlationA: 0.75,
    noiseVariance: 0.16,
    interferenceMode: 'multi',
    freq1Hz: 220,
    amp1: 1.8,
    freq2Hz: 700,
    amp2: 1.2,
    fs: 2000,
    nperseg: 256,
    numSamples: 4096,
    seed: 902,
    desiredSignalEnabled: true,
    desiredCenterFreqHz: 420,
    desiredSymbolRateHz: 80,
    desiredSignalAmp: 1.0,
    windowType: 'hann',
    overlapRatio: 0.5,
    bandMinHz: 180,
    bandMaxHz: 260,
  });

  assert.ok(baseline.desiredSignalPower > 0.2);
  assert.ok(Math.abs(baseline.snrDb - baseline.sinrDb) < 0.05); // no interferers in baseline
  assert.ok(interfered.interferencePower > 1.5);
  assert.ok(interfered.sinrDb < baseline.sinrDb - 5);
  assert.ok(Math.abs(interfered.welchPsd.peakFreq - 220) < 10);
  assert.ok(interfered.bandPower > baseline.bandPower);
  assert.ok(interfered.topPeaks.length >= 2);
});

test('sensor frequency-domain analyzer identifies target & interference peaks and preserves Parseval power', () => {
  const clean = simulateSensorFrequencyAnalysis({
    sensorSignalFreqHz: 24,
    sensorHarmonicAmp: 0.3,
    noiseProfile: 'white',
    noiseStd: 0.12,
    correlationA: 0.65,
    interferenceEnabled: false,
    interferenceFreqHz: 60,
    interferenceAmp: 0.65,
    fs: 500,
    nperseg: 256,
    numSamples: 2048,
    windowType: 'hann',
    overlapRatio: 0.5,
    bandMinHz: 45,
    bandMaxHz: 75,
    seed: 44,
  });

  const withHum = simulateSensorFrequencyAnalysis({
    sensorSignalFreqHz: 24,
    sensorHarmonicAmp: 0.3,
    noiseProfile: 'white',
    noiseStd: 0.12,
    correlationA: 0.65,
    interferenceEnabled: true,
    interferenceFreqHz: 60,
    interferenceAmp: 0.85,
    fs: 500,
    nperseg: 256,
    numSamples: 2048,
    windowType: 'hann',
    overlapRatio: 0.5,
    bandMinHz: 45,
    bandMaxHz: 75,
    seed: 44,
  });

  assert.ok(Math.abs(clean.welchPsd.peakFreq - 24) < 5, `Expected sensor fundamental ~24 Hz, got ${clean.welchPsd.peakFreq}`);
  assert.ok(Math.abs(withHum.welchPsd.peakFreq - 60) < 5, `Expected interference ~60 Hz, got ${withHum.welchPsd.peakFreq}`);
  assert.ok(withHum.sinrDb < clean.sinrDb - 3);
  assert.ok(withHum.bandPower > clean.bandPower * 5);
  const relErr =
    Math.abs(withHum.welchPsd.totalIntegratedPower - withHum.stats.unbiasedVariance) /
    Math.max(withHum.stats.unbiasedVariance, 1e-6);
  assert.ok(relErr < 0.15, `Parseval relative error=${relErr}`);
});

test('all five investigators define non-empty assigned real-world applications and questions', () => {
  assert.equal(INVESTIGATORS.length, 5);
  assert.deepEqual(
    INVESTIGATORS.map((inv) => inv.id),
    ['inv01', 'inv02', 'inv03', 'inv04', 'inv05'],
  );
  for (const inv of INVESTIGATORS) {
    assert.ok(inv.assignedApplications.length >= 3, `${inv.id} missing assignedApplications`);
    assert.ok(inv.investigationQuestion.length > 10, `${inv.id} missing investigationQuestion`);
  }
});



