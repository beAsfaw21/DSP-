import type { InvestigatorId } from './investigators';

export interface TechnicalDefenseItem {
  id: string;
  topic: string;
  question: string;
  answer: string;
  keyEquationLatex?: string;
}

export const TECHNICAL_DEFENSE_QA: Record<InvestigatorId, TechnicalDefenseItem[]> = {
  inv01: [
    {
      id: 'inv01-td-1',
      topic: 'Why This Method Was Selected',
      question: 'Why was seeded Mulberry32 + Box-Muller generation selected to study random signal behavior?',
      answer:
        'Combining a deterministic 32-bit PRNG (Mulberry32) with the exact Box-Muller transform produces reproducible i.i.d. Gaussian ($\\mathcal{N}(\\mu,\\sigma^2)$) and variance-matched Uniform ($\\mathcal{U}[\\mu-\\sqrt{3}\\sigma,\\mu+\\sqrt{3}\\sigma]$) waveforms on demand. Every slider change can be traced directly to probability law differences rather than unrepeatable random state.',
      keyEquationLatex: 'z = \\sqrt{-2\\ln U_1}\\cos(2\\pi U_2),\\quad x[n] = \\mu + \\sigma z',
    },
    {
      id: 'inv01-td-2',
      topic: 'Why Not Another Method',
      question: 'Why not simply average Uniform numbers using the Central Limit Theorem or capture hardware ADC noise only?',
      answer:
        'Sum-of-uniforms approximations clip tails at finite bounds instead of producing true Gaussian outliers, whereas pure live hardware noise cannot isolate distribution shape from sample-size drift or reset exact conditions during an engineering demonstration.',
    },
    {
      id: 'inv01-td-3',
      topic: 'Method Assumptions',
      question: 'What mathematical assumptions does the additive noise generator model make?',
      answer:
        'It assumes stationary, additive, zero-memory perturbations $w[n]$ uncorrelated with the deterministic clean reference $s_{\\text{ref}}[n]$, known target parameters $(\\mu,\\sigma)$, and uniform 32-bit PRNG independence across consecutive draws.',
    },
    {
      id: 'inv01-td-4',
      topic: 'Unreliable Conditions',
      question: 'When do conclusions from a generated signal comparison become unreliable?',
      answer:
        'When record length $N$ is very small (so single-realization sample mean and variance fluctuate widely), when large DC offset $b_{\\text{offset}}$ dominates $\\sigma$ (biasing total RMS error), or when a physical sensor experiences saturation/clipping not included in linear additive noise.',
    },
    {
      id: 'inv01-td-5',
      topic: 'Changing Experimental Conditions',
      question: 'What happens numerically when you switch from Gaussian to Uniform noise at identical $\\mu$ and $\\sigma$?',
      answer:
        'Theoretical RMS noise stays equal to $\\sigma$, but extreme peak excursions vanish: Uniform noise stays strictly inside $\\mu \\pm \\sqrt{3}\\sigma \\approx \\pm 1.732\\sigma$, whereas Gaussian samples occasionally exceed $\\pm 3\\sigma$, raising peak-to-RMS crest factor and audible/sensor outlier spikes.',
    },
    {
      id: 'inv01-td-6',
      topic: 'How to Improve',
      question: 'How can this random signal experiment be improved for realistic physical environments?',
      answer:
        'Compare multiple seeds as an ensemble rather than one trace, test non-white AR(1) innovations or periodic interference alongside white noise, and validate synthetic disturbance behavior against real uploaded WAV speech/audio or multi-sensor recordings.',
    },
    {
      id: 'inv01-td-7',
      topic: 'Practical Engineering Limits',
      question: 'What are the practical engineering limits of pure additive Gaussian/Uniform noise models?',
      answer:
        'They do not capture multiplicative gain drift, nonlinear amplifier clipping, quantization dead-zones at coarse bit depths, or bursty impulsive interference unless explicitly extended with nonlinear channel blocks.',
    },
    {
      id: 'inv01-td-8',
      topic: 'Connection to Other Investigations',
      question: 'How does Investigation 01 connect directly to Investigations 02 through 05?',
      answer:
        'Investigation 01 creates the random processes $\\{X[n]\\}$ and realizations $x[n]$ that Investigation 02 estimates finite moments and histograms from, Investigation 03 tests for time memory $\\rho[k]$, Investigation 04 maps into frequency via PSD, and Investigation 05 injects into AWGN digital communication links.',
    },
  ],
  inv02: [
    {
      id: 'inv02-td-1',
      topic: 'Why This Method Was Selected',
      question: 'Why were unbiased sample moments ($N-1$) and area-normalized density histograms selected over raw counts?',
      answer:
        'Dividing sample sum-of-squares by $N-1$ removes finite-sample Bessel downward bias, and scaling histogram bins by $1/(N\\Delta_b)$ guarantees unit area so experimental histograms at $N=100$, $1{,}000$, and $10{,}000$ overlay directly on analytical PDFs $f_X(x)$.',
      keyEquationLatex: '\\hat{f}_k = \\frac{\\text{count}_k}{N\\Delta_b},\\quad s^2 = \\frac{1}{N-1}\\sum_{n=0}^{N-1}(x[n]-\\bar{x})^2',
    },
    {
      id: 'inv02-td-2',
      topic: 'Why Not Another Method',
      question: 'Why not rely only on sample mean and min/max range, or kernel density estimation (KDE) with fixed bandwidth?',
      answer:
        'Range is distorted by single outliers and hides distribution shape (Gaussian bell vs. Uniform plateau), while arbitrary KDE bandwidth smooths over finite-sample sampling jaggedness that we explicitly want to observe shrinking as $N$ grows.',
    },
    {
      id: 'inv02-td-3',
      topic: 'Method Assumptions',
      question: 'What statistical assumptions must hold for $SE(\\bar{x}) = \\sigma/\\sqrt{N}$ to be accurate?',
      answer:
        'The samples must come from a stationary process with constant mean $\\mu$ and finite variance $\\sigma^2$, and consecutive observations must be independent (i.i.d.). Strong positive correlation reduces effective independent sample count $N_{\\text{eff}}$.',
    },
    {
      id: 'inv02-td-4',
      topic: 'Unreliable Conditions',
      question: 'When do global mean, variance, and histogram analysis become unreliable in real camera or temperature data?',
      answer:
        'When the scene or process is non-stationary (spatial illumination gradient, temperature drift, step fault) or when pixels clip at $[0, 255]$ saturation limits, causing global variance to measure deterministic changes or boundary pile-up instead of true sensor noise.',
    },
    {
      id: 'inv02-td-5',
      topic: 'Changing Experimental Conditions',
      question: 'What happens when $N$ increases 100-fold ($100 \\to 10{,}000$) vs. when stationary conditions break down?',
      answer:
        'Under stationarity, increasing $N$ by $100\\times$ cuts mean standard error by $\\sqrt{100} = 10\\times$ and locks the histogram onto the analytical PDF. Under a step change or linear drift, increasing $N$ does NOT cure global bias—it spreads a bimodal or flattened distribution.',
    },
    {
      id: 'inv02-td-6',
      topic: 'How to Improve',
      question: 'How can statistical estimation be improved in noisy images and drifting sensors?',
      answer:
        'Estimate noise on flat, unclipped residual regions (high-pass residual or dark-frame patches) rather than full textured images, use sliding windows for drifting sensors, and check higher-order metrics like PSNR and clipped-pixel fraction.',
    },
    {
      id: 'inv02-td-7',
      topic: 'Practical Engineering Limits',
      question: 'What is the fundamental square-root cost limit of averaging noise out?',
      answer:
        'Because precision improves only as $1/\\sqrt{N}$, achieving another $10\\times$ reduction in estimation uncertainty demands $100\\times$ more independent samples, imposing strict latency, memory, and stationary-window budgets.',
    },
    {
      id: 'inv02-td-8',
      topic: 'Connection to Other Investigations',
      question: 'How does Investigation 02 connect to Investigations 01, 03, 04, and 05?',
      answer:
        'It empirically measures the distribution moments generated in Investigation 01, explains why sample variance breaks down when Investigation 03 introduces correlation ($N_{\\text{eff}} < N$), ensures finite-record stationarity for Investigation 04 Welch spectra, and governs Monte-Carlo BER bit-count error bars in Investigation 05.',
    },
  ],
  inv03: [
    {
      id: 'inv03-td-1',
      topic: 'Why This Method Was Selected',
      question: 'Why were normalized biased/unbiased autocorrelation and $\\pm 1.96/\\sqrt{N}$ white-noise bounds selected?',
      answer:
        'Autocorrelation measures self-similarity directly as a function of lag $k$, exposing both exponential AR(1) memory ($\\rho[k] = a^{|k|}$) and true repeating periods (audio pitch or shaft lag $\\tau = f_s/f_0$) even when random noise hides oscillations in the time waveform.',
      keyEquationLatex: '\\rho[k] = \\frac{R_{xx}[k]}{R_{xx}[0]},\\quad \\text{Null Bound} = \\pm\\frac{1.96}{\\sqrt{N}}',
    },
    {
      id: 'inv03-td-2',
      topic: 'Why Not Another Method',
      question: 'Why not inspect only time-domain waveforms or jump straight to an unaveraged FFT magnitude spectrum?',
      answer:
        'Time waveforms mix random transients with periodic structure visually, while a single raw FFT blurs low-frequency AR(1) decay with broadband noise spikes. ACF separates short-lag memory from multi-lag periodicity at exact integer lag spacing.',
    },
    {
      id: 'inv03-td-3',
      topic: 'Method Assumptions',
      question: 'What assumptions does normalized autocorrelation analysis require?',
      answer:
        'It assumes wide-sense stationarity (mean subtracted, constant lag-only covariance), $|a| < 1$ for stable AR(1) memory, and a sampling rate $f_s$ high enough that the period spans multiple samples ($f_s / f_0 > 2$).',
    },
    {
      id: 'inv03-td-4',
      topic: 'Unreliable Conditions',
      question: 'When can autocorrelation produce misleading lag peaks or unstable variance?',
      answer:
        'With Unbiased division ($N - k$) at large lags where remaining overlap samples are tiny, when strong unremoved DC bias or linear drift causes a slow artificial ramp across all lags, or when two harmonics interfere in phase-insensitive ACF.',
    },
    {
      id: 'inv03-td-5',
      topic: 'Changing Experimental Conditions',
      question: 'What happens as correlation $a$ moves from $0$ toward $+0.9$ or $-0.9$, or when $N$ shrinks?',
      answer:
        'Increasing $|a|$ slows decay ($a^{|k|}$ persists over many lags) and inflates AR(1) variance $\\sigma_x^2 = \\sigma_w^2/(1-a^2)$; negative $a$ causes alternating sign flips at odd/even lags. Shrinking $N$ widens the $\\pm 1.96/\\sqrt{N}$ white-noise band, hiding weak periodicity.',
    },
    {
      id: 'inv03-td-6',
      topic: 'How to Improve',
      question: 'How can autocorrelation pitch and vibration detection be improved under heavy noise?',
      answer:
        'Detrend DC offsets first, prefer the Biased ($1/N$) estimator for stable positive-semidefinite lag comparisons (keeping $k \\le N/4$), increase observation length $N$ to tighten $\\pm 1.96/\\sqrt{N}$, and cross-check peak lag frequencies against Welch PSD peaks.',
    },
    {
      id: 'inv03-td-7',
      topic: 'Practical Engineering Limits',
      question: 'What can autocorrelation NOT tell a machine or speech engineer on its own?',
      answer:
        'Because ACF drops Fourier phase information, two different signals with the same power spectrum share the exact same autocorrelation; furthermore, repeating lag lobes confirm periodicity ($f_0$) but cannot alone identify specific bearing or gear damage without physical inspection.',
    },
    {
      id: 'inv03-td-8',
      topic: 'Connection to Other Investigations',
      question: 'How does Investigation 03 connect directly to Investigations 01, 02, 04, and 05?',
      answer:
        'Investigation 03 proves time-domain dependence beyond Investigation 01 white noise, reduces effective independent samples in Investigation 02, transforms directly via the Wiener-Khinchin Fourier pair into Investigation 04 PSD shapes, and reveals adjacent-sample channel correlation outside Investigation 05 ideal AWGN.',
    },
  ],
  inv04: [
    {
      id: 'inv04-td-1',
      topic: 'Why This Method Was Selected',
      question: 'Why was Hann-windowed 50%-overlap Welch PSD chosen over a single raw periodogram?',
      answer:
        'A single unaveraged FFT periodogram maintains high $\\chi^2$ variance regardless of record length $N$. Averaging $K$ Hann-windowed overlapping segments in Welch estimation suppresses variance by $\\approx 1/K$, normalizes units cleanly to $\\text{V}^2/\\text{Hz}$, and verifies Parseval total power conservation.',
      keyEquationLatex: '\\hat{P}_{\\text{Welch}}(f) = \\frac{2}{K f_s \\sum h[n]^2}\\sum_{m=0}^{K-1}|\\text{FFT}(x_m\\cdot h)|^2',
    },
    {
      id: 'inv04-td-2',
      topic: 'Why Not Another Method',
      question: 'Why not use a raw FFT amplitude spectrum $|X(f)|$ or time-domain RMS alone?',
      answer:
        'Raw amplitude $|X(f)|$ depends on FFT length and window gain—making broadband noise floors incompatible across setups—while RMS aggregates all frequencies into one scalar and cannot locate narrowband interference tones.',
    },
    {
      id: 'inv04-td-3',
      topic: 'Method Assumptions',
      question: 'What assumptions underlie one-sided Welch PSD estimation?',
      answer:
        'The signal is assumed locally wide-sense stationary over the full record of $K$ segments, band-limited below Nyquist ($f_s/2$) to prevent aliasing, and real-valued so negative-frequency power doubles into $[0, f_s/2]$.',
    },
    {
      id: 'inv04-td-4',
      topic: 'Unreliable Conditions',
      question: 'When does Welch PSD blur narrowband interferers or show noisy ripple?',
      answer:
        'Using too short a segment `nperseg` widens frequency bin spacing $\\Delta f = f_s/\\text{nperseg}$, smearing two closely spaced tones together. Conversely, setting `nperseg` near $N$ leaves too few averages $K$, causing severe spectral ripple.',
    },
    {
      id: 'inv04-td-5',
      topic: 'Changing Experimental Conditions',
      question: 'What happens to the PSD curve when $a$ moves from $0$ to $+0.85$ vs. $-0.75$?',
      answer:
        'By the Wiener-Khinchin theorem, total variance remains conserved under Parseval’s identity, but $a > 0$ concentrates spectral power toward DC (low-pass red noise), whereas $a < 0$ pushes power toward Nyquist $f_s/2$ (high-pass blue noise).',
    },
    {
      id: 'inv04-td-6',
      topic: 'How to Improve',
      question: 'How can spectral estimation and interference localization be improved in practice?',
      answer:
        'Balance `nperseg` for required bin resolution $\\Delta f$ while collecting longer total samples $N$ so $K$ stays large, keep Hann windowing + 50% overlap to suppress leakage, and inspect the integrated PSD against time-domain variance $\\sigma^2$ as a scaling sanity check.',
    },
    {
      id: 'inv04-td-7',
      topic: 'Practical Engineering Limits',
      question: 'What fundamental trade-off limits non-parametric Welch spectral analysis?',
      answer:
        'The uncertainty principle forces a strict resolution-versus-variance trade-off for fixed data length $N$: finer frequency resolution (larger `nperseg`) directly cuts the number of averaged blocks $K$, increasing PSD estimate variance.',
    },
    {
      id: 'inv04-td-8',
      topic: 'Connection to Other Investigations',
      question: 'How does Investigation 04 unify Investigations 01, 02, 03, and 05?',
      answer:
        'Welch PSD turns Investigation 01 white/colored noise into flat vs. tilted frequency floors whose integral equals Investigation 02 variance, serves as the exact Fourier transform pair of Investigation 03 ACF (Wiener-Khinchin), and sets the in-band noise spectral density $N_0$ limiting Investigation 05 receiver SNR.',
    },
  ],
  inv05: [
    {
      id: 'inv05-td-1',
      topic: 'Why This Method Was Selected',
      question: 'Why were baseband coherent BPSK/Gray-QPSK simulation and analytical $Q(\\sqrt{2E_b/N_0})$ benchmarking selected?',
      answer:
        'Coherent matched-filter detection with Gray bit mapping isolates the fundamental physics of AWGN bit errors without proprietary codec obscurity, allowing side-by-side verification across abstract bitstreams, WAV audio PCM, PNG images, and synthetic video frames.',
      keyEquationLatex: 'P_b = Q\\left(\\sqrt{\\frac{2E_b}{N_0}}\\right) = \\frac{1}{2}\\operatorname{erfc}\\left(\\sqrt{\\frac{E_b}{N_0}}\\right)',
    },
    {
      id: 'inv05-td-2',
      topic: 'Why Not Another Method',
      question: 'Why not use purely closed-form formulas without symbol simulation, or uncoded binary carrier thresholds without constellation I/Q view?',
      answer:
        'Pure equations cannot expose actual audible PCM noise clicks, corrupted MSB image pixels, or video frame SNR drops; constellation plots visually prove why errors occur whenever Gaussian noise variance $\\sigma^2 = N_0/2$ pushes symbols across the $I=0$ or $Q=0$ threshold.',
    },
    {
      id: 'inv05-td-3',
      topic: 'Method Assumptions',
      question: 'What physical channel and receiver assumptions does the AWGN transceiver model make?',
      answer:
        'It assumes normalized bit energy $E_b=1$, ideal carrier phase and symbol timing synchronization, flat frequency response without multipath fading, memoryless zero-mean Gaussian noise per dimension, and uncoded bit decisions.',
    },
    {
      id: 'inv05-td-4',
      topic: 'Unreliable Conditions',
      question: 'When do empirical Monte-Carlo BER measurements fail to match the smooth theoretical waterfall curve?',
      answer:
        'At high $E_b/N_0$ ($\\ge 10\\text{ dB}$) when total simulated bits $N_b$ are too few (e.g., $N_b \\ll 10/P_b$), yielding $0$ observed errors or wide finite-counting steps that underestimate tail bit-error probability.',
    },
    {
      id: 'inv05-td-5',
      topic: 'Changing Experimental Conditions',
      question: 'What happens when $E_b/N_0$ increases from $2\\text{ dB}$ to $10\\text{ dB}$, or when switching from BPSK to Gray-QPSK?',
      answer:
        'Raising $E_b/N_0$ from $2\\text{ dB}$ to $10\\text{ dB}$ cuts noise variance $\\sigma^2$ by $6.3\\times$, collapsing constellation dispersion and dropping BER from $\\approx 3.7\\times 10^{-2}$ below $10^{-5}$. Switching BPSK to Gray-QPSK doubles bits per symbol at the same BER per bit.',
    },
    {
      id: 'inv05-td-6',
      topic: 'How to Improve',
      question: 'How can communication link reliability and measurement confidence be improved?',
      answer:
        'Raise transmit $E_b/N_0$, apply Forward Error Correction (FEC) or bit interleaving so single bit flips do not hit image/audio MSBs unshielded, and simulate $10^5$–$10^6+$ bits when benchmarking low-BER ($<10^{-4}$) operating regimes.',
    },
    {
      id: 'inv05-td-7',
      topic: 'Practical Engineering Limits',
      question: 'What real-world impairments fall outside a pure uncoded AWGN BPSK/QPSK model?',
      answer:
        'Real wireless channels experience Rayleigh/Rician multipath fading, Doppler frequency offsets, phase jitter, adjacent-channel interference tones, and hardware power-amplifier nonlinearity beyond pure Gaussian thermal noise.',
    },
    {
      id: 'inv05-td-8',
      topic: 'Connection to Other Investigations',
      question: 'How does Investigation 05 synthesize Investigations 01 through 04 into a complete engineering pipeline?',
      answer:
        'Channel noise in Investigation 05 is generated using Investigation 01’s Box-Muller Gaussian process, validated against Investigation 02’s finite-sample confidence and Gaussian PDF tails, assumed white across symbols per Investigation 03’s zero-lag ACF, and quantified per Hertz by Investigation 04’s flat noise PSD $N_0/2$.',
    },
  ],
};
