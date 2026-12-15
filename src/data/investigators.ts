export type InvestigatorId = 'inv01' | 'inv02' | 'inv03' | 'inv04' | 'inv05';

export type RouteId =
  | 'overview'
  | 'objectives'
  | 'theory'
  | InvestigatorId
  | 'comparison'
  | 'gallery'
  | 'conclusions'
  | 'references';

export interface InvestigatorSpec {
  id: InvestigatorId;
  number: string;
  defaultName: string;
  title: string;
  shortTitle: string;
  applicationTitle: string;
  assignedApplications: string[];
  problemStatement: string;
  investigationQuestion: string;
  objectives: string[];
  theoreticalBackground: string;
  equations: { label: string; formula: string; note: string }[];
  hypothesis: string;
  limitations: string[];
  presenterNotes: string[];
}

export const INVESTIGATORS: InvestigatorSpec[] = [
  {
    id: 'inv01',
    number: '01',
    defaultName: 'Investigator 01',
    title: 'Random Signal Generation & Realization Variability',
    shortTitle: 'Signal Generation',
    applicationTitle: 'Audio, Electronic & Sensor Noise Generation',
    assignedApplications: [
      'Audio signal generation and realistic speech-like signals',
      'Random noise generation in electronic and sensor systems',
      'Simulation of random disturbances in measurement systems',
    ],
    problemStatement:
      'Physical sensors never measure an exact ground-truth waveform; electronic thermal noise, quantization, and environmental disturbances superimpose random fluctuations onto every sample. Engineers must separate deterministic sensor behavior from stochastic noise models.',
    investigationQuestion:
      'How do Gaussian and uniform random signals differ, and why can two realizations from the same probability distribution produce different waveforms?',
    objectives: [
      'Generate independent Gaussian and Uniform random signals with matched population mean and variance.',
      'Demonstrate how explicit PRNG seeds guarantee exact reproducibility while distinct seeds yield independent realizations.',
      'Quantify how noise distribution shape, offset bias, and temporal correlation alter sensor measurement error.',
    ],
    theoreticalBackground:
      'A random process {X[n]} defines an ensemble of possible time functions governed by probability laws. A single observed waveform x[n] is one finite realization drawn from that ensemble. Even when two distributions share identical first and second moments (mean mu and variance sigma^2), their higher-order shape differs: Gaussian noise concentrates around the mean with unbounded tails, whereas Uniform noise distributes probability density flatly over a finite support [a, b] = [mu - sqrt(3)*sigma, mu + sqrt(3)*sigma].',
    equations: [
      {
        label: 'Gaussian PDF',
        formula: 'f_N(x) = (1 / (sigma * sqrt(2*pi))) * exp(-0.5 * ((x - mu) / sigma)^2)',
        note: 'Unbounded support; 99.73% of realizations lie within mu +/- 3*sigma.',
      },
      {
        label: 'Uniform PDF (Matched Variance)',
        formula: 'f_U(x) = 1 / (2*sqrt(3)*sigma)  for |x - mu| <= sqrt(3)*sigma, else 0',
        note: 'Bounded support; maximum peak deviation is strictly +/- 1.732*sigma.',
      },
      {
        label: 'Additive Sensor Model',
        formula: 'y[n] = s_ref[n] + b_offset + w[n]',
        note: 'Synthetic non-clinical reference signal plus DC bias and stochastic noise.',
      },
    ],
    hypothesis:
      'Matching mean and variance yields comparable RMS error, yet Gaussian realizations exhibit occasional large outlier spikes (> 2*sigma) whereas Uniform realizations stay bounded within +/- 1.732*sigma. Two independent seeds from the identical distribution produce uncorrelated sample-by-sample waveforms whose finite-sample means differ slightly.',
    limitations: [
      'The medical sensor simulator uses a simplified synthetic periodic waveform strictly for engineering uncertainty education—never for clinical diagnosis or patient telemetry.',
      'Pseudorandom generators (Mulberry32 + Box-Muller) approximate ideal continuous distributions over finite floating-point precision.',
      'Additive stationary noise ignores multiplicative gain drift or nonlinear sensor saturation.',
    ],
    presenterNotes: [
      'Emphasize the difference between a random process (the mathematical law) and a realization (the single recorded trace).',
      'Toggle Seed A vs Seed B live to prove that two runs with identical parameters yield completely distinct sample trajectories yet similar global moments.',
      'Switch from Gaussian to Uniform at equal sigma to show the flat histogram plateau and bounded amplitude envelope.',
    ],
  },
  {
    id: 'inv02',
    number: '02',
    defaultName: 'Investigator 02',
    title: 'Statistical Properties & Probability Distributions',
    shortTitle: 'Statistical Properties',
    applicationTitle: 'Image Noise, Camera Sensors & Measurement Stats',
    assignedApplications: [
      'Image noise and camera sensor noise',
      'Statistical analysis of noisy images',
      'Noise characterization in measurement systems',
    ],
    problemStatement:
      'In industrial process control, engineers estimate mean operating temperature and variability from finite sensor logs. Short observation windows suffer from large estimation variance, while non-stationary drift or step changes violate stationary averaging assumptions.',
    investigationQuestion:
      'How does increasing the number of random samples affect the accuracy of estimated mean, variance, and probability distributions?',
    objectives: [
      'Compare sample mean and unbiased sample variance (N - 1 denominator) against true population moments.',
      'Evaluate normalized probability-density histograms overlaid with analytical PDFs across N = 100, 1,000, and 10,000.',
      'Demonstrate how observation window length and non-stationary process shifts affect industrial monitoring decisions.',
    ],
    theoreticalBackground:
      'For i.i.d. observations with finite variance sigma^2, the sample mean x_bar is an unbiased estimator whose standard error decreases inversely with the square root of sample size: SE = sigma / sqrt(N). Using N - 1 in the sample variance s^2 corrects Bessel bias so E[s^2] = sigma^2. Normalized density histograms divide bin counts by (N * binWidth) so the histogram area integrates to 1.0 regardless of N.',
    equations: [
      {
        label: 'Sample Mean & Standard Error',
        formula: 'x_bar = (1/N) * sum(x[n]),   SE(x_bar) = sigma / sqrt(N)',
        note: 'Increasing N by 100x reduces mean estimation uncertainty by 10x.',
      },
      {
        label: 'Unbiased Sample Variance',
        formula: 's^2 = (1 / (N - 1)) * sum((x[n] - x_bar)^2)',
        note: 'Bessel correction (N - 1) removes downward bias in finite samples.',
      },
      {
        label: 'Normalized Histogram Density',
        formula: 'f_hat_k = count_k / (N * Delta_b)',
        note: 'Ensures sum_k (f_hat_k * Delta_b) = 1.0 for direct analytical PDF overlay.',
      },
    ],
    hypothesis:
      'Increasing N from 100 to 1,000 and 10,000 shrinks estimation error of the mean by roughly sqrt(10) per decade and smooths jagged histogram fluctuations onto the analytical PDF. However, under temperature drift or step changes, global variance expands to reflect deterministic trend dispersion rather than pure sensor noise.',
    limitations: [
      'Standard error scaling sigma / sqrt(N) assumes independent, identically distributed stationary samples.',
      'Under gradual drift or sudden step changes, a single global mean and histogram mask time-localized faults—requiring windowed or change-point statistics.',
      'Histogram visual fidelity depends on bin width selection relative to sample count N.',
    ],
    presenterNotes: [
      'Highlight the N = 100 vs N = 1,000 vs N = 10,000 convergence table and explain why 100x more data yields 10x better mean precision.',
      'Switch the Industrial Temperature Simulator from Stable to Step Change to show how non-stationary shifts distort a stationary histogram into a bimodal spread.',
      'Remind the audience why dividing by N - 1 instead of N matters especially when sample windows are small.',
    ],
  },
  {
    id: 'inv03',
    number: '03',
    defaultName: 'Investigator 03',
    title: 'Autocorrelation Analysis & Temporal Dependence',
    shortTitle: 'Autocorrelation Analysis',
    applicationTitle: 'Audio Pitch, Speech, Vibration & Video Periodicity',
    assignedApplications: [
      'Audio pitch and periodicity detection',
      'Speech signal analysis',
      'Machine vibration and periodic signal detection',
      'Temporal patterns in video sequences',
    ],
    problemStatement:
      'Rotating machinery and physical inertia introduce memory between consecutive measurements. Time-domain waveforms alone make it hard to separate pure random vibration from persistent temporal correlation or hidden periodic oscillations.',
    investigationQuestion:
      'How does the correlation parameter affect the temporal dependence of random signals?',
    objectives: [
      'Compare i.i.d. white noise against first-order autoregressive AR(1) signals x[n] = a*x[n-1] + w[n] with |a| < 1.',
      'Compute and document biased versus unbiased normalized autocorrelation estimates across multiple lags.',
      'Explain finite-sample fluctuations using +/- 1.96/sqrt(N) white-noise bounds and detect periodic vibration signatures.',
    ],
    theoreticalBackground:
      'Autocorrelation quantifies linear similarity between a signal and a time-shifted copy of itself. For a stationary AR(1) process x[n] = a*x[n-1] + w[n] with |a| < 1, the theoretical normalized autocorrelation decays geometrically as rho[k] = a^|k|, while stationary variance scales as sigma_x^2 = sigma_w^2 / (1 - a^2). Positive a yields smooth slow-varying excursions; negative a creates rapid sample-to-sample alternation.',
    equations: [
      {
        label: 'AR(1) Process & Stationary Variance',
        formula: 'x[n] = a*x[n-1] + w[n] (|a| < 1),   sigma_x^2 = sigma_w^2 / (1 - a^2)',
        note: 'Initialized in steady state x[-1] ~ N(0, sigma_x^2) to avoid startup transients.',
      },
      {
        label: 'Sample Autocorrelation (Biased / Unbiased)',
        formula: 'R_b[k] = (1/N) * sum((x[n]-x_bar)(x[n+k]-x_bar)),   rho[k] = R[k] / R[0]',
        note: 'Unbiased divides by (N - k); biased divides by N and preserves positive semidefiniteness.',
      },
      {
        label: 'Theoretical AR(1) ACF & White-Noise Bound',
        formula: 'rho_theory[k] = a^|k|,   95% Null Bound = +/- 1.96 / sqrt(N)',
        note: 'Finite-sample white-noise estimates fluctuate around 0 within +/- 1.96/sqrt(N).',
      },
    ],
    hypothesis:
      'As |a| increases toward 1, the autocorrelation tail decays much more slowly across lags, indicating long temporal memory. For white noise (a = 0), nonzero lags remain small inside +/- 1.96/sqrt(N) rather than equaling exactly zero. Adding periodic machine vibration produces recurring positive peaks at integer multiples of the shaft period fs / f0.',
    limitations: [
      'Autocorrelation identifies temporal dependence and repeating periods, but autocorrelation alone cannot diagnose specific mechanical faults without domain context and spectral/physical inspection.',
      'Unbiased ACF variance inflates at large lags where N - k becomes small.',
      'Stationarity requires |a| < 1; values |a| >= 1 produce non-stationary random walks.',
    ],
    presenterNotes: [
      'Demonstrate first that finite-sample white noise ACF is NOT literally zero at k > 0—point directly to the +/- 1.96/sqrt(N) Bartlett lines.',
      'Contrast a = +0.85 (slow positive decay) against a = -0.75 (oscillating alternating ACF) to show how sign and magnitude of a govern waveform texture.',
      'Enable Periodic Vibration in the machine simulator and show the recurring ACF lobes matching fs / (RPM/60).',
    ],
  },
  {
    id: 'inv04',
    number: '04',
    defaultName: 'Investigator 04',
    title: 'Power Spectral Density & Frequency-Domain Power',
    shortTitle: 'Power Spectral Density',
    applicationTitle: 'Audio, Interference & Sensor Frequency Analysis',
    assignedApplications: [
      'Audio frequency analysis',
      'Identification of unwanted frequency components',
      'Wireless interference analysis',
      'Frequency-domain analysis of sensor signals',
    ],
    problemStatement:
      'Wireless receivers must detect desired signals amid broadband thermal noise, colored interference, and narrowband jamming tones. Engineers need properly scaled frequency-domain power estimates to locate spectral bottlenecks and noise floors.',
    investigationQuestion:
      'How does temporal correlation affect the frequency distribution of random signal power?',
    objectives: [
      'Estimate one-sided Power Spectral Density (V^2/Hz and dB/Hz) using Welch averaged modified periodograms with Hann windowing.',
      'Connect time-domain correlation to frequency-domain spectral shaping via the Wiener-Khinchin theorem.',
      'Distinguish Power Spectral Density (power per Hz) from raw amplitude spectra and isolate narrowband interference peaks.',
    ],
    theoreticalBackground:
      'By the Wiener-Khinchin theorem, the Power Spectral Density S_xx(f) is the Fourier transform of the autocorrelation sequence R_xx[k]. White noise has an impulse ACF R[k] = sigma^2 * delta[k], distributing power uniformly across all frequencies from 0 to fs/2. Correlating samples via AR(1) concentrates power at low frequencies when a > 0 (low-pass spectral tilt) or high frequencies when a < 0. Welch averaging trades frequency resolution (nperseg) for lower spectral estimate variance.',
    equations: [
      {
        label: 'Wiener-Khinchin & AR(1) Theoretical PSD',
        formula: 'S_xx(f) = sum(R_xx[k] e^(-j*2*pi*f*k/fs)),   S_1sided(f) = 2*(sigma_w^2/fs) / (1 + a^2 - 2a*cos(2*pi*f/fs))',
        note: 'Integrating one-sided PSD over [0, fs/2] recovers total signal variance (Parseval).',
      },
      {
        label: 'Welch Averaged Periodogram',
        formula: 'P_hat(f) = (2 / (K * fs * sum(h[n]^2))) * sum_{m=0}^{K-1} |FFT(x_m * h)|^2',
        note: 'Hann window h[n], 50% overlap, segment detrending, units of V^2/Hz (or 10*log10 dB/Hz).',
      },
    ],
    hypothesis:
      'White noise yields a flat PSD centered near 2*sigma^2/fs, whereas positive correlation (a > 0) tilts spectral power heavily toward DC and drops high-frequency floor power. Welch averaging smooths periodogram variance relative to a single FFT yet retains finite-sample ripple. Narrowband interferers appear as sharp peaks proportional to tone power and segment resolution.',
    limitations: [
      'Welch segment length (nperseg) enforces a strict bias-variance trade-off: shorter segments smooth variance but broaden narrowband interference peaks.',
      'PSD estimates are never perfectly smooth over finite records due to chi-squared periodogram variance.',
      'Amplitude spectra |X(f)| depend on FFT bin bandwidth and coherent gain, whereas PSD normalizes power per Hertz.',
    ],
    presenterNotes: [
      'Show the analytical Wiener-Khinchin curve tracking right through the middle of the Welch PSD estimate.',
      'Toggle from White Noise to Correlated Noise (a = 0.85) and point out how total variance stays conserved while power shifts into low frequencies.',
      'Inject single and multiple interference tones in the Wireless Analyzer to demonstrate spectral peak localization.',
    ],
  },
  {
    id: 'inv05',
    number: '05',
    defaultName: 'Investigator 05',
    title: 'Independent Investigation: Digital Communication Under Random Noise',
    shortTitle: 'Digital Communication',
    applicationTitle: 'Wireless Audio, Image, Video & Digital Link Comm',
    assignedApplications: [
      'Audio transmission through noisy channels',
      'Image transmission and reconstruction',
      'Video transmission through noisy communication channels',
      'Wireless digital communication',
    ],
    problemStatement:
      'Every wireless and wired link transmits discrete digital symbols across physical channels corrupted by Additive White Gaussian Noise (AWGN). System architects must quantify how Signal-to-Noise Ratio (Eb/N0) governs Bit Error Rate (BER) reliability.',
    investigationQuestion:
      'How does random noise affect the reliability of a digital communication signal?',
    objectives: [
      'Implement an end-to-end digital baseband simulator with binary source, BPSK and Gray-coded QPSK modulation, AWGN channel, and ML detection.',
      'Visualize noise dispersion on 2D I/Q constellation diagrams and noisy carrier waveforms.',
      'Validate simulated empirical BER against the analytical Q(sqrt(2*Eb/N0)) waterfall curve across SNR conditions.',
    ],
    theoreticalBackground:
      'In coherent BPSK and Gray-coded QPSK over an AWGN channel with bit energy Eb = 1 and noise power spectral density N0, each real/quadrature matched-filter dimension experiences zero-mean Gaussian noise with variance sigma^2 = N0 / 2 = 1 / (2 * Eb/N0). A bit error occurs whenever noise pushes the received coordinate across the zero decision threshold. Because Gaussian tails decay exponentially, BER drops rapidly as Eb/N0 increases.',
    equations: [
      {
        label: 'AWGN Channel & Noise Calibration',
        formula: 'r_k = s_k + n_k,   n_k ~ N(0, N0/2),   sigma^2 = 1 / (2 * 10^(SNR_dB / 10))',
        note: 'Normalized bit energy Eb = 1; QPSK doubles spectral efficiency at equal Eb/N0.',
      },
      {
        label: 'Theoretical BPSK / Gray-QPSK BER',
        formula: 'P_b = Q(sqrt(2 * Eb / N0)) = 0.5 * erfc(sqrt(Eb / N0))',
        note: 'Exact closed-form probability of crossing the coherent ML decision boundary.',
      },
    ],
    hypothesis:
      'At low Eb/N0 (e.g., 2 dB), high noise variance scatters constellation symbols across the I=0 or Q=0 decision boundaries, yielding high BER (~3.7%). Raising Eb/N0 to 10 dB tightens symbol clusters around +/- 1 and drops BER below 10^-5, matching the theoretical waterfall curve within finite-bit counting variance.',
    limitations: [
      'The baseband model assumes ideal carrier phase synchronization, flat AWGN without multipath fading, and no channel coding (FEC).',
      'At very high SNR (> 10 dB), empirical BER estimation requires 10^5+ bits to observe rare errors reliably.',
      'QPSK Gray-coding matches BPSK BER per bit only when symbol timing and I/Q orthogonality are ideal.',
    ],
    presenterNotes: [
      'Start by pointing to the constellation plot at Low SNR (2 dB): show the red × symbols that crossed the dashed decision axis.',
      'Compare Condition A (10 dB) vs Condition B (2 dB) side by side, then compare BPSK vs QPSK to show Gray-QPSK doubles bit throughput without sacrificing BER vs Eb/N0.',
      'Point to the BER waterfall plot showing empirical markers hugging the analytical Q-function curve.',
    ],
  },
];
