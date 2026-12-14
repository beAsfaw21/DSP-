import type { InvestigatorId } from './investigators';

export interface EquationSymbol {
  symbol: string;
  meaning: string;
  unit: string;
}

export interface RichEquationSpec {
  id: string;
  title: string;
  formula: string;
  whatItCalculates: string;
  symbols: EquationSymbol[];
  units: string;
  assumptions: string;
  experimentRelation: string;
}

export interface OutputGuideSpec {
  metric: string;
  whatItMeasures: string;
  formulaSummary: string;
  units: string;
  higherMeans: string;
  lowerMeans: string;
  engineeringSignificance: string;
  limitations: string;
  companionMetrics: string[];
}

export interface AlternativeMethodSpec {
  name: string;
  whenSuperior: string;
  tradeOffs: string;
}

export interface MethodComparisonSpec {
  id: string;
  topic: string;
  selectedMethod: string;
  whyChosen: string;
  assumptions: string;
  strengths: string;
  limitations: string;
  alternatives: AlternativeMethodSpec[];
}

export interface TroubleshootingItemSpec {
  problem: string;
  detectionSignature: string;
  rootCause: string;
  correctiveAction: string;
  alternativeMethod: string;
  alternativeTradeOff: string;
}

export interface ApplicationBriefSpec {
  key: string;
  title: string;
  context: string;
  practicalQuestion: string;
  engineeringObjective: string;
  selectedTechnique: string;
  techniqueRationale: string;
  alternativesAndTradeOffs: string;
  limitations: string;
  proposedImprovements: string;
}

export interface InvestigatorIntelligenceSpec {
  equations: RichEquationSpec[];
  outputs: OutputGuideSpec[];
  methods: MethodComparisonSpec[];
  troubleshooting: TroubleshootingItemSpec[];
  applicationBriefs: Record<string, ApplicationBriefSpec>;
}

