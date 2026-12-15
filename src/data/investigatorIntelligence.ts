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

export interface SolutionComparisonItem {
  option: string;
  pros: string;
  cons: string;
}

export interface AudienceQuestionSpec {
  id: string;
  category: string;
  question: string;
  answer: string;
  formulaLatex?: string;
}

export interface LiveOutputEvidenceItem {
  metric: string;
  measuredValue: string;
  whatItMeasures: string;
  whatChangedAndWhy: string;
  engineeringMeaning: string;
}

export interface ResultsEvidenceData {
  items: LiveOutputEvidenceItem[];
  canConclude: string[];
  cannotConclude: string[];
}

export interface FinalInvestigationAnswerData {
  question: string;
  whatWeDid: string;
  whatWeObserved: string;
  whyItHappened: string;
  whatResultsMean: string;
  recommendation: string;
  limitations: string;
  finalConclusion: string;
  supportingFormulaLatex?: string;
  supportingFormulaCaption?: string;
}

export interface ApplicationBriefSpec {
  key: string;
  title: string;
  context: string;
  whyImportant: string;
  whereUsed: string;
  whatFailsWithoutIt: string;
  practicalQuestion: string;
  whatWeWantToDiscover: string;
  whySelectedApplication: string;
  engineeringObjective: string;
  selectedTechnique: string;
  techniqueRationale: string;
  whyNotAlternatives: string;
  whenAlternativesBetter: string;
  alternativesAndTradeOffs: string;
  keyFormulaLatex: string;
  keyFormulaCaption: string;
  limitations: string;
  proposedImprovements: string;
  solutionComparison: SolutionComparisonItem[];
  audienceQuestions: AudienceQuestionSpec[];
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
        title: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        context:
          'Electronic amplifiers, front-end transducers, and data-acquisition boards measure tiny millivolt waveforms. Thermal agitation in resistors, steady DC zero-offset, quantization steps, and slow drift always disturb the true measurement.',
        whyImportant:
          'Even a tiny 0.3 mV error can trigger false threshold alarms, distort peak amplitude measurements, or hide weak signal changes if engineers do not separate bias, random spread, and rare outliers.',
        whereUsed:
          'Synthetic teaching model representing analog sensor front-ends in ECG/EEG telemetry amplifiers, wearable pulse sensors, bridge transducers, and laboratory data acquisition boards (non-clinical).',
        whatFailsWithoutIt:
          'Without separating steady offset from random noise and distribution tails, an engineer can waste time taking more samples when the real problem is DC calibration—or miss rare Gaussian spikes that cross safety limits.',
        practicalQuestion:
          'How do bell-curve outliers, bounded Uniform limits, steady offset bias, and sample-to-sample correlation change sensor reliability and RMSE?',
        whatWeWantToDiscover:
          'Which error type dominates total sensor error (RMSE), why Gaussian and Uniform noise behave differently at equal variance, and how offset removal vs. noise reduction restores measurement accuracy.',
        whySelectedApplication:
          'This sensor setup directly brings Investigation 01 concepts to life: identical variance does not guarantee identical peak spikes, different random seeds produce distinct paths from the same statistical law, and steady DC bias plus AR(1) correlation both limit averaging accuracy.',
        engineeringObjective:
          'Measure systematic offset vs. random spread and check whether noise spikes cross expected limits (synthetic test waveform only, never real patient data or clinical diagnosis).',
        selectedTechnique:
          'Seeded additive signal + DC offset + noise model comparing Gaussian vs. Uniform (at equal σ) or Seed A vs. Seed B with live RMSE, SNR, histogram, and peak-spike meters.',
        techniqueRationale:
          'Isolates one random noise factor at a time—distribution tail shape, calibration bias, or AR(1) sample correlation—and compares its exact numeric effect against a known clean reference.',
        whyNotAlternatives:
          'We did not use a black-box neural denoiser or clinical ECG classifier because they hide the statistical error breakdown (μ² vs σ²) and risk giving a false impression of clinical validation.',
        whenAlternativesBetter:
          'Use Welch PSD and bandpass/notch filtering (Inv 04) when noise sits in a specific frequency band such as 50/60 Hz mains hum, or adaptive filtering when motion artifacts overlap the signal.',
        alternativesAndTradeOffs:
          'Gaussian captures realistic electronic hiss and rare spikes; Uniform models bounded digital rounding.',
        keyFormulaLatex: String.raw`\text{RMSE} = \sqrt{b_{\text{offset}}^2 + \sigma^2}, \qquad |w_{\text{Uniform}}[n]| \le \sqrt{3}\,\sigma`,
        keyFormulaCaption:
          'Total sensor error combines steady offset (b_offset) and random jitter (σ); Uniform noise never crosses ±√3·σ whereas Gaussian noise can.',
        limitations:
          'Synthetic 100 Hz educational test wave only—never reads real patient telemetry, excludes 50/60 Hz powerline hum and electrode motion, and is NOT a clinical medical device.',
        proposedImprovements:
          'Calibrate out steady DC offset first, lower front-end thermal noise or average multiple clean cycles, and inspect frequency bands when noise is colored.',
        solutionComparison: [
          {
            option: 'Zero-Offset Calibration (Remove DC Bias)',
            pros: 'Eliminates μ² error on every sample immediately without blurring fast waveform peaks.',
            cons: 'Does not shrink random jitter σ or rare Gaussian outlier spikes.',
          },
          {
            option: 'Hardware Quieting / Low-Noise Front-End (Lower σ)',
            pros: 'Shrinks both average RMSE and maximum peak spikes while preserving true signal bandwidth.',
            cons: 'Costs higher-grade components or power; cannot remove a steady zero-offset on its own.',
          },
          {
            option: 'Time Averaging / Moving Filter',
            pros: 'Reduces random jitter roughly by 1/√N when noise is uncorrelated white noise.',
            cons: 'Much slower to shrink correlated AR(1) drift (limited by effective sample size) and blurs sharp signal peaks.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv1-med-q1',
            category: 'Noise Physics',
            question: 'Why does sensor noise occur in real measurement electronics?',
            answer:
              'Tiny random electron motion in resistors and amplifiers creates Gaussian thermal noise, digital rounding in ADCs adds bounded Uniform quantization noise, temperature shifts create steady DC offsets, and slow component drift creates correlated AR(1) fluctuations.',
          },
          {
            id: 'inv1-med-q2',
            category: 'Distribution Shape',
            question: 'Why do Gaussian and Uniform noise behave differently when they have the exact same variance?',
            answer:
              'Variance only measures average squared spread. Uniform noise is strictly trapped inside ±√3·σ (never crossing 1.732·σ), whereas Gaussian noise has infinite bell-curve tails that produce occasional spikes past 2·σ or 3·σ.',
            formulaLatex: String.raw`\sigma_U^2 = \sigma_G^2 = \sigma^2 \quad \text{but} \quad \max|w_U| \le \sqrt{3}\,\sigma < \max|w_G|`,
          },
          {
            id: 'inv1-med-q3',
            category: 'Offset vs Random Noise',
            question: 'Why does taking more samples NOT fix a steady DC offset?',
            answer:
              'Every sample carries the same bias b_offset in the same direction, so averaging N samples still gives b_offset. You must calibrate or subtract the DC offset first before averaging random noise.',
            formulaLatex: String.raw`\text{RMSE} = \sqrt{b_{\text{offset}}^2 + \sigma^2}`,
          },
          {
            id: 'inv1-med-q4',
            category: 'Correlation',
            question: 'What changes when sensor noise becomes correlated AR(1) instead of white?',
            answer:
              'Successive readings stay partially tied to earlier readings, so errors linger in smooth waves instead of canceling quickly. That lowers the effective independent sample count and slows down simple averaging.',
            formulaLatex: String.raw`N_{\text{eff}} \approx N\,\frac{1-a}{1+a}`,
          },
          {
            id: 'inv1-med-q5',
            category: 'Validation',
            question: 'How does your simulation prove an improvement works?',
            answer:
              'In the workbench problem scenario, clearing the +0.35 mV offset immediately cuts the bias term from RMSE, and reducing sensor σ drops total RMSE and peak spikes side-by-side in the live Before/After verification panel.',
          },
          {
            id: 'inv1-med-q6',
            category: 'Clinical Scope',
            question: 'Can this tool be used to screen or diagnose real patient sensor data?',
            answer:
              'No. It is strictly a synthetic 100 Hz teaching simulation designed to demonstrate statistical noise modeling, RMSE, and SNR—it has no clinical calibration, regulatory validation, or patient interface.',
          },
        ],
      },
      audio: {
        key: 'audio',
        title: 'Audio & Speech-Like Signal Generation Lab',
        context:
          'Synthesizing clean harmonic tones, multi-formant speech-like vowels, frequency chirps, and controlled noise lets engineers test how broadband hiss (Gaussian), bounded dither (Uniform), DC bias, and low-frequency rumble (AR(1)) disturb audio systems.',
        whyImportant:
          'Audio engineers cannot judge sound quality from a single loudness number alone: signal frequency, signal amplitude, noise shape, and random seed all change waveform headroom, spectral clarity, and what a listener hears.',
        whereUsed:
          'Speech synthesis benchmarks, audio recording chains, voice-call noise suppression testing, studio gain staging, and ADC dithering verification.',
        whatFailsWithoutIt:
          'Listening without adjusting source frequency/amplitude alongside time waveforms, noise histograms, and spectrograms hides steady DC shifts, rare Gaussian clipping peaks, and low-frequency rumble.',
        practicalQuestion:
          'How do signal type, fundamental frequency, amplitude, noise shape, and random seed alter synthesized audio waveforms, SNR, and perceived quality?',
        whatWeWantToDiscover:
          'How noise distribution and time correlation shape both measured SNR/peak headroom and what a listener actually hears in clean vs. noisy playback.',
        whySelectedApplication:
          'Audio turns abstract 1D statistics into something an audience can both see and hear live: identical variance sounds completely different between white hiss and AR(1) rumble, while DC shifts reduce usable headroom.',
        engineeringObjective:
          'Generate harmonic, speech-like formant, or chirp audio at tunable frequency and amplitude, then audition clean vs. noisy tracks alongside SNR, histogram fit, and STFT spectrogram floors.',
        selectedTechnique:
          'Seeded audio & formant synthesizer + sample-by-sample noise injection paired with Web Audio playback, PDF histogram overlay, and STFT spectrogram.',
        techniqueRationale:
          'Allows exact controlled A/B comparison without altering the original reference clip, connecting statistical parameters directly to perceptual sound and spectrogram color.',
        whyNotAlternatives:
          'We did not use compressed MP3 perceptual codecs or opaque AI denoisers because psychoacoustic bit-allocation would mask the true Gaussian vs. Uniform and white vs. AR(1) noise physics.',
        whenAlternativesBetter:
          'Use Welch PSD (Inv 04) when you need high-precision steady dB/Hz noise floor measurements, or autocorrelation (Inv 03) when estimating musical pitch.',
        alternativesAndTradeOffs:
          'Uniform dither avoids harsh Gaussian clicks at the same noise power, while AR(1) concentrates power in low frequencies instead of uniform hiss.',
        keyFormulaLatex: String.raw`\text{SNR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{clean}}}{\mu_{\text{noise}}^2 + \sigma_{\text{noise}}^2}\right)`,
        keyFormulaCaption:
          'Total added noise power equals DC shift squared plus noise variance, directly lowering audio SNR.',
        limitations:
          'Mono audio capped at 8 s / 24 kHz; does not model human psychoacoustic masking curves or stereo room acoustics.',
        proposedImprovements:
          'Remove DC offset with a zero-calibration/high-pass block and reduce noise floor σ so harmonics stand clearly above the spectrogram floor.',
        solutionComparison: [
          {
            option: 'Remove DC Offset (Center at 0.0 FS)',
            pros: 'Eliminates wasted low-frequency energy and prevents asymmetric waveform clipping.',
            cons: 'Does not reduce audible broadband hiss or rumble.',
          },
          {
            option: 'Lower Input Noise Gain (Reduce σ)',
            pros: 'Directly improves audio SNR and clears the STFT spectrogram background.',
            cons: 'Requires cleaner preamp gain or quieter environment; residual hiss may remain.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv1-aud-q1',
            category: 'Perceptual Audio',
            question: 'Why do white noise and AR(1) noise sound different even when they have the exact same SNR?',
            answer:
              'SNR only compares total power. White noise spreads power evenly across all frequencies (sounding like bright hiss), whereas positive AR(1) correlation concentrates power in low frequencies (sounding like dark bass rumble).',
          },
          {
            id: 'inv1-aud-q2',
            category: 'Clipping & Peaks',
            question: 'Why does Gaussian noise risk occasional audio clicks or clipping more than Uniform noise at the same σ?',
            answer:
              'Gaussian noise has unbounded tails and occasionally spikes past ±3·σ, whereas Uniform noise never exceeds ±√3·σ.',
          },
          {
            id: 'inv1-aud-q3',
            category: 'Reproducibility',
            question: 'Why does changing only the random seed still change the exact waveform?',
            answer:
              'A random seed initializes the PRNG sequence. Changing the seed generates an independent noise path with the same statistical mean, variance, and histogram, not identical point-by-point values.',
          },
        ],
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
          'Factory ovens, reactors, and chemical tanks rely on temperature probes whose random electrical jitter rides constantly on top of the true process temperature.',
        whyImportant:
          'Wrong averaging choices hurt operations in both directions: short noisy windows trigger expensive false shutdown alarms, while overly long windows delay detecting real overheating until equipment or product quality is damaged.',
        whereUsed:
          'Industrial process loops, HVAC thermal chambers, semiconductor curing ovens, and statistical quality-control alarm monitors (synthetic teaching simulation).',
        whatFailsWithoutIt:
          'Without checking standard error convergence (1/√N) alongside sample variance (s²) and histograms, operators either chase random noise spikes as faults or miss genuine drift hidden inside a large average.',
        practicalQuestion:
          'How many samples N should an engineer average to stabilize noisy temperature readings without hiding real temperature drift or sudden overheating?',
        whatWeWantToDiscover:
          'How averaging shrinks random jitter at 1/√N during steady operation, why Bessel N−1 correction matters on short windows, and how real faults break stationary variance.',
        whySelectedApplication:
          'Process temperature monitoring directly demonstrates Investigation 02 principles: finite-window mean convergence, unbiased variance estimation, histogram shape inspection, and the speed-vs-noise trade-off.',
        engineeringObjective:
          'Compare short vs. long averaging windows and steady vs. faulty thermal regimes using standard error, unbiased variance, histograms, and alarm exceedance counts.',
        selectedTechnique:
          'Dual-window / dual-regime comparison measuring sample mean, SE = σ/√N, Bessel-corrected variance s², exceedance count, and PDF-overlaid histograms.',
        techniqueRationale:
          'Exposes both the clean 1/√N noise-reduction curve in steady state and the unmistakable jump in s² and bimodal histograms whenever real drift or a step change occurs.',
        whyNotAlternatives:
          'We did not rely only on a static alarm threshold on raw points because single noisy samples falsely cross thresholds constantly, nor on heavy black-box smoothing that hides physical spread.',
        whenAlternativesBetter:
          'Use an exponentially weighted moving average (EWMA) or CUSUM sequential detector in real factories when you need fast online step-change alerts with low false-alarm delay.',
        alternativesAndTradeOffs:
          'Long windows cut random SE by 1/√N in steady runs; short windows catch sudden jumps faster.',
        keyFormulaLatex: String.raw`\text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}, \qquad s^2 = \frac{1}{N - 1}\sum_{n=0}^{N-1}(x[n] - \bar{x})^2`,
        keyFormulaCaption:
          'Cutting random average wobble in half requires 4× more samples; dividing by N−1 keeps short-window variance unbiased.',
        limitations:
          'Synthetic sensor time-series only—does not model thermocouple thermal lag, heat-transfer physics, or closed-loop PID controller dynamics.',
        proposedImprovements:
          'Pair a long steady baseline average with a fast short-window or CUSUM alarm check so steady readings stay calm while sudden temperature jumps trigger immediately.',
        solutionComparison: [
          {
            option: 'Increase Averaging Window N (e.g., 40 → 1,000)',
            pros: 'Shrinks random mean wobble (SE) by √(N₂/N₁) = 5× and eliminates noise-driven false alarms in steady state.',
            cons: 'Reacts slowly to sudden step overheating because pre-fault and post-fault readings get blended together.',
          },
          {
            option: 'Short Window + Regime/Variance Check (s² vs σ²)',
            pros: 'Detects sudden overheating and slow drift quickly whenever s² jumps far above calibrated sensor σ².',
            cons: 'Single short averages remain noisier (higher SE), requiring confirmation logic or dual windows.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv2-temp-q1',
            category: 'Convergence Physics',
            question: 'Why does taking 4 times more readings only cut the average error in half instead of by 4×?',
            answer:
              'Independent random errors partially cancel each other out rather than adding linearly: variance shrinks as 1/N, so standard error (its square root) shrinks as 1/√N. You need 100× more samples for 10× tighter precision.',
            formulaLatex: String.raw`\text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}`,
          },
          {
            id: 'inv2-temp-q2',
            category: 'Stationarity & Faults',
            question: 'Why does sample variance s² jump far above sensor σ² when a machine drifts or overheats?',
            answer:
              'When true temperature moves, s² measures both random sensor jitter AND the real temperature swing across the window. Checking s² against known sensor σ² is an instant diagnostic for non-stationary drift.',
          },
          {
            id: 'inv2-temp-q3',
            category: 'Bessel Correction',
            question: 'Why do engineers divide sample variance by N − 1 instead of N?',
            answer:
              'Because the sample’s own average x̄ sits closer to the sampled data than the true unknown mean μ, dividing by N slightly under-reports spread on short windows. Dividing by N − 1 removes that bias.',
          },
          {
            id: 'inv2-temp-q4',
            category: 'Engineering Trade-Off',
            question: 'If larger N lowers error, why not always use N = 10,000 in factory alarms?',
            answer:
              'A 10,000-sample average reacts far too slowly to sudden overheating and smears the fault until it is too late. Real plants balance window length or pair slow baselines with fast CUSUM/EWMA detectors.',
          },
          {
            id: 'inv2-temp-q5',
            category: 'Limitations',
            question: 'What real-world sensor behaviors are excluded from this temperature model?',
            answer:
              'It uses synthetic readings without probe thermal time constants, spatial temperature gradients inside the tank, or closed-loop PID heater feedback.',
          },
        ],
      },
      image: {
        key: 'image',
        title: 'Camera Sensor Noise & Statistical Image Quality Lab',
        context:
          'Digital camera sensors accumulate Gaussian electronic read noise and Uniform quantization grain across 2D pixel grids. Because every color channel is clamped to 8-bit integers [0, 255], strong noise distorts both pixel histograms and statistical error metrics.',
        whyImportant:
          'Camera engineers and machine-vision systems must quantify how sensor grain degrades detail (MSE/PSNR), spot 8-bit saturation clipping, and balance noise removal against edge blurring.',
        whereUsed:
          'Industrial machine-vision inspection cameras, low-light imaging calibration, medical/scientific microscopy acquisition, and photographic denoising pipelines.',
        whatFailsWithoutIt:
          'Relying only on visual guesswork overlooks 8-bit clipping spikes at 0 and 255—which silently compress measured variance below true σ² and erase contrast in bright and dark regions.',
        practicalQuestion:
          'How do noise model, noise strength σ, and 8-bit [0, 255] clipping alter image PSNR, luminance histograms, and denoising trade-offs?',
        whatWeWantToDiscover:
          'How pixel noise translates to MSE and PSNR, why clipping shrinks realized noise variance below target σ², and how simple spatial smoothing trades edge sharpness for higher PSNR.',
        whySelectedApplication:
          'A 2D image contains tens of thousands of pixel samples at once, making Law-of-Large-Numbers histogram smoothness crystal clear while revealing real hardware [0, 255] nonlinear clipping and spatial blur trade-offs.',
        engineeringObjective:
          'Measure RGB MSE, RMSE, PSNR, SNR, clipped channel count, luminance histograms, and live spatial smoothing vs. edge blur trade-offs.',
        selectedTechnique:
          'Seeded 2D RGB additive noise (Gaussian vs. Uniform) with BT.601 luminance histograms, clipping counter, and live 3×3 spatial smoothing comparison.',
        techniqueRationale:
          'Operates non-destructively on built-in or uploaded images so viewers can directly compare noisy vs. denoised images alongside exact MSE, PSNR, and pixel histograms.',
        whyNotAlternatives:
          'We did not use AI super-resolution or heavy multi-frame burst stacking because single-frame statistical MSE, clipping, and local filter blur trade-offs would be obscured.',
        whenAlternativesBetter:
          'Use edge-preserving bilateral or Non-Local Means filtering (or multi-frame burst averaging) in production cameras when sharp object edges must survive strong denoising.',
        alternativesAndTradeOffs:
          'Gaussian models analog sensor read noise; Uniform mimics quantization; 3×3 spatial averaging cuts flat-area noise but softens fine edges.',
        keyFormulaLatex: String.raw`\text{MSE} = \frac{1}{3WH}\sum (I_{\text{noisy}} - I_{\text{orig}})^2, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
        keyFormulaCaption:
          'Doubling noise standard deviation multiplies MSE by 4× and lowers PSNR by ~6 dB until 0/255 clipping compresses extremes.',
        limitations:
          'Additive signal-independent RGB noise without photon Poisson shot noise, Bayer demosaicing, or JPEG block compression.',
        proposedImprovements:
          'Lower analog sensor noise/gain, center brightness bias at 0 to avoid clipping, or apply edge-aware denoising when noise cannot be avoided at capture.',
        solutionComparison: [
          {
            option: 'Reduce Sensor Noise Gain (Lower σ) & Zero Bias',
            pros: 'Restores true sharpness and high PSNR without blurring fine edges or textures.',
            cons: 'Requires brighter lighting, longer exposure, or lower sensor ISO.',
          },
          {
            option: 'Apply 3×3 Spatial Mean Smoothing',
            pros: 'Reduces random noise variance in flat image patches (demonstrated live in the lab preview).',
            cons: 'Blurs sharp edges and fine details, which can actually lower PSNR on clean or high-detail photos.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv2-img-q1',
            category: '8-Bit Hardware Limits',
            question: 'Why does measured pixel noise variance sometimes turn out smaller than the target σ² you selected?',
            answer:
              'Standard 8-bit pixels cannot go below 0 or above 255. Any noisy value pushed outside [0, 255] gets clamped to the wall, shrinking the tail spread and creating visible spikes at 0 and 255 in the histogram.',
          },
          {
            id: 'inv2-img-q2',
            category: 'Quality Metrics',
            question: 'What is the difference between MSE, RMSE, PSNR, and Image SNR?',
            answer:
              'MSE is average squared pixel error (levels²), RMSE is its square root in pixel levels, PSNR compares peak white 255 against RMSE in dB, and SNR compares actual image signal energy against noise energy in dB.',
            formulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right), \qquad \text{SNR} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{\text{MSE}}\right)`,
          },
          {
            id: 'inv2-img-q3',
            category: 'Denoising Trade-Offs',
            question: 'If a 3×3 smoothing filter reduces random grain, why doesn’t it always improve every photo?',
            answer:
              'Averaging 9 neighbor pixels cuts flat-area random noise, but smears sharp edges and thin lines. On noisy flat regions PSNR rises; on crisp detailed edges or low-noise images, edge blur creates new MSE error.',
          },
          {
            id: 'inv2-img-q4',
            category: 'Gaussian vs Uniform',
            question: 'How do Gaussian and Uniform pixel noise look different at equal σ?',
            answer:
              'Gaussian noise produces occasional harsher bright/dark salt-and-pepper specks from its tails and hits 0/255 clipping sooner, while Uniform grain stays tightly capped inside ±√3·σ.',
          },
        ],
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
        title: 'Industrial Machine Vibration Analysis (Synthetic)',
        context:
          'Rotating motors, fans, and pumps always vibrate from two mixed sources: random broadband/AR(1) structural turbulence and repeating impacts synchronized to each shaft turn (e.g., imbalance or misalignment).',
        whyImportant:
          'Catching weak periodic shaft vibration early prevents catastrophic bearing seizures and unplanned factory downtime, while avoiding unnecessary tear-downs when shaking is only normal random flow turbulence.',
        whereUsed:
          'Preventive maintenance accelerometers on industrial motors, HVAC blowers, wind turbine gearboxes, and precision CNC spindles (synthetic educational rig).',
        whatFailsWithoutIt:
          'Looking only at raw time waveforms or overall RMS acceleration shows that vibration got louder—but cannot reveal whether a weak repeating shaft bump is buried inside random static.',
        practicalQuestion:
          'How can autocorrelation distinguish repeating periodic machine vibration from random background noise?',
        whatWeWantToDiscover:
          'Why random noise fades toward zero at larger delays while periodic rotation reinforces itself at multiples of the rotation period T = fs / (RPM/60).',
        whySelectedApplication:
          'Rotating machinery directly embodies Investigation 03: time-lag autocorrelation suppresses zero-mean random noise across lags while amplifying hidden cyclic motion and quantifying AR(1) memory.',
        engineeringObjective:
          'Uncover repeating rotation periods buried in random vibration, convert lag k_p to shaft RPM/Hz, and check Biased vs. Unbiased lag behavior without over-claiming part-level fault diagnosis.',
        selectedTechnique:
          'Normalized sample autocorrelation ρ[k] paired with a 95% white-noise band (±1.96/√N), Biased vs. Unbiased comparison, and interactive lag-to-Hz probe.',
        techniqueRationale:
          'Random static forgets itself as lag increases, whereas every periodic cycle lines up with itself again at k = k_p, 2k_p, 3k_p—making hidden periodicity immediately visible in the time-lag domain.',
        whyNotAlternatives:
          'A single time-domain RMS meter misses periodicity completely, and an un-windowed periodogram can look cluttered without showing exact time-lag repeat spacing and AR(1) decay.',
        whenAlternativesBetter:
          'Switch to Welch PSD (Inv 04) when multiple closely spaced harmonics or bearing defect sidebands overlap, or STFT spectrograms when machine speed ramps up or down rapidly.',
        alternativesAndTradeOffs:
          'ACF spots the main repeating spin period effortlessly; Welch PSD (Inv 04) separates higher harmonics and narrow tones.',
        keyFormulaLatex: String.raw`\rho[k] = \frac{R_{xx}[k]}{R_{xx}[0]}, \qquad f_0 = \frac{f_s}{k_p} = \frac{\text{RPM}}{60}`,
        keyFormulaCaption:
          'Peaks in normalized autocorrelation ρ[k] at lag k_p reveal the repeat rate f₀ matching shaft RPM/60.',
        limitations:
          'Synthetic acceleration simulator only—detecting periodicity confirms repeating motion at frequency f₀, NOT which exact bearing, gear tooth, or coupling is worn without spectral and physical inspection.',
        proposedImprovements:
          'Confirm repeating lag frequency against shaft RPM, use Biased (1/N) ACF at large lags, and follow up with Welch PSD (Inv 04) to inspect harmonic families.',
        solutionComparison: [
          {
            option: 'Use Biased (1/N) ACF & Check Peaks Outside ±1.96/√N',
            pros: 'Prevents tail variance blow-up at large lags so false end-of-plot ripples are never mistaken for slow periodicity.',
            cons: 'Gradually tapers repeating peak amplitudes linearly as k approaches N.',
          },
          {
            option: 'Pair ACF Period Check With Welch PSD (Inv 04)',
            pros: 'ACF nails the fundamental shaft repeat period while Welch PSD cleanly resolves multiple harmonics and random noise floor tilt.',
            cons: 'Requires choosing segment length N_seg and window type in the frequency analyzer.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv3-vib-q1',
            category: 'Physical Intuition',
            question: 'Why does autocorrelation cancel random noise while keeping repeating shaft vibration?',
            answer:
              'Random noise values at distant time shifts do not match each other, so positive and negative products average near zero inside ±1.96/√N. A periodic wave lines up crest-with-crest every full turn T = fs/f₀, producing strong positive peaks.',
            formulaLatex: String.raw`\rho[k_{\text{white}}] \approx 0 \; (\text{within } \pm 1.96/\sqrt{N}), \qquad \rho[m k_p] > 0`,
          },
          {
            id: 'inv3-vib-q2',
            category: 'Diagnostic Limits',
            question: 'If autocorrelation finds a strong peak at 30 Hz, does that prove a bearing is broken?',
            answer:
              'No. Autocorrelation proves there is a repeating motion every 1/30 s (matching 1,800 RPM), which could be rotor imbalance, shaft misalignment, or normal load pulsing. Engineers use Welch PSD and physical inspection to identify the exact mechanical part.',
          },
          {
            id: 'inv3-vib-q3',
            category: 'Estimator Choice',
            question: 'Why do Unbiased (1/(N − k)) ACF plots look wild and noisy near the right edge?',
            answer:
              'At large lag k, only N − k overlapping pairs remain. Dividing by a tiny N − k magnifies random chance fluctuations. Biased (1/N) keeps tail variance bounded and mathematically positive-semidefinite.',
          },
          {
            id: 'inv3-vib-q4',
            category: 'When Frequency Wins',
            question: 'When should an engineer switch from autocorrelation to Welch PSD or STFT?',
            answer:
              'Use Welch PSD when several independent vibration frequencies or harmonics mix together, and use STFT spectrograms when machine speed ramps continuously so the period shifts over time.',
          },
          {
            id: 'inv3-vib-q5',
            category: 'AR(1) Background',
            question: 'How do you tell slow AR(1) background rumble apart from periodic shaft vibration?',
            answer:
              'AR(1) rumble starts high at lag 1 and decays smoothly toward zero like a^|k| without bouncing back up. Periodic vibration bounces back into repeating positive and negative cycles at k_p, 2k_p, 3k_p.',
          },
        ],
      },
      audio: {
        key: 'audio',
        title: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        context:
          'Speech vowels and musical instruments repeat at a steady fundamental pitch period, whereas unvoiced consonants, room hiss, and colored noise lack periodicity.',
        whyImportant:
          'Reliable pitch and periodicity detection underpins speech codecs, voiced/unvoiced speech analysis, and voice diagnostics—and breaks down immediately if noise or frequency glides are misread.',
        whereUsed:
          'Speech signal analysis (voiced vowels vs. unvoiced consonants), vocal pitch trackers, instrument tuners, and background noise color identification.',
        whatFailsWithoutIt:
          'Reading a noisy time trace by eye cannot pinpoint the fundamental period, and a naive peak-picker mistakes random tail ripples or AR(1) humps for musical pitch.',
        practicalQuestion:
          'How do autocorrelation peaks separate voiced speech formants and periodic audio from white noise, correlated AR(1) noise, and non-stationary chirps?',
        whatWeWantToDiscover:
          'How lag k_p yields pitch frequency f₀ = fs / k_p, why AR(1) noise builds a short-lag hump, and why pitch estimation fails on heavy noise or sliding chirps.',
        whySelectedApplication:
          'Audio and speech pitch tracking connects time-lag similarity directly to musical notes and speech formants you can play live while demonstrating finite-sample noise bounds and chirp failure.',
        engineeringObjective:
          'Measure lag-1 noise memory ρ[1], convert reliable repeating peaks into Hz (f₀ = fs / k_p), and verify safety gates when signals are swept or drowned in noise.',
        selectedTechnique:
          'Symmetric/nonnegative ACF (Biased vs. Unbiased) with clickable peak lag-to-Hz readout, safety pitch gate, and isolated white vs. AR(1) noise references.',
        techniqueRationale:
          'Directly isolates fundamental period k_p even when speech formants place higher energy in upper harmonics, while clearly surfacing finite-sample bounds and chirp limitations.',
        whyNotAlternatives:
          'We did not use global Welch PSD alone because ACF directly reveals the fundamental period even when the fundamental frequency is weaker than upper formants.',
        whenAlternativesBetter:
          'Use an STFT Spectrogram (Inv 04) or short 25 ms frame YIN tracking whenever speech pitch glides rapidly across syllables.',
        alternativesAndTradeOffs:
          'Great on steady tones and speech vowels; STFT spectrograms are needed for chirps and fast glides.',
        keyFormulaLatex: String.raw`f_0 = \frac{f_s}{k_p}, \qquad \tau_p = \frac{k_p}{f_s}`,
        keyFormulaCaption:
          'The first strong repeating peak lag k_p maps directly to pitch period τ_p and fundamental frequency f₀.',
        limitations:
          'Global clip ACF assumes a single steady pitch across the analyzed window and hides estimates when signals are noisy or non-stationary.',
        proposedImprovements:
          'Use Biased (1/N) normalization, keep noise below the signal harmonics, and inspect sweeping sounds with an STFT spectrogram (Inv 04).',
        solutionComparison: [
          {
            option: 'Use Biased (1/N) Normalization + Safety Gate',
            pros: 'Prevents huge false pitch peaks at large lags and refuses to report fake Hz on pure noise.',
            cons: 'Still smears fast sliding chirps across the whole clip.',
          },
          {
            option: 'Short-Window STFT / Frame Tracking (Inv 04)',
            pros: 'Tracks time-varying chirps and spoken pitch contours cleanly.',
            cons: 'Shorter windows widen frequency resolution Δf.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv3-aud-q1',
            category: 'Pitch Math',
            question: 'How does autocorrelation calculate musical or speech pitch in Hertz from lag samples?',
            answer:
              'If the waveform repeats every k_p samples at sample rate fs, one cycle lasts τ_p = k_p / fs seconds, so the fundamental frequency is f₀ = fs / k_p Hz.',
          },
          {
            id: 'inv3-aud-q2',
            category: 'Failure Modes',
            question: 'Why does the pitch detector hide its answer on a chirp or very noisy clip?',
            answer:
              'A chirp changes frequency continuously so no single delay aligns the whole clip, while heavy noise inflates R[0] and pushes normalized peaks down near the ±1.96/√N random floor.',
          },
          {
            id: 'inv3-aud-q3',
            category: 'Noise Identification',
            question: 'How can you tell white hiss from smooth AR(1) noise just by looking at the ACF plot?',
            answer:
              'White hiss drops straight into ±1.96/√N by lag k = 1, whereas positive AR(1) noise creates a smooth exponential ramp a^|k| across lags 1, 2, 3, ...',
          },
        ],
      },
      video: {
        key: 'video',
        title: 'Temporal Patterns in Video Sequences Lab',
        context:
          'Successive frames in cameras monitoring rotating beacons, oscillating machinery, traffic intersections, or flickering studio lights form 1D temporal time series of region-of-interest brightness and frame-to-frame motion.',
        whyImportant:
          'Finding periodic cycles in video reveals flicker frequencies, strobe rates, or oscillating mechanical parts without needing dedicated hardware tachometers, while separating periodic motion from random camera grain or slow lighting drift.',
        whereUsed:
          'Vision-based vibration and RPM estimation, LED flicker detection, traffic/conveyor cadence tracking, and camera temporal noise verification.',
        whatFailsWithoutIt:
          'Inspecting isolated video frames one by one cannot measure repetition speed in Hz or distinguish random shot-to-shot noise from slow correlated lighting drift.',
        practicalQuestion:
          'How does temporal autocorrelation across video frames uncover repeating cycles while rejecting random pixel noise and slow AR(1) lighting drift?',
        whatWeWantToDiscover:
          'How ROI luminance and frame-motion time traces yield cycle period in frames and Hz (f₀ = fps / k_p), whereas random temporal noise stays inside ±1.96/√T and AR(1) drift decays smoothly.',
        whySelectedApplication:
          'Extends autocorrelation from 1D sensor arrays and audio into 2D+time video streams using the exact same R[k]/R[0] engine and white-noise significance band.',
        engineeringObjective:
          'Extract frame-by-frame luminance and inter-frame motion signals from synthetic or uploaded video sequences and compare periodic, random, and AR(1) temporal ACF signatures.',
        selectedTechnique:
          'Spatial ROI luminance + inter-frame SAD motion extractor → biased/unbiased temporal ACF with ±1.96/√T confidence bounds and fps-to-Hz peak conversion.',
        techniqueRationale:
          'Reuses the exact ACF periodicity detector across frame indices, turning subtle cyclic brightness/motion changes into unmistakable stem peaks at multiples of the frame period.',
        whyNotAlternatives:
          'We did not use heavy optical-flow neural trackers because simple frame-difference and ROI luminance features expose temporal signal memory cleanly and deterministically in real time.',
        whenAlternativesBetter:
          'Use optical flow or FFT per pixel (pixel-wise PSD) when stationary background clutter hides a tiny vibrating edge, or high-speed cameras when f₀ approaches fps/2.',
        alternativesAndTradeOffs:
          'ROI luminance excels for cyclic pulses/rotors; frame motion detects moving objects even when total scene brightness stays constant.',
        keyFormulaLatex: String.raw`T_{\text{cycle}} = \frac{k_p}{\text{fps}}\;[\text{s}], \qquad f_{\text{video}} = \frac{\text{fps}}{k_p}\;[\text{Hz}]`,
        keyFormulaCaption:
          'Converting the first strong repeating frame lag k_p by video frame rate (fps) gives physical cycle period and frequency in Hz.',
        limitations:
          'Standard 12–30 fps video can only resolve cycles slower than Nyquist (fps / 2); faster cycles alias down to lower apparent frame rates.',
        proposedImprovements:
          'Center an ROI tightly around the moving target, keep camera sensor noise low, and ensure clip duration covers at least 3–4 complete cycles.',
        solutionComparison: [
          {
            option: 'Track Localized ROI Luminance + Frame Motion',
            pros: 'Maximizes contrast of repeating motion over static backgrounds so ACF peaks stand far above ±1.96/√T.',
            cons: 'Fails if target leaves the ROI or cycles faster than fps / 2.',
          },
          {
            option: 'Global Full-Frame Average Brightness',
            pros: 'Simple and invariant to small object position shifts.',
            cons: 'Background static pixels dilute cyclic variations and lower temporal SNR.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv3-vid-q1',
            category: 'Temporal Physics',
            question: 'How can autocorrelation find frequency in a video without running a 2D FFT on every pixel?',
            answer:
              'Extracting a 1D feature trace per frame—such as mean ROI brightness or frame-to-frame motion difference—turns the video into a temporal signal whose ACF peaks every k_p frames, giving f₀ = fps / k_p Hz.',
          },
          {
            id: 'inv3-vid-q2',
            category: 'Frame Rate Limit',
            question: 'What limits the fastest repeating video motion autocorrelation can detect?',
            answer:
              'The camera frame rate (fps) sets the Nyquist limit at fps / 2 Hz. Any motion repeating faster than half the frame rate aliases to a slower apparent cycle (wagon-wheel effect).',
          },
          {
            id: 'inv3-vid-q3',
            category: 'Noise vs Drift',
            question: 'How do you tell AR(1) lighting drift apart from repeating object motion in video ACF?',
            answer:
              'AR(1) lighting drift decays smoothly toward zero after lag 1 without bouncing back into periodic crests, whereas cyclic motion rebounds strongly at k_p, 2k_p, and 3k_p.',
          },
        ],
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
        title: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        context:
          'Radio receivers listen for a weak desired communication band while colored thermal/circuit noise and narrowband interfering transmitters share the same spectrum.',
        whyImportant:
          'Narrowband jammers and colored noise slash Signal-to-Interference-plus-Noise Ratio (SINR), and poor spectral windowing can smear one loud jammer right across a weaker target channel.',
        whereUsed:
          'Cellular and Wi-Fi RF interference hunting, cognitive radio channel sensing, satellite receiver front-end diagnostics, and EMC emissions testing (baseband simulation).',
        whatFailsWithoutIt:
          'In a raw time-domain oscilloscope plot, the wanted signal, colored noise, and jammers mash into one unreadable waveform—you cannot tell which frequency is corrupting the receiver.',
        practicalQuestion:
          'How do colored noise and narrowband interference degrade receiver SINR, and how do Welch PSD and window tapers isolate them?',
        whatWeWantToDiscover:
          'How frequency-domain power density turns messy time signals into smooth noise floors plus sharp jammer spikes, and how Hann windowing prevents leakage from hiding nearby signals.',
        whySelectedApplication:
          'Wireless spectrum sensing showcases Investigation 04 directly: Wiener-Khinchin shapes the colored floor, Welch averaging suppresses 5.6 dB periodogram ripple, and window choice governs sidelobe leakage.',
        engineeringObjective:
          'Trace Tx Desired Signal + Noise + Interference → Window & Welch PSD → Frequency Peak & Band Power → SINR diagnostics and mitigation.',
        selectedTechnique:
          'Welch averaged PSD (Hann vs. Rectangular window, adjustable N_seg and overlap) paired with single-sided amplitude spectrum, band-power integrator, and SINR meter.',
        techniqueRationale:
          'A single raw FFT always keeps ~5.6 dB of random noise ripple no matter how long the signal is. Welch averages K overlapping Hann-tapered segments to produce a smooth, reliable floor with >15 dB lower sidelobe leakage.',
        whyNotAlternatives:
          'We did not use a single unaveraged FFT because its random noise spikes look like fake interferers, nor time-domain ACF alone because overlapping multi-tone jammers are much clearer separated by Hz.',
        whenAlternativesBetter:
          'Use an STFT Spectrogram when interference hops or chirps in time, or parametric MUSIC/AR estimation when two ultra-close tones sit closer than Δf = fs / N_seg on short data.',
        alternativesAndTradeOffs:
          'Welch beats single raw FFTs on noisy floors; Hann beats Rectangular for spotting weak carriers next to strong jammers.',
        keyFormulaLatex: String.raw`\hat{P}(f) = \frac{2}{K\,f_s\sum h[n]^2}\sum_{m=0}^{K-1}|\text{FFT}(x_m h)|^2, \qquad \text{SINR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{desired}}}{P_{\text{noise}} + P_{\text{int}}}\right)`,
        keyFormulaCaption:
          'Welch averages K windowed segments to steady the PSD floor in dB/Hz, while SINR tracks useful power vs. noise plus interference.',
        limitations:
          'Baseband real-valued simulation—excludes RF carrier upconversion, antenna radiation patterns, amplifier nonlinearity, and fading multipath.',
        proposedImprovements:
          'Use Hann windowing with ≥50% overlap, choose N_seg to resolve adjacent carriers, and place a digital notch filter or retune away from identified jammer peaks.',
        solutionComparison: [
          {
            option: 'Switch Window From Rectangular to Hann',
            pros: 'Drops off-bin spectral leakage skirts by 15+ dB immediately so weak nearby desired carriers become visible.',
            cons: 'Slightly widens main-lobe peak width from 1.0·Δf to 1.5·Δf.',
          },
          {
            option: 'Increase Segment Length N_seg (e.g., 128 → 512)',
            pros: 'Halves/quarters frequency bin width Δf so closely spaced tones separate cleanly.',
            cons: 'Reduces number of averaged segments K, making random noise-floor ripple slightly bumpier.',
          },
          {
            option: 'Digital Notch Filter / Channel Retune at Peak Hz',
            pros: 'Suppresses strong narrowband interference directly to recover receiver SINR.',
            cons: 'Notching also attenuates any useful desired signal energy sitting inside the notched frequency band.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv4-wire-q1',
            category: 'Method Choice',
            question: 'Why use Welch PSD instead of just taking one big FFT of the whole recording?',
            answer:
              'A single raw FFT (periodogram) has constant ~5.6 dB random ripple on noise floors regardless of recording length. Welch splits the signal into K overlapping segments and averages them, cutting floor variance cleanly by ~1/K.',
          },
          {
            id: 'inv4-wire-q2',
            category: 'Windowing & Leakage',
            question: 'Why did the weak desired signal disappear under a Rectangular window and reappear under Hann?',
            answer:
              'When a strong interferer falls between FFT bin centers, a sharp Rectangular cut produces high -13 dB sidelobe skirts that flood neighboring bins. A smooth Hann taper suppresses sidelobes below -31 dB.',
          },
          {
            id: 'inv4-wire-q3',
            category: 'Units & Interpretation',
            question: 'What is the difference between Amplitude Spectrum |X(f)| and Power Spectral Density (PSD)?',
            answer:
              'Amplitude spectrum |X(f)| measures pure tone voltage height (V) and shrinks broadband noise when N grows. PSD measures power per 1 Hz slice (V²/Hz or dB/Hz), so broadband noise floors stay consistent and integrate to total signal variance.',
          },
          {
            id: 'inv4-wire-q4',
            category: 'Resolution Trade-Off',
            question: 'What happens if you make Welch segment length N_seg huge to get super-thin Δf bins?',
            answer:
              'Finer Δf = fs / N_seg separates closer tones, but on a fixed recording length it leaves fewer segments K to average—so the broadband noise floor becomes jagged again.',
            formulaLatex: String.raw`\Delta f = \frac{f_s}{N_{\text{seg}}}, \qquad K \approx \frac{N - N_{\text{seg}}}{N_{\text{seg}}(1 - \text{overlap})} + 1`,
          },
          {
            id: 'inv4-wire-q5',
            category: 'Mitigation',
            question: 'Once Welch PSD spots an interferer at 233 Hz, what can an engineer actually do?',
            answer:
              'You can place a narrow digital notch filter centered on 233 Hz (trading small signal loss near 233 Hz for huge SINR gain) or shift the communication channel to a clean frequency band.',
          },
          {
            id: 'inv4-wire-q6',
            category: 'Sampling Limit',
            question: 'What happens if an interferer frequency is set above fs/2?',
            answer:
              'By the Nyquist sampling theorem, frequencies above fs/2 alias (fold back) into lower frequencies inside [0, fs/2], creating misleading peaks unless fs is raised or an anti-aliasing filter is placed before sampling.',
          },
        ],
      },
      audio: {
        key: 'audio',
        title: 'Audio Frequency & STFT Spectrogram Lab',
        context:
          'Audio tracks blend steady musical harmonics, colored room noise, electrical hums, and time-varying speech or chirps.',
        whyImportant:
          'Sound engineers and speech systems must read harmonic heights, noise-floor colors, and sliding frequency sweeps accurately without confusing steady tones with moving chirps.',
        whereUsed:
          'Audio mastering spectral equalizers, acoustic hum removal, speech formant analysis, and bioacoustics spectrograms.',
        whatFailsWithoutIt:
          'Using a stationary Welch PSD alone blurs rising chirps into a flat band, while a raw FFT buries quiet harmonics inside jagged noise ripples.',
        practicalQuestion:
          'When should an engineer use Amplitude Spectrum |X(f)|, Welch PSD, or an STFT Spectrogram to analyze audio?',
        whatWeWantToDiscover:
          'How each spectral tool excels at a distinct task: amplitude |X(f)| for tone strength, Welch PSD for steady noise color and Parseval energy, and STFT for changing frequencies over time.',
        whySelectedApplication:
          'Lets presenters play harmonic tones, speech-like formants, and linear chirps live while contrasting all three frequency views side-by-side.',
        engineeringObjective:
          'Compare Condition A and B across live sound playback, Welch PSD, Amplitude Spectrum |X(f)|, band power integration, and time-frequency STFT spectrograms.',
        selectedTechnique:
          'Synchronized Welch PSD + single-sided Amplitude Spectrum + STFT Spectrogram with clickable peak cursors and band-power integration.',
        techniqueRationale:
          'Directly demonstrates why stationary spectra succeed on steady harmonics/noise while time-frequency spectrograms are essential whenever pitch changes.',
        whyNotAlternatives:
          'Relying on only one spectrum plot cannot simultaneously give clean noise-floor dB/Hz density, exact tone amplitude in FS, and time localization for chirps.',
        whenAlternativesBetter:
          'Use STFT Spectrogram for speech and chirps; use Welch PSD for steady noise color; use Wavelet scalograms if ultra-fast transient clicks need millisecond resolution.',
        alternativesAndTradeOffs:
          'Hann prevents leakage skirts; Rectangular gives slightly narrower peaks; STFT shows time-varying chirps.',
        keyFormulaLatex: String.raw`\Delta f = \frac{f_s}{N_{\text{seg}}}, \qquad \int_0^{f_s/2} \hat{P}(f)\,df \approx \sigma_x^2`,
        keyFormulaCaption:
          'Segment length sets bin width Δf, and integrating Welch PSD recovers total signal variance by Parseval’s theorem.',
        limitations:
          'Stationary Welch PSD averages over time and blurs chirps; STFT trades time sharpness against frequency step Δf.',
        proposedImprovements:
          'Select Hann + 50% overlap as default, adjust N_seg to match harmonic spacing, and switch to STFT spectrograms for chirps or speech.',
        solutionComparison: [
          {
            option: 'Use Welch PSD (Hann, 50% Overlap)',
            pros: 'Cleanest estimate of steady noise color (white vs AR(1)) and exact band-power integration.',
            cons: 'Smears frequency sweeps (chirps) across time.',
          },
          {
            option: 'Use STFT Spectrogram',
            pros: 'Reveals rising chirps, speech formants, and intermittent whistles across time.',
            cons: 'Coarser frequency step when short time windows are needed.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv4-aud-q1',
            category: 'Tool Selection',
            question: 'When is a Spectrogram (STFT) strictly better than Welch PSD?',
            answer:
              'Whenever frequencies change over time—such as a linear chirp or spoken words. Welch averages the whole clip together, erasing when each frequency happened, whereas STFT maps frequency versus time.',
          },
          {
            id: 'inv4-aud-q2',
            category: 'Math & Units',
            question: 'Why does changing FFT size change the noise level in Amplitude Spectrum |X(f)| but NOT in Welch PSD?',
            answer:
              'Amplitude Spectrum divides by coherent window sum (preserving pure sine amplitude in FS), so broadband noise splits across finer bins and drops. Welch PSD divides by bandwidth (Hz), keeping V²/Hz or FS²/Hz invariant.',
          },
          {
            id: 'inv4-aud-q3',
            category: 'Spectral Centroid',
            question: 'Why does positive AR(1) noise shift the Spectral Centroid downward while white noise shifts it up?',
            answer:
              'Positive AR(1) puts most energy at low frequencies near 0 Hz (lowering the power-weighted center frequency), whereas white noise spreads energy flat all the way to fs/2.',
          },
        ],
      },
      sensor: {
        key: 'sensor',
        title: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        context:
          'Industrial accelerometers, bridge strain gauges, and instrumentation amplifiers acquire a true physical oscillation mixed with broadband/correlated noise and unwanted periodic pickups such as 50/60 Hz mains hum or nearby motor harmonics.',
        whyImportant:
          'A time-domain sensor trace only shows jagged ripples and overall RMS power. Moving to Welch PSD separates true signal power, broadband vs. colored sensor noise floors, and sharp unwanted interference spikes by exact frequency band.',
        whereUsed:
          '50/60 Hz powerline hum detection, structural vibration modal testing, acoustic sensor diagnostics, and instrumentation anti-aliasing checks.',
        whatFailsWithoutIt:
          'Applying a single blind low-pass filter or Rectangular FFT can leak giant mains-hum sidelobes right over weak physical resonances—or miss whether noise power sits at low or high frequencies.',
        practicalQuestion:
          'How do Welch PSD, window selection, and band-power integration isolate unwanted frequency components and sensor noise color?',
        whatWeWantToDiscover:
          'How unwanted tone frequency and amplitude affect sensor SINR, why White/Uniform floors stay flat while AR(1) noise tilts power toward 0 Hz, and how Hann tapering exposes weak sensor peaks.',
        whySelectedApplication:
          'Completes Investigation 04 ownership by putting industrial and laboratory sensor diagnostics on the exact same Welch PSD, Amplitude Spectrum, and band-power foundation as audio and wireless links.',
        engineeringObjective:
          'Compare a clean white-noise reference sensor against a configurable noisy sensor across time waveform, Welch PSD, Amplitude Spectrum |X(f)|, spectral peaks, and band power.',
        selectedTechnique:
          'Welch averaged PSD (Hann vs. Rectangular) + single-sided Amplitude Spectrum + integrated band-power budget separating target signal, unwanted interferer, and noise floor.',
        techniqueRationale:
          'Averaging K overlapping tapered chunks reduces broadband noise-floor variance cleanly while separating narrowband unwanted components from wide noise bands.',
        whyNotAlternatives:
          'Raw time traces mix every tone and noise source together, and an unaveraged periodogram shows ~5.6 dB random noise spikes that mimic fake sensor resonances.',
        whenAlternativesBetter:
          'Use an STFT Spectrogram when machinery ramps speed rapidly, or narrowband notch filters once Welch PSD pins down the exact unwanted hum frequency.',
        alternativesAndTradeOffs:
          'Hann prevents strong 60 Hz hum skirts from hiding weak nearby tones; Rectangular sharpens exact bin-centered peaks slightly.',
        keyFormulaLatex: String.raw`\text{SINR}_{\text{sensor}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{P_{\text{noise}} + P_{\text{unwanted}}}\right), \qquad \Delta f = \frac{f_s}{N_{\text{seg}}}`,
        keyFormulaCaption:
          'Integrating Welch PSD over band intervals quantifies useful sensor signal power against broadband noise and unwanted tonal interference.',
        limitations:
          'Real-valued 500 Hz synthetic sensor bench—signals above 250 Hz alias unless anti-alias filtered before sampling.',
        proposedImprovements:
          'Use Hann windowing with ≥ 50% overlap, keep sensor signals cleanly below Nyquist (fs/2), and target digital notch filtering precisely at detected unwanted peaks.',
        solutionComparison: [
          {
            option: 'Use Hann Window + Welch Averaging (K ≥ 6)',
            pros: 'Suppresses off-bin interference sidelobes by >18 dB and smooths the sensor floor so real peaks stand out cleanly.',
            cons: 'Slightly widens peak bases compared to Rectangular.',
          },
          {
            option: 'Notch-Filter Identified Interference Peak',
            pros: 'Removes strong 50/60 Hz hum without distorting broadband sensor signals elsewhere.',
            cons: 'Attenuates any real signal sitting right inside the notched Hz band.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv4-sens-q1',
            category: 'Unwanted Components',
            question: 'How does Welch PSD separate 60 Hz powerline hum from random white or AR(1) sensor noise?',
            answer:
              'Unwanted periodic hum concentrates energy into a razor-sharp narrow peak at 60 Hz, whereas random noise spreads power continuously across frequency—flat for white/uniform noise and sloped toward 0 Hz for positive AR(1) noise.',
          },
          {
            id: 'inv4-sens-q2',
            category: 'Window Choice',
            question: 'Why did a weak 95 Hz sensor signal hide next to loud interference under a Rectangular window?',
            answer:
              'Off-bin Rectangular windowing spills tall -13 dB sidelobe skirts across surrounding Hz bins. Switching to Hann drops skirts below -31 dB so the weaker sensor tone reappears.',
          },
          {
            id: 'inv4-sens-q3',
            category: 'Band Power',
            question: 'Why does integrating PSD give total signal variance even across different noise shapes?',
            answer:
              'By Parseval’s theorem, the area under the single-sided Welch PSD from 0 to fs/2 equals the total time-domain signal power (variance), regardless of whether energy sits at low frequencies (AR(1)) or spreads evenly (white).',
          },
        ],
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
        title: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        context:
          'Every smartphone, Wi-Fi router, and satellite turns binary 0s and 1s into radio symbols that travel through noisy wireless channels (AWGN). Thermal noise scatters received symbols around their ideal constellation targets.',
        whyImportant:
          'When channel noise pushes symbols past decision boundaries, bits flip—causing dropped packets, garbled sensor telemetry, and corrupted media unless engineers balance Eb/N0 margin, modulation efficiency, and error correction.',
        whereUsed:
          'Satellite links, 4G/5G cellular adaptive modulation, Wi-Fi transceivers, deep-space telemetry, and telemetry modem design.',
        whatFailsWithoutIt:
          'Guessing reliability without measuring SNR (Eb/N0), constellation EVM, and theoretical Q-function waterfalls leads to sudden link cliffs—or over-spending battery power when Gray-QPSK could double speed.',
        practicalQuestion:
          'How do channel SNR (Eb/N0) and modulation choice (BPSK vs. Gray-QPSK) control constellation scatter, BER, and throughput?',
        whatWeWantToDiscover:
          'Why BER plunges exponentially with Eb/N0, why finite sample counts N see an empirical < 1/N floor, and how Gray-coded QPSK doubles bits/symbol at identical bit error probability.',
        whySelectedApplication:
          'Digital communication ties all five random signal concepts together—Gaussian AWGN generation, finite-sample statistical error bounds, I/Q variance/EVM, and end-to-end decision theory.',
        engineeringObjective:
          'Demonstrate Source → Symbol Mapper → AWGN Channel → Slicer → Recovered Bits visually while benchmarking Monte Carlo BER against analytical theory.',
        selectedTechnique:
          'Seeded Monte Carlo baseband BPSK and Gray-coded QPSK simulation with live I/Q constellation scatter, EVM %, bit-flip inspector, and log-scale BER waterfall plot.',
        techniqueRationale:
          'Connects noise variance σ² = N₀/2 directly to constellation crossing events and exposes finite-sample Monte Carlo limits alongside exact Q-function predictions.',
        whyNotAlternatives:
          'We did not hide channel noise behind full FEC-coded 64-QAM packets first because forward error correction hides the fundamental Gaussian Q-function curve and masks raw bit-error physics.',
        whenAlternativesBetter:
          'Use LDPC/Turbo FEC with adaptive 16-QAM/64-QAM in production Wi-Fi/5G links at moderate-to-high SNR, or FSK/LoRa spread spectrum when phase synchronization fails at very low SNR.',
        alternativesAndTradeOffs:
          'Gray-QPSK doubles throughput vs. BPSK at equal Eb/N0; higher QAM modes push speed further at high SNR cost.',
        keyFormulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad \sigma^2 = \frac{1}{2 \cdot 10^{(E_b/N_0)_{\text{dB}}/10}}`,
        keyFormulaCaption:
          'Each +3 dB rise in Eb/N0 halves noise variance σ² and drives bit error probability P_b steeply downward.',
        limitations:
          'Baseband uncoded simulation assuming perfect carrier phase/timing synchronization and memoryless AWGN (excludes multipath fading, Doppler shift, and error-correction coding).',
        proposedImprovements:
          'Maintain ≥ 7–8 dB Eb/N0 on uncoded links, select Gray-QPSK to double spectral efficiency at equal Eb/N0, or add Forward Error Correction (FEC) for noisy channels below 5 dB.',
        solutionComparison: [
          {
            option: 'Boost Channel SNR (Eb/N0 ≥ 7.5 dB)',
            pros: 'Cuts Gaussian tail crossings exponentially (>100× fewer bit errors from 1.5 to 7.5 dB) with no coding overhead.',
            cons: 'Requires higher transmit power, better antenna gain, or shorter link distance.',
          },
          {
            option: 'Switch BPSK to Gray-Coded QPSK (Matched Eb/N0)',
            pros: 'Doubles bit rate (2 bits/symbol vs 1 bit/symbol) at identical bit-error probability P_b.',
            cons: 'Doubles symbol error probability (P_s ≈ 2·P_b) and demands stricter carrier phase lock.',
          },
          {
            option: 'Add Forward Error Correction (FEC, Conceptual)',
            pros: 'Allows near-error-free links even at 2–5 dB SNR by correcting flipped bits.',
            cons: 'Consumes extra parity bandwidth (lower net payload throughput) and adds encoder/decoder latency.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv5-comm-q1',
            category: 'Simulation vs Theory',
            question: 'Why did my simulation show 0 bit errors at 10 dB when the theory curve is NOT zero?',
            answer:
              'At 10 dB Eb/N0, theoretical BER is ~3.87×10⁻⁶ (about 1 error per 258,000 bits). Over a finite 2,000-bit test, seeing 0 errors only proves BER is roughly below 1/N (5×10⁻⁴)—you need N ≥ 10/P_b bits to measure rare errors directly.',
          },
          {
            id: 'inv5-comm-q2',
            category: 'Modulation Physics',
            question: 'How can Gray-QPSK send TWICE as many bits per symbol as BPSK without worsening BER?',
            answer:
              'QPSK places 1 bit on the I axis and 1 bit on an independent perpendicular Q axis, doubling total symbol energy Es = 2·Eb so each bit keeps the exact same Eb/N0 distance from zero—and Gray labeling ensures adjacent quadrants differ by only 1 bit.',
            formulaLatex: String.raw`P_b(\text{BPSK}) = P_b(\text{Gray-QPSK}) = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right)`,
          },
          {
            id: 'inv5-comm-q3',
            category: 'EVM vs BER',
            question: 'Why check RMS EVM % if BER is already zero?',
            answer:
              'Constellation EVM measures how wide the symbol cloud spreads before bits start crossing the boundary. High EVM warns an engineer that the link is nearing the steep BER waterfall cliff even when 0 errors happened yet.',
          },
          {
            id: 'inv5-comm-q4',
            category: 'Real Radio Systems',
            question: 'What prevents a real phone or Wi-Fi link from falling apart at 2–4 dB SNR?',
            answer:
              'Real wireless standards wrap bits in Forward Error Correction (LDPC, Turbo, or Polar codes) plus interleaving and adaptive modulation so bit errors are corrected before reaching your screen.',
          },
        ],
      },
      image: {
        key: 'image',
        title: 'Image Bitstream Transmission Lab (AWGN)',
        context:
          'When uncompressed RGB images travel bit-by-bit across a noisy digital radio link, random channel bit errors transform directly into distorted pixel bytes at the receiver.',
        whyImportant:
          'Abstract BER numbers like 1% look small on paper, yet 1% bit flips shatter visual quality because flipping a Most Significant Bit (weight 128) creates glaring neon pixel speckles.',
        whereUsed:
          'Uncompressed spacecraft/satellite imaging telemetry, raw industrial camera wireless links, and teaching unequal bit-weight vulnerability in digital media transmission.',
        whatFailsWithoutIt:
          'Without linking BER to bit-plane weights (128 down to 1) and PSNR, engineers underestimate how fiercely a modest 1–3% channel BER damages visual telemetry.',
        practicalQuestion:
          'Why do tiny channel bit-error rates create giant bright RGB speckles in transmitted images?',
        whatWeWantToDiscover:
          'How MSB bit flips (b7 = ±128, b6 = ±64) drive 93.8% of image MSE via E[MSE] ≈ 21,845 · P_b, and what SNR restores crisp image fidelity.',
        whySelectedApplication:
          'Transmitting real pixels through the BPSK/QPSK modem makes invisible Gaussian bit flips immediately visible to an audience while quantifying the exact 21,845× MSE multiplier.',
        engineeringObjective:
          'Send a 64×64 RGB image bitstream (98,304 bits) through two AWGN conditions in a Web Worker and inspect reconstructed photos, |Rx − Tx| difference maps, and bit-level errors.',
        selectedTechnique:
          '24-bpp MSB-first bitstream serialization → BPSK/Gray-QPSK AWGN → image reconstruction, pixel corruption count, 4× difference map, and PSNR/MSE readouts.',
        techniqueRationale:
          'Allows live interactive demonstration of end-to-end digital media transmission with instant visual proof of how channel SNR controls picture integrity.',
        whyNotAlternatives:
          'We did not transmit compressed JPEG/PNG files because a single bit error in a Huffman header crashes the entire decoder, hiding the smooth MSB vs. LSB speckle relationship.',
        whenAlternativesBetter:
          'Real systems transmit compressed JPEG/HEIF packets wrapped in strong FEC + ARQ packet retransmission so headers and payloads arrive error-free.',
        alternativesAndTradeOffs:
          'Uncoded pixels show isolated speckles; real compressed JPEGs break completely if headers get corrupted.',
        keyFormulaLatex: String.raw`\mathbb{E}[\text{MSE}_{\text{channel}}] \approx P_b \sum_{k=0}^{7} 2^{2k} = 21{,}845 \cdot P_b`,
        keyFormulaCaption:
          'Just 1% BER (P_b = 0.01) creates expected MSE ≈ 218.5 (PSNR ≈ 24.7 dB) due to high-weight MSB bit flips.',
        limitations:
          'Payload scaled to 64×64 RGB for responsive Web Worker simulation; models raw uncoded pixel bytes without JPEG compression or FEC.',
        proposedImprovements:
          'Raise channel SNR above 8–9 dB (dropping P_b < 10⁻⁴) or apply Unequal Error Protection / FEC on upper pixel bit planes.',
        solutionComparison: [
          {
            option: 'Raise Channel SNR (e.g., 2 dB → 8.5 dB)',
            pros: 'Slashes MSB bit flips below 10⁻⁴ and pushes reconstructed PSNR above 35–45 dB.',
            cons: 'Requires stronger link margin or transmit power.',
          },
          {
            option: 'Protect Upper Bits (b7–b5) With FEC / Unequal Protection',
            pros: 'Eliminates harsh ±128/±64 speckles while spending minimal parity bits on low-weight LSBs.',
            cons: 'Adds encoder/decoder logic and slight parity bit overhead.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv5-img-q1',
            category: 'Visual Distortion',
            question: 'Why does a tiny 1% BER ruin an image with bright wrong-color dots when 99% of bits arrived fine?',
            answer:
              'Each RGB byte stores brightness in binary weights from 128 (MSB) down to 1 (LSB). Flipping just one MSB jumps red, green, or blue by 128 levels, creating 21,845 · P_b average MSE.',
          },
          {
            id: 'inv5-img-q2',
            category: 'Compression Reality',
            question: 'What would happen if we sent a compressed JPEG or PNG file through this same noisy channel?',
            answer:
              'Raw pixels degrade gracefully with isolated dots. Compressed JPEG/PNG files rely on headers and variable-length coding, so even a few uncoded bit errors usually scramble the rest of the image or prevent it from opening at all.',
          },
          {
            id: 'inv5-img-q3',
            category: 'Throughput',
            question: 'Does switching to Gray-QPSK hurt image PSNR at the same Eb/N0?',
            answer:
              'No—at matched Eb/N0, Gray-QPSK shares the same bit-error probability P_b as BPSK, so image PSNR remains nearly identical while sending the picture twice as fast in symbols.',
          },
        ],
      },
      video: {
        key: 'video',
        title: 'Video Frame Sequence Transmission Lab (AWGN)',
        context:
          'Live wireless video streams transmit sequences of RGB frames continuously across fluctuating noise, causing frame-by-frame sparkles and PSNR wobble over time.',
        whyImportant:
          'Testing only one snapshot misses temporal flickering and frame-to-frame quality variance across an entire video link.',
        whereUsed:
          'Drone FPV telemetry video, wireless security camera feeds, remote inspection rovers, and link-margin verification.',
        whatFailsWithoutIt:
          'Evaluating a link on one lucky frame hides random drops in worst-case frame PSNR that make real video unwatchable.',
        practicalQuestion:
          'How does channel SNR shape aggregate BER, frame-by-frame PSNR stability, and synchronized video playback?',
        whatWeWantToDiscover:
          'How random AWGN produces slight frame-to-frame BER/PSNR variation around expected P_b, and what SNR eliminates distracting sparkles across every frame.',
        whySelectedApplication:
          'Video transmission extends bit-level communication statistics into real-time moving playback, letting presenters show synchronized Condition A vs. Condition B streams side-by-side.',
        engineeringObjective:
          'Transmit up to 45 extracted RGB frames (48×36) through Condition A and B links in a Web Worker and track aggregate BER, mean/min/max PSNR, and frame timelines.',
        selectedTechnique:
          'Frame-independent 24-bpp AWGN bitstream transmission + synchronized HTML5 canvas player + per-frame BER and PSNR charts.',
        techniqueRationale:
          'Keeps frames isolated so viewers see exact channel error physics per frame without H.264 inter-frame freeze artifacts.',
        whyNotAlternatives:
          'We did not encode and stream compressed H.264/MP4 packets directly because single header errors stall the browser video decoder instead of showing graceful channel error statistics.',
        whenAlternativesBetter:
          'Production streaming video uses H.264/HEVC compression combined with strong FEC, packet interleaving, and ARQ/adaptive bitrate switching.',
        alternativesAndTradeOffs:
          'Frame-independent raw pixels degrade gracefully; real H.264 streams need FEC + retransmission to prevent smeared frames.',
        keyFormulaLatex: String.raw`\text{PSNR}_t = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}_t}\right), \qquad \text{BER}_{\text{agg}} = \frac{\sum_t E_t}{\sum_t N_{\text{bits},t}}`,
        keyFormulaCaption:
          'Each video frame experiences independent channel bit errors around P_b, creating natural min-to-max PSNR variation across playback.',
        limitations:
          'Frames scaled to 48×36 RGB without inter-frame motion compression, FEC, or MP4 muxing.',
        proposedImprovements:
          'Keep channel Eb/N0 ≥ 8–9 dB on uncoded links, or add FEC + automatic repeat request (ARQ) packet recovery for real-time compressed video.',
        solutionComparison: [
          {
            option: 'Maintain Link Margin Above 8.5 dB Eb/N0',
            pros: 'Eliminates distracting frame-by-frame RGB sparkles across the entire clip.',
            cons: 'Demands stronger RF link budget or adaptive rate fallback at long range.',
          },
          {
            option: 'Per-Frame FEC + Packet Retransmission (Production)',
            pros: 'Delivers lossless decoded video frames even across bursty 3–6 dB wireless channels.',
            cons: 'Adds buffering delay and bandwidth overhead.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv5-vid-q1',
            category: 'Temporal Stability',
            question: 'Why does PSNR bounce slightly from frame to frame even when SNR stays fixed?',
            answer:
              'Each frame draws a fresh set of random Gaussian noise samples. Because bit errors are random events occurring with probability P_b, some frames catch slightly more MSB flips than others.',
          },
          {
            id: 'inv5-vid-q2',
            category: 'Video Codecs',
            question: 'Why does this lab transmit each frame independently instead of MP4 inter-frame encoding?',
            answer:
              'Inter-frame codecs copy pixels from earlier frames, so one corrupted reference frame smears errors across dozens of following frames. Independent frames let us observe true channel BER frame-by-frame.',
          },
          {
            id: 'inv5-vid-q3',
            category: 'Throughput & Modulation',
            question: 'Does switching a video link from BPSK to Gray-QPSK double video bandwidth efficiency at the same PSNR?',
            answer:
              'Yes, when Eb/N0 (energy per bit) is held equal: Gray-QPSK transmits 2 bits per symbol instead of 1, doubling symbol-level video throughput while matching BPSK bit error probability P_b and average frame PSNR.',
            formulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad R_{\text{QPSK}} = 2\,R_{\text{BPSK}}\;\text{bits/sym}`,
          },
        ],
      },
      audio: {
        key: 'audio',
        title: 'Audio Bitstream Transmission Lab (AWGN)',
        context:
          'Digital voice links and wireless microphones encode audio waveforms into binary PCM packets modulated over BPSK or Gray-QPSK carriers through noisy channels (AWGN).',
        whyImportant:
          'Even a modest 1–2% channel bit-error rate turns smooth speech or musical notes into harsh full-scale clicks whenever high-weight PCM bits flip, sharply degrading reconstructed audio SNR and intelligibility.',
        whereUsed:
          'Digital cordless microphones, uncompressed studio PCM wireless links, tactical voice radios, and teaching unequal bit-weight impact in audio transmission.',
        whatFailsWithoutIt:
          'Reporting only symbol error rate hides why flipping bit 15 of a 16-bit PCM sample creates an explosive loud pop whereas flipping bit 0 is virtually inaudible.',
        practicalQuestion:
          'How do channel SNR (Eb/N0) and modulation scheme affect reconstructed audio SNR, waveform pops, and audible playback clarity?',
        whatWeWantToDiscover:
          'How AWGN bit errors translate into corrupted PCM samples, audio SNR/PSNR/MSE, and live audible clicks across Condition A vs. Condition B links.',
        whySelectedApplication:
          'Completes Investigation 05 multimedia transmission ownership alongside image and video links—letting presenters play original vs. received wireless audio live.',
        engineeringObjective:
          'Encode mono harmonic, speech-like, or uploaded audio into 16-bit PCM packets, transmit through BPSK/Gray-QPSK AWGN channels in a Web Worker, and compare playback, constellations, BER, and audio SNR.',
        selectedTechnique:
          '16-bit offset-binary PCM serialization → BPSK/Gray-QPSK AWGN → PCM reconstruction with live Web Audio playback, BER/SER, audio SNR, and waveform overlay.',
        techniqueRationale:
          'Exposes exact bit-to-sample corruption in real audio playback while comparing two independent SNR/modulation regimes simultaneously.',
        whyNotAlternatives:
          'We did not transmit compressed MP3/Opus bitstreams directly because corrupted frame headers cause silent dropouts rather than illustrating bit-weight noise clicks cleanly.',
        whenAlternativesBetter:
          'Real digital speech systems compress voice with Opus/AMR-WB and wrap frames in LDPC/Convolutional FEC plus packet loss concealment.',
        alternativesAndTradeOffs:
          'Raw 16-bit PCM highlights MSB click sensitivity clearly; compressed speech with FEC survives much lower SNR but requires framing overhead.',
        keyFormulaLatex: String.raw`\text{SNR}_{\text{audio}} = 10\log_{10}\!\left(\frac{\sum x_{\text{tx}}[n]^2}{\sum (x_{\text{rx}}[n] - x_{\text{tx}}[n])^2}\right)`,
        keyFormulaCaption:
          'Reconstructed audio SNR falls steeply when MSB flips in 16-bit PCM introduce impulsive ±0.5 or ±1.0 full-scale clicks.',
        limitations:
          'Clipped to 1.5 s at 8 kHz (12,000 samples / 192,000 bits) for fast interactive Web Worker simulation without FEC or psychoacoustic codecs.',
        proposedImprovements:
          'Maintain channel Eb/N0 ≥ 8–9 dB (keeping BER < 10⁻⁴) or apply Unequal Error Protection / FEC on the top 4 bits of each 16-bit PCM sample.',
        solutionComparison: [
          {
            option: 'Increase Channel Eb/N0 Above 8.5 dB',
            pros: 'Eliminates audible MSB clicks completely and boosts reconstructed audio SNR above 35–45 dB.',
            cons: 'Requires stronger transmit power or closer link distance.',
          },
          {
            option: 'Protect Upper PCM Bits With FEC / Interleaving',
            pros: 'Prevents loud impulsive pops at moderate 4–6 dB SNR while small LSB errors stay faint.',
            cons: 'Adds parity bit overhead and slight framing latency.',
          },
        ],
        audienceQuestions: [
          {
            id: 'inv5-aud-q1',
            category: 'Audio Artifacts',
            question: 'Why do uncoded channel bit errors sound like sharp pops and clicks rather than gentle tape hiss?',
            answer:
              'In 16-bit PCM, flipping the top bit (MSB) reverses or shifts the sample by half of full scale (±1.0), creating an instantaneous impulse click—even though 99% of bits arrived correctly.',
          },
          {
            id: 'inv5-aud-q2',
            category: 'Modulation Comparison',
            question: 'How does Gray-QPSK compare to BPSK when transmitting the same audio clip at equal Eb/N0?',
            answer:
              'Gray-QPSK sends twice as many audio samples per channel symbol while maintaining nearly identical BER and audio SNR at matched Eb/N0.',
          },
          {
            id: 'inv5-aud-q3',
            category: 'Real Wireless Audio',
            question: 'Why don’t Bluetooth headphones or Wi-Fi calls pop like this at 5 dB SNR?',
            answer:
              'Production audio links combine Forward Error Correction (FEC), CRC error detection, and packet retransmission/concealment so corrupted upper bits are repaired or smoothly masked before playback.',
          },
        ],
      },
    },
  },
};
