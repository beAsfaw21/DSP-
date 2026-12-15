import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateInv1Alerts,
  evaluateInv2Alerts,
  evaluateInv3Alerts,
  evaluateInv4Alerts,
  evaluateInv5Alerts,
} from './engineeringIntelligence';

describe('Stage 7 engineeringIntelligence evaluators', () => {
  it('flags invalid parameters and bias/high-noise cautions in Investigator 01 without mutating input', () => {
    const input = {
      mode: 'medical' as const,
      thLength: 12,
      thVariance: 0,
      medSamples: 300,
      medNoiseStd: 0.45,
      medOffset: 0.4,
      medCorrelated: true,
      medSnrADb: 3.5,
      medRmseA: 0.6,
    };
    const snapshot = structuredClone(input);
    const alerts = evaluateInv1Alerts(input);

    assert.deepEqual(input, snapshot);
    assert.ok(alerts.some((a) => a.severity === 'invalid'));
    assert.ok(alerts.some((a) => a.id === 'inv1-med-high-noise'));
    assert.ok(alerts.some((a) => a.id === 'inv1-med-bias'));
    assert.ok(alerts.some((a) => a.id === 'inv1-med-correlated'));
    for (const alert of alerts) {
      assert.ok(alert.parametersInvolved.length > 0);
      assert.ok(alert.selectedValue.length > 0);
      assert.ok(alert.documentedThreshold.length > 0);
      assert.ok(alert.whyProblematic.length > 0);
      assert.ok(alert.observedEvidence.length > 0);
    }
  });

  it('flags non-stationary thermal regimes and 8-bit image clipping in Investigator 02', () => {
    const tempAlerts = evaluateInv2Alerts({
      mode: 'temperature',
      thN: 100,
      thVariance: 2.0,
      shortWindowN: 50,
      longWindowN: 1000,
      noiseStd: 0.8,
      regimeA: 'stable',
      regimeB: 'unstable',
      compareMode: 'regime',
    });
    assert.ok(tempAlerts.some((a) => a.id === 'inv2-small-n'));
    assert.ok(tempAlerts.some((a) => a.id === 'inv2-temp-nonstationary'));
    assert.ok(tempAlerts.some((a) => a.id === 'inv2-temp-short-window'));

    const imgAlerts = evaluateInv2Alerts({
      mode: 'image',
      thN: 1000,
      thVariance: 1.0,
      imgStdA: 18,
      imgStdB: 48,
      imgClippedA: 250,
      imgClippedB: 1800,
      imgTotalChannels: 12288,
      imgPsnrA: 23.0,
      imgPsnrB: 15.2,
    });
    assert.ok(imgAlerts.some((a) => a.id === 'inv2-img-clipping' && a.severity === 'warning'));
  });

  it('flags unbiased large-lag tail variance and near-unit-root AR(1) in Investigator 03', () => {
    const alerts = evaluateInv3Alerts({
      mode: 'vibration',
      corrA: 0.99,
      thN: 200,
      maxLag: 80,
      normMode: 'unbiased',
      vibModeB: 'periodic',
      rpm: 1800,
    });
    assert.ok(alerts.some((a) => a.id === 'inv3-near-unit-root'));
    assert.ok(alerts.some((a) => a.id === 'inv3-unbiased-tail-variance'));
    assert.ok(alerts.some((a) => a.id === 'inv3-vib-scope-reminder'));
  });

  it('flags Nyquist aliasing, Rectangular leakage, and coarse df in Investigator 04', () => {
    const alerts = evaluateInv4Alerts({
      mode: 'wireless',
      thFs: 1000,
      thNperseg: 64,
      rxFs: 2000,
      rxNperseg: 1024,
      rxWindow: 'rectangular',
      rxK: 2,
      rxSinrDb: 0.8,
      rxDesiredEnabled: true,
      rxFreq1Hz: 1100,
      rxFreq2Hz: 680,
    });
    assert.ok(alerts.some((a) => a.id === 'inv4-th-coarse-df'));
    assert.ok(alerts.some((a) => a.id === 'inv4-rx-nyquist' && a.severity === 'invalid'));
    assert.ok(alerts.some((a) => a.id === 'inv4-rx-rect-leakage'));
    assert.ok(alerts.some((a) => a.id === 'inv4-rx-low-k'));
    assert.ok(alerts.some((a) => a.id === 'inv4-rx-low-sinr'));
  });

  it('flags low SNR bit corruption and finite zero-error sample bound in Investigator 05', () => {
    const alerts = evaluateInv5Alerts({
      mode: 'comm',
      snrA: 10.0,
      snrB: 2.0,
      modA: 'bpsk',
      modB: 'qpsk',
      numBitsA: 2000,
      numBitsB: 2000,
      bitErrorsA: 0,
      bitErrorsB: 75,
      theoBerA: 3.87e-6,
      theoBerB: 3.75e-2,
    });
    assert.ok(alerts.some((a) => a.id === 'inv5-low-snr' && a.severity === 'warning'));
    assert.ok(alerts.some((a) => a.id === 'inv5-zero-error-bound' && a.severity === 'info'));
  });

  it('flags weak audio source (Inv 1), video drift/short-lag (Inv 3), sensor aliasing/SINR (Inv 4), and audio PCM caution (Inv 5)', () => {
    const inv1Audio = evaluateInv1Alerts({
      mode: 'audio',
      thLength: 400,
      thVariance: 1,
      audioNoiseStd: 0.1,
      audioNoiseMean: 0,
      audioSignalAmp: 0.12,
      audioSnrADb: 1.5,
      audioSnrBDb: 1.5,
    });
    assert.ok(inv1Audio.some((a) => a.id === 'inv1-audio-weak-source'));

    const inv3Video = evaluateInv3Alerts({
      mode: 'video',
      corrA: 0.7,
      thN: 400,
      maxLag: 40,
      normMode: 'biased',
      videoFeatureMode: 'ar1_drift',
      videoPeriodicReliable: false,
      videoNumFrames: 48,
      videoMaxLag: 12,
      videoNoiseStd: 22,
    });
    assert.ok(inv3Video.some((a) => a.id === 'inv3-video-short-lag'));
    assert.ok(inv3Video.some((a) => a.id === 'inv3-video-noise-masked'));
    assert.ok(inv3Video.some((a) => a.id === 'inv3-video-ar1-drift'));

    const inv4Sensor = evaluateInv4Alerts({
      mode: 'sensor',
      thFs: 1000,
      thNperseg: 256,
      sensorFs: 200,
      sensorNperseg: 128,
      sensorWindow: 'rectangular',
      sensorK: 2,
      sensorSignalFreqHz: 25,
      sensorIntEnabled: true,
      sensorIntFreqHz: 110,
      sensorSinrDb: 0.5,
    });
    assert.ok(inv4Sensor.some((a) => a.id === 'inv4-sensor-nyquist' && a.severity === 'invalid'));
    assert.ok(inv4Sensor.some((a) => a.id === 'inv4-sensor-rect-leakage'));
    assert.ok(inv4Sensor.some((a) => a.id === 'inv4-sensor-low-k'));
    assert.ok(inv4Sensor.some((a) => a.id === 'inv4-sensor-low-sinr'));

    const inv5Audio = evaluateInv5Alerts({
      mode: 'audio',
      snrA: 9.0,
      snrB: 2.0,
      modA: 'qpsk',
      modB: 'qpsk',
      audioSnrADb: 32.0,
      audioSnrBDb: 9.5,
      audioCorruptedSamplesB: 1200,
      audioTotalSamples: 12000,
    });
    assert.ok(inv5Audio.some((a) => a.id === 'inv5-low-snr' && a.observedEvidence.includes('1200 corrupted samples')));
    assert.ok(inv5Audio.some((a) => a.id === 'inv5-uncoded-audio-pcm-caution'));
  });
});

