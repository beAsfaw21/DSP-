import type { ModulationScheme, WindowType } from './index';

export type AlertSeverity = 'info' | 'caution' | 'warning' | 'invalid';

export interface ProposedAdjustment {
  label: string;
  scope: 'theory' | 'app';
  patch: Record<string, unknown>;
  whyItHelps: string;
  tradeOffs: string;
}

export interface EngineeringAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  parametersInvolved: string;
  selectedValue: string;
  documentedThreshold: string;
  whyProblematic: string;
  observedEvidence: string;
  proposedAdjustment?: ProposedAdjustment;
}

export interface ComparativeDecision {
  objective: string;
  winnerLabel: string;
  supportingMetrics: string;
  limitations: string;
  sensitivityToChange: string;
}

// ============================================================================
// Investigator 01 — Signal Generation & Sensor Uncertainty Alerts
// ============================================================================

export interface Inv1AlertInput {
  mode: 'medical' | 'audio';
  thLength: number;
  thVariance: number;
  medSamples?: number;
  medNoiseStd?: number;
  medOffset?: number;
  medCorrelated?: boolean;
  medSnrADb?: number;
  medRmseA?: number;
  audioSampleCount?: number;
  audioNoiseStd?: number;
  audioNoiseMean?: number;
  audioNoiseChoice?: 'gaussian' | 'uniform' | 'correlated';
  audioArCoef?: number;
  audioFundamentalHz?: number;
  audioSignalAmp?: number;
  audioSnrADb?: number;
  audioSnrBDb?: number;
}

