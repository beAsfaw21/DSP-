import type { InvestigatorId } from './investigators';

export interface EquationSymbol {
  id: string;
  symbol: string;
  symbolLatex: string;
  meaning: string;
  whenChanged: string;
  unit: string;
}

export interface RichEquationSpec {
  id: string;
  title: string;
  formula: string;
  latex: string;
  /** Optional KaTeX strings per symbol id that highlight the selected term */
  highlightTemplates?: Record<string, string>;
  whatItCalculates: string;
  whatChangesWhenMoved: string;
  symbols: EquationSymbol[];
  units: string;
  assumptions: string;
  experimentRelation: string;
}

export interface OutputGuideSpec {
  metric: string;
  whatItMeasures: string;
  formulaSummary: string;
  formulaLatex: string;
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
  whatFailsWithoutIt: string;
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
        title: '1. Gaussian (Bell-Curve) Noise Density',
        formula: 'f_N(x) = (1 / (sigma * sqrt(2*pi))) * exp(-0.5 * ((x - mu)/sigma)^2)',
        latex: String.raw`f_N(x) = \frac{1}{\sigma\sqrt{2\pi}} \exp\!\left(-\frac{(x - \mu)^2}{2\sigma^2}\right)`,
        highlightTemplates: {
          mu: String.raw`f_N(x) = \frac{1}{\sigma\sqrt{2\pi}} \exp\!\left(-\frac{(x - \textcolor{#22d3ee}{\mu})^2}{2\sigma^2}\right)`,
          sigma: String.raw`f_N(x) = \frac{1}{\textcolor{#22d3ee}{\sigma}\sqrt{2\pi}} \exp\!\left(-\frac{(x - \mu)^2}{2\textcolor{#22d3ee}{\sigma}^2}\right)`,
          x: String.raw`f_N(\textcolor{#22d3ee}{x}) = \frac{1}{\sigma\sqrt{2\pi}} \exp\!\left(-\frac{(\textcolor{#22d3ee}{x} - \mu)^2}{2\sigma^2}\right)`,
        },
        whatItCalculates:
          'Shows how likely each noise level is in natural bell-shaped electronic noise. Most readings stay near the center, while rare large spikes still happen.',
        whatChangesWhenMoved:
          'Raising sigma makes the curve wider and flatter, so bigger spikes happen more often. Changing mu slides the whole bell curve left or right.',
        symbols: [
          {
            id: 'mu',
            symbol: 'μ',
            symbolLatex: String.raw`\mu`,
            meaning: 'Average value (or steady DC offset)',
            whenChanged: 'Shifts every reading and the center of the bell curve up or down.',
            unit: 'mV or FS',
          },
          {
            id: 'sigma',
            symbol: 'σ',
            symbolLatex: String.raw`\sigma`,
            meaning: 'Noise strength (standard deviation)',
            whenChanged: 'Larger σ spreads values wider and lowers SNR.',
            unit: 'mV or FS',
          },
          {
            id: 'x',
            symbol: 'x',
            symbolLatex: String.raw`x`,
            meaning: 'Measured noise amplitude at one moment',
            whenChanged: 'Values far from μ have small density f_N(x), but are never impossible.',
            unit: 'mV or FS',
          },
        ],
        units: '1 / unit (total area under the curve equals 1.0)',
        assumptions: 'Works well when noise comes from many tiny independent thermal jitters.',
        experimentRelation:
          'Draws the smooth curve over the sensor and audio histograms so you can check if rare spikes pass the Uniform cap.',
      },
      {
        id: 'uniform-pdf',
        title: '2. Uniform (Flat, Bounded) Noise Density',
        formula: 'f_U(x) = 1 / (2*sqrt(3)*sigma) for |x - mu| <= sqrt(3)*sigma',
        latex: String.raw`f_U(x) = \begin{cases} \dfrac{1}{2\sqrt{3}\,\sigma}, & |x - \mu| \le \sqrt{3}\,\sigma \\[6pt] 0, & \text{otherwise} \end{cases}`,
        highlightTemplates: {
          bound: String.raw`f_U(x) = \frac{1}{2\textcolor{#22d3ee}{\sqrt{3}\,\sigma}} \quad \text{for } |x - \mu| \le \textcolor{#22d3ee}{\sqrt{3}\,\sigma}`,
          width: String.raw`f_U(x) = \frac{1}{\textcolor{#22d3ee}{2\sqrt{3}\,\sigma}} \quad \text{across width } b - a = \textcolor{#22d3ee}{2\sqrt{3}\,\sigma}`,
        },
        whatItCalculates:
          'Describes flat noise where every error inside a strict box is equally likely, and errors outside that box never happen. The √3 factor gives it the exact same variance σ² as Gaussian noise.',
        whatChangesWhenMoved:
          'Increasing σ widens the box edge ±1.732·σ and lowers the flat top so the total area stays equal to 1.',
        symbols: [
          {
            id: 'bound',
            symbol: '√3·σ',
            symbolLatex: String.raw`\sqrt{3}\,\sigma`,
            meaning: 'Hard maximum distance from the center (≈ 1.732·σ)',
            whenChanged: 'Uniform noise never steps past this edge, unlike Gaussian noise.',
            unit: 'mV or FS',
          },
          {
            id: 'width',
            symbol: '2√3·σ',
            symbolLatex: String.raw`2\sqrt{3}\,\sigma`,
            meaning: 'Full width between minimum and maximum error',
            whenChanged: 'Doubling σ doubles the width of the flat histogram block.',
            unit: 'mV or FS',
          },
        ],
        units: '1 / unit (strictly zero outside the box)',
        assumptions: 'Models errors with a hard limit, like rounding steps in an analog-to-digital converter.',
        experimentRelation:
          'Explains why the Peak Excursion bar in the workbench stays inside ±1.732·σ for Uniform noise even when Gaussian spikes break past it.',
      },
      {
        id: 'additive-sensor-model',
        title: '3. Measured Sensor Signal & Total Error (RMSE)',
        formula: 'y[n] = s_ref[n] + b_offset + w[n], RMSE = sqrt(b_offset^2 + sigma^2)',
        latex: String.raw`\begin{aligned} y[n] &= s_{\text{ref}}[n] + b_{\text{offset}} + w[n] \\[4pt] \text{RMSE} &= \sqrt{\frac{1}{N}\sum_{n=0}^{N-1}\bigl(y[n] - s_{\text{ref}}[n]\bigr)^2} \approx \sqrt{b_{\text{offset}}^2 + \sigma^2} \end{aligned}`,
        highlightTemplates: {
          s_ref: String.raw`y[n] = \textcolor{#22d3ee}{s_{\text{ref}}[n]} + b_{\text{offset}} + w[n]`,
          b_offset: String.raw`\text{RMSE} \approx \sqrt{\textcolor{#22d3ee}{b_{\text{offset}}^2} + \sigma^2}`,
          w_n: String.raw`y[n] = s_{\text{ref}}[n] + b_{\text{offset}} + \textcolor{#22d3ee}{w[n]} \quad (\text{std } \sigma)`,
        },
        whatItCalculates:
          'Breaks every sensor reading into three parts: the clean signal, a steady calibration offset, and random jitter. It also shows how both errors combine into total RMSE.',
        whatChangesWhenMoved:
          'Even if random noise σ is small, a steady offset b_offset pushes total RMSE up and cannot be removed just by averaging more samples.',
        symbols: [
          {
            id: 's_ref',
            symbol: 's_ref[n]',
            symbolLatex: String.raw`s_{\text{ref}}[n]`,
            meaning: 'Clean target waveform (or clean audio)',
            whenChanged: 'Stronger signal power boosts SNR for the same noise level.',
            unit: 'mV or FS',
          },
          {
            id: 'b_offset',
            symbol: 'b_offset',
            symbolLatex: String.raw`b_{\text{offset}}`,
            meaning: 'Steady calibration shift (DC bias)',
            whenChanged: 'Shifts every single reading by the same amount.',
            unit: 'mV or FS',
          },
          {
            id: 'w_n',
            symbol: 'w[n]',
            symbolLatex: String.raw`w[n]`,
            meaning: 'Random sample-by-sample noise fluctuation',
            whenChanged: 'Larger random fluctuations lower SNR and blur fine waveform detail.',
            unit: 'mV or FS',
          },
        ],
        units: 'Amplitude & RMSE in mV or FS; SNR in dB',
        assumptions: 'Assumes noise simply adds on top of the clean signal without clipping the sensor.',
        experimentRelation:
          'Computes Condition A and B RMSE, SNR, and offset error in both the Sensor Simulator and Audio Lab.',
      },
    ],
    outputs: [
      {
        metric: 'Sample Mean (x̄) & Steady Offset',
        whatItMeasures: 'The average of all measured noise errors.',
        formulaSummary: 'x̄ = (1/N) * sum(x[n])',
        formulaLatex: String.raw`\bar{x} = \frac{1}{N}\sum_{n=0}^{N-1} x[n]`,
        units: 'mV (Sensor) or FS (Audio)',
        higherMeans: 'Readings are shifted upward above zero (positive bias).',
        lowerMeans: 'Readings sit near zero or are shifted downward.',
        engineeringSignificance: 'Separates a crooked zero-calibration from random jitter.',
        limitations: 'A mean of zero does NOT mean the signal is clean—large positive and negative spikes can cancel each other out.',
        companionMetrics: ['Sample Variance (s²)', 'Total RMSE', 'Max Peak Error'],
      },
      {
        metric: 'Sample Variance (s²) & Noise Std (s)',
        whatItMeasures: 'How far the random jitter spreads around its average.',
        formulaSummary: 's² = (1 / (N - 1)) * sum((x[n] - x̄)²)',
        formulaLatex: String.raw`s^2 = \frac{1}{N - 1}\sum_{n=0}^{N-1} (x[n] - \bar{x})^2`,
        units: 'mV² / mV or FS² / FS',
        higherMeans: 'Stronger random noise and fuzzier waveforms.',
        lowerMeans: 'Quieter sensor or cleaner background.',
        engineeringSignificance: 'Measures the random noise power separately from any DC offset.',
        limitations: 'Two noise types can share the exact same s² while having very different extreme spikes.',
        companionMetrics: ['Max Peak Error', 'Histogram Curve', 'Lag-1 Correlation'],
      },
      {
        metric: 'Signal-to-Noise Ratio (SNR) & RMSE',
        whatItMeasures: 'SNR compares clean signal strength against noise power in dB; RMSE gives average error size.',
        formulaSummary: 'SNR = 10 * log10(P_signal / P_error)',
        formulaLatex: String.raw`\text{SNR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{P_{\text{error}}}\right)`,
        units: 'dB (SNR), mV or FS (RMSE)',
        higherMeans: 'Higher SNR means a cleaner signal; higher RMSE means worse error.',
        lowerMeans: 'Lower SNR means noise is drowning the signal; lower RMSE means accurate readings.',
        engineeringSignificance: 'Gives a quick single score for measurement clarity.',
        limitations: 'One SNR number hides whether error comes from a steady offset, sharp spikes, or slow color drift.',
        companionMetrics: ['Expected SNR', 'Spectrogram Floor', 'Max Peak Error'],
      },
    ],
    methods: [
      {
        id: 'gaussian-vs-uniform',
        topic: 'Noise Shape: Gaussian Bell Curve vs. Bounded Uniform Box',
        selectedMethod: 'Compare Gaussian and Uniform noise with the exact same variance σ²',
        whyChosen:
          'Holding variance equal lets you see clearly that distribution shape controls rare extreme spikes.',
        assumptions: 'Noise values are independent and stay steady over time.',
        strengths: 'Makes the difference between unlimited Gaussian tails and capped Uniform edges easy to spot.',
        limitations: 'Real hardware often mixes both thermal Gaussian noise and rounding (Uniform) steps.',
        alternatives: [
          {
            name: 'Heavy-Tail (Laplacian) Noise',
            whenSuperior: 'When sudden electrical switching pops cause frequent sharp spikes.',
            tradeOffs: 'More sensitive to a few extreme points; harder to compare cleanly at small N.',
          },
          {
            name: 'Shot (Poisson) Noise',
            whenSuperior: 'Low-light cameras or photon counters where brighter signals have more noise.',
            tradeOffs: 'Noise strength changes from moment to moment with the signal level.',
          },
        ],
      },
      {
        id: 'iid-vs-ar1-sensor',
        topic: 'Time Behavior: Fast Random Noise vs. Slow Drifting AR(1) Noise',
        selectedMethod: 'Compare memoryless white noise against correlated AR(1) noise',
        whyChosen:
          'Shows how nearby samples moving together creates slow wander and warm rumble even at the same variance.',
        assumptions: 'AR(1) factor |a| stays below 1 so the noise does not run away.',
        strengths: 'Explains why slow sensor wander cannot be averaged out as fast as pure white noise.',
        limitations: 'Very slow 1/f drift in real sensors may need multi-stage filters to model.',
        alternatives: [
          {
            name: '1/f Pink Noise Filter',
            whenSuperior: 'Modeling slow electronics warm-up drift or natural room background noise.',
            tradeOffs: 'Does not have a single simple lag parameter a.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Two runs with the exact same settings do not match point-for-point',
        detectionSignature: 'Waves wiggle differently at the same sample index even with identical σ and μ.',
        rootCause: 'Different random seeds create two different paths from the same noise family.',
        correctiveAction: 'Compare averages, variance, and histograms instead of individual points; lock the seed for fair A/B tests.',
        alternativeMethod: 'Average multiple repeated runs together',
        alternativeTradeOff: 'Only works when the underlying clean signal repeats identically every trial.',
      },
      {
        problem: 'Total error (RMSE) stays high even after reducing random jitter or taking more samples',
        detectionSignature: 'Average noise error stays away from zero and RMSE stays near |b_offset|.',
        rootCause: 'A steady calibration offset (DC bias) shifts every sample in the same direction.',
        correctiveAction: 'Calibrate zero baseline or subtract the measured DC offset before calculating noise statistics.',
        alternativeMethod: 'DC-blocking high-pass filter',
        alternativeTradeOff: 'Removes steady offset automatically, but also erases genuine slow signal trends.',
      },
    ],
    applicationBriefs: {
      medical: {
        key: 'medical',
        title: 'Sensor Measurement Simulator (Educational Non-Clinical)',
        context:
          'Medical and laboratory sensors pick up tiny millivolt signals. Random thermal noise, crooked zero-calibration, and slow drift sit on top of the true waveform.',
        whatFailsWithoutIt:
          'Without checking random noise vs. calibration offset, an engineer can mistake a steady zero-shift for random noise—or miss rare Gaussian spikes that trip thresholds.',
        practicalQuestion:
          'How do bell-curve outliers, bounded Uniform limits, steady offset bias, and slow sample correlation change sensor accuracy (RMSE)?',
        engineeringObjective:
          'Measure systematic offset vs. random spread and check whether noise spikes cross expected limits (synthetic waveform only, not real patient data).',
        selectedTechnique: 'Additive signal + bias + seeded noise model comparing Gaussian vs. Uniform or Seed A vs. Seed B.',
        techniqueRationale: 'Isolates one error source at a time so students see exactly what moves RMSE and peak error.',
        alternativesAndTradeOffs:
          'Gaussian captures realistic electronic hiss and rare spikes; Uniform models bounded digital rounding.',
        limitations:
          'Synthetic test waveform only—does not simulate 50/60 Hz wall-plug hum, movement artifacts, or clinical diagnosis.',
        proposedImprovements:
          'Subtract baseline offset first, then filter out noise frequencies outside the signal band.',
      },
      audio: {
        key: 'audio',
        title: 'Audio Signal & Noise Analysis Lab',
        context:
          'Microphones and digital audio recorders mix hiss, quantization noise, and room rumble directly into sound waves.',
        whatFailsWithoutIt:
          'Listening without checking histograms and spectrograms makes it hard to separate DC offsets, rare sharp clicks, and low-frequency rumble.',
        practicalQuestion:
          'How do Gaussian, Uniform, and slow-drifting AR(1) noise change what you hear, the amplitude histogram, and the spectrogram?',
        engineeringObjective:
          'Listen to clean vs. noisy audio while tracking SNR, DC offset, and lag-1 correlation.',
        selectedTechnique: 'Sample-by-sample noise mixing + live playback + STFT spectrogram.',
        techniqueRationale: 'Lets you hear and measure the noise without touching the original clean sound.',
        alternativesAndTradeOffs:
          'Uniform dither avoids harsh Gaussian clicks at the same noise power, while AR(1) adds warm low-frequency rumble instead of bright hiss.',
        limitations: 'Mono clips capped at 8 s / 24 kHz; does not model human ear masking curves.',
        proposedImprovements: 'Add a DC-blocking filter to remove 0 Hz shift and match filters to quiet-frame noise.',
      },
    },
  },

  inv02: {
    equations: [
      {
        id: 'sample-mean-se',
        title: '1. Sample Mean & Why More Samples Shrink Error (1/√N)',
        formula: 'x_bar = (1/N) * sum(x[n]),   SE(x_bar) = sigma / sqrt(N)',
        latex: String.raw`\bar{x} = \frac{1}{N}\sum_{n=0}^{N-1} x[n], \qquad \text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}`,
        highlightTemplates: {
          N: String.raw`\bar{x} = \frac{1}{\textcolor{#22d3ee}{N}}\sum_{n=0}^{\textcolor{#22d3ee}{N}-1} x[n], \qquad \text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{\textcolor{#22d3ee}{N}}}`,
          sigma: String.raw`\text{SE}(\bar{x}) = \frac{\textcolor{#22d3ee}{\sigma}}{\sqrt{N}}`,
          se: String.raw`\textcolor{#22d3ee}{\text{SE}(\bar{x})} = \frac{\sigma}{\sqrt{N}}`,
        },
        whatItCalculates:
          'Calculates the average of N readings and tells you how far that sample average typically lands from the true mean.',
        whatChangesWhenMoved:
          'To cut average error in half, you need 4× as many samples (100× samples cuts error by 10×). Noisier sensors (bigger σ) need longer windows.',
        symbols: [
          {
            id: 'N',
            symbol: 'N',
            symbolLatex: String.raw`N`,
            meaning: 'Number of samples averaged together',
            whenChanged: 'Larger N shrinks random error by 1/√N, assuming the process stays steady.',
            unit: 'samples',
          },
          {
            id: 'sigma',
            symbol: 'σ',
            symbolLatex: String.raw`\sigma`,
            meaning: 'Sensor noise standard deviation',
            whenChanged: 'Doubling sensor noise doubles the uncertainty of the average.',
            unit: '°C or levels',
          },
          {
            id: 'se',
            symbol: 'SE(x̄)',
            symbolLatex: String.raw`\text{SE}(\bar{x})`,
            meaning: 'Expected wiggle of the sample mean around true μ',
            whenChanged: 'Drops toward zero as N grows in steady operation.',
            unit: '°C or levels',
          },
        ],
        units: 'Same unit as the measurement (°C, pixel levels, or V)',
        assumptions: 'Only true when samples are independent and the machine stays in one steady state.',
        experimentRelation:
          'Drives the 1/√N funnel comparing N = 100, 1,000, and 10,000, plus short vs. long temperature windows.',
      },
      {
        id: 'bessel-variance',
        title: '2. Unbiased Sample Variance (Why Divide by N − 1)',
        formula: 's^2 = (1 / (N - 1)) * sum((x[n] - x_bar)^2)',
        latex: String.raw`s^2 = \frac{1}{N - 1}\sum_{n=0}^{N-1} (x[n] - \bar{x})^2`,
        highlightTemplates: {
          s2: String.raw`\textcolor{#22d3ee}{s^2} = \frac{1}{N - 1}\sum_{n=0}^{N-1} (x[n] - \bar{x})^2`,
          nminus1: String.raw`s^2 = \frac{1}{\textcolor{#22d3ee}{N - 1}}\sum_{n=0}^{N-1} (x[n] - \bar{x})^2`,
        },
        whatItCalculates:
          'Measures spread around the sample average. Dividing by N − 1 instead of N fixes the slight underestimate caused by using the sample’s own average x̄.',
        whatChangesWhenMoved:
          'For tiny windows (like N = 20), dividing by N underestimates spread by 5%. At N = 1,000, the difference shrinks to 0.1%.',
        symbols: [
          {
            id: 's2',
            symbol: 's²',
            symbolLatex: String.raw`s^2`,
            meaning: 'Unbiased sample variance',
            whenChanged: 'Jumps sharply above true sensor σ² if temperature drifts or steps during the window.',
            unit: '°C² or levels²',
          },
          {
            id: 'nminus1',
            symbol: 'N − 1',
            symbolLatex: String.raw`N - 1`,
            meaning: 'Bessel-corrected count',
            whenChanged: 'Prevents variance from being systematically under-reported on short windows.',
            unit: 'count',
          },
        ],
        units: 'Squared units (°C², levels², or V²)',
        assumptions: 'True spread is constant across the window. Temperature drift inflates s² rapidly.',
        experimentRelation:
          'Shows live N vs. N − 1 variance side-by-side in the workbench and exposes sudden thermal jumps.',
      },
      {
        id: 'image-psnr-luma',
        title: '3. Image Noise Error (MSE), Quality (PSNR) & Brightness (Y)',
        formula: 'MSE = mean((I_noisy - I_orig)^2),   PSNR = 10*log10(255^2 / MSE),   Y = 0.299R + 0.587G + 0.114B',
        latex: String.raw`\begin{aligned} \text{MSE} &= \frac{1}{3WH}\sum (I_{\text{noisy}} - I_{\text{orig}})^2, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right) \\[4pt] Y &= 0.299R + 0.587G + 0.114B \end{aligned}`,
        highlightTemplates: {
          mse: String.raw`\textcolor{#22d3ee}{\text{MSE}} = \frac{1}{3WH}\sum (I_{\text{noisy}} - I_{\text{orig}})^2, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\textcolor{#22d3ee}{\text{MSE}}}\right)`,
          psnr: String.raw`\textcolor{#22d3ee}{\text{PSNR}} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
        },
        whatItCalculates:
          'Measures average pixel error (MSE), turns it into an easy dB image quality score (PSNR), and converts RGB colors into brightness Y matching human vision.',
        whatChangesWhenMoved:
          'Doubling pixel noise std makes MSE 4× larger and drops PSNR by about 6 dB. Heavy noise also hits the 0 and 255 pixel walls (clipping).',
        symbols: [
          {
            id: 'mse',
            symbol: 'MSE',
            symbolLatex: String.raw`\text{MSE}`,
            meaning: 'Average squared difference per color value',
            whenChanged: 'Grows with σ², but slows down when dark/bright pixels clip at 0 or 255.',
            unit: 'levels²',
          },
          {
            id: 'psnr',
            symbol: 'PSNR',
            symbolLatex: String.raw`\text{PSNR}`,
            meaning: 'Image quality score in dB (higher = cleaner)',
            whenChanged: 'Above 30 dB looks fairly clean; below 20 dB shows heavy grain.',
            unit: 'dB',
          },
        ],
        units: 'MSE in levels²; PSNR in dB; pixels clipped to [0, 255]',
        assumptions: 'Standard 8-bit images cap pixels between 0 (pure black) and 255 (pure white).',
        experimentRelation:
          'Powers the Image Noise Lab quality scores, luminance histograms, and 8-bit clipping tracker.',
      },
    ],
    outputs: [
      {
        metric: 'Standard Error SE(x̄) & Mean Error',
        whatItMeasures: 'How close your window average is expected to be to the true temperature.',
        formulaSummary: 'SE = sigma / sqrt(N)',
        formulaLatex: String.raw`\text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}`,
        units: '°C or V',
        higherMeans: 'Short window or noisy sensor; averages bounce around a lot.',
        lowerMeans: 'Steady average trusted to a narrow °C margin.',
        engineeringSignificance: 'Tells you how many readings to average before deciding a machine is too hot.',
        limitations: 'If the real temperature jumps suddenly, a huge window hides the jump by averaging old normal points with new hot ones.',
        companionMetrics: ['Sample Variance (s²)', 'Histogram Shape', 'Alarm Exceedances'],
      },
      {
        metric: 'Normalized Histogram Density',
        whatItMeasures: 'Shows how often each value happens so the area of all bars equals 1.0.',
        formulaSummary: 'f_k = count_k / (N * bin_width)',
        formulaLatex: String.raw`\hat{f}_k = \frac{\text{count}_k}{N \cdot \Delta b}`,
        units: '1 / unit (total area = 1.0)',
        higherMeans: 'Many readings landed inside that narrow range.',
        lowerMeans: 'Very few readings landed there.',
        engineeringSignificance: 'Reveals double peaks (when temperature jumps) or spikes against 0 and 255 in images.',
        limitations: 'With small N (< 150), bar heights look choppy just from luck.',
        companionMetrics: ['Smooth Theory PDF Curve', 'Clipped Channel Count'],
      },
      {
        metric: 'Image PSNR & Clipped Channels',
        whatItMeasures: 'PSNR scores image clarity in dB; clipped channels count pixels crushed at 0 or 255.',
        formulaSummary: 'PSNR = 10 * log10(255^2 / MSE)',
        formulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
        units: 'dB (PSNR), channels (Clipped)',
        higherMeans: 'High PSNR = clean image; high clipped count = crushed blacks/whites.',
        lowerMeans: 'Low PSNR = grainy image; low clipped count = undistorted noise.',
        engineeringSignificance: 'Shows when camera sensor noise hits hardware brightness limits.',
        limitations: 'PSNR treats noise in flat skies and busy textures equally.',
        companionMetrics: ['MSE / RMSE', 'Realized Noise Variance vs σ²'],
      },
    ],
    methods: [
      {
        id: 'window-tradeoff',
        topic: 'Window Size: Fast Short Window vs. Smooth Long Window',
        selectedMethod: 'Compare Short Window vs. Long Window side-by-side',
        whyChosen:
          'Makes the classic control trade-off obvious: long windows silence noise, while short windows spot sudden faults quickly.',
        assumptions: 'Temperature stays steady inside the window.',
        strengths: 'Shows immediately when drift creates a wide or double-humped histogram.',
        limitations: 'A single fixed window cannot be both fast to react and ultra-smooth at once.',
        alternatives: [
          {
            name: 'EWMA / CUSUM Fault Detector',
            whenSuperior: 'Factory alarms that need fast step detection without false noise triggers.',
            tradeOffs: 'Requires tuning a smoothing weight; harder to read as a simple PDF.',
          },
        ],
      },
      {
        id: 'spatial-vs-temporal',
        topic: 'Signal Type: Temperature Over Time vs. 2D Image Pixels',
        selectedMethod: 'Independent pixel noise + brightness (BT.601) histogram',
        whyChosen:
          'A single 256×256 image gives over 65,000 pixels at once, making histogram convergence super clear—until 0/255 clipping starts.',
        assumptions: 'Noise hits each color channel independently before rounding to 0–255.',
        strengths: 'Separates image brightness shape from pure pixel error.',
        limitations: 'Real cameras also add light-dependent shot noise and lens blur.',
        alternatives: [
          {
            name: 'Poisson-Gaussian Camera Model',
            whenSuperior: 'Night photography where bright areas carry more random grain than shadows.',
            tradeOffs: 'Variance changes from pixel to pixel.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Measured variance (s²) is much bigger than expected sensor noise (σ²)',
        detectionSignature: 'Wide or two-humped histogram and s² >> σ² even with 1,000 samples.',
        rootCause: 'The temperature actually drifted, stepped up, or oscillated instead of staying steady.',
        correctiveAction: 'Look at the time-series plot, shorten the window, or remove the drift trend before measuring sensor noise.',
        alternativeMethod: 'First-difference noise check var(diff(x)) / 2',
        alternativeTradeOff: 'Ignores slow temperature drift cleanly, assuming random noise is white.',
      },
      {
        problem: 'Measured image noise variance is smaller than the target σ² you set',
        detectionSignature: 'High Clipped Channels count and tall spikes at 0 or 255 in the brightness histogram.',
        rootCause: 'Dark and bright pixels hit the 0 and 255 ceiling, squishing the noise.',
        correctiveAction: 'Lower noise std σ or measure noise on a mid-gray test patch away from 0 and 255.',
        alternativeMethod: '16-bit / HDR floating-point processing',
        alternativeTradeOff: 'Stops clipping completely, but needs more memory per pixel.',
      },
    ],
    applicationBriefs: {
      temperature: {
        key: 'temperature',
        title: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        context:
          'Factory ovens and chemical tanks use temperature sensors that always have random electrical wiggle on top of the real heat.',
        whatFailsWithoutIt:
          'Averaging too few readings triggers expensive false alarms from random noise. Averaging too many readings hides a sudden overheating step until damage happens.',
        practicalQuestion:
          'How big should the averaging window N be to tame sensor noise without hiding a real temperature drift or jump?',
        engineeringObjective:
          'Test steady vs. faulty thermal regimes and measure how N shrinks average error by 1/√N.',
        selectedTechnique: 'Side-by-side regime & window comparison + temperature histogram.',
        techniqueRationale: 'Lets you see false alarms, variance jumps, and double peaks directly.',
        alternativesAndTradeOffs:
          'Long windows cut random SE by 1/√N in steady runs; short windows catch sudden jumps faster.',
        limitations: 'Synthetic sensor simulation only—does not model probe thermal lag or multi-zone heat flow.',
        proposedImprovements: 'Run a fast short-window alarm trigger alongside a slow steady baseline average.',
      },
      image: {
        key: 'image',
        title: '2D Image Noise & Pixel Clipping Lab',
        context:
          'Digital cameras capture brightness across thousands of pixels. Sensor noise makes flat colors grainy and pushes bright or dark pixels against the 0–255 edge.',
        whatFailsWithoutIt:
          'Checking only visual grain misses 8-bit clipping, which silently ruins highlights/shadows and shrinks measured variance.',
        practicalQuestion:
          'How do Gaussian vs. Uniform noise and noise strength σ change image PSNR, histograms, and 0/255 pixel clipping?',
        engineeringObjective:
          'Measure RGB image quality (MSE, PSNR) alongside brightness and error histograms.',
        selectedTechnique: 'Real-time pixel noise simulation + dual-image & histogram viewer.',
        techniqueRationale: 'Operates on real pixels while keeping the uploaded photo intact.',
        alternativesAndTradeOffs:
          'Gaussian models analog sensor read noise; Uniform mimics quantization; blurring filters reduce noise but soften sharp edges.',
        limitations: 'Adds noise equally to R, G, and B channels; excludes JPEG compression blocks.',
        proposedImprovements: 'Use edge-aware denoising (like bilateral filtering) when PSNR falls below 25 dB.',
      },
    },
  },

  inv03: {
    equations: [
      {
        id: 'ar1-model',
        title: '1. Correlated Noise Memory Model AR(1)',
        formula: 'x[n] = a * x[n - 1] + w[n],   sigma_x^2 = sigma_w^2 / (1 - a^2)',
        latex: String.raw`x[n] = a\,x[n - 1] + w[n] \quad (|a| < 1), \qquad \sigma_x^2 = \frac{\sigma_w^2}{1 - a^2}`,
        highlightTemplates: {
          a: String.raw`x[n] = \textcolor{#22d3ee}{a}\,x[n - 1] + w[n], \qquad \sigma_x^2 = \frac{\sigma_w^2}{1 - \textcolor{#22d3ee}{a}^2}`,
          wn: String.raw`x[n] = a\,x[n - 1] + \textcolor{#22d3ee}{w[n]}, \qquad \sigma_x^2 = \frac{\textcolor{#22d3ee}{\sigma_w^2}}{1 - a^2}`,
        },
        whatItCalculates:
          'Describes a signal with memory: each new sample equals a fraction a of the previous sample plus a fresh random kick w[n].',
        whatChangesWhenMoved:
          'As a gets closer to +1, the waveform becomes smooth and sluggish and total variance grows by 1/(1 − a²). Negative a makes readings bounce up and down.',
        symbols: [
          {
            id: 'a',
            symbol: 'a',
            symbolLatex: String.raw`a`,
            meaning: 'Memory strength between one sample and the next (-1 < a < 1)',
            whenChanged: 'a = 0 means zero memory (white noise). a near +0.9 means strong slow trends.',
            unit: 'ratio',
          },
          {
            id: 'wn',
            symbol: 'w[n]',
            symbolLatex: String.raw`w[n]`,
            meaning: 'Fresh random white-noise kick at step n',
            whenChanged: 'Feeds new randomness into every time step.',
            unit: 'amplitude',
          },
        ],
        units: 'Same unit as signal; variance in signal²',
        assumptions: 'Requires |a| < 1 so the signal stays bounded instead of drifting away forever.',
        experimentRelation:
          'Controls how quickly the autocorrelation stems drop toward zero in both the Theoretical Lab and Machine/Audio simulators.',
      },
      {
        id: 'sample-acf',
        title: '2. Normalized Autocorrelation Function ρ[k]',
        formula: 'R[k] = (1/N)*sum((x[n]-x_bar)(x[n+k]-x_bar)),   rho[k] = R[k] / R[0]',
        latex: String.raw`R_{\text{biased}}[k] = \frac{1}{N}\sum_{n=0}^{N-1-k}(x[n] - \bar{x})(x[n+k] - \bar{x}), \qquad \rho[k] = \frac{R[k]}{R[0]}`,
        highlightTemplates: {
          k: String.raw`R_{\text{biased}}[\textcolor{#22d3ee}{k}] = \frac{1}{N}\sum_{n=0}^{N-1-\textcolor{#22d3ee}{k}}(x[n] - \bar{x})(x[n+\textcolor{#22d3ee}{k}] - \bar{x})`,
          R0: String.raw`\rho[k] = \frac{R[k]}{\textcolor{#22d3ee}{R[0]}}`,
        },
        whatItCalculates:
          'Compares a signal to a time-shifted copy of itself k steps later. ρ[0] is always 1.0, and peaks at k > 0 reveal repeating patterns.',
        whatChangesWhenMoved:
          'For pure white noise, ρ[k] stays tiny inside ±1.96/√N. For periodic spinning parts, ρ[k] bounces back up every full rotation.',
        symbols: [
          {
            id: 'k',
            symbol: 'k',
            symbolLatex: String.raw`k`,
            meaning: 'Delay lag in samples (time shift τ = k / fs)',
            whenChanged: 'Moving lag k searches for how long it takes the pattern to repeat.',
            unit: 'samples',
          },
          {
            id: 'R0',
            symbol: 'R[0]',
            symbolLatex: String.raw`R[0]`,
            meaning: 'Signal variance (AC energy at zero delay)',
            whenChanged: 'Heavy random noise raises R[0] and shrinks the height of normalized peaks.',
            unit: 'signal²',
          },
        ],
        units: 'Raw R[k] in signal²; Normalized ρ[k] stays between −1 and +1',
        assumptions: 'Signal is mean-centered and keeps steady statistics over the measured window.',
        experimentRelation:
          'Draws the autocorrelation stem plots and the dashed 95% white-noise band (±1.96/√N).',
      },
      {
        id: 'pitch-lag-map',
        title: '3. Turning Peak Lag Into Physical Period & Frequency',
        formula: 'tau_p = k_p / fs [s],   f_0 = fs / k_p = RPM / 60 [Hz]',
        latex: String.raw`\tau_p = \frac{k_p}{f_s}\;[\text{s}], \qquad f_0 = \frac{f_s}{k_p} = \frac{\text{RPM}}{60}\;[\text{Hz}]`,
        highlightTemplates: {
          kp: String.raw`\tau_p = \frac{\textcolor{#22d3ee}{k_p}}{f_s}, \qquad f_0 = \frac{f_s}{\textcolor{#22d3ee}{k_p}}`,
          fs: String.raw`\tau_p = \frac{k_p}{\textcolor{#22d3ee}{f_s}}, \qquad f_0 = \frac{\textcolor{#22d3ee}{f_s}}{k_p}`,
          f0: String.raw`\textcolor{#22d3ee}{f_0} = \frac{f_s}{k_p} = \frac{\text{RPM}}{60}`,
        },
        whatItCalculates:
          'Converts the lag number k_p of a repeating ACF peak into real seconds (period) and cycles per second (Hz or RPM).',
        whatChangesWhenMoved:
          'A faster-spinning shaft (higher RPM) repeats sooner, so the ACF peak moves left to a smaller lag k_p.',
        symbols: [
          {
            id: 'kp',
            symbol: 'k_p',
            symbolLatex: String.raw`k_p`,
            meaning: 'Sample lag of the first strong repeating peak',
            whenChanged: 'Larger k_p means a slower repeat rate (lower Hz / lower pitch).',
            unit: 'samples',
          },
          {
            id: 'fs',
            symbol: 'f_s',
            symbolLatex: String.raw`f_s`,
            meaning: 'Sampling rate (readings per second)',
            whenChanged: 'Doubling fs doubles the sample lag k_p for the exact same physical period.',
            unit: 'Hz',
          },
          {
            id: 'f0',
            symbol: 'f₀',
            symbolLatex: String.raw`f_0`,
            meaning: 'Repeating shaft rate or musical pitch frequency',
            whenChanged: 'Matches RPM / 60 in rotating machines.',
            unit: 'Hz',
          },
        ],
        units: 'Period in ms; frequency in Hz',
        assumptions: 'Only accurate when the speed or pitch stays steady during the measured clip.',
        experimentRelation:
          'Used by the Interactive Lag-to-Period Probe in the Machine Rig and by the Audio Pitch Inspector.',
      },
    ],
    outputs: [
      {
        metric: 'Lag-1 Autocorrelation ρ[1]',
        whatItMeasures: 'How strongly each reading resembles the reading right before it.',
        formulaSummary: 'rho[1] = R[1] / R[0]',
        formulaLatex: String.raw`\rho[1] = \frac{R[1]}{R[0]}`,
        units: 'Ratio [−1 to +1]',
        higherMeans: 'Smooth, slow-changing wave with strong memory between nearby points.',
        lowerMeans: 'Near 0 = pure random white noise; negative = rapid zig-zag flipping.',
        engineeringSignificance: 'Quickly tells random static apart from slow-moving drift or smooth waves.',
        limitations: 'Only checks 1 step back—it cannot see slower repeating cycles 20 steps away.',
        companionMetrics: ['Full ρ[k] Plot', '95% White-Noise Band'],
      },
      {
        metric: '95% White-Noise Band (±1.96/√N)',
        whatItMeasures: 'How much random wiggle a pure white-noise ACF shows just from having finite samples.',
        formulaSummary: '+/- 1.96 / sqrt(N)',
        formulaLatex: String.raw`\pm \frac{1.96}{\sqrt{N}}`,
        units: 'Normalized ratio',
        higherMeans: 'Short recording N causes larger accidental spikes.',
        lowerMeans: 'Long recording N keeps white-noise stems tightly near zero.',
        engineeringSignificance: 'Stops you from mistaking small accidental wiggles for real repeating patterns.',
        limitations: 'Applies to pure independent noise; correlated noise will exceed this band.',
        companionMetrics: ['Sample Count N', 'Lag-1 ρ[1]'],
      },
      {
        metric: 'Repeating Peak Lag (k_p) & Frequency (f₀)',
        whatItMeasures: 'The delay where the wave lines up best with itself again.',
        formulaSummary: 'f_0 = fs / k_p',
        formulaLatex: String.raw`f_0 = \frac{f_s}{k_p}`,
        units: 'samples / ms / Hz',
        higherMeans: 'Larger lag k_p = longer repeat time / lower pitch.',
        lowerMeans: 'Smaller lag k_p = faster spin / higher pitch.',
        engineeringSignificance: 'Finds hidden repeating motion or pitch even under noise, without needing a separate speed sensor.',
        limitations: 'Fails on pure noise bursts or fast pitch sweeps (chirps).',
        companionMetrics: ['Peak Height ρ[k_p]', 'Welch PSD Peak (Inv 04)'],
      },
    ],
    methods: [
      {
        id: 'biased-vs-unbiased',
        topic: 'Estimator Choice: Biased (÷ N) vs. Unbiased (÷ N − k)',
        selectedMethod: 'Let the user switch between Biased (default) and Unbiased ACF',
        whyChosen:
          'Shows why engineers usually accept a gentle shrink toward the right edge (Biased) to prevent wild tail spikes (Unbiased).',
        assumptions: 'Max lag K should stay under N/4 if you use Unbiased scaling.',
        strengths: 'Biased stays mathematically well-behaved for frequency spectra; Unbiased removes linear fade.',
        limitations: 'Unbiased divides by tiny sample counts at large lags, magnifying random noise.',
        alternatives: [
          {
            name: 'Welch Power Spectrum (Inv 04)',
            whenSuperior: 'When two or more distinct repeating frequencies overlap.',
            tradeOffs: 'Switches to frequency view instead of direct time-delay view.',
          },
        ],
      },
      {
        id: 'time-acf-vs-psd',
        topic: 'Time vs. Frequency: Autocorrelation vs. Spectrogram/PSD',
        selectedMethod: 'Time-domain ACF + pitch safety gate',
        whyChosen: 'Directly spots fundamental repeating time periods and sample-to-sample memory.',
        assumptions: 'Frequency/speed stays steady inside the analyzed clip.',
        strengths: 'Finds pitch or shaft speed even when waveforms look messy in time.',
        limitations: 'Cannot prove which mechanical part broke on its own, and blurs sweeping chirps.',
        alternatives: [
          {
            name: 'STFT Spectrogram (Inv 04)',
            whenSuperior: 'Tracking frequency sweeps (chirps) and changing speech pitch over time.',
            tradeOffs: 'Splits data into short time slices with coarser frequency steps.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Pure white noise (a = 0) does not look completely flat at lags k > 0',
        detectionSignature: 'Small positive and negative stems sit inside the ±1.96/√N dashed lines.',
        rootCause: 'Normal random chance in a finite sample recording.',
        correctiveAction: 'Only treat stems clearly outside the dashed 95% lines as real correlation, or increase sample length N.',
        alternativeMethod: 'Average ACF across multiple blocks',
        alternativeTradeOff: 'Shrinks random stems further, but requires a longer recording.',
      },
      {
        problem: 'Pitch detector says "No Reliable Pitch" on a noisy sound or chirp',
        detectionSignature: 'Pitch status notes weak repeating peak or sweeping frequency.',
        rootCause: 'Heavy noise raised R[0] (shrinking peak height ρ) or the pitch slid across the clip.',
        correctiveAction: 'Lower noise level or inspect the STFT spectrogram in Investigator 04 for sweeps.',
        alternativeMethod: 'Short 25 ms frame pitch tracking (YIN / Cepstrum)',
        alternativeTradeOff: 'Follows changing pitch moment-by-moment instead of averaging the whole file.',
      },
    ],
    applicationBriefs: {
      vibration: {
        key: 'vibration',
        title: 'Machine Vibration Simulator (Synthetic)',
        context:
          'Spinning motors and fans shake in two ways: random background rattle and repeating bumps once per shaft turn.',
        whatFailsWithoutIt:
          'Looking at raw vibration waves or overall RMS alone tells you shaking got louder, but cannot tell if it is just random turbulence or a repeating shaft spin.',
        practicalQuestion:
          'How does autocorrelation uncover repeating shaft rotation buried inside noisy machine vibration?',
        engineeringObjective:
          'Separate random shaking from repeating spin periods T = fs / (RPM/60) without misclaiming mechanical fault diagnosis.',
        selectedTechnique: 'Normalized ACF + interactive lag-to-period probe + Biased/Unbiased check.',
        techniqueRationale: 'Random bumps cancel out at larger delays while repeating spin aligns with itself again and again.',
        alternativesAndTradeOffs:
          'ACF finds the main repeating spin period easily; Welch PSD (Inv 04) separates higher harmonics better.',
        limitations:
          'Shows repeating motion in simulated acceleration only—real maintenance always checks spectra and physical hardware too.',
        proposedImprovements: 'Follow up with Welch PSD in Investigator 04 to separate harmonics.',
      },
      audio: {
        key: 'audio',
        title: 'Audio Autocorrelation & Pitch Lab',
        context:
          'Sung notes and spoken vowels repeat cleanly every few milliseconds, while hiss and background noise obscure those cycles.',
        whatFailsWithoutIt:
          'Raw noisy waveforms hide the repeating cycle, making pitch hard to read by eye.',
        practicalQuestion:
          'How do white noise and correlated AR(1) noise change audio autocorrelation and pitch detection?',
        engineeringObjective:
          'Measure sample memory ρ[1] and pull out pitch frequency f₀ = fs / k_p from real audio.',
        selectedTechnique: 'Biased/Unbiased ACF + clickable peak lag-to-Hz converter.',
        techniqueRationale: 'Separates repeating musical cycles from short-range background noise correlation.',
        alternativesAndTradeOffs:
          'Great on steady tones and speech vowels; STFT spectrograms are needed for chirps and fast glides.',
        limitations: 'Assumes one steady pitch over the analyzed segment.',
        proposedImprovements: 'Analyze 30 ms sliding windows when pitch glides over time.',
      },
    },
  },

  inv04: {
    equations: [
      {
        id: 'wiener-khinchin',
        title: '1. From Time Correlation to Frequency Power (Wiener-Khinchin)',
        formula: 'S_xx(f) = sum(R_xx[k] * e^(-j2*pi*f*k/fs)),   S_1sided(f) = 2*(sigma_w^2/fs) / (1 + a^2 - 2a*cos(2*pi*f/fs))',
        latex: String.raw`S_{xx}(f) = \sum_{k=-\infty}^{\infty} R_{xx}[k]\,e^{-j2\pi f k / f_s}, \qquad S_{\text{1-sided}}(f) = \frac{2\,\sigma_w^2 / f_s}{1 + a^2 - 2a\cos\!\left(\frac{2\pi f}{f_s}\right)}`,
        highlightTemplates: {
          fs: String.raw`S_{\text{1-sided}}(f) = \frac{2\,\sigma_w^2 / \textcolor{#22d3ee}{f_s}}{1 + a^2 - 2a\cos\!\left(\frac{2\pi f}{\textcolor{#22d3ee}{f_s}}\right)}`,
          a: String.raw`S_{\text{1-sided}}(f) = \frac{2\,\sigma_w^2 / f_s}{1 + \textcolor{#22d3ee}{a}^2 - 2\textcolor{#22d3ee}{a}\cos\!\left(\frac{2\pi f}{f_s}\right)}`,
          sigmaw: String.raw`S_{\text{1-sided}}(f) = \frac{2\,\textcolor{#22d3ee}{\sigma_w^2} / f_s}{1 + a^2 - 2a\cos\!\left(\frac{2\pi f}{f_s}\right)}`,
        },
        whatItCalculates:
          'Connects time memory directly to frequency power. Noise that changes slowly in time (positive a) puts more power in low frequencies; fast zig-zag noise (negative a) puts more power in high frequencies.',
        whatChangesWhenMoved:
          'When a = 0, cosine vanishes and the noise floor is flat across all frequencies. Raising a tilts the floor strongly upward near 0 Hz.',
        symbols: [
          {
            id: 'fs',
            symbol: 'f_s',
            symbolLatex: String.raw`f_s`,
            meaning: 'Sampling rate (sets max visible frequency fs/2)',
            whenChanged: 'Higher fs widens the frequency axis and spreads noise power across more Hz.',
            unit: 'Hz',
          },
          {
            id: 'a',
            symbol: 'a',
            symbolLatex: String.raw`a`,
            meaning: 'Time correlation strength from AR(1)',
            whenChanged: 'Positive a builds a low-frequency hump; negative a lifts high frequencies.',
            unit: 'ratio',
          },
          {
            id: 'sigmaw',
            symbol: 'σ_w²',
            symbolLatex: String.raw`\sigma_w^2`,
            meaning: 'Fresh noise power added each step',
            whenChanged: 'Raises or lowers the entire noise floor in dB/Hz.',
            unit: 'V²',
          },
        ],
        units: 'V²/Hz (linear) or dB/Hz (log scale)',
        assumptions: 'Signal keeps steady frequency behavior over time; power from negative frequencies is folded onto [0, fs/2].',
        experimentRelation:
          'Draws the green dashed theory line over your measured Welch PSD curves.',
      },
      {
        id: 'welch-psd',
        title: '2. Welch Averaged Power Spectrum (Smoothing Out Noise)',
        formula: 'P_hat(f) = (2 / (K * fs * sum(h[n]^2))) * sum_{m=0}^{K-1} |FFT(x_m * h)|^2',
        latex: String.raw`\hat{P}(f) = \frac{2}{K\,f_s\sum_{n=0}^{N_{\text{seg}}-1} h[n]^2}\sum_{m=0}^{K-1} \left|\text{FFT}\bigl(x_m \cdot h\bigr)\right|^2, \qquad \int_0^{f_s/2} \hat{P}(f)\,df \approx \sigma_x^2`,
        highlightTemplates: {
          K: String.raw`\hat{P}(f) = \frac{2}{\textcolor{#22d3ee}{K}\,f_s\sum h[n]^2}\sum_{m=0}^{\textcolor{#22d3ee}{K}-1} \left|\text{FFT}(x_m \cdot h)\right|^2`,
          hn: String.raw`\hat{P}(f) = \frac{2}{K\,f_s\sum \textcolor{#22d3ee}{h[n]}^2}\sum_{m=0}^{K-1} \left|\text{FFT}(x_m \cdot \textcolor{#22d3ee}{h})\right|^2`,
          df: String.raw`\Delta f = \frac{f_s}{\textcolor{#22d3ee}{N_{\text{seg}}}}, \qquad \int_0^{f_s/2}\hat{P}(f)\,df \approx \sigma_x^2`,
        },
        whatItCalculates:
          'Splits a long recording into K overlapping chunks, tapers each edge with window h[n], and averages their FFT power. Averaging smooths out random floor fuzz while keeping total signal energy exact.',
        whatChangesWhenMoved:
          'Longer chunks (N_seg) give sharper frequency detail (smaller Δf), but create fewer chunks K so the floor looks bumpier.',
        symbols: [
          {
            id: 'K',
            symbol: 'K',
            symbolLatex: String.raw`K`,
            meaning: 'Number of overlapping chunks averaged together',
            whenChanged: 'More chunks K makes the broadband noise floor smoother.',
            unit: 'chunks',
          },
          {
            id: 'hn',
            symbol: 'h[n]',
            symbolLatex: String.raw`h[n]`,
            meaning: 'Window shape (Hann tapers ends smoothly; Rectangular cuts flat)',
            whenChanged: 'Hann stops strong tones from spilling sideways into neighbor bins.',
            unit: 'weights',
          },
          {
            id: 'df',
            symbol: 'Δf',
            symbolLatex: String.raw`\Delta f = f_s / N_{\text{seg}}`,
            meaning: 'Frequency step between adjacent FFT bins',
            whenChanged: 'Smaller Δf separates two closely spaced tones.',
            unit: 'Hz',
          },
        ],
        units: 'Power density V²/Hz (or FS²/Hz); area under curve equals total variance',
        assumptions: 'Signal frequencies do not move wildly from start to end.',
        experimentRelation:
          'Controls every Welch PSD curve, smoothness vs. sharpness trade-off, and total energy check.',
      },
      {
        id: 'amp-vs-psd',
        title: '3. Amplitude Spectrum vs. Power Spectral Density (PSD)',
        formula: '|X_1sided(f)| = (2 / sum(h[n])) * |FFT(x * h)|  [V or FS]   vs   PSD [V^2/Hz]',
        latex: String.raw`|X_{\text{1-sided}}(f)| = \frac{2}{\sum h[n]}\left|\text{FFT}(x \cdot h)\right|\;[\text{V or FS}] \quad \text{vs.} \quad \hat{P}(f)\;[\text{V}^2/\text{Hz}]`,
        highlightTemplates: {
          coh: String.raw`|X_{\text{1-sided}}(f)| = \frac{2}{\textcolor{#22d3ee}{\sum h[n]}}\left|\text{FFT}(x \cdot h)\right|`,
          incoh: String.raw`\hat{P}(f) \propto \frac{1}{\textcolor{#22d3ee}{\sum h[n]^2}}\left|\text{FFT}(x \cdot h)\right|^2`,
        },
        whatItCalculates:
          'Amplitude Spectrum tells you the true height (in Volts or FS) of a pure tone. PSD tells you power per 1 Hz slice so broadband noise reads consistently regardless of FFT length.',
        whatChangesWhenMoved:
          'Doubling FFT length makes pure tone peaks stay at the same height in |X(f)|, while broadband noise drops in |X(f)|—but broadband PSD stays flat and unchanged.',
        symbols: [
          {
            id: 'coh',
            symbol: '∑h[n]',
            symbolLatex: String.raw`\sum h[n]`,
            meaning: 'Coherent window sum (keeps pure tone Volts accurate)',
            whenChanged: 'Used to scale Amplitude Spectrum |X(f)|.',
            unit: 'samples',
          },
          {
            id: 'incoh',
            symbol: '∑h[n]²',
            symbolLatex: String.raw`\sum h[n]^2`,
            meaning: 'Window energy sum (keeps broadband noise power accurate)',
            whenChanged: 'Used to scale Welch PSD per Hertz.',
            unit: 'samples',
          },
        ],
        units: 'Amplitude Spectrum in V or FS; PSD in V²/Hz or FS²/Hz',
        assumptions: 'Use Amplitude Spectrum to read tone strength; use PSD to measure noise floors and band power.',
        experimentRelation:
          'Powers the Amplitude Spectrum vs. Welch PSD toggle and cursor measurements in Wireless and Audio labs.',
      },
    ],
    outputs: [
      {
        metric: 'Welch PSD Level (dB/Hz)',
        whatItMeasures: 'How much signal power sits inside each 1 Hz slice of frequency.',
        formulaSummary: 'P_dB = 10 * log10(P_hat(f))',
        formulaLatex: String.raw`P_{\text{dB}}(f) = 10\log_{10}\!\bigl(\hat{P}(f)\bigr)`,
        units: 'dB/Hz (or V²/Hz)',
        higherMeans: 'Strong tone, interferer spike, or higher background noise in that frequency band.',
        lowerMeans: 'Quiet frequency band.',
        engineeringSignificance: 'Lets engineers measure noise floors accurately without the answer shifting when FFT size changes.',
        limitations: 'Needs enough averaged chunks K to smooth out random up-and-down ripples.',
        companionMetrics: ['Total Band Power (V²)', 'Averaged Chunks (K)', 'ENBW'],
      },
      {
        metric: 'Frequency Step (Δf) & Main-Lobe Width (ENBW)',
        whatItMeasures: 'How close two tones can sit before blurring into one lump.',
        formulaSummary: 'df = fs / N_seg, ENBW = 1.50*df (Hann)',
        formulaLatex: String.raw`\Delta f = \frac{f_s}{N_{\text{seg}}}, \qquad \text{ENBW} = \begin{cases} 1.50\,\Delta f & \text{(Hann)} \\ 1.00\,\Delta f & \text{(Rect)} \end{cases}`,
        units: 'Hz',
        higherMeans: 'Blurry bins—two nearby signals merge into one peak.',
        lowerMeans: 'Sharp frequency detail, though fewer averaged chunks K makes the floor noisier.',
        engineeringSignificance: 'Captures the key resolution-vs-smoothness balance in spectrum analysis.',
        limitations: 'Zero-padding makes curves look smoother visually, but does NOT sharpen true tone separation.',
        companionMetrics: ['Averaged Chunks (K)', 'Window Type'],
      },
      {
        metric: 'Amplitude Spectrum |X(f)| & Receiver SINR',
        whatItMeasures: 'Peak tone height |X(f)| and desired signal power divided by noise + jammer power (SINR).',
        formulaSummary: 'SINR = 10 * log10(P_sig / (P_noise + P_int))',
        formulaLatex: String.raw`\text{SINR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{desired}}}{P_{\text{noise}} + P_{\text{int}}}\right)`,
        units: 'V or FS (|X|); dB (SINR)',
        higherMeans: 'Stronger tone or healthier receiver signal-to-jammer margin.',
        lowerMeans: 'Weak tone or overpowering interference.',
        engineeringSignificance: 'SINR predicts whether the wanted communication signal can survive the interference.',
        limitations: 'Cannot see time-varying pitch sweeps—check STFT spectrogram for chirps and speech.',
        companionMetrics: ['Band Power', 'Spectral Centroid'],
      },
    ],
    methods: [
      {
        id: 'welch-vs-periodogram',
        topic: 'Spectrum Estimator: Single Raw FFT vs. Averaged Welch PSD',
        selectedMethod: 'Welch Averaged Spectrum (50% overlap default)',
        whyChosen:
          'A single raw FFT always has huge random fuzz across noise floors, no matter how many samples you feed it. Welch cuts that fuzz down by averaging K chunks.',
        assumptions: 'The frequencies stay fairly steady across the recording.',
        strengths: 'Makes weak signals and spectral shapes easy to read cleanly above the noise floor.',
        limitations: 'Has slightly wider bins Δf than one giant single FFT of the whole signal.',
        alternatives: [
          {
            name: 'STFT Spectrogram (built-in Audio Lab)',
            whenSuperior: 'Sounds that glide in pitch over time (like chirps or spoken words).',
            tradeOffs: 'Shows frequency vs. time as a heatmap instead of a high-precision dB/Hz line.',
          },
          {
            name: 'Multitaper PSD (Slepian)',
            whenSuperior: 'Very short recordings where splitting into chunks loses too much detail.',
            tradeOffs: 'More complex math and fixed bandwidth parameters.',
          },
        ],
      },
      {
        id: 'hann-vs-rect',
        topic: 'Window Taper: Hann vs. Rectangular',
        selectedMethod: 'Interactive Hann (default) vs. Rectangular window',
        whyChosen:
          'Rectangular cuts the edges abruptly, spilling strong tone power sideways into neighbor bins ("spectral leakage"). Hann fades edges smoothly to zero, hiding those side skirts.',
        assumptions: 'Interferer frequencies rarely land on an exact FFT grid line.',
        strengths: 'Hann stops a loud interferer from burying a weaker neighbor signal.',
        limitations: 'Hann makes the main peak slightly wider (1.5×) than Rectangular.',
        alternatives: [
          {
            name: 'Blackman-Harris / Flat-Top Window',
            whenSuperior: 'Detecting tiny tones right next to massive spurs, or reading exact tone voltage.',
            tradeOffs: 'Wider main peaks blur closely spaced signals.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Two nearby tones blur into a single wide hump',
        detectionSignature: 'Combined hump is wider than the gap |f₂ − f₁| between tones.',
        rootCause: 'Segment length N_seg is too short, making bin spacing Δf = fs / N_seg larger than the gap.',
        correctiveAction: 'Increase N_seg (e.g., 256 → 512 or 1024) so ENBW is smaller than half the gap.',
        alternativeMethod: 'Parametric AR / MUSIC frequency tracker',
        alternativeTradeOff: 'Separates ultra-close tones on short data, but loses accurate noise-floor levels.',
      },
      {
        problem: 'A strong interferer lifts the whole floor around it like a wide tent',
        detectionSignature: 'Wide sloping skirts spreading hundreds of Hz away from one sharp tone peak.',
        rootCause: 'Rectangular window leakage from an off-bin tone.',
        correctiveAction: 'Switch Window to Hann with at least 50% overlap.',
        alternativeMethod: 'Digital notch filter tuned to the interferer peak',
        alternativeTradeOff: 'Deletes the interferer cleanly, but also cuts any wanted signal sitting at that exact Hz.',
      },
    ],
    applicationBriefs: {
      wireless: {
        key: 'wireless',
        title: 'Wireless Interference Spectrum Analyzer (Baseband/IF)',
        context:
          'Radio receivers listen for a wanted communication band while other transmitters and colored circuit noise share the air.',
        whatFailsWithoutIt:
          'In a time-domain oscilloscope plot, an interferer and a wanted signal mash into one messy squiggle—you cannot tell what frequency is jamming you.',
        practicalQuestion:
          'How do colored noise and narrowband jammers lower receiver SINR, and how do Welch PSD and window tapers help spot them?',
        engineeringObjective:
          'Find hidden interferer frequencies, uncover weak desired signals buried under window leakage, and measure SINR.',
        selectedTechnique: 'Welch PSD (Hann vs. Rectangular) + power budget meter + SINR calculation.',
        techniqueRationale: 'Turns messy time waves into clear frequency spikes and smooth noise floors.',
        alternativesAndTradeOffs:
          'Welch beats single raw FFTs on noisy floors; Hann beats Rectangular for seeing weak signals near strong jammers.',
        limitations: 'Simplified baseband model—excludes antenna gain, hardware amplifier clipping, and multipath echo.',
        proposedImprovements: 'Place a narrow notch filter at the peak frequency found by Welch PSD.',
      },
      audio: {
        key: 'audio',
        title: 'Audio Frequency & Spectrogram Lab',
        context:
          'Real audio mixes steady musical harmonics, moving voice formants, sweeps, hiss, and power-line hum.',
        whatFailsWithoutIt:
          'Using only one graph misses half the story: Welch smears moving chirps flat, while single FFTs make hiss floors jitter wildly.',
        practicalQuestion:
          'When should an engineer use Amplitude Spectrum, Welch PSD, or an STFT Spectrogram?',
        engineeringObjective:
          'Compare Condition A and B across sound playback, Welch PSD, Amplitude |X(f)|, band power, and STFT spectrograms.',
        selectedTechnique: 'Synchronized Welch PSD + Amplitude Spectrum + STFT Spectrogram.',
        techniqueRationale: 'Matches the right frequency tool to steady tones, noise floors, or changing sweeps.',
        alternativesAndTradeOffs:
          'Hann prevents leakage skirts; Rectangular gives tighter peaks; STFT shows time-varying chirps.',
        limitations: 'Stationary Welch PSD blurs chirps; STFT trades time sharpness for frequency sharpness.',
        proposedImprovements: 'Use STFT spectrograms whenever sounds sweep or speak over time.',
      },
    },
  },

  inv05: {
    equations: [
      {
        id: 'awgn-noise-cal',
        title: '1. Wireless AWGN Channel Noise Strength',
        formula: 'r_k = s_k + n_k,   sigma^2 = 1 / (2 * 10^(EbN0_dB / 10))',
        latex: String.raw`r_k = s_k + n_k, \qquad n_k \sim \mathcal{N}\!\left(0, \frac{N_0}{2}\right), \qquad \sigma^2 = \frac{1}{2 \cdot 10^{(E_b/N_0)_{\text{dB}} / 10}}`,
        highlightTemplates: {
          sk: String.raw`r_k = \textcolor{#22d3ee}{s_k} + n_k`,
          ebn0: String.raw`\sigma^2 = \frac{1}{2 \cdot 10^{\textcolor{#22d3ee}{(E_b/N_0)_{\text{dB}}} / 10}}`,
          sigma2: String.raw`\textcolor{#22d3ee}{\sigma^2} = \frac{1}{2 \cdot 10^{(E_b/N_0)_{\text{dB}} / 10}}`,
        },
        whatItCalculates:
          'Sets how strongly random channel noise kicks each transmitted symbol based on Signal-to-Noise Ratio (Eb/N0 in dB).',
        whatChangesWhenMoved:
          'Every +3 dB boost in Eb/N0 cuts channel noise variance σ² in half, shrinking constellation clouds tightly around their targets.',
        symbols: [
          {
            id: 'sk',
            symbol: 's_k',
            symbolLatex: String.raw`s_k`,
            meaning: 'Clean sent symbol (±1 for BPSK, (±1, ±1) for QPSK)',
            whenChanged: 'QPSK packs 2 bits into each symbol while keeping the same bit energy.',
            unit: 'amplitude',
          },
          {
            id: 'ebn0',
            symbol: 'Eb / N0',
            symbolLatex: String.raw`E_b / N_0`,
            meaning: 'Energy per bit compared to noise power (in dB)',
            whenChanged: 'Raising Eb/N0 dramatically cleans up received bits and images.',
            unit: 'dB',
          },
          {
            id: 'sigma2',
            symbol: 'σ²',
            symbolLatex: String.raw`\sigma^2`,
            meaning: 'Random noise variance on each I and Q axis',
            whenChanged: 'Larger σ² pushes dots past the 0 boundary, flipping bits.',
            unit: 'power',
          },
        ],
        units: 'Dimensionless normalized energy; SNR in dB',
        assumptions: 'Assumes clean carrier timing sync and plain memoryless Gaussian noise.',
        experimentRelation:
          'Controls how wide the constellation dot clouds scatter and how jittery the received carrier wave looks.',
      },
      {
        id: 'theoretical-ber',
        title: '2. Theoretical Bit Error Rate (BPSK & Gray-QPSK)',
        formula: 'P_b = Q(sqrt(2*Eb/N0)) = 0.5*erfc(sqrt(Eb/N0)),   P_s(QPSK) ≈ 2*P_b',
        latex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right) = \frac{1}{2}\,\text{erfc}\!\left(\sqrt{\frac{E_b}{N_0}}\right), \qquad P_s(\text{QPSK}) = 1 - (1 - P_b)^2 \approx 2P_b`,
        highlightTemplates: {
          Pb: String.raw`\textcolor{#22d3ee}{P_b} = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right) = \frac{1}{2}\,\text{erfc}\!\left(\sqrt{\frac{E_b}{N_0}}\right)`,
          Ps: String.raw`\textcolor{#22d3ee}{P_s(\text{QPSK})} = 1 - (1 - P_b)^2 \approx 2P_b`,
        },
        whatItCalculates:
          'Gives the exact odds that Gaussian noise kicks a symbol across the zero decision line and flips a 0 into a 1 (or 1 into a 0).',
        whatChangesWhenMoved:
          'Because the bell-curve tail drops super fast, going from 2 dB to 8 dB slashes bit errors by roughly 200× (from ~3.8% down to ~0.019%).',
        symbols: [
          {
            id: 'Pb',
            symbol: 'P_b',
            symbolLatex: String.raw`P_b`,
            meaning: 'Expected bit error probability',
            whenChanged: 'Identical for both BPSK and Gray-coded QPSK at the same Eb/N0!',
            unit: 'probability',
          },
          {
            id: 'Ps',
            symbol: 'P_s',
            symbolLatex: String.raw`P_s`,
            meaning: 'Expected symbol error probability',
            whenChanged: 'Roughly double P_b for QPSK because each symbol carries 2 independent axes (I and Q).',
            unit: 'probability',
          },
        ],
        units: 'Probability from 0 to 0.5 (shown on log₁₀ waterfall curve)',
        assumptions: 'Uses Gray coding on QPSK so neighbor quadrants only differ by 1 bit instead of 2.',
        experimentRelation:
          'Draws the green theoretical BER curve and benchmarks your actual simulated error rate.',
      },
      {
        id: 'pcm-image-mse',
        title: '3. Why Pixel Bit Errors Cause Giant Color Speckles',
        formula: 'I_rx = sum_{b=0}^7 r_b * 2^(7-b),   E[MSE] ≈ 21,845 * P_b',
        latex: String.raw`I_{\text{rx}} = \sum_{b=0}^{7} r_b \, 2^{7-b}, \qquad \mathbb{E}[\text{MSE}_{\text{channel}}] \approx P_b \sum_{k=0}^{7} 2^{2k} = 21{,}845 \cdot P_b`,
        highlightTemplates: {
          rb: String.raw`I_{\text{rx}} = \sum_{b=0}^{7} \textcolor{#22d3ee}{r_b} \, 2^{7-b}`,
          weight: String.raw`\mathbb{E}[\text{MSE}_{\text{channel}}] \approx P_b \sum_{k=0}^{7} \textcolor{#22d3ee}{2^{2k}} = \textcolor{#22d3ee}{21{,}845} \cdot P_b`,
        },
        whatItCalculates:
          'Converts 8 received channel bits back into a pixel brightness (0–255). Shows why flipping the most significant bit (MSB, weight 128) causes huge visual MSE.',
        whatChangesWhenMoved:
          'Even a tiny 1% BER creates MSE ≈ 218 (PSNR drops near 24.7 dB) and splatters bright wrong-colored speckles across images and videos.',
        symbols: [
          {
            id: 'rb',
            symbol: 'r_b',
            symbolLatex: String.raw`r_b`,
            meaning: 'Recovered bit (from MSB weight 128 down to LSB weight 1)',
            whenChanged: 'Flipping bit 7 changes brightness by 128 levels; flipping bit 0 changes it by only 1.',
            unit: 'bit {0,1}',
          },
          {
            id: 'weight',
            symbol: '21,845',
            symbolLatex: String.raw`21{,}845`,
            meaning: 'Sum of squared bit weights (128² + 64² + ... + 1²)',
            whenChanged: 'Multiplies raw bit error rate P_b into pixel distortion MSE.',
            unit: 'levels²',
          },
        ],
        units: 'MSE in pixel levels²; PSNR = 10 log₁₀(255² / MSE) in dB',
        assumptions: 'Raw uncoded RGB bytes sent directly without compression or Error Correction Codes (FEC).',
        experimentRelation:
          'Explains why low SNR creates vivid salt-and-pepper speckles in the Image and Video Transmission tabs.',
      },
    ],
    outputs: [
      {
        metric: 'Observed BER & Finite Sample Limit',
        whatItMeasures: 'Fraction of received bits that got flipped (bit errors ÷ total bits).',
        formulaSummary: 'BER = N_errors / N_bits',
        formulaLatex: String.raw`\text{BER}_{\text{obs}} = \frac{N_{\text{errors}}}{N_{\text{bits}}}`,
        units: 'Ratio (0 to 0.5)',
        higherMeans: 'Unreliable wireless link with broken bits and garbled pixels.',
        lowerMeans: 'Reliable link; 0 errors in 2,000 bits only proves BER < 1/2000, not literally zero.',
        engineeringSignificance: 'The #1 reliability metric for any digital radio or wired link.',
        limitations: 'You need at least N ≥ 10 / P_b bits to catch rare errors reliably.',
        companionMetrics: ['Theoretical P_b', 'Bit Error Count', 'RMS EVM %'],
      },
      {
        metric: 'Constellation Spread (RMS EVM %) & SER',
        whatItMeasures: 'How far received I/Q dots scatter away from ideal target corners, in percent.',
        formulaSummary: 'EVM = sqrt(mean(|r - s|^2)) * 100%',
        formulaLatex: String.raw`\text{RMS EVM} = \sqrt{\frac{\mathbb{E}[|r - s|^2]}{\mathbb{E}[|s|^2]}} \times 100\%`,
        units: '% (EVM), ratio (SER)',
        higherMeans: 'Wide messy clouds spilling over the decision lines.',
        lowerMeans: 'Tight neat clusters parked cleanly inside each quadrant.',
        engineeringSignificance: 'Shows link health early, even when bit errors have not happened yet.',
        limitations: 'EVM shrinks steadily with SNR, while BER plunges exponentially.',
        companionMetrics: ['Noise Power Pn', 'Eb/N0 (dB)'],
      },
      {
        metric: 'Reconstructed Media PSNR & Broken Pixels',
        whatItMeasures: 'Image/Video clarity score (dB) and how many pixels had at least one flipped bit.',
        formulaSummary: 'PSNR = 10 * log10(255^2 / MSE)',
        formulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
        units: 'dB (PSNR), pixels',
        higherMeans: 'High PSNR = faithful picture; high broken pixels = snowy speckles.',
        lowerMeans: 'Low PSNR = severe RGB speckles.',
        engineeringSignificance: 'Shows exactly how radio link SNR translates into user-visible media quality.',
        limitations: 'Raw uncompressed RGB shows speckles gracefully; compressed MP4/JPEG can freeze whole frames on 1 header flip.',
        companionMetrics: ['Total Bit Errors', 'Frame-by-Frame PSNR Chart'],
      },
    ],
    methods: [
      {
        id: 'bpsk-vs-qpsk',
        topic: 'Modulation Choice: BPSK vs. Gray-Coded QPSK',
        selectedMethod: 'Coherent BPSK (1 bit/symbol) vs. Gray-Coded QPSK (2 bits/symbol)',
        whyChosen:
          'Demonstrates a cool engineering win: Gray-QPSK sends twice as many bits per second while keeping the exact same BER at equal energy per bit (Eb/N0)!',
        assumptions: 'Clean phase lock so the I and Q channels do not mix into each other.',
        strengths: 'BPSK is dead simple and tolerant of phase wobble; QPSK doubles speed for free when Eb/N0 is matched.',
        limitations: 'Even denser modes like 16-QAM or 64-QAM send more bits per symbol, but need much higher SNR.',
        alternatives: [
          {
            name: '16-QAM / 64-QAM',
            whenSuperior: 'Clean high-SNR Wi-Fi / 5G links (> 16 dB) needing high data speed.',
            tradeOffs: 'Crashes quickly if noise rises or phase drifts.',
          },
        ],
      },
      {
        id: 'uncoded-vs-fec',
        topic: 'Protection: Uncoded Raw Link vs. Forward Error Correction (FEC, Conceptual)',
        selectedMethod: 'Uncoded Reference Simulator (Conceptual FEC comparison noted)',
        whyChosen:
          'Keeping this simulator uncoded exposes pure channel noise physics and matches the exact Q-function waterfall without hiding errors.',
        assumptions: 'Hard-decision bit slicing with zero parity check bits.',
        strengths: 'Shows raw MSB speckle damage cleanly so students see why coding is essential.',
        limitations: 'Uncoded links suffer 1–4% bit errors at 2–5 dB SNR, which breaks real video codecs.',
        alternatives: [
          {
            name: 'LDPC / Convolutional FEC (Conceptual)',
            whenSuperior: 'Virtually all real Wi-Fi, 4G/5G, and satellite radios operating at 2–8 dB SNR.',
            tradeOffs: 'Adds extra parity bits (slower net data rate) and encoder/decoder delay.',
          },
        ],
      },
    ],
    troubleshooting: [
      {
        problem: 'Simulated BER shows 0.000 at 10 dB SNR, making the link look 100% error-free',
        detectionSignature: 'Bit errors = 0 over 2,000 bits, even though theoretical P_b is ~3.9e-6.',
        rootCause: '2,000 bits is too short to catch an error that only happens 1 time in 258,000 bits.',
        correctiveAction: 'Read the empirical upper bound (< 1/N) alongside theoretical P_b, or raise frame size to 10,000+ bits.',
        alternativeMethod: 'Analytical Q-function curve',
        alternativeTradeOff: 'Predicts rare error rates like 10⁻⁶ instantly without simulating millions of bits.',
      },
      {
        problem: 'Images or videos show bright neon speckles even at just 1% BER',
        detectionSignature: 'Scattered wrong-color dots even though 99% of bits arrived fine.',
        rootCause: 'Flipping the top pixel bits (weights 128 or 64) causes huge color jumps.',
        correctiveAction: 'Raise channel SNR above 8 dB, or protect top pixel bits with error correction (FEC).',
        alternativeMethod: 'Forward Error Correction (FEC) + Interleaving',
        alternativeTradeOff: 'Fixes bursts of errors at low SNR, trading a bit of extra parity overhead.',
      },
    ],
    applicationBriefs: {
      comm: {
        key: 'comm',
        title: 'Digital Communication Link Simulator (BPSK / Gray-QPSK)',
        context:
          'Every wireless phone, Wi-Fi router, and satellite turns 0s and 1s into radio symbol patterns that get battered by channel noise on the way to the receiver.',
        whatFailsWithoutIt:
          'Sending bits without measuring SNR, constellation scatter, and modulation limits causes sudden link dropouts or wasted transmit power.',
        practicalQuestion:
          'How do channel SNR (Eb/N0) and modulation (BPSK vs. Gray-QPSK) control constellation scatter, EVM, and bit errors?',
        engineeringObjective:
          'Trace a signal through Source → Modulator → AWGN Channel → Demodulator → Recovered Bits and check BER vs. theory.',
        selectedTechnique: 'Seeded coherent BPSK and Gray-coded QPSK simulation with analytical Q-function benchmark.',
        techniqueRationale: 'Lets you inspect every stage—waveform, I/Q constellation, bit flips, and waterfall curve—in one place.',
        alternativesAndTradeOffs:
          'Gray-QPSK doubles throughput vs. BPSK at equal Eb/N0; higher QAM modes push speed further at high SNR cost.',
        limitations: 'Baseband uncoded model with perfect timing sync and plain AWGN (no multipath echo or FEC).',
        proposedImprovements: 'Add error-correcting codes (like Hamming or LDPC) when SNR drops below 6 dB.',
      },
      image: {
        key: 'image',
        title: 'Image Bitstream Transmission Lab (AWGN)',
        context:
          'Sending pictures over noisy radio links turns invisible channel bit errors into visible pixel corruption.',
        whatFailsWithoutIt:
          'Looking at abstract BER percentages like 1% sounds harmless—until you see how 1% uncoded bit flips wreck pixel colors.',
        practicalQuestion:
          'Why do small bit error rates on raw RGB bytes create huge bright speckles in transmitted images?',
        engineeringObjective:
          'Send real 64×64 RGB pixel bitstreams across seeded AWGN and inspect reconstructed pictures and pixel difference maps.',
        selectedTechnique: '24-bit-per-pixel MSB-first serialization → BPSK/QPSK AWGN → image reconstruction.',
        techniqueRationale: 'Connects radio BER directly to visual MSE, PSNR, and bright MSB pixel artifacts.',
        alternativesAndTradeOffs:
          'Uncoded pixels show isolated speckles; real compressed JPEGs break completely if headers get corrupted.',
        limitations: 'Sized at 64×64 RGB for fast live updates; excludes JPEG compression and FEC.',
        proposedImprovements: 'Protect high-weight MSB bits with Error Correction Coding (Unequal Error Protection).',
      },
      video: {
        key: 'video',
        title: 'Video Frame Sequence Transmission Lab (AWGN)',
        context:
          'Streaming live video over noisy wireless links causes changing frame-by-frame speckles as random noise fluctuates.',
        whatFailsWithoutIt:
          'Checking only one static frame hides how link quality bounces up and down from frame to frame.',
        practicalQuestion:
          'How does channel SNR shape aggregate BER, frame-by-frame PSNR stability, and animated playback across a video clip?',
        engineeringObjective:
          'Send a 24-frame sequence through two independent wireless conditions and compare synchronized video playback and PSNR timelines.',
        selectedTechnique: 'Per-frame seeded AWGN bitstream transmission + dual synchronized video player.',
        techniqueRationale: 'Isolates random wireless noise effects cleanly per frame without codec crashes.',
        alternativesAndTradeOffs:
          'Frame-independent raw pixels degrade gently; real H.264 streams need FEC + retransmission to prevent smeared frames.',
        limitations: 'Up to 24 frames at 48×36 RGB for instant browser playback.',
        proposedImprovements: 'Add FEC and packet retransmission for stable wireless video.',
      },
    },
  },
};