export const INVESTIGATOR_INTELLIGENCE: Record<InvestigatorId, InvestigatorIntelligenceSpec> = {
  inv01: {
    equations: [
      {
        id: 'gaussian-pdf',
        title: '1. Gaussian Probability Density Function (Normal Noise Model)',
        formula: 'f_N(x) = (1 / (sigma * sqrt(2 * pi))) * exp(-0.5 * ((x - mu) / sigma)^2)',
        whatItCalculates:
          'Relative likelihood per unit amplitude of observing instantaneous sample value x under unbounded Gaussian noise.',
        symbols: [
          { symbol: 'mu', meaning: 'Population mean / DC noise bias', unit: 'mV or FS' },
          { symbol: 'sigma', meaning: 'Population standard deviation (RMS fluctuation)', unit: 'mV or FS' },
          { symbol: 'x', meaning: 'Observed random amplitude coordinate', unit: 'mV or FS' },
        ],
        units: 'Probability density: 1 / V (or 1 / mV, 1 / FS); integrates over (-inf, +inf) to 1.0',
        assumptions: 'Continuous bell-shaped noise arising from sums of many independent thermal/electronic disturbances.',
        experimentRelation:
          'Overlays the normalized histogram in both the Theoretical Workbench and Condition A/B sensor & audio distributions.',
      },
      {
        id: 'uniform-pdf',
        title: '2. Uniform PDF Matched to Equal Variance sigma^2',
        formula: 'f_U(x) = 1 / (2 * sqrt(3) * sigma)   for |x - mu| <= sqrt(3) * sigma, else 0',
        whatItCalculates:
          'Flat probability density over bounded half-width sqrt(3)*sigma chosen so Var(X_U) equals Var(X_N) = sigma^2.',
        symbols: [
          { symbol: 'sqrt(3)*sigma', meaning: 'Strict peak excursion bound around mu', unit: 'mV or FS' },
          { symbol: '2*sqrt(3)*sigma', meaning: 'Total uniform interval width (b - a)', unit: 'mV or FS' },
        ],
        units: 'Probability density: 1 / V (zero outside support [mu - sqrt(3)*sigma, mu + sqrt(3)*sigma])',
        assumptions: 'Bounded equal-likelihood errors such as ideal ADC quantization noise.',
        experimentRelation:
          'Explains why Uniform realizations never exceed +/- 1.732*sigma even at identical RMS error to Gaussian noise.',
      },
      {
        id: 'additive-sensor-model',
        title: '3. Additive Sensor / Audio Measurement & RMSE Budget',
        formula: 'y[n] = s_ref[n] + b_offset + w[n],   RMSE = sqrt(mean((y[n] - s_ref[n])^2)) ≈ sqrt(b_offset^2 + sigma^2)',
        whatItCalculates:
          'Separates true reference waveform from deterministic DC bias and stochastic noise, decomposing total RMS error.',
        symbols: [
          { symbol: 's_ref[n]', meaning: 'Clean reference signal (synthetic waveform or clean audio)', unit: 'mV or FS' },
          { symbol: 'b_offset', meaning: 'Systematic calibration offset / DC mean', unit: 'mV or FS' },
          { symbol: 'w[n]', meaning: 'Zero-mean stochastic realization (seed-dependent)', unit: 'mV or FS' },
        ],
        units: 'Amplitude in mV or FS; RMSE in mV or FS; SNR in dB',
        assumptions: 'Additive signal-independent noise without multiplicative gain distortion or clipping.',
        experimentRelation:
          'Directly computes Condition A vs Condition B RMSE, peak deviation, and SNR in both Medical and Audio labs.',
      },
    ],
    outputs: [
      {
        metric: 'Sample Mean (x_bar) & Offset Bias',
        whatItMeasures: 'Arithmetic average of noise realizations or measurement residuals.',
        formulaSummary: 'x_bar = (1/N) * sum(x[n])',
        units: 'mV (Medical) or FS (Audio) or V (Theory)',
        higherMeans: 'Positive DC shift / baseline drift above zero.',
        lowerMeans: 'Negative DC shift or cancellation toward zero.',
        engineeringSignificance: 'Separates systematic calibration errors from random noise fluctuations.',
        limitations: 'Near-zero mean does not imply low noise—positive and negative spikes cancel out.',
        companionMetrics: ['Sample Variance (s^2)', 'Measured RMSE', 'Peak Noise Excursion'],
      },
      {
        metric: 'Sample Variance (s^2) & Noise Std (s)',
        whatItMeasures: 'Average squared fluctuation around the sample mean.',
        formulaSummary: 's^2 = (1 / (N - 1)) * sum((x[n] - x_bar)^2)',
        units: 'mV^2 / mV or FS^2 / FS',
        higherMeans: 'Stronger random waveform jitter and lower SNR.',
        lowerMeans: 'Quieter sensor / cleaner audio background.',
        engineeringSignificance: 'Quantifies stochastic AC noise energy independent of DC bias.',
        limitations: 'Cannot distinguish Gaussian tail spikes from bounded Uniform scatter at equal s^2.',
        companionMetrics: ['Peak Deviation (max |w|)', 'Histogram PDF Overlay', 'Lag-1 ACF'],
      },
      {
        metric: 'Signal-to-Noise Ratio (SNR) & RMSE',
        whatItMeasures: 'Ratio of clean signal power to total additive error power (in dB) and RMS error magnitude.',
        formulaSummary: 'SNR_dB = 10 * log10(P_signal / P_error)',
        units: 'dB (SNR), mV or FS (RMSE)',
        higherMeans: 'Cleaner signal preservation (high SNR) or worse corruption (high RMSE).',
        lowerMeans: 'Weak signal buried in noise (low SNR) or accurate measurement (low RMSE).',
        engineeringSignificance: 'Primary single-number fidelity score across sensors and audio.',
        limitations: 'Single scalar SNR hides spectral coloring (white vs AR(1)) and peak tail outliers.',
        companionMetrics: ['Expected SNR', 'Spectrogram Noise Floor', 'Peak Noise Excursion'],
      },
    ],
    methods: [
      {
        id: 'gaussian-vs-uniform',
        topic: 'Noise Distribution Selection: Gaussian vs Uniform',
        selectedMethod: 'Variance-Matched Box-Muller Gaussian vs Bounded Uniform PRNG',
        whyChosen:
          'Directly isolates distribution shape and tail behavior while holding first and second moments (mu, sigma^2) identical.',
        assumptions: 'Independent stationary draws from continuous thermal (Gaussian) or quantization (Uniform) laws.',
        strengths: 'Exposes outlier risk beyond +/- 1.732*sigma cleanly in histograms and peak telemetry.',
        limitations: 'Real hardware often combines both thermal Gaussian noise and Uniform ADC quantization.',
        alternatives: [
          {
            name: 'Laplacian / Impulsive Heavy-Tailed Noise',
            whenSuperior: 'Modeling electromagnetic switching spikes or bursty acoustic glitches.',
            tradeOffs: 'Infinite-variance or heavy-tail parameters complicate matched-variance comparisons.',
          },
          {
            name: 'Poisson Shot Noise',
            whenSuperior: 'Low-photon optical sensors or discrete particle-counting telemetry.',
            tradeOffs: 'Noise variance scales directly with signal intensity rather than staying additive.',
          },
        ],
      },
      {
        id: 'iid-vs-ar1-sensor',
        topic: 'Temporal Structure: Memoryless White vs AR(1) Correlated Noise',
        selectedMethod: 'Seeded Mulberry32 i.i.d. Noise with Optional AR(1) Coloring',
        whyChosen:
          'Demonstrates how identical marginal variance behaves radically differently over time when samples depend on prior state.',
        assumptions: 'Additive stationarity; AR(1) requires |a| < 1.',
        strengths: 'Quantifies loss of effective independent samples N_eff under slow drift or colored audio hiss.',
        limitations: 'Higher-order colored noise (1/f flicker noise) requires multi-pole filtering beyond single-pole AR(1).',
        alternatives: [
          {
            name: '1/f Pink Noise Filter',
            whenSuperior: 'Modeling low-frequency electronic flicker drift or natural acoustic environments.',
            tradeOffs: 'Lacks closed-form single-parameter ACF decay a^|k|.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Two realizations with the same distribution disagree strongly sample-by-sample',
        detectionSignature: 'High inter-realization RMS difference despite matching (mu, sigma^2).',
        rootCause: 'Different PRNG seeds generate independent paths from the stochastic ensemble.',
        correctiveAction: 'Compare ensemble statistics (mean, s^2, histogram) rather than single points; reuse fixed seeds for A/B testing.',
        alternativeMethod: 'Ensemble averaging across M synchronized trials',
        alternativeTradeOff: 'Reduces random variance by 1/M only when signal repeats deterministically.',
      },
      {
        problem: 'Total RMSE stays large even when increasing sample window N',
        detectionSignature: 'Sample mean stays displaced away from zero and RMSE plateaus near |b_offset|.',
        rootCause: 'Systematic DC calibration bias b_offset is not removed by zero-mean noise averaging.',
        correctiveAction: 'Perform zero-reference baseline calibration to subtract DC bias before variance analysis.',
        alternativeMethod: 'AC coupling / High-pass baseline removal filter',
        alternativeTradeOff: 'Attenuates genuine slow/DC physiological or acoustic components.',
      },
    ],
    applicationBriefs: {
      medical: {
        key: 'medical',
        title: 'Medical Sensor Measurement Simulator (Synthetic)',
        context:
          'Biomedical front-ends measure millivolt-level synthetic periodic waveforms contaminated by thermal noise, calibration drift, and correlated wander.',
        practicalQuestion:
          'How do Gaussian outliers, Uniform quantization bounds, DC bias, and temporal correlation alter sensor RMSE and reliability?',
        engineeringObjective:
          'Quantify random vs systematic uncertainty and verify peak excursion bounds across noise models (strictly educational, non-clinical).',
        selectedTechnique: 'Seeded additive sensor model comparing variance-matched Gaussian vs Uniform or Seed A vs Seed B.',
        techniqueRationale: 'Isolates individual uncertainty sources cleanly without hardware confounders.',
        alternativesAndTradeOffs:
          'Gaussian captures thermal noise tails accurately; Uniform models bounded quantization; ensemble averaging beats single-trace inspection when waveforms repeat.',
        limitations:
          'Synthetic non-clinical waveform only; ignores 50/60 Hz mains pickup, motion artifacts, and amplifier saturation.',
        proposedImprovements:
          'Apply calibrated baseline offset removal and bandpass filtering matched to signal bandwidth.',
      },
      audio: {
        key: 'audio',
        title: 'Audio Signal Generation & Noise Analysis Lab',
        context:
          'Digital audio chains suffer from additive quantization noise, analog preamp hiss, DC bias, and colored room noise across 1D time samples.',
        practicalQuestion:
          'How do Gaussian, Uniform, and AR(1)-correlated noise sound and look across waveforms, amplitude histograms, and STFT spectrograms?',
        engineeringObjective:
          'Listen to and measure actual mono 16 kHz audio perturbations while tracking SNR, DC mean, and lag-1 correlation.',
        selectedTechnique: 'Real-time 1D sample-domain additive noise synthesis + Web Worker STFT spectrogram rendering.',
        techniqueRationale: 'Preserves immutable source audio while comparing Condition A and B audibly and statistically.',
        alternativesAndTradeOffs:
          'Uniform dithering avoids Gaussian tail clicks at low bit depths, while AR(1) low-pass noise produces warmer rumble than white hiss.',
        limitations: 'Mono processing capped at 8 s / 24 kHz; no psychoacoustic perceptual masking curve weighting.',
        proposedImprovements: 'Apply DC-blocking high-pass filter and spectral noise suppression guided by quiet-frame estimation.',
      },
    },
  },

  inv02: {
    equations: [
      {
        id: 'sample-mean-se',
        title: '1. Sample Mean & 1/sqrt(N) Standard Error Law',
        formula: 'x_bar = (1/N) * sum_{n=0}^{N-1} x[n],   SE(x_bar) = sigma / sqrt(N)',
        whatItCalculates:
          'Empirical arithmetic mean and theoretical uncertainty (standard deviation of x_bar across repeated windows of length N).',
        symbols: [
          { symbol: 'N', meaning: 'Number of stationary samples in window', unit: 'samples (pixels/temps)' },
          { symbol: 'sigma', meaning: 'Population noise standard deviation', unit: '°C or levels' },
          { symbol: 'SE(x_bar)', meaning: 'Expected estimator spread around true mu', unit: '°C or levels' },
        ],
        units: 'Same unit as signal (°C, pixel levels [0..255], or V)',
        assumptions: 'Independent identically distributed (i.i.d.) stationary observations with constant mu and finite variance.',
        experimentRelation:
          'Governs why N = 10,000 shrinks mean error 10x compared to N = 100 in the Convergence Workbench and Temperature window comparisons.',
      },
      {
        id: 'bessel-variance',
        title: '2. Unbiased Sample Variance (Bessel Correction)',
        formula: 's^2 = (1 / (N - 1)) * sum_{n=0}^{N-1} (x[n] - x_bar)^2',
        whatItCalculates:
          'Unbiased dispersion estimate using degrees of freedom (N - 1) because x_bar itself consumes one degree of freedom.',
        symbols: [
          { symbol: 's^2', meaning: 'Unbiased sample variance', unit: '°C^2 or levels^2' },
          { symbol: 'N - 1', meaning: 'Bessel-corrected degrees of freedom', unit: 'dimensionless' },
        ],
        units: 'Squared signal units (°C^2, levels^2, or V^2)',
        assumptions: 'Stationary population variance; non-stationary drift inflates s^2 artificially.',
        experimentRelation:
          'Demonstrates convergence toward theoretical variance sigma^2 and reveals abnormal variance inflation during step/drift faults.',
      },
      {
        id: 'image-psnr-luma',
        title: '3. Spatial Image MSE, PSNR & BT.601 Luminance Density',
        formula: 'MSE = (1 / 3WH) * sum (I_noisy - I_orig)^2,   PSNR = 10 * log10(255^2 / MSE),   Y = 0.299R + 0.587G + 0.114B',
        whatItCalculates:
          'Mean squared pixel error across RGB channels, peak-signal quality ratio in dB, and perceptual grayscale luminance histogram.',
        symbols: [
          { symbol: 'W, H', meaning: 'Image dimensions in pixels', unit: 'px' },
          { symbol: '255', meaning: '8-bit full-scale pixel ceiling', unit: 'levels' },
        ],
        units: 'MSE in levels^2; PSNR in dB; histogram f_hat_k in 1/levels (total area = 1.0)',
        assumptions: '8-bit quantized [0, 255] RGB pixels; clipping occurs when original + noise exceeds [0, 255].',
        experimentRelation:
          'Drives the Image Noise Lab quality telemetry, luminance histogram comparisons, and boundary clipping alerts.',
      },
    ],
    outputs: [
      {
        metric: 'Standard Error SE(x_bar) & Mean Error |x_bar - mu|',
        whatItMeasures: 'Expected and realized uncertainty of the estimated sample mean.',
        formulaSummary: 'SE = sigma / sqrt(N)',
        units: '°C or V',
        higherMeans: 'Shorter window or noisier process; single sample averages fluctuate widely.',
        lowerMeans: 'Tighter average precision from larger stationary sample count N.',
        engineeringSignificance: 'Determines minimum sensor integration window needed to meet calibration tolerance.',
        limitations: 'Under non-stationary drift or step changes, larger N worsens lag and biases the mean.',
        companionMetrics: ['Sample Variance (s^2)', 'Histogram Alignment', 'Exceedance Count'],
      },
      {
        metric: 'Normalized Histogram Density f_hat_k',
        whatItMeasures: 'Empirical probability density per bin scaled so bin areas sum to 1.0.',
        formulaSummary: 'f_hat_k = count_k / (N * Delta_b)',
        units: '1 / unit (area = 1.0)',
        higherMeans: 'Higher sample concentration within that amplitude interval.',
        lowerMeans: 'Sparse or empty tail regions.',
        engineeringSignificance: 'Exposes bimodal shifts, clipping spikes at 0/255, and Gaussian vs Uniform shapes.',
        limitations: 'Histogram appearance shifts if bin width Delta_b is too coarse or too fine for N.',
        companionMetrics: ['Analytical PDF Overlay', 'Clipped Channel Count'],
      },
      {
        metric: 'Image PSNR & Clipped Channel Count',
        whatItMeasures: 'Logarithmic signal-to-distortion quality (dB) and pixels saturated at 0 or 255 bounds.',
        formulaSummary: 'PSNR = 10 * log10(255^2 / MSE)',
        units: 'dB (PSNR), RGB channels (Clipped)',
        higherMeans: 'High PSNR = cleaner image; high clipped count = severe dynamic-range truncation.',
        lowerMeans: 'Low PSNR = visible grain; low clipped count = undistorted noise tail.',
        engineeringSignificance: 'Quantifies visual image degradation vs spatial noise variance sigma^2.',
        limitations: 'PSNR weights all pixel errors equally regardless of spatial texture masking.',
        companionMetrics: ['MSE / RMSE', 'Realized Noise Variance vs sigma^2'],
      },
    ],
    methods: [
      {
        id: 'window-tradeoff',
        topic: 'Window Sizing: Short Window vs Long Stationary Averaging',
        selectedMethod: 'Compare Short Sliding Window vs Long Ensemble Window with Normalized PDF',
        whyChosen:
          'Directly demonstrates the fundamental conflict between variance reduction (large N) and transient fault agility (small N).',
        assumptions: 'Process remains stationary within the chosen averaging window.',
        strengths: 'Exposes drift/step bimodality immediately alongside exact 1/sqrt(N) scaling.',
        limitations: 'Fixed global windows cannot adaptively split before/after a fault without change-point logic.',
        alternatives: [
          {
            name: 'Exponentially Weighted Moving Average (EWMA) / CUSUM',
            whenSuperior: 'Real-time plant fault detection requiring rapid step-change alarms with smoothed noise.',
            tradeOffs: 'Requires tuning forgetting factor lambda; less intuitive for stationary PDF validation.',
          },
        ],
      },
      {
        id: 'spatial-vs-temporal',
        topic: 'Domain Scope: 1D Temporal Telemetry vs 2D Spatial RGB Pixel Noise',
        selectedMethod: 'Per-channel i.i.d. Spatial Noise + BT.601 Luminance Histogram',
        whyChosen:
          'Shows how 2D images provide thousands of spatial pixels (W×H) per frame while exposing [0, 255] quantization clipping effects.',
        assumptions: 'Spatially uncorrelated additive pixel noise prior to 8-bit clamping.',
        strengths: 'Separates luminance structural distribution from pure realized pixel noise residual.',
        limitations: 'Real camera sensors also exhibit signal-dependent Poisson shot noise and hot-pixel defects.',
        alternatives: [
          {
            name: 'Poisson-Gaussian Read/Shot Camera Model',
            whenSuperior: 'Low-light raw CMOS imaging where bright areas carry higher absolute photon variance.',
            tradeOffs: 'Variance varies pixel-by-pixel, preventing a single global noise PDF comparison.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Measured variance s^2 is far larger than expected sensor noise variance sigma^2',
        detectionSignature: 'Wide or bimodal histogram and s^2 >> sigma^2 despite large N.',
        rootCause: 'Non-stationary thermal drift, step change, or unstable cycling mixed distinct operating states.',
        correctiveAction: 'Inspect time-series trace, shorten analysis window, or detrend before estimating sensor noise.',
        alternativeMethod: 'First-difference noise estimation var(diff(x)) / 2',
        alternativeTradeOff: 'Eliminates slow linear drift cleanly, but assumes uncorrelated white sensor noise.',
      },
      {
        problem: 'Realized image noise variance falls noticeably below target sigma^2',
        detectionSignature: 'High Clipped Channels count and tall bars at luminance 0 or 255.',
        rootCause: 'Bright/dark image regions hit [0, 255] integer saturation clamping.',
        correctiveAction: 'Lower additive noise std or evaluate residual statistics on mid-tone image regions.',
        alternativeMethod: 'Floating-point HDR pipeline prior to display tone-mapping',
        alternativeTradeOff: 'Eliminates intermediate clipping but requires >8 bits per channel.',
      },
    ],
    applicationBriefs: {
      temperature: {
        key: 'temperature',
        title: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        context:
          'Thermal process controllers rely on noisy thermocouple logs to distinguish stable operation from gradual drift, sudden steps, or control instability.',
        practicalQuestion:
          'How long should a monitoring window be to suppress sensor noise without masking a real thermal fault?',
        engineeringObjective:
          'Balance 1/sqrt(N) mean estimation accuracy against timely detection of non-stationary thermal excursions.',
        selectedTechnique: 'Dual-regime & dual-window comparative statistics + normalized temperature PDF.',
        techniqueRationale: 'Makes bias, variance inflation, and alarm exceedances directly visible.',
        alternativesAndTradeOffs:
          'Long windows cut random SE by 1/sqrt(N) in steady state, while short sliding windows or CUSUM detectors catch sudden step shifts much faster.',
        limitations: 'Simulated process regimes only; ignores sensor thermal lag constants and multi-zone spatial gradients.',
        proposedImprovements: 'Combine sliding short-window change-point triggers with stationary baseline estimation.',
      },
      image: {
        key: 'image',
        title: '2D Spatial Image Noise & Distribution Laboratory',
        context:
          'Imaging pipelines accumulate sensor noise across 2D pixel grids, altering luminance histograms and visual fidelity.',
        practicalQuestion:
          'How do Gaussian vs Uniform spatial noise, seed realizations, and noise intensity affect MSE, PSNR, and pixel saturation?',
        engineeringObjective:
          'Quantify 2D RGB quality metrics alongside BT.601 luminance and realized residual error PDFs.',
        selectedTechnique: 'Web Worker seeded 2D RGB additive noise + side-by-side canvas comparison and residual histograms.',
        techniqueRationale: 'Operates on real pixels while keeping source images immutable.',
        alternativesAndTradeOffs:
          'Gaussian noise mimics analog read noise; Uniform matches quantization; spatial smoothing cuts variance but blurs edges.',
        limitations: 'Additive channel-independent noise only; excludes spatial correlation (demosaicing) and compression artifacts.',
        proposedImprovements: 'Apply edge-preserving denoising (bilateral/non-local means) when spatial SNR drops below 20 dB.',
      },
    },
  },

  inv03: {
    equations: [
      {
        id: 'ar1-model',
        title: '1. First-Order Autoregressive Process AR(1) & Stationary Variance',
        formula: 'x[n] = a * x[n - 1] + w[n]   (|a| < 1),   sigma_x^2 = sigma_w^2 / (1 - a^2)',
        whatItCalculates:
          'Recursive linear temporal dependence linking current sample x[n] to prior sample x[n-1] plus white Gaussian innovation w[n].',
        symbols: [
          { symbol: 'a', meaning: 'AR(1) lag-1 correlation parameter (-1 < a < 1)', unit: 'dimensionless' },
          { symbol: 'w[n]', meaning: 'Zero-mean i.i.d. innovation noise ~ N(0, sigma_w^2)', unit: 'amplitude' },
          { symbol: 'sigma_x^2', meaning: 'Resulting steady-state process variance', unit: 'amplitude^2' },
        ],
        units: 'Signal amplitude units; variance in amplitude^2',
        assumptions: 'Strict stationarity requires |a| < 1 and steady-state initialization x[-1] ~ N(0, sigma_x^2).',
        experimentRelation:
          'Governs theoretical AR(1) realizations and colored noise synthesis across vibration and audio experiments.',
      },
      {
        id: 'sample-acf',
        title: '2. Sample Autocorrelation Function (Biased vs Unbiased)',
        formula: 'R_biased[k] = (1/N) * sum((x[n]-x_bar)(x[n+k]-x_bar)),   rho[k] = R[k] / R[0] -> a^|k|',
        whatItCalculates:
          'Linear similarity between mean-centered signal x[n] and delayed copy x[n+k], normalized to rho[0] = 1.',
        symbols: [
          { symbol: 'k', meaning: 'Discrete sample lag (time delay tau = k / fs)', unit: 'samples' },
          { symbol: 'R[0]', meaning: 'Zero-lag signal variance (total centered AC energy)', unit: 'amplitude^2' },
          { symbol: 'rho[k]', meaning: 'Normalized autocorrelation (-1 <= rho[k] <= 1)', unit: 'dimensionless' },
        ],
        units: 'Raw R[k] in signal^2 (e.g. (mm/s)^2 or FS^2); Normalized rho[k] dimensionless',
        assumptions: 'Mean-subtracted wide-sense stationary segment; unbiased scales by 1/(N-k).',
        experimentRelation:
          'Drives stem plots, lag-1 correlation measurements, and 95% white-noise bound +/- 1.96/sqrt(N) across all tabs.',
      },
      {
        id: 'pitch-lag-map',
        title: '3. Periodic Lag-to-Period & Fundamental Frequency Mapping',
        formula: 'tau_p = k_p / fs   [s],   f_0 = fs / k_p = RPM / 60   [Hz]',
        whatItCalculates:
          'Converts prominent recurring positive ACF peak lag k_p into physical time period and fundamental frequency.',
        symbols: [
          { symbol: 'k_p', meaning: 'First non-zero periodic peak lag above threshold', unit: 'samples' },
          { symbol: 'fs', meaning: 'Sampling rate', unit: 'Hz (samples/s)' },
          { symbol: 'f_0', meaning: 'Estimated fundamental shaft or pitch frequency', unit: 'Hz' },
        ],
        units: 'Period tau_p in ms; frequency f_0 in Hz',
        assumptions: 'Stationary fundamental periodicity over analyzed window; non-stationary chirps smear k_p.',
        experimentRelation:
          'Extracts shaft rotation periodicity in Machine Vibration and fundamental pitch in Audio ACF (withheld if unreliable).',
      },
    ],
    outputs: [
      {
        metric: 'Normalized Lag-1 Autocorrelation (rho[1])',
        whatItMeasures: 'Direct linear dependence between consecutive samples x[n] and x[n-1].',
        formulaSummary: 'rho[1] = R[1] / R[0]',
        units: 'Dimensionless [-1, +1]',
        higherMeans: 'Smooth, slowly varying signal with strong positive sample inertia.',
        lowerMeans: 'Zero = white noise; negative = rapid sample-to-sample sign alternation.',
        engineeringSignificance: 'Quickly distinguishes i.i.d. random noise from smooth drift or AR(1) inertia.',
        limitations: 'A single lag-1 value cannot reveal slower periodic peaks occurring at k >> 1.',
        companionMetrics: ['Decay Tail rho[k]', '95% White-Noise Bound (+/- 1.96/sqrt(N))'],
      },
      {
        metric: '95% White-Noise Null Bound (+/- 1.96/sqrt(N))',
        whatItMeasures: 'Bartlett asymptotic confidence band within which 95% of finite-sample white noise lags fall.',
        formulaSummary: 'Bound = +/- 1.96 / sqrt(N)',
        units: 'Dimensionless (normalized rho)',
        higherMeans: 'Shorter record N causes wider random lag fluctuations around zero.',
        lowerMeans: 'Longer record N tightens white-noise ACF tightly toward zero.',
        engineeringSignificance: 'Prevents misinterpreting finite-sample ripple as genuine temporal correlation.',
        limitations: 'Assumes i.i.d. finite-variance noise; correlated processes violate the null width.',
        companionMetrics: ['Sample Count (N)', 'Lag-1 rho[1]'],
      },
      {
        metric: 'Detected Periodic Peak Lag (k_p) & Frequency (f_0)',
        whatItMeasures: 'Dominant repeating period where shifted signal aligns positively with itself.',
        formulaSummary: 'f_0 = fs / k_p',
        units: 'samples / ms / Hz',
        higherMeans: 'Larger lag k_p = longer period / lower fundamental pitch frequency.',
        lowerMeans: 'Smaller lag k_p = shorter period / higher fundamental frequency.',
        engineeringSignificance: 'Finds hidden periodicity directly in time domain without phase reference.',
        limitations: 'Fails on broadband noise, fast chirps, or sub-harmonic octave ambiguities.',
        companionMetrics: ['Peak Prominence rho[k_p]', 'Welch PSD Peak (Inv 04)'],
      },
    ],
    methods: [
      {
        id: 'biased-vs-unbiased',
        topic: 'ACF Normalization: Biased (1/N) vs Unbiased (1/(N - k))',
        selectedMethod: 'User-selectable Biased (default) vs Unbiased Sample ACF',
        whyChosen:
          'Exposes the classic bias-variance trade-off at high lags without hiding either estimator.',
        assumptions: 'Max lag K << N (ideally K <= N/4 for unbiased).',
        strengths: 'Biased guarantees non-negative power spectra; Unbiased removes triangular (1 - k/N) taper.',
        limitations: 'Unbiased variance explodes near k -> N and can produce invalid |rho[k]| > 1 estimates.',
        alternatives: [
          {
            name: 'Welch Power Spectral Density (Inv 04)',
            whenSuperior: 'Separating multiple close periodic frequencies or narrowband vibration harmonics.',
            tradeOffs: 'Loses direct time-lag intuition of single-step sample memory.',
          },
        ],
      },
      {
        id: 'time-acf-vs-psd',
        topic: 'Periodicity Analysis: Time-Domain ACF vs Frequency-Domain Spectrum',
        selectedMethod: 'Time-Domain Normalized & Raw ACF + Stationary Pitch Guard',
        whyChosen: 'Captures fundamental time period and broadband temporal memory directly in sample lags.',
        assumptions: 'Locally stationary waveform over the analysis window.',
        strengths: 'Phase-insensitive pitch/period recovery even under strong white noise.',
        limitations: 'Cannot prove exact mechanical cause (imbalance vs bearing fault) alone; smears sweeping chirps.',
        alternatives: [
          {
            name: 'STFT Spectrogram / Wavelet Scalogram',
            whenSuperior: 'Tracking frequency chirps, transient impacts, or speech pitch contours over time.',
            tradeOffs: 'Trades time-frequency uncertainty resolution.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'White noise (a = 0) still shows small non-zero ACF stems at k > 0',
        detectionSignature: 'Lags k >= 1 fluctuate inside +/- 1.96/sqrt(N) instead of equaling 0.000.',
        rootCause: 'Expected finite-sample estimation variance over N samples.',
        correctiveAction: 'Increase N or check whether peaks consistently exceed the 95% confidence lines.',
        alternativeMethod: 'Ensemble-averaged ACF over multiple independent blocks',
        alternativeTradeOff: 'Shrinks finite-sample lag ripple at the cost of total recording length.',
      },
      {
        problem: 'Audio pitch detector reports "Withheld" on a noisy harmonic or chirp signal',
        detectionSignature: 'Pitch status notes low periodicity prominence or time-varying sweep.',
        rootCause: 'Noise boosted R[0] (shrinking rho[k_p]) or frequency shifted rapidly within one global window.',
        correctiveAction: 'Inspect Condition A clean ACF, reduce noise std, or inspect STFT spectrogram in Inv 04.',
        alternativeMethod: 'Short-frame YIN / Cepstral pitch tracking',
        alternativeTradeOff: 'Handles varying speech/chirp pitch per 20-30 ms frame.',
      },
    ],
    applicationBriefs: {
      vibration: {
        key: 'vibration',
        title: 'Industrial Machine Vibration Simulator (Synthetic)',
        context:
          'Rotating shafts and bearing housings generate vibration waveforms combining random turbulence, structural memory, and periodic imbalance.',
        practicalQuestion:
          'How reliably does temporal autocorrelation surface repeating shaft periodicity amid correlated background vibration?',
        engineeringObjective:
          'Separate pure random vibration from persistent temporal correlation and measure recurring period T = fs / (RPM/60).',
        selectedTechnique: 'Biased/Unbiased normalized ACF paired with RMS vibration and RPM-linked periodic lobes.',
        techniqueRationale: 'Isolates repeating shaft periods without requiring an external tachometer phase trigger.',
        alternativesAndTradeOffs:
          'ACF spots fundamental period and memory decay cleanly; FFT/Welch PSD is superior for separating higher-order harmonics and sidebands.',
        limitations:
          'Autocorrelation confirms temporal periodicity in simulated signals only—real physical fault diagnosis requires spectral harmonics and physical inspection.',
        proposedImprovements: 'Pair ACF periodicity checks with narrowband Welch PSD harmonic tracking (Inv 04).',
      },
      audio: {
        key: 'audio',
        title: 'Audio Autocorrelation & Pitch Analysis Lab',
        context:
          'Voiced speech and musical instruments exhibit repeating time-domain waveform cycles masked by additive white or AR(1) background noise.',
        practicalQuestion:
          'How do additive white noise and correlated AR(1) noise affect normalized audio autocorrelation and pitch detection?',
        engineeringObjective:
          'Measure lag-1 correlation, white vs AR(1) decay curves, and fundamental pitch period tau_p = k_p / fs across real audio samples.',
        selectedTechnique: 'Symmetric/one-sided ACF in normalized rho[k] and raw R_xx[k] scales with reliability gating.',
        techniqueRationale: 'Distinguishes true repeating audio periodicity from noise-induced short-lag correlation.',
        alternativesAndTradeOffs:
          'ACF excels on stationary harmonic/voiced segments; STFT spectrograms handle frequency sweeps (chirps) and formants.',
        limitations: 'Global window averages over 1.5 s assume fixed pitch; unreliable on chirps or broadband noise.',
        proposedImprovements: 'Segment audio into short 30–50 ms stationary frames for time-varying pitch contours.',
      },
    },
  },

  inv04: {
    equations: [
      {
        id: 'wiener-khinchin',
        title: '1. Wiener-Khinchin Theorem & Theoretical AR(1) One-Sided PSD',
        formula: 'S_xx(f) = sum_{k=-inf}^{inf} R_xx[k] * e^(-j2*pi*f*k/fs),   S_1sided(f) = 2*(sigma_w^2/fs) / (1 + a^2 - 2a*cos(2*pi*f/fs))',
        whatItCalculates:
          'Exact Fourier transform link converting temporal autocorrelation R_xx[k] into continuous power density per Hertz (V^2/Hz).',
        symbols: [
          { symbol: 'fs', meaning: 'Sampling frequency (Nyquist = fs/2)', unit: 'Hz' },
          { symbol: 'a', meaning: 'AR(1) correlation coefficient', unit: 'dimensionless' },
          { symbol: 'sigma_w^2', meaning: 'Innovation noise variance', unit: 'V^2' },
        ],
        units: 'Linear V^2/Hz (or FS^2/Hz); Logarithmic 10*log10(PSD) dB/Hz',
        assumptions: 'Wide-sense stationary random process; one-sided folds negative frequencies [0, fs/2].',
        experimentRelation:
          'Overlays the green dashed analytical Wiener-Khinchin reference curve onto Welch PSD estimates.',
      },
      {
        id: 'welch-psd',
        title: '2. Welch Averaged Modified Periodogram & Parseval Conservation',
        formula: 'P_hat(f) = (2 / (K * fs * sum(h[n]^2))) * sum_{m=0}^{K-1} |FFT(x_m * h)|^2,   integral_0^{fs/2} P_hat(f) df ≈ sigma_x^2',
        whatItCalculates:
          'Variance-reduced spectral density averaged across K overlapping tapered segments, conserving total signal variance.',
        symbols: [
          { symbol: 'K', meaning: 'Number of averaged overlapping segments', unit: 'segments' },
          { symbol: 'h[n]', meaning: 'Window taper weights (Hann or Rectangular)', unit: 'dimensionless' },
          { symbol: 'df = fs / N_seg', meaning: 'Rayleigh frequency bin spacing', unit: 'Hz' },
        ],
        units: 'Power density V^2/Hz or FS^2/Hz; Integrated band power in V^2 or FS^2',
        assumptions: 'Local stationarity across K segments; Hann ENBW = 1.50*df vs Rectangular ENBW = 1.00*df.',
        experimentRelation:
          'Governs every PSD plot, integrated power check, band-power cursor, and windowing comparison.',
      },
      {
        id: 'amp-vs-psd',
        title: '3. Single-Sided Amplitude Spectrum vs Power Spectral Density',
        formula: '|X_1sided(f)| = (2 / sum(h[n])) * |FFT(x * h)|   [V or FS],   vs   PSD [V^2 / Hz]',
        whatItCalculates:
          'True peak sinusoidal amplitude normalized by coherent window gain sum(h[n]), distinct from broadband power per Hertz.',
        symbols: [
          { symbol: 'sum(h[n])', meaning: 'Coherent window gain (preserves tone amplitude)', unit: 'samples' },
          { symbol: 'sum(h[n]^2)', meaning: 'Incoherent window energy (preserves broadband PSD)', unit: 'samples' },
        ],
        units: 'Amplitude Spectrum: V or FS (peak); PSD: V^2/Hz or FS^2/Hz',
        assumptions: 'Coherent tone normalization yields true sine amplitude, while broadband noise amplitude shrinks with larger FFT size.',
        experimentRelation:
          'Powers the dedicated Amplitude vs Welch PSD view toggles and educational inspection panels.',
      },
    ],
    outputs: [
      {
        metric: 'Welch PSD Level (dB/Hz & V^2/Hz)',
        whatItMeasures: 'Distribution of signal variance (average power) per 1 Hz frequency bin.',
        formulaSummary: 'P_dB = 10 * log10(P_hat(f))',
        units: 'V^2/Hz (linear) or dB/Hz (log)',
        higherMeans: 'More power concentrated at that frequency (low-frequency AR(1) tilt or narrowband jammer).',
        lowerMeans: 'Quieter spectral floor or high-frequency attenuation.',
        engineeringSignificance: 'Invariant to FFT length for broadband noise, enabling objective noise-floor specs.',
        limitations: 'Finite K averages retain chi-squared ripple; coarse df smears narrow peaks.',
        companionMetrics: ['Integrated PSD vs Time Variance (Parseval)', 'Segment Count (K)', 'ENBW'],
      },
      {
        metric: 'Frequency Resolution (df) & ENBW',
        whatItMeasures: 'FFT bin spacing df = fs / N_perseg and window-broadened equivalent noise bandwidth.',
        formulaSummary: 'df = fs / N_perseg, ENBW = 1.50*df (Hann) or 1.00*df (Rect)',
        units: 'Hz',
        higherMeans: 'Coarser frequency bins—adjacent tones merge together.',
        lowerMeans: 'Sharper frequency separation, but fewer Welch averages K (noisier floor).',
        engineeringSignificance: 'Quantifies the fundamental bias-variance trade-off in spectral estimation.',
        limitations: 'Zero-padding (N_fft > N_perseg) interpolates points smoothly without improving true Rayleigh resolution.',
        companionMetrics: ['Averaged Segments (K)', 'Window Type'],
      },
      {
        metric: 'Amplitude Spectrum |X(f)| & Receiver SINR',
        whatItMeasures: 'Peak sinusoidal tone magnitude (FS or V) and Signal-to-Interference-plus-Noise Ratio.',
        formulaSummary: 'SINR_dB = 10 * log10(P_desired / (P_noise + P_int))',
        units: 'V or FS (|X|); dB (SINR)',
        higherMeans: 'Stronger tone amplitude or cleaner receiver band.',
        lowerMeans: 'Weak tone or overpowering jamming interference.',
        engineeringSignificance: 'Amplitude reads pure tone levels directly; SINR predicts wireless link survival.',
        limitations: 'Amplitude of broadband noise drops with 1/sqrt(N_fft), unlike true PSD.',
        companionMetrics: ['Band Power Integral', 'Spectral Centroid'],
      },
    ],
    methods: [
      {
        id: 'welch-vs-periodogram',
        topic: 'Spectral Estimator: Single FFT Periodogram vs Averaged Welch PSD',
        selectedMethod: 'Welch Modified Averaged Periodogram (50% Overlap Default)',
        whyChosen:
          'A single raw FFT periodogram has 100% standard deviation per bin regardless of N; Welch averaging reduces variance by ~1/K.',
        assumptions: 'Signal spectrum stays stationary across the averaged segments.',
        strengths: 'Smooths broadband noise floors dramatically while verifying Parseval energy conservation.',
        limitations: 'Sacrifices frequency resolution df = fs / N_perseg relative to a full-record FFT.',
        alternatives: [
          {
            name: 'Multitaper PSD (Slepian DPSS)',
            whenSuperior: 'Short records requiring minimal leakage and lower variance without segmenting.',
            tradeOffs: 'Higher compute complexity and fixed time-bandwidth product tuning.',
          },
          {
            name: 'STFT Spectrogram / Wavelet Transform',
            whenSuperior: 'Non-stationary chirps, transient bursts, and time-varying speech formants.',
            tradeOffs: 'Adds time axis; harder to read exact dB/Hz noise floor calibrated precision.',
          },
        ],
      },
      {
        id: 'hann-vs-rect',
        topic: 'Window Function: Hann Taper vs Rectangular Window',
        selectedMethod: 'Interactive Hann (default) vs Rectangular Windowing',
        whyChosen:
          'Demonstrates spectral leakage suppression (-31 dB sidelobes vs -13 dB) against main-lobe broadening (1.50*df vs 1.00*df).',
        assumptions: 'Arbitrary off-bin interferer or non-integer cycle count inside each segment.',
        strengths: 'Hann keeps strong interferers from burying weak adjacent signals across skirts.',
        limitations: 'Slightly widens main peak compared to Rectangular when tones are closely spaced.',
        alternatives: [
          {
            name: 'Blackman-Harris / Flat-Top Window',
            whenSuperior: 'Extreme >80 dB dynamic-range spurs (Blackman) or precision tone amplitude calibration (Flat-Top).',
            tradeOffs: 'Wider main lobes (ENBW 2.0–3.8*df) reduce closely spaced tone resolution.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Two closely spaced narrowband tones merge into a single wide spectral hump',
        detectionSignature: 'Combined peak width exceeds tone separation |f2 - f1|.',
        rootCause: 'Segment length nperseg is too short, making Rayleigh df = fs / nperseg coarser than tone spacing.',
        correctiveAction: 'Increase nperseg (or switch to a narrower-lobe window) so ENBW < |f2 - f1| / 2.',
        alternativeMethod: 'High-resolution parametric AR / MUSIC spectral estimation',
        alternativeTradeOff: 'Resolves ultra-close sinusoids on short records but fails to preserve broadband noise PSD accuracy.',
      },
      {
        problem: 'Strong interferer raises the entire noise floor skirt across hundreds of Hz',
        detectionSignature: 'Broad triangular/slow skirt radiating around a sharp tone peak.',
        rootCause: 'Rectangular window spectral leakage from an off-bin sinusoid.',
        correctiveAction: 'Enable Hann windowing with >= 50% overlap.',
        alternativeMethod: 'Time-domain adaptive notch filter before PSD estimation',
        alternativeTradeOff: 'Removes strong jammer energy cleanly while attenuating legitimate signal inside the notch.',
      },
    ],
    applicationBriefs: {
      wireless: {
        key: 'wireless',
        title: 'Wireless Communication Interference Analyzer (Baseband/IF)',
        context:
          'RF receivers must separate desired modulated carriers from colored thermal floors and narrowband jamming tones.',
        practicalQuestion:
          'How do colored AR(1) receiver noise and narrowband sinusoidal interferers degrade SINR, and how does Welch PSD isolate them?',
        engineeringObjective:
          'Detect interferer center frequencies, quantify receiver SINR, and evaluate Welch resolution vs variance trade-offs.',
        selectedTechnique: 'One-sided Welch PSD (Hann/Rect) + band-power cursor + SINR accounting.',
        techniqueRationale: 'Normalizes power per Hz so modulated bands and narrowband spurs compare on true physical scales.',
        alternativesAndTradeOffs:
          'Welch beats raw FFT on noisy floors; Hann prevents interferer skirts from hiding desired carriers; parametric models trade broadband accuracy for super-resolution.',
        limitations: 'Simulated baseband/IF model—no real RF front-end nonlinearity, AGC saturation, or multipath fading.',
        proposedImprovements: 'Insert narrowband digital notch filtering at detected PSD peaks prior to symbol demodulation.',
      },
      audio: {
        key: 'audio',
        title: 'Audio Frequency Analysis Laboratory (PSD, Spectrum & STFT)',
        context:
          'Acoustic signals mix harmonic stacks, dynamic speech formants, frequency chirps, broadband hiss, and narrowband hum.',
        practicalQuestion:
          'When do Amplitude Spectra, Welch PSD, and STFT Spectrograms give distinct engineering insights, and how do window/segment choices alter them?',
        engineeringObjective:
          'Compare Condition A and B across stationary PSD, coherent amplitude |X(f)|, band-power integrals, and time-varying STFT spectrograms.',
        selectedTechnique: 'Synchronized multi-view spectral suite (Welch PSD + Amplitude + STFT + audio playback).',
        techniqueRationale: 'Separates power-per-Hz density, sinusoidal peak amplitude, and time-localized spectral shifts.',
        alternativesAndTradeOffs:
          'Hann suppresses tonal leakage; Rectangular tightens main lobes; STFT resolves time-varying chirps that Welch smears into flat plateaus.',
        limitations: 'Stationary Welch PSD averages out transient events; STFT obeys Gabor time-frequency resolution limit df*dt >= 1/(4*pi).',
        proposedImprovements: 'Use STFT or Constant-Q / Wavelet transforms for wideband musical/chirp analysis across octaves.',
      },
    },
  },

  inv05: {
    equations: [
      {
        id: 'awgn-noise-cal',
        title: '1. Coherent Baseband AWGN Model & Per-Dimension Variance',
        formula: 'r_k = s_k + n_k,   n_k ~ N(0, N0 / 2),   sigma^2 = 1 / (2 * 10^(EbN0_dB / 10))',
        whatItCalculates:
          'Calibrates per-dimension Gaussian noise variance for normalized bit energy Eb = 1 at any target Eb/N0 in dB.',
        symbols: [
          { symbol: 's_k', meaning: 'Normalized constellation symbol (+/-1 for BPSK, +/-1 +/- j for QPSK)', unit: 'sqrt(energy)' },
          { symbol: 'Eb / N0', meaning: 'Energy per bit to noise PSD ratio (linear & dB)', unit: 'dB' },
          { symbol: 'sigma^2', meaning: 'Noise variance on each real I and quadrature Q axis', unit: 'energy' },
        ],
        units: 'Dimensionless normalized energy; SNR in dB',
        assumptions: 'Ideal timing/carrier phase sync, flat memoryless AWGN, equal energy per bit Eb = 1.',
        experimentRelation:
          'Governs constellation cloud dispersion, RMS EVM %, passband waveform jitter, and bit flips across Comm, Image, and Video labs.',
      },
      {
        id: 'theoretical-ber',
        title: '2. Theoretical Coherent BPSK & Gray-Coded QPSK Bit Error Rate',
        formula: 'P_b = Q(sqrt(2 * Eb / N0)) = 0.5 * erfc(sqrt(Eb / N0)),   P_s(QPSK) = 1 - (1 - P_b)^2 ≈ 2 * P_b',
        whatItCalculates:
          'Exact probability that Gaussian noise pushes a received I or Q component across the zero ML decision threshold.',
        symbols: [
          { symbol: 'P_b', meaning: 'Analytical bit error probability', unit: 'error probability [0..0.5]' },
          { symbol: 'P_s', meaning: 'Symbol error probability (equals P_b for BPSK)', unit: 'error probability' },
        ],
        units: 'Probability ratio (commonly read in log10 waterfall plots)',
        assumptions: 'Gray-coded 2-bit QPSK mapping ensuring adjacent quadrant errors cause only 1 bit flip.',
        experimentRelation:
          'Draws the green analytical BER waterfall curve and evaluates finite-sample empirical BER accuracy.',
      },
      {
        id: 'pcm-image-mse',
        title: '3. Uncoded MSB-First Pixel Bitstream Channel Distortion',
        formula: 'I_rx = sum_{b=0}^7 r_b * 2^(7 - b),   E[MSE_channel] ≈ P_b * sum_{k=0}^7 2^(2k) = 21,845 * P_b',
        whatItCalculates:
          'Expected pixel MSE distortion when raw 8-bit RGB channels traverse an uncoded binary symmetric channel at BER P_b.',
        symbols: [
          { symbol: 'r_b', meaning: 'Recovered channel bit (MSB weight = 128 down to LSB weight = 1)', unit: 'bit {0,1}' },
          { symbol: '21,845', meaning: 'Sum of squared binary place weights (128^2 + ... + 1^2)', unit: 'levels^2' },
        ],
        units: 'MSE in pixel levels^2; PSNR = 10*log10(255^2 / MSE) in dB',
        assumptions: 'Uncoded 24-bpp RGB PCM without compression headers or Forward Error Correction (FEC).',
        experimentRelation:
          'Explains why even 1–2% BER produces dramatic salt-and-pepper color speckles in the Image and Video Transmission labs.',
      },
    ],
    outputs: [
      {
        metric: 'Empirical BER & Finite-Sample Upper Bound',
        whatItMeasures: 'Observed fraction of flipped bits (errors / N_bits) in a finite transmission run.',
        formulaSummary: 'BER_emp = N_errors / N_bits   (if 0 errors -> bound < 1 / N_bits)',
        units: 'Bit error ratio (dimensionless)',
        higherMeans: 'Worse link reliability, heavy corruption, or corrupted image MSBs.',
        lowerMeans: 'Cleaner link; at 0 observed errors, true BER stays governed by theoretical P_b.',
        engineeringSignificance: 'Primary end-to-end reliability figure of merit for digital communications.',
        limitations: 'Zero observed errors over N finite bits never proves true BER = 0; needs N >= 10/P_b samples.',
        companionMetrics: ['Theoretical P_b', 'Bit Error Count', 'RMS EVM %'],
      },
      {
        metric: 'Constellation RMS EVM & Symbol Error Rate (SER)',
        whatItMeasures: 'Normalized root-mean-square error vector magnitude around ideal constellation points and symbol errors.',
        formulaSummary: 'RMS EVM = sqrt(mean(|r - s|^2) / mean(|s|^2)) * 100%',
        units: '% (EVM), ratio (SER)',
        higherMeans: 'Broad scatter clouds overlapping decision boundaries (frequent symbol errors).',
        lowerMeans: 'Tight constellation clusters around +/- 1 (BPSK) or (+/-1, +/-1)/sqrt(2) (QPSK).',
        engineeringSignificance: 'Reveals link margin before actual bit errors explode at the decision threshold.',
        limitations: 'In uncoded AWGN, EVM drops smoothly while BER drops super-exponentially.',
        companionMetrics: ['Measured Noise Power Pn', 'Eb/N0 (dB)'],
      },
      {
        metric: 'Image / Video Reconstructed PSNR & Corrupted Pixels',
        whatItMeasures: 'Perceptual logarithmic quality ratio and count of pixels altered by bit errors or source noise.',
        formulaSummary: 'PSNR = 10 * log10(255^2 / MSE)',
        units: 'dB (PSNR), pixels (corrupted count)',
        higherMeans: 'High PSNR = faithful pixel reconstruction; high corrupted pixels = noisy transmission.',
        lowerMeans: 'Low PSNR = severe MSB color speckles across frame.',
        engineeringSignificance: 'Connects abstract BER numbers directly to visible multimedia quality degradation.',
        limitations: 'Uncoded RGB pixels degrade gracefully with speckles, whereas real compressed H.264 streams can lose entire frames.',
        companionMetrics: ['Aggregate Bit Errors', 'Frame-by-Frame PSNR Timeline'],
      },
    ],
    methods: [
      {
        id: 'bpsk-vs-qpsk',
        topic: 'Modulation Trade-Off: BPSK vs Gray-Coded QPSK',
        selectedMethod: 'Coherent BPSK (1 bit/sym) vs Gray-Coded QPSK (2 bits/sym)',
        whyChosen:
          'Proves that orthogonal I/Q Gray mapping doubles spectral efficiency without sacrificing bit error rate at equal Eb/N0.',
        assumptions: 'Perfect carrier phase and I/Q orthogonality; fixed Eb/N0 comparison.',
        strengths: 'BPSK offers simplest 1D robustness to phase jitter; QPSK halves required symbol bandwidth.',
        limitations: 'At equal total symbol energy Es instead of Eb, QPSK sits 3 dB closer to thresholds; higher-order 16/64-QAM trades even more SNR for rate.',
        alternatives: [
          {
            name: '16-QAM / 64-QAM',
            whenSuperior: 'High-SNR (>15 dB) wired or Wi-Fi links needing 4–6 bits/symbol throughput.',
            tradeOffs: 'Requires substantially higher Eb/N0 and tighter phase/amplifier linearity.',
          },
        ],
      },
      {
        id: 'uncoded-vs-fec',
        topic: 'Error Control: Uncoded Raw Bitstream vs Forward Error Correction (FEC)',
        selectedMethod: 'Uncoded Baseband Reference Link (Zero Redundancy Overhead)',
        whyChosen:
          'Directly exposes raw channel noise physics and analytical Q(sqrt(2*Eb/N0)) curves without coding gain masking.',
        assumptions: 'Uncoded hard-decision ML detection per symbol.',
        strengths: 'Exact mathematical benchmark matching textbook BER waterfalls.',
        limitations: 'Raw 10^-2–10^-3 BER at 2–6 dB destroys multimedia headers and causes severe RGB speckles.',
        alternatives: [
          {
            name: 'LDPC / Convolutional / Turbo FEC + Source Compression',
            whenSuperior: 'Practically all real wireless multimedia systems operating at 2–8 dB SNR.',
            tradeOffs: 'Adds parity overhead (reducing net code rate R < 1) and encoder/decoder latency.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Simulated BER reads 0.000 at 10+ dB SNR and appears "error-free"',
        detectionSignature: 'Observed bitErrors = 0 over N = 2,000 bits while P_b ≈ 3.9e-6.',
        rootCause: 'Sample frame length N is far smaller than 1 / P_b (~258,000 bits per expected error).',
        correctiveAction: 'Report empirical upper bound (< 1/N) alongside theoretical P_b, or increase N to 10,000+ bits.',
        alternativeMethod: 'Importance sampling or analytical Q-function tail extrapolation',
        alternativeTradeOff: 'Estimates rare BERs below 10^-6 rapidly without brute-force millions of bits.',
      },
      {
        problem: 'Image or Video frames show jarring bright RGB speckles even at 1% BER',
        detectionSignature: 'Isolated wrong-color pixels despite 99% of transmitted bits arriving intact.',
        rootCause: 'Uncoded MSB bit flips change pixel channel values by +/- 128 or +/- 64 levels.',
        correctiveAction: 'Raise channel Eb/N0 >= 8 dB or conceptually apply FEC / Unequal Error Protection on MSBs.',
        alternativeMethod: 'Forward Error Correction (FEC) + Interleaving',
        alternativeTradeOff: 'Prevents impulsive MSB errors at moderate SNR at the cost of parity overhead.',
      },
    ],
    applicationBriefs: {
      comm: {
        key: 'comm',
        title: 'Digital Communication Link Simulator (BPSK / Gray QPSK)',
        context:
          'Digital baseband links map bitstreams onto I/Q constellations transmitted across physical channels corrupted by AWGN.',
        practicalQuestion:
          'How do Eb/N0 and modulation choice (BPSK vs Gray-QPSK) govern constellation scatter, EVM, and BER reliability?',
        engineeringObjective:
          'Verify end-to-end Bit -> Modulator -> AWGN -> Demodulator accuracy and empirical BER waterfall convergence.',
        selectedTechnique: 'Seeded coherent BPSK and Gray-coded QPSK simulation with analytical Q-function comparison.',
        techniqueRationale: 'Isolates noise variance scaling sigma^2 = N0/2 and I/Q orthogonality cleanly.',
        alternativesAndTradeOffs:
          'Gray-QPSK doubles throughput over BPSK at equal Eb/N0; FEC codes trade bandwidth efficiency for sharp waterfall coding gain.',
        limitations: 'Assumes ideal carrier phase recovery, flat AWGN without multipath fading, and uncoded bits.',
        proposedImprovements: 'Add soft-decision LDPC/Hamming FEC coding to suppress low-SNR bit errors below 10^-5.',
      },
      image: {
        key: 'image',
        title: 'Image Bitstream Transmission Laboratory (AWGN)',
        context:
          'Transmitting visual payloads over noisy channels exposes how raw binary bit errors translate into visible pixel distortion.',
        practicalQuestion:
          'How strongly do MSB-first bit errors and pre-transmission sensor noise degrade reconstructed RGB image PSNR?',
        engineeringObjective:
          'Transmit actual 64×64 RGB pixel bitstreams through seeded AWGN in a Web Worker and inspect pixel difference maps.',
        selectedTechnique: '24-bpp MSB-first bitstream serialization -> BPSK/QPSK AWGN -> reconstructed RGBA + diff map.',
        techniqueRationale: 'Connects abstract BER directly to tangible MSE, PSNR, and visual image corruption.',
        alternativesAndTradeOffs:
          'Uncoded PCM degrades smoothly via speckles; compressed JPEG/PNG without FEC collapses completely on header bit flips.',
        limitations: 'Capped at 64×64 RGB (~98k bits) for interactive Web Worker latency; no FEC or entropy coding.',
        proposedImprovements: 'Protect MSB planes and headers with Unequal Error Protection (UEP) / FEC.',
      },
      video: {
        key: 'video',
        title: 'Video Frame Sequence Transmission Laboratory (AWGN)',
        context:
          'Streaming multi-frame video across noisy wireless links turns channel BER into fluctuating frame-by-frame PSNR drops and visual artifacts.',
        practicalQuestion:
          'How does AWGN channel SNR impact aggregate BER, frame-level PSNR stability, and animated playback fidelity across a video sequence?',
        engineeringObjective:
          'Compare Condition A vs B across synchronized multi-frame video bitstreams with per-frame PSNR tracking.',
        selectedTechnique: 'Deterministic per-frame seeded BPSK/QPSK AWGN transmission in Web Worker + dual-canvas playback.',
        techniqueRationale: 'Measures temporal PSNR variance across frames without inter-frame codec crash artifacts.',
        alternativesAndTradeOffs:
          'Independent raw frames isolate channel BER cleanly; real H.264/VP9 requires ARQ/FEC to avoid inter-frame macroblock drift.',
        limitations: 'Up to 24 frames at 48×36 RGB for instant browser responsiveness; no motion-compensated compression.',
        proposedImprovements: 'Add FEC and intra-frame refresh intervals for real-world wireless video resilience.',
      },
    },
  },
};