export function evaluateInv1Alerts(input: Inv1AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  if (input.thVariance <= 0 || input.thLength < 20) {
    alerts.push({
      id: 'inv1-invalid-theory',
      severity: 'invalid',
      title: 'Invalid Theoretical Settings (Need Positive Variance and ≥ 20 Samples)',
      parametersInvolved: 'Variance (σ²), Sample Length (N)',
      selectedValue: `σ² = ${input.thVariance.toFixed(3)}, N = ${input.thLength}`,
      documentedThreshold: 'Requires σ² > 0 and N ≥ 20 samples',
      whyProblematic:
        'If variance is zero or negative, no random noise is generated. With fewer than 20 points, the histogram has too few counts to show the bell curve.',
      observedEvidence: `Current run has N = ${input.thLength} points and σ² = ${input.thVariance.toFixed(3)}.`,
      proposedAdjustment: {
        label: 'Fix Theoretical Settings (σ² = 1.0, N = 400)',
        scope: 'theory',
        patch: { thVariance: 1.0, thLength: 400 },
        whyItHelps: 'Restores random spread and gives enough points for a clean histogram.',
        tradeOffs: 'Slightly more data points plotted.',
      },
    });
  } else if (input.thLength < 200) {
    alerts.push({
      id: 'inv1-small-n-theory',
      severity: 'caution',
      title: 'Very Short Signal Makes Histogram Bars Look Choppy',
      parametersInvolved: 'Sample Length (N)',
      selectedValue: `N = ${input.thLength} samples`,
      documentedThreshold: 'Recommended N ≥ 200 for a smooth histogram',
      whyProblematic:
        'With fewer than 200 samples, chance alone makes the histogram bars uneven and shifts the measured mean away from your target.',
      observedEvidence: `With N = ${input.thLength}, average error uncertainty is ±${(100 / Math.sqrt(input.thLength)).toFixed(1)}% of σ.`,
      proposedAdjustment: {
        label: 'Increase Length to N = 600',
        scope: 'theory',
        patch: { thLength: 600 },
        whyItHelps: 'Makes histogram bars line up much closer to the true theory curve.',
        tradeOffs: 'More points squeezed onto the time waveform.',
      },
    });
  }

  if (input.mode === 'medical') {
    const std = input.medNoiseStd ?? 0.18;
    const offset = input.medOffset ?? 0;
    const n = input.medSamples ?? 300;
    const corr = Boolean(input.medCorrelated);
    const snrDb = input.medSnrADb ?? 10;
    const rmse = input.medRmseA ?? std;

    if (std >= 0.35 || snrDb < 6) {
      alerts.push({
        id: 'inv1-med-high-noise',
        severity: 'warning',
        title: 'Strong Random Noise Is Hiding the Sensor Signal',
        parametersInvolved: 'Noise Strength (σ), Signal-to-Noise Ratio (SNR)',
        selectedValue: `σ = ${std.toFixed(2)} mV (SNR = ${snrDb.toFixed(2)} dB)`,
        documentedThreshold: 'Clear waveform check: σ < 0.35 mV and SNR ≥ 6.0 dB',
        whyProblematic:
          'Random spikes are nearly as large as the clean test waveform itself, making single readings hard to trust.',
        observedEvidence: `Measured error RMSE = ${rmse.toFixed(4)} mV with SNR = ${snrDb.toFixed(2)} dB.`,
        proposedAdjustment: {
          label: 'Test Quieter Sensor (σ = 0.15 mV)',
          scope: 'app',
          patch: { medNoiseStd: 0.15 },
          whyItHelps: 'Cuts random jitter sharply so the waveform shape becomes clear again.',
          tradeOffs: 'Real sensors need filtering or better shielding to lower noise this much.',
        },
      });
    }

    if (Math.abs(offset) >= 0.15) {
      alerts.push({
        id: 'inv1-med-bias',
        severity: 'caution',
        title: 'Steady Offset Shift Is Pushing Total Error (RMSE) Up',
        parametersInvolved: 'Calibration Offset (b_offset)',
        selectedValue: `${offset >= 0 ? '+' : ''}${offset.toFixed(2)} mV`,
        documentedThreshold: 'Calibrated zero goal: |offset| < 0.15 mV',
        whyProblematic:
          'Unlike random noise that bounces up and down around zero, a steady offset shifts every sample in one direction. Taking more samples will NOT average it out.',
        observedEvidence: `Steady offset adds ${(offset * offset).toFixed(4)} mV² out of ${(rmse * rmse).toFixed(4)} mV² total mean squared error.`,
        proposedAdjustment: {
          label: 'Remove DC Offset (Set to 0.0 mV)',
          scope: 'app',
          patch: { medOffset: 0.0 },
          whyItHelps: 'Simulates calibrating the sensor back to zero so RMSE drops immediately.',
          tradeOffs: 'Requires measuring a known zero reference first in a real lab.',
        },
      });
    }

    if (corr) {
      const a = 0.85;
      const nEff = Math.max(1, Math.round((n * (1 - a)) / (1 + a)));
      alerts.push({
        id: 'inv1-med-correlated',
        severity: 'info',
        title: 'Slow Drifting Noise Reduces Independent Measurements',
        parametersInvolved: 'AR(1) Correlated Noise Toggle (a = 0.85)',
        selectedValue: `On (${n} samples act like ~${nEff} independent ones)`,
        documentedThreshold: 'Pure independent noise has a = 0',
        whyProblematic:
          'When each sample copies 85% of the previous noise value, slow waves appear. Because nearby samples repeat each other, averaging does not shrink error as fast.',
        observedEvidence: `Effective independent sample count drops from ${n} down to about ${nEff}.`,
        proposedAdjustment: {
          label: 'Compare With Pure Uncorrelated Noise',
          scope: 'app',
          patch: { medCorrelated: false },
          whyItHelps: 'Turns off sample-to-sample memory so you can see pure fast random jitter.',
          tradeOffs: 'Real analog electronics with low-pass filters often show some slow correlation.',
        },
      });
    }
  } else {
    const std = input.audioNoiseStd ?? 0.12;
    const mean = input.audioNoiseMean ?? 0;
    const snrA = input.audioSnrADb ?? 10;
    const snrB = input.audioSnrBDb ?? 10;
    const minSnr = Math.min(snrA, snrB);

    if (std >= 0.25 || minSnr < 6) {
      alerts.push({
        id: 'inv1-audio-low-snr',
        severity: 'warning',
        title: 'Heavy Noise Masks the Audio and Risks Speaker Clipping',
        parametersInvolved: 'Noise Strength (σ), Signal Amplitude, Measured Audio SNR',
        selectedValue: `σ = ${std.toFixed(2)} FS (lowest SNR = ${minSnr.toFixed(1)} dB)`,
        documentedThreshold: 'Clean listening range: SNR ≥ 6.0 dB, σ < 0.25 FS',
        whyProblematic:
          'Loud noise pushes the combined waveform toward the ±1.0 full-scale ceiling and hides speech or musical tones.',
        observedEvidence: `Condition A SNR = ${snrA.toFixed(1)} dB, Condition B SNR = ${snrB.toFixed(1)} dB.`,
        proposedAdjustment: {
          label: 'Lower Audio Noise (σ = 0.10 FS)',
          scope: 'app',
          patch: { audioNoiseStd: 0.1 },
          whyItHelps: 'Boosts audio SNR by over 6 dB so the original sound stands out cleanly.',
          tradeOffs: 'Makes subtle differences between Gaussian and Uniform noise quieter to hear.',
        },
      });
    }

    if ((input.audioSignalAmp ?? 1) <= 0.18) {
      alerts.push({
        id: 'inv1-audio-weak-source',
        severity: 'caution',
        title: 'Low Signal Amplitude Drops Audio SNR Even Under Moderate Noise',
        parametersInvolved: 'Source Amplitude (A_sig)',
        selectedValue: `A_sig = ${(input.audioSignalAmp ?? 1).toFixed(2)} FS`,
        documentedThreshold: 'Clear playback margin: A_sig ≥ 0.30 FS',
        whyProblematic:
          'Shrinking clean signal amplitude cuts signal power by A_sig², letting minor electronic hiss dominate.',
        observedEvidence: `Condition A SNR = ${snrA.toFixed(1)} dB, Condition B SNR = ${snrB.toFixed(1)} dB.`,
        proposedAdjustment: {
          label: 'Restore Signal Amplitude to 0.75 FS',
          scope: 'app',
          patch: { audioSignalAmp: 0.75 },
          whyItHelps: 'Raises clean source power without reducing background noise.',
          tradeOffs: 'Louder playback volume.',
        },
      });
    }

    if (Math.abs(mean) >= 0.08) {
      alerts.push({
        id: 'inv1-audio-dc-bias',
        severity: 'caution',
        title: 'Non-Zero Noise Mean Shifts the Audio Center (DC Offset)',
        parametersInvolved: 'Audio Noise Mean (μ)',
        selectedValue: `μ = ${mean.toFixed(2)} FS`,
        documentedThreshold: 'Centered audio target: |μ| < 0.08 FS',
        whyProblematic:
          'A steady offset pushes the sound wave toward +1.0 or −1.0, wasting headroom and adding a fake 0 Hz spike in the spectrum.',
        observedEvidence: `Offset adds ${(mean * mean).toFixed(4)} FS² of steady DC energy.`,
        proposedAdjustment: {
          label: 'Center Noise Mean Back to 0.0 FS',
          scope: 'app',
          patch: { audioNoiseMean: 0.0 },
          whyItHelps: 'Removes DC shift and restores equal headroom on top and bottom.',
          tradeOffs: 'None for normal zero-mean noise tests.',
        },
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 02 — Statistical Convergence, Temperature & Image Noise Alerts
// ============================================================================

export interface Inv2AlertInput {
  mode: 'temperature' | 'image';
  thN: number;
  thVariance: number;
  shortWindowN?: number;
  longWindowN?: number;
  noiseStd?: number;
  regimeA?: string;
  regimeB?: string;
  compareMode?: 'regime' | 'window';
  imgStdA?: number;
  imgStdB?: number;
  imgClippedA?: number;
  imgClippedB?: number;
  imgTotalChannels?: number;
  imgPsnrA?: number;
  imgPsnrB?: number;
}

export function evaluateInv2Alerts(input: Inv2AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  if (input.thN < 250) {
    alerts.push({
      id: 'inv2-small-n',
      severity: 'caution',
      title: 'Small Sample Count Keeps Average Error High',
      parametersInvolved: 'Sample Count (N)',
      selectedValue: `N = ${input.thN}`,
      documentedThreshold: 'Stable histogram check: N ≥ 250 (1,000+ is much smoother)',
      whyProblematic:
        'Because average error drops slowly as 1/√N, fewer than 250 samples leaves noisy bars and noticeable error in x̄.',
      observedEvidence: `Expected standard error is ${Math.sqrt(input.thVariance / Math.max(1, input.thN)).toFixed(4)} at N = ${input.thN}.`,
      proposedAdjustment: {
        label: 'Increase Sample Count to N = 1,000',
        scope: 'theory',
        patch: { thN: 1000 },
        whyItHelps: 'Shrinks average uncertainty cleanly according to the 1/√N rule.',
        tradeOffs: 'Needs 4×–10× more measurements.',
      },
    });
  }

  if (input.mode === 'temperature') {
    const regA = input.regimeA ?? 'stable';
    const regB = input.regimeB ?? 'step_change';
    const shortN = input.shortWindowN ?? 100;
    const longN = input.longWindowN ?? 1000;
    const std = input.noiseStd ?? 0.75;

    if (regA !== 'stable' || regB !== 'stable') {
      alerts.push({
        id: 'inv2-temp-nonstationary',
        severity: 'warning',
        title: 'Changing Temperature Makes One Global Average Misleading',
        parametersInvolved: 'Regime A / Regime B',
        selectedValue: `A = ${regA}, B = ${regB}`,
        documentedThreshold: 'Single-average rule assumes temperature stays steady',
        whyProblematic:
          'When heat drifts or jumps mid-run, combining all N points blurs cool and hot temperatures together—making variance s² look huge and creating a double-humped histogram.',
        observedEvidence: `Condition B (${regB}) changes over time across N = ${longN} samples, so one average hides the fault.`,
        proposedAdjustment: {
          label: 'Compare Short vs. Long Window Lengths',
          scope: 'app',
          patch: { compareMode: 'window', shortWindowN: 100, longWindowN: 1000 },
          whyItHelps: 'Lets you see how window size trades fast fault reaction against noise smoothing.',
          tradeOffs: 'Short windows react fast but wobble more from random noise.',
        },
      });
    }

    if (shortN < 80) {
      alerts.push({
        id: 'inv2-temp-short-window',
        severity: 'caution',
        title: 'Very Short Window (N < 80) Can Cause False Alarms',
        parametersInvolved: 'Short Window Size (N_short)',
        selectedValue: `N_short = ${shortN}`,
        documentedThreshold: 'Stability check: N_short ≥ 80 samples',
        whyProblematic:
          'With very few readings, normal sensor jitter swings the average widely and can look like a real temperature problem.',
        observedEvidence: `Standard error at N = ${shortN} is ${(std / Math.sqrt(shortN)).toFixed(4)} °C.`,
        proposedAdjustment: {
          label: 'Raise Short Window to N = 150',
          scope: 'app',
          patch: { shortWindowN: 150 },
          whyItHelps: 'Calms down random noise bounces while still catching step jumps reasonably fast.',
          tradeOffs: 'Takes slightly longer to spot a sudden heat spike.',
        },
      });
    }
  } else {
    const totalCh = Math.max(1, input.imgTotalChannels ?? 1);
    const clipPctA = ((input.imgClippedA ?? 0) / totalCh) * 100;
    const clipPctB = ((input.imgClippedB ?? 0) / totalCh) * 100;
    const maxClipPct = Math.max(clipPctA, clipPctB);
    const minPsnr = Math.min(input.imgPsnrA ?? 40, input.imgPsnrB ?? 40);

    if (maxClipPct > 2.0) {
      alerts.push({
        id: 'inv2-img-clipping',
        severity: 'warning',
        title: 'Pixels Hitting 0 and 255 Limits (8-Bit Clipping)',
        parametersInvolved: 'Image Noise Strength (σ_A, σ_B)',
        selectedValue: `Up to ${maxClipPct.toFixed(1)}% channels clipped (lowest PSNR = ${Number.isFinite(minPsnr) ? minPsnr.toFixed(1) : 'Inf'} dB)`,
        documentedThreshold: 'Clean pixel model: keep clipped RGB channels < 2.0%',
        whyProblematic:
          '8-bit pixels cannot go below 0 or above 255. Strong noise gets squashed against those walls, hiding bright/dark detail and making measured variance smaller than σ².',
        observedEvidence: `Condition A clipped ${clipPctA.toFixed(1)}% of channels; Condition B clipped ${clipPctB.toFixed(1)}%.`,
        proposedAdjustment: {
          label: 'Lower Pixel Noise to (σ_A = 12, σ_B = 24)',
          scope: 'app',
          patch: { imgNoiseStdA: 12, imgNoiseStdB: 24 },
          whyItHelps: 'Keeps pixel colors inside [0, 255] so the noise matches theory cleanly.',
          tradeOffs: 'Image looks cleaner with less extreme white/black grain.',
        },
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 03 — Autocorrelation, Vibration & Audio Pitch Alerts
// ============================================================================

export interface Inv3AlertInput {
  mode: 'vibration' | 'audio' | 'video';
  corrA: number;
  thN: number;
  maxLag: number;
  normMode: 'biased' | 'unbiased';
  vibModeB?: string;
  rpm?: number;
  audioMaxLag?: number;
  audioLength?: number;
  audioNormMode?: 'biased' | 'unbiased';
  audioPitchReliableB?: boolean;
  audioSnrBDb?: number;
  audioSourceMode?: string;
  videoFeatureMode?: string;
  videoPeriodicReliable?: boolean;
  videoNumFrames?: number;
  videoMaxLag?: number;
  videoNoiseStd?: number;
}

export function evaluateInv3Alerts(input: Inv3AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  if (Math.abs(input.corrA) >= 0.99) {
    alerts.push({
      id: 'inv3-near-unit-root',
      severity: 'warning',
      title: 'Memory Parameter (a) Is Too Close to 1.0 (Signal Nearly Wanders Away)',
      parametersInvolved: 'AR(1) Coefficient (a)',
      selectedValue: `a = ${input.corrA.toFixed(2)}`,
      documentedThreshold: 'Safe steady range: |a| ≤ 0.95 (must stay strictly < 1)',
      whyProblematic:
        'When |a| approaches 1, signal energy 1/(1 − a²) blows up and the wave wanders slowly like a random walk instead of decaying nicely.',
      observedEvidence: `Variance grows by 1/(1 − a²) = ${(1 / Math.max(1e-6, 1 - input.corrA * input.corrA)).toFixed(1)}× at a = ${input.corrA.toFixed(2)}.`,
      proposedAdjustment: {
        label: 'Set Strongly Correlated Steady Value (a = 0.80)',
        scope: 'theory',
        patch: { corrA: 0.8 },
        whyItHelps: 'Keeps clear sample memory while showing clean exponential decay ρ[k] = a^|k|.',
        tradeOffs: 'Memory tail fades faster than at a = 0.95.',
      },
    });
  }

  if (input.normMode === 'unbiased' && input.maxLag > input.thN * 0.25) {
    alerts.push({
      id: 'inv3-unbiased-tail-variance',
      severity: 'caution',
      title: 'Unbiased Estimator Gets Noisy at Large Lags',
      parametersInvolved: 'Max Lag (K), Estimator Type',
      selectedValue: `Unbiased at K = ${input.maxLag} (${((input.maxLag / Math.max(1, input.thN)) * 100).toFixed(0)}% of N=${input.thN})`,
      documentedThreshold: 'Rule of thumb: keep Max Lag ≤ N / 4 when using Unbiased mode',
      whyProblematic:
        'Unbiased scaling divides by (N − k). At large delays k, very few pairs overlap, so dividing by a tiny number turns small random errors into giant spikes.',
      observedEvidence: `At lag k = ${input.maxLag}, only ${input.thN - input.maxLag} sample pairs are averaged.`,
      proposedAdjustment: {
        label: 'Switch to Biased Estimator (÷ N)',
        scope: 'theory',
        patch: { normMode: 'biased' },
        whyItHelps: 'Tames wild edge spikes smoothly and keeps results valid for frequency analysis.',
        tradeOffs: 'Gently shrinks tall peaks slightly toward the far right lag.',
      },
    });
  }

  if (input.mode === 'vibration') {
    const vibB = input.vibModeB ?? 'periodic';
    const rpm = input.rpm ?? 1800;
    if (vibB === 'periodic' || vibB === 'excessive') {
      alerts.push({
        id: 'inv3-vib-scope-reminder',
        severity: 'info',
        title: 'Engineering Note: Autocorrelation Finds Repeating Motion, Not Specific Broken Parts',
        parametersInvolved: 'Vibration Mode B, Shaft Speed (RPM)',
        selectedValue: `${vibB} at ${rpm} RPM (f₀ = ${(rpm / 60).toFixed(1)} Hz)`,
        documentedThreshold: 'Scope: confirms repeat period T = fs / f₀ in simulated data',
        whyProblematic:
          'Seeing repeating peaks confirms a periodic cycle exists in the signal, but in real factories engineers must also check frequency harmonics and inspect hardware before replacing bearings or rotors.',
        observedEvidence: `Simulated shaft repeats at f₀ = ${(rpm / 60).toFixed(1)} Hz in Condition B.`,
      });
    }
  } else if (input.mode === 'audio') {
    const pitchReliableB = input.audioPitchReliableB ?? true;
    const snrB = input.audioSnrBDb ?? 10;
    const src = input.audioSourceMode ?? 'harmonic';

    if (!pitchReliableB && (src === 'harmonic' || src === 'speech_formant')) {
      alerts.push({
        id: 'inv3-audio-pitch-masked',
        severity: 'warning',
        title: 'Noise Is Hiding the Audio Pitch Peak in Condition B',
        parametersInvolved: 'Audio Noise Strength, Audio Source',
        selectedValue: `Noisy SNR = ${Number.isFinite(snrB) ? snrB.toFixed(1) : '—'} dB (no reliable pitch found)`,
        documentedThreshold: 'Pitch detector needs a clear repeating peak ρ ≥ 0.25 above random noise',
        whyProblematic:
          'Loud noise boosts zero-lag energy R[0] and pushes repeating pitch peaks down below the detection threshold.',
        observedEvidence: `Condition B (${src}) fell below the pitch confidence gate.`,
        proposedAdjustment: {
          label: 'Lower Audio Noise to 0.08 FS',
          scope: 'app',
          patch: { noiseStd: 0.08 },
          whyItHelps: 'Raises repeating pitch peaks back above 0.25 so f₀ can be measured cleanly.',
          tradeOffs: 'Uses a cleaner noise setting.',
        },
      });
    } else if (src === 'chirp' || src === 'white_noise') {
      alerts.push({
        id: 'inv3-audio-nonperiodic-source',
        severity: 'info',
        title: 'Why Global Autocorrelation Cannot Track Sweeps (Chirps) or White Noise',
        parametersInvolved: 'Audio Source',
        selectedValue: src === 'chirp' ? 'Linear Chirp (180–1800 Hz sweep)' : 'Random Noise Burst',
        documentedThreshold: 'Global ACF assumes one steady pitch across the clip',
        whyProblematic:
          'A chirp changes pitch continuously, so one global delay peak gets smeared away. Pure noise has no repeating cycle at all.',
        observedEvidence: 'Open Investigator 04 STFT Spectrogram to watch a chirp climb in frequency over time.',
      });
    }
  } else {
    const vFrames = input.videoNumFrames ?? 60;
    const vLag = input.videoMaxLag ?? 36;
    const vNoise = input.videoNoiseStd ?? 6;
    const vFeat = input.videoFeatureMode ?? 'roi_luma';
    const vReliable = input.videoPeriodicReliable ?? true;

    if (vLag < 18) {
      alerts.push({
        id: 'inv3-video-short-lag',
        severity: 'caution',
        title: 'Video Max Lag Is Too Short to Capture Full Motion Cycles',
        parametersInvolved: 'Video Max Lag (frames)',
        selectedValue: `Max Lag = ${vLag} frames (clip length = ${vFrames} frames)`,
        documentedThreshold: 'Recommended Max Lag ≥ 24 frames to cover ≥ 1 full period',
        whyProblematic:
          'Slow periodic motion in 12–15 fps video takes 15–30 frames per repeat. A tiny lag window cuts off the repeating peak.',
        observedEvidence: `Only ${vLag} frames of temporal lag are scanned.`,
        proposedAdjustment: {
          label: 'Widen Video Max Lag to 36 Frames',
          scope: 'app',
          patch: { maxLag: 36 },
          whyItHelps: 'Reveals multiple repeating cycles across the clip.',
          tradeOffs: 'Slightly fewer overlapping pairs at the right-most lags.',
        },
      });
    }

    if (vNoise >= 18 || (!vReliable && vFeat !== 'ar1_drift')) {
      alerts.push({
        id: 'inv3-video-noise-masked',
        severity: 'warning',
        title: 'Temporal Pixel Noise Is Masking Video Periodicity',
        parametersInvolved: 'Video Temporal Noise Std, Feature Mode',
        selectedValue: `Pixel noise σ = ${vNoise.toFixed(0)} levels (${vFeat})`,
        documentedThreshold: 'Clear temporal peak requires σ < 18 levels or high-contrast cyclic ROI',
        whyProblematic:
          'Heavy frame-to-frame pixel noise inflates zero-lag variance R[0] and pushes repeating cycle peaks inside the ±1.96/√N white-noise band.',
        observedEvidence: `Condition B (${vFeat}) fell below reliable temporal cycle detection.`,
        proposedAdjustment: {
          label: 'Lower Temporal Video Noise to σ = 5',
          scope: 'app',
          patch: { noiseStd: 5 },
          whyItHelps: 'Restores clear repeating peaks at the video cycle period.',
          tradeOffs: 'Simulates cleaner camera exposure.',
        },
      });
    }

    if (vFeat === 'ar1_drift') {
      alerts.push({
        id: 'inv3-video-ar1-drift',
        severity: 'info',
        title: 'AR(1) Lighting Drift Shows Memory Without True Periodicity',
        parametersInvolved: 'Condition B Video Feature (AR(1) Drift)',
        selectedValue: 'AR(1) correlated temporal flicker',
        documentedThreshold: 'Periodic motion rebounds above ±1.96/√N at k_p, 2k_p; AR(1) decays monotonically',
        whyProblematic:
          'Smooth lighting flicker creates high lag-1 correlation ρ[1] > 0.5, which must not be confused with repeating mechanical or scene cycles.',
        observedEvidence: 'Look for a single smooth ramp downward vs. Condition A repeating periodic peaks.',
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 04 — Welch PSD, Wireless Interference & Audio Frequency Alerts
// ============================================================================

export interface Inv4AlertInput {
  mode: 'wireless' | 'audio' | 'sensor';
  thFs: number;
  thNperseg: number;
  rxFs?: number;
  rxNperseg?: number;
  rxWindow?: WindowType;
  rxK?: number;
  rxSinrDb?: number;
  rxDesiredEnabled?: boolean;
  rxFreq1Hz?: number;
  rxFreq2Hz?: number;
  audioWindowA?: WindowType;
  audioWindowB?: WindowType;
  audioNpersegA?: number;
  audioNpersegB?: number;
  audioKA?: number;
  audioKB?: number;
  audioFs?: number;
  audioIntEnabledB?: boolean;
  audioIntFreqB?: number;
  sensorFs?: number;
  sensorNperseg?: number;
  sensorWindow?: WindowType;
  sensorK?: number;
  sensorIntEnabled?: boolean;
  sensorIntFreqHz?: number;
  sensorSignalFreqHz?: number;
  sensorSinrDb?: number;
}

export function evaluateInv4Alerts(input: Inv4AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  const thDf = input.thFs / Math.max(1, input.thNperseg);
  if (thDf > 12) {
    alerts.push({
      id: 'inv4-th-coarse-df',
      severity: 'caution',
      title: 'Frequency Bins Are Too Wide (Blurry Spectrum)',
      parametersInvolved: 'Sampling Rate (fs), Chunk Length (nperseg)',
      selectedValue: `Δf = ${thDf.toFixed(2)} Hz per bin (nperseg = ${input.thNperseg}, fs = ${input.thFs} Hz)`,
      documentedThreshold: 'Clear slope goal: Δf ≤ 12.0 Hz (nperseg ≥ 128 at fs = 1000 Hz)',
      whyProblematic:
        'Short chunks give wide blurry frequency steps that smear steep curves near 0 Hz.',
      observedEvidence: `Each FFT bin is ${thDf.toFixed(2)} Hz wide.`,
      proposedAdjustment: {
        label: 'Set Segment Length to 256',
        scope: 'theory',
        patch: { nperseg: 256 },
        whyItHelps: 'Makes frequency steps narrower so curves look sharp while still averaging multiple chunks.',
        tradeOffs: 'Slightly more random wiggle on the floor.',
      },
    });
  }

  if (input.mode === 'wireless') {
    const fs = input.rxFs ?? 2000;
    const nyquist = fs / 2;
    const nperseg = input.rxNperseg ?? 256;
    const df = fs / Math.max(1, nperseg);
    const kSeg = input.rxK ?? 8;
    const win = input.rxWindow ?? 'hann';
    const sinr = input.rxSinrDb ?? 10;
    const f1 = input.rxFreq1Hz ?? 220;
    const f2 = input.rxFreq2Hz ?? 680;

    if (f1 >= nyquist || f2 >= nyquist) {
      alerts.push({
        id: 'inv4-rx-nyquist',
        severity: 'invalid',
        title: 'Interferer Frequency Is Above the Nyquist Limit (fs / 2)',
        parametersInvolved: 'Interferer Frequency, Sampling Rate (fs)',
        selectedValue: `f₁ = ${f1} Hz, f₂ = ${f2} Hz (Max clean limit = ${nyquist} Hz)`,
        documentedThreshold: 'Sampling rule: signal frequencies must stay below fs / 2',
        whyProblematic:
          'When a tone sits at or above fs / 2, sampling folds it backward ("aliasing") to the wrong lower frequency.',
        observedEvidence: `Sampling at ${fs} Hz only captures frequencies cleanly up to ${nyquist} Hz.`,
        proposedAdjustment: {
          label: 'Move Interferers Below Nyquist (fs / 2)',
          scope: 'app',
          patch: { freq1Hz: Math.round(nyquist * 0.25), freq2Hz: Math.round(nyquist * 0.65) },
          whyItHelps: 'Puts both interferers inside the true observable band.',
          tradeOffs: 'Changes the interferer test frequencies.',
        },
      });
    }

    if (win === 'rectangular') {
      alerts.push({
        id: 'inv4-rx-rect-leakage',
        severity: 'caution',
        title: 'Rectangular Window Causes Power to Leak Sideways Across the Spectrum',
        parametersInvolved: 'Window Type',
        selectedValue: 'Rectangular (tall -13 dB side skirts)',
        documentedThreshold: 'Use Hann window (sidelobes < -31 dB) to prevent masking weak signals',
        whyProblematic:
          'Hard Rectangular edges smear a loud interferer sideways across hundreds of Hz, hiding smaller nearby signals.',
        observedEvidence: `Receiver bin step Δf = ${df.toFixed(2)} Hz currently has un-tapered Rectangular edges.`,
        proposedAdjustment: {
          label: 'Switch Window to Hann',
          scope: 'app',
          patch: { rxWindow: 'hann' },
          whyItHelps: 'Drops side-skirt leakage by more than 18 dB so weak signals become visible again.',
          tradeOffs: 'Main peaks widen slightly (1.5× vs 1.0× bin width).',
        },
      });
    }

    if (kSeg < 4) {
      alerts.push({
        id: 'inv4-rx-low-k',
        severity: 'caution',
        title: 'Too Few Averaged Chunks (K < 4) Leaves Noise Floor Bumpy',
        parametersInvolved: 'Segment Length (nperseg)',
        selectedValue: `Only K = ${kSeg} chunks averaged (nperseg = ${nperseg})`,
        documentedThreshold: 'Recommended K ≥ 4 chunks for smooth noise floor',
        whyProblematic:
          'With fewer than 4 chunks, random bumps in the floor can look like fake tones or hide weak desired signals.',
        observedEvidence: `Welch currently averages only ${kSeg} overlapping chunks.`,
        proposedAdjustment: {
          label: 'Use Balanced Chunk Size (nperseg = 256)',
          scope: 'app',
          patch: { rxNperseg: 256 },
          whyItHelps: 'Gives more chunks K to smooth out the broadband noise floor.',
          tradeOffs: 'Slightly wider frequency bin spacing Δf.',
        },
      });
    }

    if (input.rxDesiredEnabled && sinr < 2) {
      alerts.push({
        id: 'inv4-rx-low-sinr',
        severity: 'warning',
        title: 'Strong Interference Drops Receiver SINR Below 2 dB',
        parametersInvolved: 'Desired Signal, Interferer Amplitude, Noise Level',
        selectedValue: `Condition B SINR = ${sinr.toFixed(2)} dB`,
        documentedThreshold: 'Healthy receiver margin: SINR ≥ 2.0 dB',
        whyProblematic:
          'The unwanted jammer and background noise carry almost as much—or more—power than the wanted signal.',
        observedEvidence: `Power budget confirms heavy interference dominance (SINR = ${sinr.toFixed(2)} dB).`,
      });
    }
  } else if (input.mode === 'audio') {
    const winA = input.audioWindowA ?? 'hann';
    const winB = input.audioWindowB ?? 'hann';
    const dfB = (input.audioFs ?? 16000) / Math.max(1, input.audioNpersegB ?? 512);
    const kB = input.audioKB ?? 8;

    if (winA === 'rectangular' || winB === 'rectangular') {
      alerts.push({
        id: 'inv4-audio-rect-window',
        severity: 'info',
        title: 'Rectangular Window Active — Watch Side-Skirt Leakage Around Tones',
        parametersInvolved: 'Audio Window Type',
        selectedValue: `Cond A = ${winA}, Cond B = ${winB}`,
        documentedThreshold: 'Hann (-31 dB skirts) vs. Rectangular (-13 dB skirts)',
        whyProblematic:
          'Rectangular gives tight narrow peaks, but spills energy sideways across nearby bins when tones do not fall cleanly on one bin center.',
        observedEvidence: `Look at how much wider the base of each peak is between ${winA} and ${winB}.`,
      });
    }

    if (kB < 4 || dfB > 130) {
      alerts.push({
        id: 'inv4-audio-segment-tradeoff',
        severity: 'caution',
        title: 'Audio Segment Size Is Either Too Blurry or Too Bumpy',
        parametersInvolved: 'Cond B Segment Length (nperseg)',
        selectedValue: `nperseg = ${input.audioNpersegB} (Δf = ${dfB.toFixed(1)} Hz, K = ${kB} chunks)`,
        documentedThreshold: 'Balanced audio setting: Δf ≤ 80 Hz and K ≥ 4 chunks',
        whyProblematic:
          'Tiny chunks merge nearby musical harmonics together, while huge chunks leave fewer than 4 averages so noise looks jagged.',
        observedEvidence: `Condition B currently uses Δf = ${dfB.toFixed(1)} Hz across K = ${kB} chunks.`,
        proposedAdjustment: {
          label: 'Use Balanced Audio Window (512 samples, 50% overlap)',
          scope: 'app',
          patch: { npersegB: 512, fftSizeB: 512, overlapB: 0.5 },
          whyItHelps: 'Gives ~31 Hz spacing with plenty of chunks for a smooth noise floor.',
          tradeOffs: 'Less extreme than ultra-long or ultra-short settings.',
        },
      });
    }
  } else {
    const fs = input.sensorFs ?? 500;
    const nyquist = fs / 2;
    const nperseg = input.sensorNperseg ?? 256;
    const df = fs / Math.max(1, nperseg);
    const kSeg = input.sensorK ?? 8;
    const win = input.sensorWindow ?? 'hann';
    const sigHz = input.sensorSignalFreqHz ?? 24;
    const intHz = input.sensorIntFreqHz ?? 60;
    const intEnabled = input.sensorIntEnabled ?? true;
    const sinr = input.sensorSinrDb ?? 8;

    if (sigHz >= nyquist || (intEnabled && intHz >= nyquist)) {
      alerts.push({
        id: 'inv4-sensor-nyquist',
        severity: 'invalid',
        title: 'Sensor Signal or Unwanted Tone Exceeds Nyquist Limit (fs / 2)',
        parametersInvolved: 'Sensor Signal Hz, Interference Hz, Sampling Rate (fs)',
        selectedValue: `Signal = ${sigHz} Hz, Interference = ${intHz} Hz (Nyquist = ${nyquist} Hz)`,
        documentedThreshold: 'Must keep all frequency components strictly below fs / 2',
        whyProblematic:
          'Frequencies at or above fs/2 fold back (alias) onto wrong lower frequencies in the sensor spectrum.',
        observedEvidence: `At fs = ${fs} Hz, frequencies above ${nyquist} Hz cannot be separated cleanly.`,
        proposedAdjustment: {
          label: 'Clamp Tones Safely Inside [0, fs/2)',
          scope: 'app',
          patch: { signalFreqHz: Math.min(sigHz, Math.round(nyquist * 0.25)), interferenceFreqHz: Math.min(intHz, Math.round(nyquist * 0.55)) },
          whyItHelps: 'Prevents aliasing artifacts in the Welch PSD.',
          tradeOffs: 'Moves test frequency below Nyquist.',
        },
      });
    }

    if (win === 'rectangular') {
      alerts.push({
        id: 'inv4-sensor-rect-leakage',
        severity: 'caution',
        title: 'Rectangular Window Smears Strong Mains/Vibration Interference',
        parametersInvolved: 'Sensor Window Type',
        selectedValue: `Rectangular (Δf = ${df.toFixed(2)} Hz)`,
        documentedThreshold: 'Use Hann taper to suppress -13 dB sidelobe leakage',
        whyProblematic:
          'Strong 50/60 Hz hum or off-bin vibration spills sideways across nearby frequency bins and can bury weak sensor harmonics.',
        observedEvidence: `Un-tapered Rectangular edges currently spread energy across neighboring sensor bins.`,
        proposedAdjustment: {
          label: 'Switch Sensor Window to Hann',
          scope: 'app',
          patch: { windowType: 'hann' },
          whyItHelps: 'Drops sidelobes below -31 dB so weak sensor frequencies stand out.',
          tradeOffs: 'Slightly wider main peaks (1.5× bin width).',
        },
      });
    }

    if (kSeg < 4) {
      alerts.push({
        id: 'inv4-sensor-low-k',
        severity: 'caution',
        title: 'Too Few Sensor Welch Chunks (K < 4) Leaves Floor Noisy',
        parametersInvolved: 'Sensor Segment Length (nperseg)',
        selectedValue: `K = ${kSeg} chunks (nperseg = ${nperseg})`,
        documentedThreshold: 'Recommended K ≥ 4 overlapping chunks',
        whyProblematic:
          'Few averaged FFT chunks leave large random spikes across the noise floor that look like fake sensor resonances.',
        observedEvidence: `Welch averaged only ${kSeg} sensor chunks.`,
        proposedAdjustment: {
          label: 'Set Sensor nperseg = 256',
          scope: 'app',
          patch: { nperseg: 256 },
          whyItHelps: 'Increases chunk count K for a smooth sensor noise baseline.',
          tradeOffs: 'Coarser frequency step Δf.',
        },
      });
    }

    if (intEnabled && sinr < 2) {
      alerts.push({
        id: 'inv4-sensor-low-sinr',
        severity: 'warning',
        title: 'Unwanted Frequency Component Dominates Useful Sensor Power',
        parametersInvolved: 'Interference Frequency, Interference Amplitude, Noise Std',
        selectedValue: `Condition B SINR = ${sinr.toFixed(2)} dB`,
        documentedThreshold: 'Healthy sensor margin: SINR ≥ 2.0 dB',
        whyProblematic:
          'Unwanted interference and broadband noise carry more power than the target physical sensor oscillation.',
        observedEvidence: `Power budget shows interference at ${intHz} Hz dominates Condition B.`,
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 05 — Digital Communication, Image & Video AWGN Alerts
// ============================================================================

export interface Inv5AlertInput {
  mode: 'comm' | 'image' | 'video' | 'audio';
  snrA: number;
  snrB: number;
  modA: ModulationScheme;
  modB: ModulationScheme;
  numBitsA?: number;
  numBitsB?: number;
  bitErrorsA?: number;
  bitErrorsB?: number;
  theoBerA?: number;
  theoBerB?: number;
  imgPsnrA?: number;
  imgPsnrB?: number;
  vidMeanPsnrA?: number;
  vidMeanPsnrB?: number;
  audioSnrADb?: number;
  audioSnrBDb?: number;
  audioCorruptedSamplesB?: number;
  audioTotalSamples?: number;
}

export function evaluateInv5Alerts(input: Inv5AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  const minSnr = Math.min(input.snrA, input.snrB);
  const lowSide = input.snrB <= input.snrA ? 'Condition B' : 'Condition A';

  if (minSnr <= 3.0) {
    alerts.push({
      id: 'inv5-low-snr',
      severity: 'warning',
      title: `Low Signal-to-Noise Ratio (${lowSide}) Flips Many Bits`,
      parametersInvolved: `${lowSide} SNR (Eb/N0)`,
      selectedValue: `Lowest Eb/N0 = ${minSnr.toFixed(1)} dB`,
      documentedThreshold: 'Uncoded clarity guideline: Eb/N0 ≥ 4.0 dB (BER < 1.3%)',
      whyProblematic:
        'At 3 dB or lower without Error Correction (FEC), random noise frequently knocks symbols across the 0 line—flipping bits and creating bright speckles in images/video or loud clicks in PCM audio.',
      observedEvidence:
        input.mode === 'comm'
          ? `Cond A bit errors = ${input.bitErrorsA ?? 0}, Cond B bit errors = ${input.bitErrorsB ?? 0}.`
          : input.mode === 'image'
            ? `Reconstructed image PSNR drops to ${Number.isFinite(input.imgPsnrB ?? 99) ? (input.imgPsnrB ?? 0).toFixed(1) : 'Inf'} dB in Condition B.`
            : input.mode === 'video'
              ? `Video mean PSNR drops to ${Number.isFinite(input.vidMeanPsnrB ?? 99) ? (input.vidMeanPsnrB ?? 0).toFixed(1) : 'Inf'} dB in Condition B.`
              : `Received audio SNR drops to ${Number.isFinite(input.audioSnrBDb ?? 99) ? (input.audioSnrBDb ?? 0).toFixed(1) : 'Inf'} dB (${input.audioCorruptedSamplesB ?? 0} corrupted samples in Cond B).`,
      proposedAdjustment: {
        label: `Boost ${lowSide} Eb/N0 to 7.0 dB`,
        scope: 'app',
        patch: input.snrB <= input.snrA ? { snrB: 7.0 } : { snrA: 7.0 },
        whyItHelps: 'Cuts bit errors more than 30× (from ~2.3–3.8% down to ~0.077%).',
        tradeOffs: 'Needs stronger transmit power or a closer receiver.',
      },
    });
  }

  if (input.mode === 'comm') {
    const bitsA = input.numBitsA ?? 2000;
    const errA = input.bitErrorsA ?? 0;
    const theoA = input.theoBerA ?? 0;
    const errB = input.bitErrorsB ?? 0;
    const theoB = input.theoBerB ?? 0;

    if (bitsA < 500) {
      alerts.push({
        id: 'inv5-small-bit-frame',
        severity: 'caution',
        title: 'Short Bit Message Cannot Measure Low Error Rates Accurately',
        parametersInvolved: 'Bit Count (N)',
        selectedValue: `N = ${bitsA} bits`,
        documentedThreshold: 'Simulation rule: send N ≥ 1,000 bits for reliable BER',
        whyProblematic:
          'When you send very few bits, a single accidental error changes BER in big steps of 1/N.',
        observedEvidence: `Smallest measurable nonzero BER with ${bitsA} bits is ${(1 / Math.max(1, bitsA)).toExponential(2)}.`,
        proposedAdjustment: {
          label: 'Send 4,000 Bits',
          scope: 'app',
          patch: { numBits: 4000 },
          whyItHelps: 'Brings observed BER much closer to the smooth green theory curve.',
          tradeOffs: 'Draws more dots on the constellation plot.',
        },
      });
    }

    const zeroErrorCondA = errA === 0 && theoA > 0;
    const zeroErrorCondB = errB === 0 && theoB > 0;
    if (zeroErrorCondA || zeroErrorCondB) {
      const sideText =
        zeroErrorCondA && zeroErrorCondB ? 'Condition A & B' : zeroErrorCondA ? 'Condition A' : 'Condition B';
      const activeTheo = zeroErrorCondA ? theoA : theoB;
      alerts.push({
        id: 'inv5-zero-error-bound',
        severity: 'info',
        title: `0 Observed Errors in ${sideText} Does NOT Mean True BER = 0`,
        parametersInvolved: 'Bit Count (N), High Eb/N0',
        selectedValue: `0 errors in ${bitsA.toLocaleString()} bits (theory P_b = ${activeTheo.toExponential(2)})`,
        documentedThreshold: 'Expect to test N ≥ 10 / P_b bits to see ~10 errors',
        whyProblematic:
          'Gaussian noise can still cause rare bit errors (e.g., 1 in 250,000 bits), so a short test just shows an upper limit (< 1/N).',
        observedEvidence: `Expected errors in ${bitsA.toLocaleString()} bits is ${(bitsA * activeTheo).toFixed(2)}; observed limit is < ${(1 / Math.max(1, bitsA)).toExponential(2)}.`,
        proposedAdjustment:
          bitsA < 10000
            ? {
                label: 'Send 10,000 Bits to Catch Rare Errors',
                scope: 'app',
                patch: { numBits: 10000 },
                whyItHelps: 'Extends error detection sensitivity down to 1 in 10,000 bits.',
                tradeOffs: 'Slightly longer bit simulation.',
              }
            : undefined,
      });
    }
  } else {
    if (input.mode === 'audio') {
      alerts.push({
        id: 'inv5-uncoded-audio-pcm-caution',
        severity: 'info',
        title: 'Uncoded 16-Bit PCM Audio Turns Top-Bit Flips Into Sharp Clicks',
        parametersInvolved: 'Channel Protection (16-Bit PCM Bit Weights)',
        selectedValue: 'Raw 16-bit PCM audio bitstream sent without Error Correction',
        documentedThreshold: 'Real voice/audio links pair AAC/Opus compression with FEC and interleaving',
        whyProblematic:
          'In 16-bit PCM, flipping the sign/top bit (MSB, weight 0.5 FS) creates a violent full-scale pop, whereas flipping lower bits sounds like quiet hiss.',
        observedEvidence: `Cond A audio SNR = ${Number.isFinite(input.audioSnrADb ?? 99) ? (input.audioSnrADb ?? 0).toFixed(1) : 'Inf'} dB vs. Cond B audio SNR = ${Number.isFinite(input.audioSnrBDb ?? 99) ? (input.audioSnrBDb ?? 0).toFixed(1) : 'Inf'} dB.`,
      });
    } else {
      alerts.push({
        id: 'inv5-uncoded-pcm-caution',
        severity: 'info',
        title: 'Uncoded Pixel Bytes Show Bright Speckles When Top Bits Flip',
        parametersInvolved: 'Channel Protection (Raw Uncoded Bytes)',
        selectedValue: `${input.mode === 'image' ? 'RGB Image' : 'RGB Video'} sent without Error Correction`,
        documentedThreshold: 'Real wireless media links use compression + FEC to keep BER < 10⁻⁵',
        whyProblematic:
          'Each color value uses 8 bits with weights 128 down to 1. Flipping the top bit jumps brightness by 128 levels in one pixel.',
        observedEvidence:
          input.mode === 'image'
            ? `Cond A PSNR = ${Number.isFinite(input.imgPsnrA ?? 99) ? (input.imgPsnrA ?? 0).toFixed(1) : 'Inf'} dB vs. Cond B PSNR = ${Number.isFinite(input.imgPsnrB ?? 99) ? (input.imgPsnrB ?? 0).toFixed(1) : 'Inf'} dB.`
            : `Cond A mean PSNR = ${Number.isFinite(input.vidMeanPsnrA ?? 99) ? (input.vidMeanPsnrA ?? 0).toFixed(1) : 'Inf'} dB vs. Cond B mean PSNR = ${Number.isFinite(input.vidMeanPsnrB ?? 99) ? (input.vidMeanPsnrB ?? 0).toFixed(1) : 'Inf'} dB.`,
      });
    }
  }

  return alerts;
}
