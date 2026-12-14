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
  audioSnrADb?: number;
  audioSnrBDb?: number;
}

export function evaluateInv1Alerts(input: Inv1AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  if (input.thVariance <= 0 || input.thLength < 20) {
    alerts.push({
      id: 'inv1-invalid-theory',
      severity: 'invalid',
      title: 'Invalid Theoretical Signal Parameters',
      parametersInvolved: 'Variance (sigma^2), Length (N)',
      selectedValue: `sigma^2 = ${input.thVariance.toFixed(3)}, N = ${input.thLength}`,
      documentedThreshold: 'sigma^2 > 0 and N >= 20 samples',
      whyProblematic:
        'Zero/negative variance eliminates random fluctuations, while fewer than 20 samples produces sparse histograms with unreliable PDF estimation.',
      observedEvidence: `Theoretical realization currently spans N = ${input.thLength} samples with variance = ${input.thVariance.toFixed(3)}.`,
      proposedAdjustment: {
        label: 'Test Valid Theoretical Defaults (sigma^2=1.0, N=400)',
        scope: 'theory',
        patch: { thVariance: 1.0, thLength: 400 },
        whyItHelps: 'Restores positive dispersion and provides enough samples for stable histogram density bins.',
        tradeOffs: 'Slightly higher compute time for longer sample arrays.',
      },
    });
  } else if (input.thLength < 200) {
    alerts.push({
      id: 'inv1-small-n-theory',
      severity: 'caution',
      title: 'Small Theoretical Sample Size Increases Realization Variance',
      parametersInvolved: 'Theoretical Length (N)',
      selectedValue: `N = ${input.thLength} samples`,
      documentedThreshold: 'Model guideline: N >= 200 for stable histogram PDF alignment',
      whyProblematic:
        'Sample mean uncertainty scales as sigma / sqrt(N). Below 200 samples, single realizations show wide histogram bin jitter relative to the analytical PDF.',
      observedEvidence: `With N = ${input.thLength}, relative standard error is ${(100 / Math.sqrt(input.thLength)).toFixed(1)}% of sigma per realization.`,
      proposedAdjustment: {
        label: 'Increase Theoretical Length to N = 600',
        scope: 'theory',
        patch: { thLength: 600 },
        whyItHelps: 'Shrinks sample-mean standard error by sqrt(600 / N) and smooths normalized density bins.',
        tradeOffs: 'Individual sample spikes become denser on full time-series traces.',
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
        title: 'High Sensor Noise Floor Degrades Waveform Fidelity',
        parametersInvolved: 'Noise Std (sigma), Measured SNR',
        selectedValue: `sigma = ${std.toFixed(2)} mV (SNR = ${snrDb.toFixed(2)} dB)`,
        documentedThreshold: 'Model clarity threshold: sigma < 0.35 mV and SNR >= 6.0 dB',
        whyProblematic:
          'Noise amplitude approaches or exceeds synthetic reference signal peaks, masking fine waveform structure in single realizations.',
        observedEvidence: `Measured Condition A RMSE reached ${rmse.toFixed(4)} mV at SNR = ${snrDb.toFixed(2)} dB.`,
        proposedAdjustment: {
          label: 'Test Low-Noise Sensor Setting (sigma = 0.15 mV)',
          scope: 'app',
          patch: { medNoiseStd: 0.15 },
          whyItHelps: 'Lowers random dispersion relative to the synthetic reference signal, boosting SNR cleanly.',
          tradeOffs: 'Real hardware cannot dial down thermal noise without filtering, averaging, or quieter front-end amplification.',
        },
      });
    }

    if (Math.abs(offset) >= 0.15) {
      alerts.push({
        id: 'inv1-med-bias',
        severity: 'caution',
        title: 'Systematic DC Offset Bias Dominates Random Error',
        parametersInvolved: 'Calibration Offset (b_offset)',
        selectedValue: `${offset >= 0 ? '+' : ''}${offset.toFixed(2)} mV`,
        documentedThreshold: 'Zero-bias calibration guideline: |b_offset| < 0.15 mV',
        whyProblematic:
          'Unlike zero-mean random noise, a DC offset shifts every sample systematically, preventing multi-sample averaging from removing total RMSE (RMSE^2 ≈ b_offset^2 + sigma^2).',
        observedEvidence: `Bias squared contributes ${(offset * offset).toFixed(4)} mV^2 out of total MSE ≈ ${rmse * rmse > 0 ? (rmse * rmse).toFixed(4) : '—'} mV^2.`,
        proposedAdjustment: {
          label: 'Zero Calibration Offset (b_offset = 0.0 mV)',
          scope: 'app',
          patch: { medOffset: 0.0 },
          whyItHelps: 'Eliminates systematic baseline drift so remaining RMSE reflects pure zero-mean stochastic variance.',
          tradeOffs: 'Assumes baseline calibration can be measured and subtracted accurately in practice.',
        },
      });
    }

    if (corr) {
      const a = 0.85;
      const nEff = Math.max(1, Math.round((n * (1 - a)) / (1 + a)));
      alerts.push({
        id: 'inv1-med-correlated',
        severity: 'info',
        title: 'Temporally Correlated Noise Reduces Effective Independent Samples',
        parametersInvolved: 'AR(1) Sensor Correlation Toggle (a = 0.85)',
        selectedValue: `Correlated ON (N = ${n} -> N_eff ≈ ${nEff})`,
        documentedThreshold: 'i.i.d. assumption requires lag-1 correlation a = 0',
        whyProblematic:
          'Positive sample-to-sample correlation causes slow baseline wander and inflates uncertainty of the sample mean because consecutive samples carry redundant noise.',
        observedEvidence: `With N = ${n} samples at a = 0.85, effective independent sample count drops by ~12.3x to N_eff ≈ ${nEff}.`,
        proposedAdjustment: {
          label: 'Compare Against Memoryless White Noise',
          scope: 'app',
          patch: { medCorrelated: false },
          whyItHelps: 'Restores independent sample-by-sample draws matching standard i.i.d. confidence formulas.',
          tradeOffs: 'Real analog front-ends with low-pass bandwidth limits often exhibit residual correlation.',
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
        title: 'Heavy Additive Audio Noise Risks Clipping and Intelligibility Loss',
        parametersInvolved: 'Noise Std (sigma), Measured Audio SNR',
        selectedValue: `sigma = ${std.toFixed(2)} FS (min SNR = ${minSnr.toFixed(1)} dB)`,
        documentedThreshold: 'Audible clarity reference: SNR >= 6.0 dB, sigma < 0.25 FS',
        whyProblematic:
          'Large noise std drives combined audio excursions close to +/- 1.0 FS full-scale bounds and masks harmonic/formant content in the spectrogram.',
        observedEvidence: `Condition A SNR = ${snrA.toFixed(1)} dB, Condition B SNR = ${snrB.toFixed(1)} dB.`,
        proposedAdjustment: {
          label: 'Test Moderate Audio Noise (sigma = 0.10 FS)',
          scope: 'app',
          patch: { audioNoiseStd: 0.10 },
          whyItHelps: 'Raises audio SNR by ~6+ dB and keeps playback amplitude comfortably inside full scale.',
          tradeOffs: 'Subtle differences between Gaussian and Uniform tails become quieter to hear.',
        },
      });
    }

    if (Math.abs(mean) >= 0.08) {
      alerts.push({
        id: 'inv1-audio-dc-bias',
        severity: 'caution',
        title: 'Non-Zero Audio Noise Mean Introduces Audible DC Offset',
        parametersInvolved: 'Audio Noise Mean (mu)',
        selectedValue: `mu = ${mean.toFixed(2)} FS`,
        documentedThreshold: 'Zero-mean audio norm: |mu| < 0.08 FS',
        whyProblematic:
          'A DC bias shifts the waveform asymmetrically toward +/- 1.0 FS, wastes headroom, and adds a strong 0 Hz spike in the spectrogram.',
        observedEvidence: `Expected noise power E[n^2] = mu^2 + sigma^2 includes ${(mean * mean).toFixed(4)} FS^2 pure DC energy.`,
        proposedAdjustment: {
          label: 'Center Audio Noise Mean at 0.0 FS',
          scope: 'app',
          patch: { audioNoiseMean: 0.0 },
          whyItHelps: 'Removes DC offset energy and restores symmetric waveform headroom.',
          tradeOffs: 'None for standard zero-mean noise modeling.',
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
      title: 'Small Theoretical Sample Count Raises Estimator Uncertainty',
      parametersInvolved: 'Sample Count (N)',
      selectedValue: `N = ${input.thN}`,
      documentedThreshold: 'Empirical PDF alignment guideline: N >= 250 (prefer N >= 1,000)',
      whyProblematic:
        'At small N, standard error sigma / sqrt(N) remains broad and histogram bin counts exhibit strong Poisson fluctuation relative to the analytical PDF.',
      observedEvidence: `Theoretical SE(x_bar) = ${Math.sqrt(input.thVariance / Math.max(1, input.thN)).toFixed(4)} at N = ${input.thN}.`,
      proposedAdjustment: {
        label: 'Increase Sample Size to N = 1,000',
        scope: 'theory',
        patch: { thN: 1000 },
        whyItHelps: 'Reduces mean standard error and histogram bin noise cleanly according to 1 / sqrt(N).',
        tradeOffs: 'Requires collecting more stationary samples before issuing an estimate.',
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
        title: 'Non-Stationary Thermal Regime Violates Global Stationary Variance',
        parametersInvolved: 'Regime A / Regime B',
        selectedValue: `A = ${regA}, B = ${regB}`,
        documentedThreshold: 'Stationary PDF model requires constant mean & variance across window',
        whyProblematic:
          'When drift, step shifts, or unstable cycling occur, pooling all N samples merges deterministic temperature trajectories into s^2 and creates skewed or bimodal histograms.',
        observedEvidence: `Condition B (${regB}) invalidates single-window i.i.d. stationary averaging over N = ${longN} samples.`,
        proposedAdjustment: {
          label: 'Compare Shorter Sliding Window vs Long Window',
          scope: 'app',
          patch: { compareMode: 'window', shortWindowN: 100, longWindowN: 1000 },
          whyItHelps: 'Inspects how window duration governs 1/sqrt(N) averaging under the selected regime.',
          tradeOffs: 'Shorter windows catch step faults sooner but suffer higher random noise variance.',
        },
      });
    }

    if (shortN < 80) {
      alerts.push({
        id: 'inv2-temp-short-window',
        severity: 'caution',
        title: 'Very Short Monitoring Window Increases False Alarm Risk',
        parametersInvolved: 'Short Window N',
        selectedValue: `N_short = ${shortN}`,
        documentedThreshold: 'Window stability threshold: N_short >= 80 samples',
        whyProblematic:
          'With too few samples, random sensor fluctuations cause wide swings in sample mean and variance, making normal noise look like a process shift.',
        observedEvidence: `Standard error at N = ${shortN} is ${(std / Math.sqrt(shortN)).toFixed(4)} °C.`,
        proposedAdjustment: {
          label: 'Raise Short Window to N = 150',
          scope: 'app',
          patch: { shortWindowN: 150 },
          whyItHelps: 'Reduces random sample-mean noise while retaining responsiveness.',
          tradeOffs: 'Delays detection of sudden step changes by extra sample intervals.',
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
        title: '8-Bit [0, 255] Boundary Clipping Biases Realized Pixel Noise Variance',
        parametersInvolved: 'Image Noise Std (sigma_A, sigma_B)',
        selectedValue: `Max clipping = ${maxClipPct.toFixed(1)}% of RGB channels (min PSNR = ${Number.isFinite(minPsnr) ? minPsnr.toFixed(1) : 'Inf'} dB)`,
        documentedThreshold: 'Unbiased additive pixel model threshold: < 2.0% clipped RGB channels',
        whyProblematic:
          'Clamping dark/bright pixels at 0 and 255 truncates additive noise tails, causing measured noise variance and MSE to fall below theoretical sigma^2 while distorting the luminance histogram.',
        observedEvidence: `Condition A clipped ${clipPctA.toFixed(1)}% channels; Condition B clipped ${clipPctB.toFixed(1)}% channels.`,
        proposedAdjustment: {
          label: 'Reduce Pixel Noise Std to (sigma_A=12, sigma_B=24)',
          scope: 'app',
          patch: { imgNoiseStdA: 12, imgNoiseStdB: 24 },
          whyItHelps: 'Preserves interior pixel dynamic range so realized spatial variance matches sigma^2 cleanly.',
          tradeOffs: 'Subtle high-noise speckle contrast becomes less pronounced visually.',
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
  mode: 'vibration' | 'audio';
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
}

export function evaluateInv3Alerts(input: Inv3AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  if (Math.abs(input.corrA) >= 0.99) {
    alerts.push({
      id: 'inv3-near-unit-root',
      severity: 'warning',
      title: 'Near-Unit-Root AR(1) Parameter Approaches Non-Stationary Random Walk',
      parametersInvolved: 'AR(1) Coefficient (a)',
      selectedValue: `a = ${input.corrA.toFixed(2)}`,
      documentedThreshold: 'Stationary AR(1) margin: |a| <= 0.95 (strict stationarity requires |a| < 1)',
      whyProblematic:
        'As |a| approaches 1, stationary variance sigma_w^2/(1-a^2) explodes and sample ACF decay becomes nearly flat across finite windows, inflating variance estimates.',
      observedEvidence: `Theoretical variance amplification 1/(1-a^2) = ${(1 / Math.max(1e-6, 1 - input.corrA * input.corrA)).toFixed(1)}x at a = ${input.corrA.toFixed(2)}.`,
      proposedAdjustment: {
        label: 'Test Strongly Correlated Stationary Value (a = 0.80)',
        scope: 'theory',
        patch: { corrA: 0.8 },
        whyItHelps: 'Demonstrates clear exponential ACF decay a^|k| within a 35-lag observation window.',
        tradeOffs: 'Shorter memory tail than a >= 0.95.',
      },
    });
  }

  if (input.normMode === 'unbiased' && input.maxLag > input.thN * 0.25) {
    alerts.push({
      id: 'inv3-unbiased-tail-variance',
      severity: 'caution',
      title: 'Large Max Lag with Unbiased Estimator Amplifies Tail Variance',
      parametersInvolved: 'Max Lag (K), Estimator Type',
      selectedValue: `Unbiased at K = ${input.maxLag} (${((input.maxLag / Math.max(1, input.thN)) * 100).toFixed(0)}% of N=${input.thN})`,
      documentedThreshold: 'Standard DSP guideline: K <= N / 4 when using Unbiased (N - k) scaling',
      whyProblematic:
        'Dividing by smaller overlap count (N - k) eliminates expectation bias but causes large random tail oscillations and can break ACF positive-semidefiniteness.',
      observedEvidence: `Tail lag k = ${input.maxLag} averages only ${input.thN - input.maxLag} sample pairs.`,
      proposedAdjustment: {
        label: 'Switch to Biased ACF Estimator (1/N)',
        scope: 'theory',
        patch: { normMode: 'biased' },
        whyItHelps: 'Damps high-lag variance smoothly and preserves valid Fourier PSD transforms.',
        tradeOffs: 'Introduces gentle triangular attenuation (1 - |k|/N) at large lags.',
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
        title: 'Simulation Periodicity Indicator — Not Standalone Mechanical Fault Diagnosis',
        parametersInvolved: 'Vibration Mode B, Shaft Speed (RPM)',
        selectedValue: `${vibB} at ${rpm} RPM (f0 = ${(rpm / 60).toFixed(1)} Hz)`,
        documentedThreshold: 'Engineering scope: ACF confirms repeating period T = fs / f0',
        whyProblematic:
          'Repeating ACF peaks verify temporal periodicity in synthetic acceleration traces, but real rotating machinery requires spectral harmonic analysis and physical inspection to isolate imbalance, misalignment, or bearing defects.',
        observedEvidence: `Expected shaft period corresponds to f0 = ${(rpm / 60).toFixed(1)} Hz in Condition B.`,
      });
    }
  } else {
    const pitchReliableB = input.audioPitchReliableB ?? true;
    const snrB = input.audioSnrBDb ?? 10;
    const src = input.audioSourceMode ?? 'harmonic';

    if (!pitchReliableB && (src === 'harmonic' || src === 'speech_formant')) {
      alerts.push({
        id: 'inv3-audio-pitch-masked',
        severity: 'warning',
        title: 'Additive Noise Masked Periodic Pitch Peak in Condition B',
        parametersInvolved: 'Audio Noise Std / Correlation, Source Signal',
        selectedValue: `Noisy SNR = ${Number.isFinite(snrB) ? snrB.toFixed(1) : '—'} dB (pitch withheld)`,
        documentedThreshold: 'Pitch detector requires clear non-zero-lag ACF peak above 0.25 & 95% bound',
        whyProblematic:
          'Strong noise boosts zero-lag variance R[0] and pushes normalized periodic lobes rho[k_p] below the confidence detector threshold.',
        observedEvidence: `Condition B (${src}) did not exceed stationary pitch reliability criteria.`,
        proposedAdjustment: {
          label: 'Lower Audio Noise Std to 0.08 FS',
          scope: 'app',
          patch: { noiseStd: 0.08 },
          whyItHelps: 'Restores periodic lobe prominence above 0.25 normalized ACF for clear fundamental period tracking.',
          tradeOffs: 'Cleaner test case shows less noise contamination.',
        },
      });
    } else if (src === 'chirp' || src === 'white_noise') {
      alerts.push({
        id: 'inv3-audio-nonperiodic-source',
        severity: 'info',
        title: 'Non-Stationary or Broadband Source Limits Global ACF Pitch Extraction',
        parametersInvolved: 'Audio Source Preset',
        selectedValue: src === 'chirp' ? 'Chirp (180–1800 Hz sweep)' : 'Broadband White Noise',
        documentedThreshold: 'Global ACF assumes stationary fixed-period waveform',
        whyProblematic:
          'A sweeping chirp changes period continuously across the window (smearing global ACF peaks), while broadband white noise lacks periodic structure altogether.',
        observedEvidence: 'Time-varying or broadband sources should be inspected with STFT spectrograms (Inv 04) alongside ACF.',
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 04 — Welch PSD, Wireless Interference & Audio Frequency Alerts
// ============================================================================

export interface Inv4AlertInput {
  mode: 'wireless' | 'audio';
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
}

export function evaluateInv4Alerts(input: Inv4AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  const thDf = input.thFs / Math.max(1, input.thNperseg);
  if (thDf > 12) {
    alerts.push({
      id: 'inv4-th-coarse-df',
      severity: 'caution',
      title: 'Coarse Theoretical Spectral Resolution (df)',
      parametersInvolved: 'Theoretical fs, Welch Segment Length (nperseg)',
      selectedValue: `df = ${thDf.toFixed(2)} Hz (nperseg = ${input.thNperseg}, fs = ${input.thFs} Hz)`,
      documentedThreshold: 'Spectral roll-off clarity guideline: df <= 12.0 Hz (nperseg >= 128 at fs=1000)',
      whyProblematic:
        'Short Welch segments average many periodograms (low variance) at the cost of coarse frequency bins that smear steep AR(1) low-pass spectral slopes near DC.',
      observedEvidence: `Each frequency bin spans ${thDf.toFixed(2)} Hz at nperseg = ${input.thNperseg}.`,
      proposedAdjustment: {
        label: 'Increase Theoretical Segment Length to 256',
        scope: 'theory',
        patch: { nperseg: 256 },
        whyItHelps: 'Refines frequency spacing df while keeping multiple averaged segments for smooth PSD.',
        tradeOffs: 'Slightly higher periodogram ripple than shorter segments.',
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
        title: 'Interference Frequency Exceeds Nyquist Limit (fs / 2)',
        parametersInvolved: 'Interference Tone Frequency, Receiver fs',
        selectedValue: `f1=${f1} Hz, f2=${f2} Hz (Nyquist=${nyquist} Hz)`,
        documentedThreshold: 'Strict sampling criterion: f_tone < fs / 2',
        whyProblematic:
          'Frequencies at or above fs / 2 alias back into lower bands, misrepresenting the true interferer location.',
        observedEvidence: `Receiver sampling rate fs = ${fs} Hz limits unaliased observation to < ${nyquist} Hz.`,
        proposedAdjustment: {
          label: 'Bring Interferers Inside Nyquist Band',
          scope: 'app',
          patch: { freq1Hz: Math.round(nyquist * 0.25), freq2Hz: Math.round(nyquist * 0.65) },
          whyItHelps: 'Places both narrowband interferers safely below fs / 2.',
          tradeOffs: 'Changes interferer frequency placement.',
        },
      });
    }

    if (win === 'rectangular') {
      alerts.push({
        id: 'inv4-rx-rect-leakage',
        severity: 'caution',
        title: 'Rectangular Window Causes Strong Spectral Leakage Across Adjacent Bins',
        parametersInvolved: 'Welch Window Type',
        selectedValue: 'Rectangular (highest sidelobe = -13 dB)',
        documentedThreshold: 'High dynamic-range interference guideline: prefer Hann (<-31 dB sidelobes)',
        whyProblematic:
          'When a narrowband interferer is not centered on an exact FFT bin, Rectangular window sidelobes spill tone power across wide frequency regions, potentially masking weak signals.',
        observedEvidence: `Current receiver Welch resolution df = ${df.toFixed(2)} Hz uses un-tapered Rectangular edges.`,
        proposedAdjustment: {
          label: 'Switch Receiver Window to Hann',
          scope: 'app',
          patch: { rxWindow: 'hann' },
          whyItHelps: 'Suppresses spectral leakage skirts by >18 dB so narrowband interferer peaks stand sharply out.',
          tradeOffs: 'Widens main lobe ENBW from 1.00·df to 1.50·df.',
        },
      });
    }

    if (kSeg < 4) {
      alerts.push({
        id: 'inv4-rx-low-k',
        severity: 'caution',
        title: 'Few Welch Segments Increase Noise-Floor Estimation Variance',
        parametersInvolved: 'Welch Segment Length (nperseg)',
        selectedValue: `K = ${kSeg} averaged segments (nperseg = ${nperseg})`,
        documentedThreshold: 'Welch variance reduction guideline: K >= 4 segments',
        whyProblematic:
          'Averaging fewer than 4 segments leaves high chi-squared variance on the continuous noise floor, making real weak signals harder to separate from random ripple.',
        observedEvidence: `Only K = ${kSeg} periodograms averaged at overlap = 50%.`,
        proposedAdjustment: {
          label: 'Test Balanced Segment Length (nperseg = 256)',
          scope: 'app',
          patch: { rxNperseg: 256 },
          whyItHelps: 'Increases segment count K for smoother PSD floor estimation.',
          tradeOffs: 'Coarsens bin spacing df = fs / nperseg.',
        },
      });
    }

    if (input.rxDesiredEnabled && sinr < 2) {
      alerts.push({
        id: 'inv4-rx-low-sinr',
        severity: 'warning',
        title: 'Severe Interference Degrades Receiver SINR Below 2 dB',
        parametersInvolved: 'Desired Signal Power, Interference Amplitude, Noise Floor',
        selectedValue: `Condition B SINR = ${sinr.toFixed(2)} dB`,
        documentedThreshold: 'Link margin caution threshold: SINR >= 2.0 dB',
        whyProblematic:
          'Combined narrowband jamming and broadband noise overpower the modulated desired carrier within the band.',
        observedEvidence: `Welch PSD confirms strong spectral interferer dominance (SINR = ${sinr.toFixed(2)} dB).`,
      });
    }
  } else {
    const winA = input.audioWindowA ?? 'hann';
    const winB = input.audioWindowB ?? 'hann';
    const dfB = (input.audioFs ?? 16000) / Math.max(1, input.audioNpersegB ?? 512);
    const kB = input.audioKB ?? 8;

    if (winA === 'rectangular' || winB === 'rectangular') {
      alerts.push({
        id: 'inv4-audio-rect-window',
        severity: 'info',
        title: 'Rectangular Window Active — Inspect Spectral Leakage vs Main-Lobe Width',
        parametersInvolved: 'Audio Window Type (A/B)',
        selectedValue: `Cond A = ${winA}, Cond B = ${winB}`,
        documentedThreshold: 'Leakage comparison reference: Hann (-31 dB sidelobe) vs Rectangular (-13 dB)',
        whyProblematic:
          'Rectangular windowing minimizes main-lobe ENBW (1.0·df) for close tone separation, but injects heavy spectral leakage skirts across neighboring frequency bins.',
        observedEvidence: `Compare the skirt height around harmonic peaks between ${winA} and ${winB}.`,
      });
    }

    if (kB < 4 || dfB > 130) {
      alerts.push({
        id: 'inv4-audio-segment-tradeoff',
        severity: 'caution',
        title: 'Extreme Audio Welch Segment Size Skews Resolution vs Variance Trade-Off',
        parametersInvolved: 'Cond B Segment Length (nperseg)',
        selectedValue: `nperseg = ${input.audioNpersegB} (df = ${dfB.toFixed(1)} Hz, K = ${kB})`,
        documentedThreshold: 'Balanced audio speech/harmonic window: df <= 80 Hz and K >= 4',
        whyProblematic:
          'Very short segments blur nearby harmonics (>130 Hz bins), while oversized segments leave too few averages K < 4 for a smooth noise floor.',
        observedEvidence: `Condition B currently produces df = ${dfB.toFixed(1)} Hz across K = ${kB} segments.`,
        proposedAdjustment: {
          label: 'Set Balanced Audio Window (nperseg = 512, overlap = 50%)',
          scope: 'app',
          patch: { npersegB: 512, fftSizeB: 512, overlapB: 0.5 },
          whyItHelps: 'Balances ~31 Hz resolution against plenty of Welch averages across 1.5 s audio.',
          tradeOffs: 'Less extreme than pure ultra-fine or ultra-smooth edge cases.',
        },
      });
    }
  }

  return alerts;
}

// ============================================================================
// Investigator 05 — Digital Communication, Image & Video AWGN Alerts
// ============================================================================

export interface Inv5AlertInput {
  mode: 'comm' | 'image' | 'video';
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
}

export function evaluateInv5Alerts(input: Inv5AlertInput): EngineeringAlert[] {
  const alerts: EngineeringAlert[] = [];

  const minSnr = Math.min(input.snrA, input.snrB);
  const lowSide = input.snrB <= input.snrA ? 'Condition B' : 'Condition A';

  if (minSnr <= 3.0) {
    alerts.push({
      id: 'inv5-low-snr',
      severity: 'warning',
      title: `Low Channel SNR in ${lowSide} Causes Heavy Bit Corruption`,
      parametersInvolved: `${lowSide} Eb/N0`,
      selectedValue: `min(Eb/N0) = ${minSnr.toFixed(1)} dB`,
      documentedThreshold: 'Uncoded link threshold: Eb/N0 >= 4.0 dB (BER < 1.3%)',
      whyProblematic:
        'At <= 3 dB without Forward Error Correction (FEC), Gaussian channel noise frequently drives constellation symbols across zero decision axes, corrupting bits and image/video MSB pixel planes.',
      observedEvidence:
        input.mode === 'comm'
          ? `Condition A bit errors = ${input.bitErrorsA ?? 0}, Condition B bit errors = ${input.bitErrorsB ?? 0}.`
          : input.mode === 'image'
            ? `Reconstructed image PSNR drops to ${Number.isFinite(input.imgPsnrB ?? 99) ? (input.imgPsnrB ?? 0).toFixed(1) : 'Inf'} dB in Condition B.`
            : `Video mean PSNR drops to ${Number.isFinite(input.vidMeanPsnrB ?? 99) ? (input.vidMeanPsnrB ?? 0).toFixed(1) : 'Inf'} dB in Condition B.`,
      proposedAdjustment: {
        label: `Raise ${lowSide} Eb/N0 to 7.0 dB`,
        scope: 'app',
        patch: input.snrB <= input.snrA ? { snrB: 7.0 } : { snrA: 7.0 },
        whyItHelps: 'Reduces theoretical AWGN BER from ~2.3–3.8% down to ~0.077% (more than 30x error reduction).',
        tradeOffs: 'Requires +4 dB extra transmit power or directional antenna gain.',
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
        title: 'Short Bit Frame Reduces Empirical BER Precision',
        parametersInvolved: 'Transmitted Bit Count (N)',
        selectedValue: `N = ${bitsA} bits`,
        documentedThreshold: 'Monte Carlo reliability guideline: N >= 1,000 bits',
        whyProblematic:
          'When total bits N is small, discrete error counts step coarsely by 1/N and rare error rates cannot be resolved accurately.',
        observedEvidence: `Minimum nonzero resolvable empirical BER is ${(1 / Math.max(1, bitsA)).toExponential(2)}.`,
        proposedAdjustment: {
          label: 'Increase Frame Length to 4,000 Bits',
          scope: 'app',
          patch: { numBits: 4000 },
          whyItHelps: 'Tightens empirical BER alignment against the analytical Q(sqrt(2*Eb/N0)) curve.',
          tradeOffs: 'Slightly larger constellation scatter plot point count.',
        },
      });
    }

    const zeroErrorCondA = errA === 0 && theoA > 0;
    const zeroErrorCondB = errB === 0 && theoB > 0;
    if (zeroErrorCondA || zeroErrorCondB) {
      const sideText = zeroErrorCondA && zeroErrorCondB ? 'Condition A & B' : zeroErrorCondA ? 'Condition A' : 'Condition B';
      const activeTheo = zeroErrorCondA ? theoA : theoB;
      alerts.push({
        id: 'inv5-zero-error-bound',
        severity: 'info',
        title: `Zero Observed Errors in ${sideText} Indicates Empirical Upper Bound (< 1/N)`,
        parametersInvolved: 'Bit Count (N), High Eb/N0',
        selectedValue: `0 observed errors in ${bitsA.toLocaleString()} bits (theoretical P_b = ${activeTheo.toExponential(2)})`,
        documentedThreshold: 'Monte Carlo rule of thumb: expect N >= 10 / P_b bits to observe ~10 errors',
        whyProblematic:
          'Observing 0 errors in a finite simulation does NOT mean true BER = 0; Gaussian channel noise is unbounded, so rare errors simply occur below 1/N.',
        observedEvidence: `Expected errors in ${bitsA.toLocaleString()} bits ≈ ${(bitsA * activeTheo).toFixed(2)}; empirical bound is < ${(1 / Math.max(1, bitsA)).toExponential(2)}.`,
        proposedAdjustment:
          bitsA < 10000
            ? {
                label: 'Increase Frame to 10,000 Bits to Probe Rare Errors',
                scope: 'app',
                patch: { numBits: 10000 },
                whyItHelps: 'Lowers the empirical resolution floor 1/N down to 1.0e-4.',
                tradeOffs: 'Longer bit-sequence simulation window.',
              }
            : undefined,
      });
    }
  } else {
    alerts.push({
      id: 'inv5-uncoded-pcm-caution',
      severity: 'info',
      title: 'Uncoded MSB-First Pixel Transmission Amplifies Impulsive Artifacts',
      parametersInvolved: 'Channel Coding (None / Raw PCM)',
      selectedValue: `${input.mode === 'image' ? '24-bpp RGB Image' : 'Multi-frame RGB Video'} over raw AWGN`,
      documentedThreshold: 'Production multimedia links apply source compression + FEC below 10^-5 BER',
      whyProblematic:
        'Because raw pixel bytes map bit weights 128, 64, ..., 1 directly onto channel bits, a single bit flip in bit 7 shifts pixel intensity by 128 levels.',
      observedEvidence:
        input.mode === 'image'
          ? `Cond A PSNR = ${Number.isFinite(input.imgPsnrA ?? 99) ? (input.imgPsnrA ?? 0).toFixed(1) : 'Inf'} dB vs Cond B PSNR = ${Number.isFinite(input.imgPsnrB ?? 99) ? (input.imgPsnrB ?? 0).toFixed(1) : 'Inf'} dB.`
          : `Cond A mean PSNR = ${Number.isFinite(input.vidMeanPsnrA ?? 99) ? (input.vidMeanPsnrA ?? 0).toFixed(1) : 'Inf'} dB vs Cond B mean PSNR = ${Number.isFinite(input.vidMeanPsnrB ?? 99) ? (input.vidMeanPsnrB ?? 0).toFixed(1) : 'Inf'} dB.`,
    });
  }

  return alerts;
}
