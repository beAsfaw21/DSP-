import type { InvestigatorQaSpec } from './qaTypes';

export const QA_INV1_TO_3: Record<'inv01' | 'inv02' | 'inv03', InvestigatorQaSpec> = {
  inv01: {
    investigatorId: 'inv01',
    main: {
      question:
        'How do Gaussian and uniform random signals differ, and why can two realizations from the same probability distribution produce different waveforms?',
      directAnswer:
        'Gaussian noise forms a bell curve with unlimited tails that occasionally produce large spikes past ±2σ or ±3σ, whereas variance-matched Uniform noise distributes values flatly inside a strict box of ±√3·σ (±1.732·σ) and can never step outside it. Two realizations from the same distribution differ sample-by-sample because a distribution only specifies the probability law (the ensemble), while each random seed draws a separate independent sequence of random numbers.',
      scientificReason:
        'Matching mean μ and variance σ² only constrains the first two statistical moments, not the shape or tail bounds of the probability density function (PDF). Gaussian noise models many tiny independent thermal fluctuations (Central Limit Theorem), leaving rare large excursions possible. Uniform noise assigns constant density across [μ − √3·σ, μ + √3·σ] and zero outside. Meanwhile, changing the PRNG seed starts a new pseudorandom trajectory from the identical PDF, so instantaneous waveforms diverge even though long-run averages converge to the same μ and σ².',
      formulaLatex: String.raw`f_N(x) = \frac{1}{\sigma\sqrt{2\pi}}\exp\!\left(-\frac{(x-\mu)^2}{2\sigma^2}\right), \qquad f_U(x) = \begin{cases}\dfrac{1}{2\sqrt{3}\,\sigma}, & |x-\mu|\le\sqrt{3}\,\sigma \\[4pt] 0, & \text{otherwise}\end{cases}`,
      formulaCaption:
        'Equal-variance Gaussian and Uniform PDFs share μ and σ², yet Uniform noise is strictly capped at ±√3·σ while Gaussian tails extend indefinitely.',
      symbols: [
        { symbolLatex: String.raw`x`, meaning: 'Random noise sample value at a single time index' },
        { symbolLatex: String.raw`\mu`, meaning: 'Population mean (center value or steady DC offset)' },
        { symbolLatex: String.raw`\sigma`, meaning: 'Population standard deviation (RMS noise strength)' },
        { symbolLatex: String.raw`\sqrt{3}\,\sigma`, meaning: 'Hard maximum amplitude bound (≈ 1.732·σ) for variance-matched Uniform noise' },
      ],
      theoryVsObservation:
        'Theory predicts identical population mean μ and variance σ² for both distributions and zero sample-by-sample correlation between Seed A and Seed B. In finite simulations (e.g., N = 300–400), observed sample means and variances fluctuate slightly around μ and σ², Gaussian realizations exceed ±1.732·σ while Uniform stays strictly inside, and Seed A vs. Seed B traces show non-zero point-by-point RMS difference.',
      connectedApplications: [
        'Audio signal generation and realistic speech-like signals',
        'Random noise generation in electronic and sensor systems',
        'Simulation of random disturbances in measurement systems',
      ],
      engineeringSignificance:
        'Designers cannot size hardware headroom, alarm thresholds, or ADC quantization budgets from mean and variance alone—Gaussian tails require ~3σ spike margins while seed isolation enables deterministic A/B verification.',
      limitations:
        'This comparison assumes stationary, additive, independent noise. Real electronic systems may mix thermal Gaussian noise with Uniform ADC quantization, nonlinear saturation, or slow correlated drift.',
    },
    expectedQuestions: [
      {
        id: 'inv1-exp-med-practical',
        sourceType: 'Application Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Random noise generation in electronic and sensor systems',
        question:
          'How do bell-curve outliers, bounded Uniform limits, steady offset bias, and sample-to-sample correlation change sensor reliability and RMSE?',
        directAnswer:
          'Gaussian bell-curve tails create rare peak spikes above ±1.732·σ that can trigger false threshold alarms, Uniform noise stays safely inside ±√3·σ, a steady DC offset shifts every reading and creates a permanent RMSE floor that averaging cannot remove, and AR(1) sample correlation makes errors linger in slow waves that reduce effective independent sample count.',
        scientificReason:
          'Total root-mean-square error combines deterministic bias and random spread in quadrature: RMSE ≈ √(b_offset² + σ²). Bias adds b_offset² permanently to every sample, while positive AR(1) correlation ties consecutive samples together so variance drops slower during averaging (N_eff ≈ N(1−a)/(1+a)).',
        formulaLatex: String.raw`\text{RMSE} = \sqrt{\frac{1}{N}\sum_{n=0}^{N-1}(y[n]-s_{\text{ref}}[n])^2} \approx \sqrt{b_{\text{offset}}^2 + \sigma^2}, \qquad N_{\text{eff}} \approx N\frac{1-a}{1+a}`,
        formulaCaption: 'RMSE combines steady bias and random noise power; AR(1) memory shrinks effective independent samples.',
        symbols: [
          { symbolLatex: String.raw`y[n]`, meaning: 'Measured noisy sensor sample' },
          { symbolLatex: String.raw`s_{\text{ref}}[n]`, meaning: 'Clean synthetic reference waveform' },
          { symbolLatex: String.raw`b_{\text{offset}}`, meaning: 'Steady DC calibration offset' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Random noise standard deviation' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) sample-to-sample correlation factor (|a| < 1)' },
          { symbolLatex: String.raw`N_{\text{eff}}`, meaning: 'Effective number of independent samples' },
        ],
        evidenceDemonstrates:
          'The Sensor Simulator plots and telemetry table show Gaussian peak excursion exceeding ±√3·σ while Uniform remains capped, and show RMSE rising immediately whenever DC offset is non-zero.',
        theoryVsObservation:
          'Theory predicts RMSE = √(b_offset² + σ²). Finite runs match this within sampling fluctuation, unless N is very small or correlated AR(1) waves skew the single-window sample mean.',
        engineeringSignificance:
          'Separating bias from random tail spread tells hardware engineers whether to perform zero-point sensor calibration (removing b_offset) or widen threshold margins and filtering (handling 3σ spikes and AR(1) drift).',
        limitations:
          'Uses a synthetic 100 Hz educational waveform; excludes 50/60 Hz mains pickup, nonlinear ADC saturation, and clinical patient telemetry.',
      },
      {
        id: 'inv1-exp-med-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Simulation of random disturbances in measurement systems',
        question:
          'How can random signal analysis help engineers tell steady sensor bias, random jitter, and occasional voltage spikes apart?',
        directAnswer:
          'Measuring the sample mean separates steady DC bias from zero-mean jitter, sample standard deviation quantifies random spread, and comparing the empirical histogram against Gaussian vs. Uniform PDFs plus peak excursion reveals whether extreme outlier spikes are occurring.',
        scientificReason:
          'A steady offset shifts the entire error distribution center to μ = b_offset ≠ 0, whereas zero-mean random jitter balances positive and negative errors around 0. Checking peak magnitude |e|_max against √3·σ distinguishes bounded quantization jitter from unbounded Gaussian thermal tails.',
        formulaLatex: String.raw`\bar{e} = \frac{1}{N}\sum_{n=0}^{N-1}(y[n]-s_{\text{ref}}[n]) \approx b_{\text{offset}}, \qquad s_e = \sqrt{\frac{1}{N-1}\sum_{n=0}^{N-1}(e[n]-\bar{e})^2} \approx \sigma`,
        formulaCaption: 'Sample error mean isolates DC calibration bias while sample std isolates random jitter.',
        symbols: [
          { symbolLatex: String.raw`\bar{e}`, meaning: 'Average measurement error across N samples' },
          { symbolLatex: String.raw`s_e`, meaning: 'Unbiased sample standard deviation of the noise error' },
          { symbolLatex: String.raw`b_{\text{offset}}`, meaning: 'True steady sensor calibration offset' },
          { symbolLatex: String.raw`N`, meaning: 'Total number of recorded samples' },
        ],
        evidenceDemonstrates:
          'In the Sensor Simulator, clearing DC offset drops mean error back near 0 mV and lowers RMSE, while the histogram and peak-excursion bars immediately reveal Gaussian outlier spikes beyond ±1.732·σ.',
        theoryVsObservation:
          'Under clean calibration (b_offset = 0), theory expects ē = 0, but finite samples show small random mean wiggle of order σ/√N (or larger if noise is AR(1) correlated).',
        engineeringSignificance:
          'Prevents technicians from misdiagnosing simple calibration drift as hardware noise or tuning filters when a simple tare/zero subtraction solves the permanent error floor.',
        limitations:
          'Requires a known clean reference or zero-input calibration baseline to compute exact sample-by-sample error e[n].',
      },
      {
        id: 'inv1-med-q1',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Random noise generation in electronic and sensor systems',
        question: 'Why does sensor noise occur in real measurement electronics?',
        directAnswer:
          'Tiny random thermal motion of electrons in resistors and semiconductors creates Gaussian thermal noise, analog-to-digital rounding adds Uniform quantization noise, component aging or temperature shifts create steady DC offsets, and slow drift creates correlated fluctuations.',
        scientificReason:
          'Any resistor above absolute zero has thermal agitation power proportional to temperature and bandwidth (Johnson-Nyquist noise), while finite-bit ADCs round continuous voltages into discrete steps of width Δ, yielding uniform rounding error inside [−Δ/2, +Δ/2].',
        formulaLatex: String.raw`v_{n,\text{thermal}}^2 = 4 k_B T R B, \qquad \sigma_q^2 = \frac{\Delta^2}{12}`,
        formulaCaption: 'Thermal noise variance scales with temperature T, resistance R, and bandwidth B; ADC quantization variance scales with step size Δ².',
        symbols: [
          { symbolLatex: String.raw`k_B`, meaning: 'Boltzmann constant (1.38 × 10⁻²³ J/K)' },
          { symbolLatex: String.raw`T`, meaning: 'Absolute temperature in Kelvin' },
          { symbolLatex: String.raw`R`, meaning: 'Sensor/input resistance in Ohms' },
          { symbolLatex: String.raw`B`, meaning: 'Measurement bandwidth in Hz' },
          { symbolLatex: String.raw`\Delta`, meaning: 'ADC quantization step size' },
        ],
        evidenceDemonstrates:
          'The Sensor Simulator demonstrates how thermal Gaussian noise, bounded Uniform quantization, DC offset, and AR(1) drift each distort the same 100 Hz waveform differently.',
        theoryVsObservation:
          'Real circuits exhibit continuous mixtures of these components; our simulator isolates each noise term cleanly so its individual impact on RMSE and SNR can be measured.',
        engineeringSignificance:
          'Links stochastic simulation directly to physical analog design levers: cooling or lowering input impedance R and bandwidth B cuts thermal σ, while adding ADC bits halves Δ and slashes quantization noise by 4×.',
        limitations:
          'Does not simulate shot noise in optical/photodiode junctions or external 50/60 Hz electromagnetic coupling (covered in Investigation 04).',
      },
      {
        id: 'inv1-med-q2',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Random noise generation in electronic and sensor systems',
        question: 'Why do Gaussian and Uniform noise behave differently when they have the exact same variance?',
        directAnswer:
          'Variance only measures average squared distance from the mean, not extreme bounds. Uniform noise is trapped inside ±√3·σ (±1.732·σ), whereas Gaussian noise concentrates near the center and has infinite tails that occasionally jump past ±2·σ or ±3·σ.',
        scientificReason:
          'For Uniform noise on [−a, +a], variance is a²/3, so matching variance σ² forces a = √3·σ. No sample can ever exceed √3·σ. A Gaussian distribution has non-zero density exp(−x²/(2σ²)) for arbitrarily large |x|, so ~4.5% of samples exceed ±2·σ and ~0.27% exceed ±3·σ.',
        formulaLatex: String.raw`\sigma_U^2 = \sigma_G^2 = \sigma^2 \quad \Longrightarrow \quad \max|w_U| \le \sqrt{3}\,\sigma \approx 1.732\,\sigma < \max|w_G|`,
        formulaCaption: 'Equal variance still yields a strict ±1.732·σ ceiling for Uniform noise versus unbounded Gaussian spikes.',
        symbols: [
          { symbolLatex: String.raw`\sigma_U^2, \sigma_G^2`, meaning: 'Population variances of Uniform and Gaussian noise' },
          { symbolLatex: String.raw`w_U, w_G`, meaning: 'Individual Uniform and Gaussian noise samples' },
          { symbolLatex: String.raw`\sqrt{3}\,\sigma`, meaning: 'Maximum possible excursion for zero-mean Uniform noise' },
        ],
        evidenceDemonstrates:
          'Comparing Condition A (Gaussian) and Condition B (Uniform) at equal σ in the Sensor Simulator shows nearly identical RMSE and SNR, while Peak Excursion bars and histograms confirm Gaussian spikes surpass the dashed ±√3·σ line.',
        theoryVsObservation:
          'Theory guarantees Uniform stays 100% inside ±√3·σ and predicts ~8.3% of Gaussian samples fall outside ±1.732·σ. In short runs (e.g., N = 50), Gaussian might occasionally stay modest by chance, whereas larger N reliably exposes tail spikes.',
        engineeringSignificance:
          'Guides peak-to-average crest-factor budgeting in op-amps, comparators, and threshold detectors: systems built for bounded ±1.732·σ quantization will clip or false-trip if exposed to equal-RMS Gaussian noise.',
        limitations:
          'Assumes zero-mean unclipped signals; hardware saturation clips both distributions if amplitudes exceed supply rails.',
      },
      {
        id: 'inv1-med-q3',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Simulation of random disturbances in measurement systems',
        question: 'Why does taking more samples NOT fix a steady DC offset?',
        directAnswer:
          'Because every single sample has the exact same constant shift b_offset added in the same direction, averaging N samples still equals b_offset. You must calibrate or subtract the DC offset first before averaging random noise.',
        scientificReason:
          'By linearity of expectation, the sample mean of y_error[n] = b_offset + w[n] is b_offset + (1/N)∑w[n]. As N grows, only the zero-mean random term (1/N)∑w[n] shrinks toward 0 as σ/√N, while b_offset remains completely unchanged.',
        formulaLatex: String.raw`\bar{e}_N = b_{\text{offset}} + \frac{1}{N}\sum_{n=0}^{N-1} w[n] \xrightarrow{N\to\infty} b_{\text{offset}}, \qquad \text{RMSE} \xrightarrow{N\to\infty} \sqrt{b_{\text{offset}}^2 + \sigma^2}`,
        formulaCaption: 'Taking infinite samples removes finite-mean uncertainty, not systematic bias b_offset.',
        symbols: [
          { symbolLatex: String.raw`\bar{e}_N`, meaning: 'Average error over N samples' },
          { symbolLatex: String.raw`b_{\text{offset}}`, meaning: 'Constant systematic DC calibration bias' },
          { symbolLatex: String.raw`w[n]`, meaning: 'Zero-mean random noise fluctuation' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Standard deviation of random noise w[n]' },
        ],
        evidenceDemonstrates:
          'When DC Offset is set to +0.35 mV in the Sensor Simulator, increasing Sample Count from 200 to 1,000 leaves Mean Error stuck near +0.35 mV and keeps RMSE above 0.35 mV until the offset is zeroed.',
        theoryVsObservation:
          'Theory states E[ē_N] = b_offset for every N ≥ 1. Live runs confirm the sample mean hovers around b_offset ± σ/√N regardless of how large N becomes.',
        engineeringSignificance:
          'Saves processing latency and memory by stopping engineers from throwing oversized averaging filters at systematic calibration errors that require offset subtraction instead.',
        limitations:
          'Applies to constant DC bias; if bias slowly reverses sign (AC drift), a DC-blocking high-pass filter can remove slow wander at the cost of altering very low-frequency signal components.',
      },
      {
        id: 'inv1-med-q4',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Simulation of random disturbances in measurement systems',
        question: 'What changes when sensor noise becomes correlated AR(1) instead of white?',
        directAnswer:
          'Consecutive noise samples stop jumping independently and instead follow smooth, lingering waves. Errors stay positive or negative for many samples in a row, reducing the effective number of independent measurements and slowing down simple averaging.',
        scientificReason:
          'In an AR(1) disturbance w_corr[n] = a·w_corr[n−1] + u[n] with a > 0, each sample carries memory of past samples. Neighboring samples reinforce rather than cancel each other, inflating the variance of the sample mean from σ²/N to roughly (σ²/N)·((1+a)/(1−a)).',
        formulaLatex: String.raw`w_{\text{corr}}[n] = a\,w_{\text{corr}}[n-1] + u[n], \qquad \text{Var}(\bar{w}) \approx \frac{\sigma^2}{N}\left(\frac{1+a}{1-a}\right) \;\Longrightarrow\; N_{\text{eff}} \approx N\frac{1-a}{1+a}`,
        formulaCaption: 'Positive correlation a > 0 shrinks effective independent samples N_eff and slows mean convergence.',
        symbols: [
          { symbolLatex: String.raw`w_{\text{corr}}[n]`, meaning: 'Correlated noise value at step n' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) persistence factor between consecutive steps' },
          { symbolLatex: String.raw`u[n]`, meaning: 'Fresh white innovation noise' },
          { symbolLatex: String.raw`N_{\text{eff}}`, meaning: 'Effective independent sample count' },
        ],
        evidenceDemonstrates:
          'Enabling Correlated Noise in the Sensor Simulator visibly turns jagged sample-to-sample fuzz into slow wandering baseline waves and triggers the N_eff reliability notice.',
        theoryVsObservation:
          'With a = 0.85 and N = 300, theory predicts N_eff ≈ 300 × (0.15/1.85) ≈ 24 independent samples, explaining why sample means deviate much further from zero than white noise of identical σ.',
        engineeringSignificance:
          'Prevents overconfident error bars and under-sized capture windows when measuring slow temperature, baseline wander, or mechanical drift where consecutive points are not independent.',
        limitations:
          'Assumes stationary first-order exponential correlation (|a| < 1); multi-pole filter drift or 1/f flicker noise requires higher-order models.',
      },
      {
        id: 'inv1-med-q5',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Simulation of random disturbances in measurement systems',
        question: 'How does your simulation prove an improvement works?',
        directAnswer:
          'By keeping the random seed and clean reference fixed while changing only one fix at a time (zeroing DC offset or lowering σ), the Before/After verification panel and Condition A vs. B telemetry prove exact numerical reductions in RMSE, peak error, and SNR gain.',
        scientificReason:
          'Deterministic PRNG seeding guarantees an identical noise sequence between runs, removing random luck from comparisons. Any drop in RMSE from √(b² + σ²) down to σ (or lower) isolates the exact mathematical contribution of the fix.',
        formulaLatex: String.raw`\Delta\text{RMSE} = \text{RMSE}_{\text{before}} - \text{RMSE}_{\text{after}}, \qquad \Delta\text{SNR}_{\text{dB}} = \text{SNR}_{\text{after}} - \text{SNR}_{\text{before}}`,
        formulaCaption: 'Controlled seeded A/B verification quantifies exact RMSE reduction and SNR gain.',
        symbols: [
          { symbolLatex: String.raw`\Delta\text{RMSE}`, meaning: 'Measured reduction in root-mean-square error after applying a fix' },
          { symbolLatex: String.raw`\Delta\text{SNR}_{\text{dB}}`, meaning: 'Signal-to-noise ratio improvement in decibels' },
        ],
        evidenceDemonstrates:
          'Clicking a corrective fix in Section G or loading the Sensor Challenge records live Before/After deltas in RMSE, Mean Error, and SNR side-by-side.',
        theoryVsObservation:
          'Theory predicts exact elimination of b_offset² when offset is removed and halving of RMSE when σ is halved at zero bias. Observed numbers match theory within floating-point precision when seed and N are locked.',
        engineeringSignificance:
          'Establishes controlled, seeded A/B regression testing so algorithm improvements are verified quantitatively rather than misattributed to lucky random noise draws.',
        limitations:
          'Simulated improvements demonstrate statistical mechanism validity under synthetic additive noise, not hardware component tolerances.',
      },
      {
        id: 'inv1-med-q6',
        sourceType: 'Expected Question',
        applicationKey: 'medical',
        applicationTitle: 'Electronic Noise & Measurement Disturbance Lab (Synthetic Sensor Model)',
        assignedApplication: 'Random noise generation in electronic and sensor systems',
        question: 'Can this tool be used to screen or diagnose real patient sensor data?',
        directAnswer:
          'No. It is strictly a synthetic 100 Hz engineering teaching simulator built to study noise distributions, bias, and RMSE—it has no patient data input, clinical calibration, or regulatory medical validation.',
        scientificReason:
          'Real biomedical telemetry includes physiological variability, electrode motion artifacts, 50/60 Hz powerline coupling, and patient-specific baseline dynamics that are intentionally omitted so basic stochastic laws remain clear.',
        formulaLatex: String.raw`s_{\text{ref}}[n] = 1.0 + 0.55\sin(2\pi \cdot 1.2\,t_n) + 0.22\sin(2\pi \cdot 2.4\,t_n + 0.6)`,
        formulaCaption: 'Deterministic two-tone educational test waveform used solely for synthetic noise testing.',
        symbols: [
          { symbolLatex: String.raw`s_{\text{ref}}[n]`, meaning: 'Synthetic non-clinical periodic test waveform' },
          { symbolLatex: String.raw`t_n`, meaning: 'Sample timestamp n / 100 s' },
        ],
        evidenceDemonstrates:
          'The clean reference waveform in the Sensor Simulator is a fixed 1.2 Hz + 2.4 Hz periodic test curve used solely as ground truth to measure RMSE and SNR.',
        theoryVsObservation:
          'Because ground truth s_ref[n] is known analytically in simulation, exact RMSE and SNR can be verified—whereas in real clinical devices, clean ground truth is unknown.',
        engineeringSignificance:
          'Enforces strict model boundary discipline in engineering reviews so synthetic teaching benchmarks are never confused with validated clinical diagnostic instruments.',
        limitations:
          'Never apply educational simulations to clinical decision-making, medical screening, or patient monitoring.',
      },
      {
        id: 'inv1-exp-aud-practical',
        sourceType: 'Application Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio & Speech-Like Signal Generation Lab',
        assignedApplication: 'Audio signal generation and realistic speech-like signals',
        question:
          'How do signal type, fundamental frequency, amplitude, noise shape, and random seed alter synthesized audio waveforms, SNR, and perceived quality?',
        directAnswer:
          'Signal type and fundamental frequency set the harmonic pitch structure, signal amplitude scales clean power by A_sig² (lifting SNR for fixed noise), noise shape determines whether peaks stay bounded (Uniform) or spike (Gaussian) and whether noise sounds like bright hiss (white) or bass rumble (AR(1)), and random seed selects a distinct sample path with the same statistical law.',
        scientificReason:
          'Audio SNR depends on the ratio of signal power to total noise power (μ² + σ²). Raising A_sig increases signal power quadratically without changing noise power, while changing noise correlation redistributes the exact same noise power across frequencies (heard as hiss vs. rumble).',
        formulaLatex: String.raw`\text{SNR}_{\text{dB}} = 10\log_{10}\!\left(\frac{\frac{1}{N}\sum_{n=0}^{N-1} s[n]^2}{\mu_{\text{noise}}^2 + \sigma_{\text{noise}}^2}\right)`,
        formulaCaption: 'Audio SNR scales with clean signal power divided by DC bias squared plus random noise variance.',
        symbols: [
          { symbolLatex: String.raw`s[n]`, meaning: 'Clean synthesized or uploaded audio sample' },
          { symbolLatex: String.raw`\mu_{\text{noise}}`, meaning: 'Added DC audio offset in full-scale (FS) units' },
          { symbolLatex: String.raw`\sigma_{\text{noise}}`, meaning: 'Added random noise standard deviation (FS)' },
          { symbolLatex: String.raw`N`, meaning: 'Number of analyzed audio samples' },
        ],
        evidenceDemonstrates:
          'Switching between Harmonic, Speech-Like Formant, and Chirp presets or sliding Signal Amplitude and Noise Std immediately updates SNR, waveforms, noise histograms, STFT spectrograms, and Web Audio playback.',
        theoryVsObservation:
          'Theory predicts +6 dB SNR when doubling signal amplitude or halving noise σ. Live measurements track this closely, unless combined signal + noise clips at ±1.0 FS or sample counts are very small.',
        engineeringSignificance:
          'Guides audio gain-staging and test-fixture generation: engineers maximize clean signal swing without hitting ±1.0 FS clipping while matching noise spectrum and peak statistics to real acoustic environments.',
        limitations:
          'Mono audio capped at 8 s / 24 kHz; ignores stereo spatial acoustics and human ear Fletcher-Munson equal-loudness weighting.',
      },
      {
        id: 'inv1-exp-aud-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio & Speech-Like Signal Generation Lab',
        assignedApplication: 'Audio signal generation and realistic speech-like signals',
        question:
          'Why do two corrupted audio tracks with the same SNR in dB still sound and behave differently?',
        directAnswer:
          'Because SNR only measures total noise power relative to signal power, hiding both amplitude tail extremes (Gaussian clicks vs. bounded Uniform dither) and frequency color (white broadband hiss vs. low-frequency AR(1) bass rumble).',
        scientificReason:
          'Two noise signals can have identical σ² and μ = 0 (yielding equal SNR) while having completely different autocorrelation ρ[1] and tail probabilities. White noise has ρ[1] ≈ 0 (flat spectrum), whereas positive AR(1) has ρ[1] ≈ a (low-pass spectrum).',
        formulaLatex: String.raw`P_{\text{noise}} = \mu^2 + \sigma^2 \quad (\text{sets SNR}), \qquad \rho[1] \approx a \quad (\text{sets hiss vs. rumble})`,
        formulaCaption: 'Total noise power sets SNR; lag-1 correlation and distribution tails govern sound texture and clipping risk.',
        symbols: [
          { symbolLatex: String.raw`P_{\text{noise}}`, meaning: 'Total added noise power (FS²)' },
          { symbolLatex: String.raw`\rho[1]`, meaning: 'Lag-1 sample autocorrelation' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) correlation coefficient' },
        ],
        evidenceDemonstrates:
          'In Audio Lab Correlation comparison mode, Cond A (White) and Cond B (AR(1)) show nearly identical dB SNR while displaying drastically different STFT spectrogram floors and clearly audible hiss vs. rumble during playback.',
        theoryVsObservation:
          'Theory expects matched SNR between White and variance-normalized AR(1) noise. Finite 1.5 s realizations match within ~0.3 dB while ρ[1] separates near 0 vs. a.',
        engineeringSignificance:
          'Demonstrates why speech codecs and hearing-aid evaluators use spectral shaping and perceptual metrics rather than broadband dB SNR alone when judging listening comfort and intelligibility.',
        limitations:
          'Browser speaker/headphone frequency response affects how audible low-frequency AR(1) rumble sounds during playback.',
      },
      {
        id: 'inv1-aud-q1',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio & Speech-Like Signal Generation Lab',
        assignedApplication: 'Audio signal generation and realistic speech-like signals',
        question: 'Why do white noise and AR(1) noise sound different even when they have the exact same SNR?',
        directAnswer:
          'SNR only compares total power. White noise spreads power evenly across every frequency up to fs/2 (sounding like bright hiss), whereas positive AR(1) correlation concentrates power into low frequencies near 0 Hz (sounding like warm bass rumble).',
        scientificReason:
          'By the Wiener-Khinchin theorem, memoryless white noise (ρ[k] = 0 for k > 0) transforms to a flat PSD, while positive AR(1) correlation (ρ[k] = a^|k|) transforms to a low-pass PSD peaked at f = 0 Hz.',
        formulaLatex: String.raw`S_{\text{AR(1)}}(f) = \frac{2\,\sigma_w^2/f_s}{1 + a^2 - 2a\cos(2\pi f/f_s)}`,
        formulaCaption: 'Positive a boosts low-frequency spectral power while reducing high-frequency hiss at equal total variance.',
        symbols: [
          { symbolLatex: String.raw`S_{\text{AR(1)}}(f)`, meaning: 'One-sided noise power spectral density at frequency f' },
          { symbolLatex: String.raw`\sigma_w^2`, meaning: 'Innovation variance scaled by (1 − a²) to preserve total noise power' },
          { symbolLatex: String.raw`f_s`, meaning: 'Audio sampling rate (Hz)' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) lag-1 correlation parameter' },
        ],
        evidenceDemonstrates:
          'Comparing Cond A (White) vs. Cond B (AR(1)) spectrograms in the Audio Lab reveals bright energy across 0–8 kHz for white noise versus dark energy concentrated below 1 kHz for AR(1).',
        theoryVsObservation:
          'Both tracks measure nearly equal total SNR, confirming total power conservation while time-frequency spectrograms and playback expose the spectral tilt.',
        engineeringSignificance:
          'Shows audio engineers whether wind/rumble noise requires a high-pass filter (targeting low-frequency AR(1) energy) versus broadband spectral subtraction (for flat white hiss).',
        limitations:
          'Human ear sensitivity peaks around 2–4 kHz, so bright white hiss often sounds louder than bass AR(1) rumble at identical physical power.',
      },
      {
        id: 'inv1-aud-q2',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio & Speech-Like Signal Generation Lab',
        assignedApplication: 'Audio signal generation and realistic speech-like signals',
        question: 'Why does Gaussian noise risk occasional audio clicks or clipping more than Uniform noise at the same σ?',
        directAnswer:
          'Gaussian noise has unbounded tails that occasionally spike past ±3·σ, pushing peaks past the ±1.0 FS digital ceiling, whereas Uniform noise never exceeds ±√3·σ (±1.732·σ).',
        scientificReason:
          'Digital audio waveforms clip whenever |s[n] + w[n]| > 1.0 FS. Because max|w_Gaussian| grows slowly with √(2 ln N) while max|w_Uniform| is fixed at √3·σ, Gaussian noise requires ~1.7× more peak headroom at equal RMS noise power.',
        formulaLatex: String.raw`\max|w_{\text{Uniform}}| \le \sqrt{3}\,\sigma \approx 1.732\,\sigma, \qquad \mathbb{P}(|w_{\text{Gaussian}}| > 3\sigma) \approx 0.27\%`,
        formulaCaption: 'At equal σ, Gaussian noise produces rare >3σ excursions that clip audio headroom sooner.',
        symbols: [
          { symbolLatex: String.raw`\sigma`, meaning: 'RMS noise standard deviation in full-scale (FS) units' },
          { symbolLatex: String.raw`w_{\text{Uniform}}, w_{\text{Gaussian}}`, meaning: 'Uniform and Gaussian noise sample amplitudes' },
        ],
        evidenceDemonstrates:
          'In Distribution mode in the Audio Lab, the Peak Noise Excursion readout and Noise Distribution Histogram confirm Gaussian tails reach 2.5σ–3.5σ while Uniform forms a flat rectangle ending sharply at ±1.732σ.',
        theoryVsObservation:
          'Over 24,000 audio samples (1.5 s @ 16 kHz), theory expects ~65 Gaussian samples beyond ±3σ and zero Uniform samples beyond ±1.732σ; measured audio peaks match this directly.',
        engineeringSignificance:
          'Determines exact digital headroom reserves (typically ≥ 10–12 dB crest margin) and explains why Uniform audio dither behaves cleanly near 0 dBFS without harsh Gaussian clicks.',
        limitations:
          'Browser Web Audio output softly limits or clips samples exceeding ±1.0 FS.',
      },
      {
        id: 'inv1-aud-q3',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio & Speech-Like Signal Generation Lab',
        assignedApplication: 'Audio signal generation and realistic speech-like signals',
        question: 'Why does changing only the random seed still change the exact waveform?',
        directAnswer:
          'A random seed sets the starting state of the pseudorandom number generator (Mulberry32). Changing the seed produces a completely independent sample-by-sample noise realization drawn from the same statistical distribution.',
        scientificReason:
          'A random process is defined by probability rules (μ, σ, PDF shape), not a single fixed waveform. Different seeds draw independent samples from that ensemble, so sample-by-sample correlation between Seed A and Seed B is near zero while their global histograms and SNR match.',
        formulaLatex: String.raw`w_A[n],\, w_B[n] \stackrel{\text{i.i.d.}}{\sim} f_W(w), \qquad \text{RMS}(w_A - w_B) \approx \sqrt{2}\,\sigma`,
        formulaCaption: 'Two independent realizations from the same distribution differ by √2·σ RMS even though their moments match.',
        symbols: [
          { symbolLatex: String.raw`w_A[n], w_B[n]`, meaning: 'Noise realizations generated from Seed A and Seed B' },
          { symbolLatex: String.raw`f_W(w)`, meaning: 'Shared probability density function' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Shared noise standard deviation' },
        ],
        evidenceDemonstrates:
          'In Realization comparison mode, Cond A (Seed 101) and Cond B (Seed 202) show different sample wiggles on the zoomed waveform plot while reporting almost identical SNR and matching histogram curves.',
        theoryVsObservation:
          'Theory expects the RMS difference between two independent realizations to be √2·σ; observed inter-run RMS matches closely while sample-by-sample traces diverge.',
        engineeringSignificance:
          'Teaches engineers to run Monte Carlo multi-seed sweeps rather than judging a noise-reduction algorithm from one lucky waveform, while locking seeds for reproducible unit tests.',
        limitations:
          'Pseudorandom generators are deterministic given a seed—reusing the same seed reproduces the exact waveform bit-for-bit.',
      },
    ],
    engineeringInterpretation:
      'Engineers cannot rely on a single mean and variance number to characterize real-world noise. You must verify DC bias separately from random variance, inspect distribution tails for spike headroom (Gaussian vs. Uniform), and check lag correlation to see whether errors drift slowly or cancel rapidly.',
    practicalSignificance:
      'Separating bias, tail shape, and correlation prevents wasted averaging on uncalibrated sensors, sets realistic 3σ alarm/headroom margins in audio and electronic front-ends, and guarantees reproducible A/B testing via explicit PRNG seeding.',
    finalConclusion:
      'Gaussian and variance-matched Uniform signals share identical μ and σ² yet differ critically in tail excursions (±∞ vs. ±1.732·σ). Different seeds yield distinct sample paths from the same statistical law, and real sensor/audio reliability depends jointly on DC calibration, tail bounds, and temporal correlation.',
  },

  inv02: {
    investigatorId: 'inv02',
    main: {
      question:
        'How does increasing the number of random samples affect the accuracy of estimated mean, variance, and probability distributions?',
      directAnswer:
        'Increasing the number of stationary random samples N reduces the standard error of the sample mean inversely with √N (so 100× more samples reduces mean error by 10×), narrows the fluctuation of the unbiased sample variance s² around true σ², and smooths normalized empirical histograms onto the exact analytical PDF curve.',
      scientificReason:
        'For independent, identically distributed (i.i.d.) random samples with variance σ², positive and negative fluctuations partially cancel when summed. The variance of the sample mean scales as σ²/N, so its standard error scales as σ/√N. Dividing sample variance by (N − 1) rather than N corrects Bessel bias from estimating the mean from the same data, while normalizing histogram bin counts by N·Δb makes total bar area equal 1.0 so bin heights converge directly to the true PDF.',
      formulaLatex: String.raw`\bar{x} = \frac{1}{N}\sum_{n=0}^{N-1} x[n], \qquad \text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}, \qquad s^2 = \frac{1}{N-1}\sum_{n=0}^{N-1}(x[n]-\bar{x})^2, \qquad \hat{f}_k = \frac{\text{count}_k}{N \cdot \Delta b}`,
      formulaCaption:
        'Sample mean precision improves at rate 1/√N, Bessel-corrected s² is unbiased, and normalized histograms converge to f(x).',
      symbols: [
        { symbolLatex: String.raw`N`, meaning: 'Number of samples in the observation window' },
        { symbolLatex: String.raw`\bar{x}`, meaning: 'Sample mean estimate' },
        { symbolLatex: String.raw`\text{SE}(\bar{x})`, meaning: 'Standard error (typical distance of x̄ from true μ)' },
        { symbolLatex: String.raw`s^2`, meaning: 'Unbiased sample variance (using N − 1 denominator)' },
        { symbolLatex: String.raw`\hat{f}_k`, meaning: 'Normalized histogram probability density in bin k of width Δb' },
      ],
      theoryVsObservation:
        'Theory predicts a 10× drop in SE when N rises from 100 to 10,000. In finite simulations, individual runs occasionally land closer or slightly farther from μ than SE by luck, yet across N = 100, 1,000, and 10,000 the convergence table and histogram bars visibly tighten onto the analytical curve—provided the process stays stationary.',
      connectedApplications: [
        'Image noise and camera sensor noise',
        'Statistical analysis of noisy images',
        'Noise characterization in measurement systems',
      ],
      engineeringSignificance:
        'Sets exact sample-budget sizing rules (N ∝ σ²/ε²) across sensor calibration, industrial control, and imaging so engineers balance noise averaging against fault latency and clipping limits.',
      limitations:
        'The 1/√N law assumes stationary, independent samples. If the underlying mean drifts or steps (non-stationary temperature fault), or if 8-bit image pixels clip at [0, 255], larger N no longer converges to the calibrated baseline.',
    },
    expectedQuestions: [
      {
        id: 'inv2-exp-temp-practical',
        sourceType: 'Application Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question:
          'How many samples N should an engineer average to stabilize noisy temperature readings without hiding real temperature drift or sudden overheating?',
        directAnswer:
          'Average a medium-to-long steady window (typically N = 200–1,000) to shrink random noise error by 14×–32× when tracking a baseline, but keep a parallel short moving window (N ≈ 80–150) or variance monitor (s² vs. σ²) so sudden overheating steps are caught immediately without being smeared.',
        scientificReason:
          'Stationary mean error shrinks as σ/√N, giving diminishing returns past ~1,000 samples while introducing detection lag of roughly N/2 samples on a sudden step change. Comparing s² against calibrated sensor σ² immediately exposes non-stationary shifts regardless of window size.',
        formulaLatex: String.raw`\text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}, \qquad \text{Fault Bias Spread:} \;\; s^2 \approx \sigma^2 + \text{Var}(\mu[n])`,
        formulaCaption: 'Increasing N suppresses stationary jitter σ/√N, whereas non-stationary shifts inflate s² above σ².',
        symbols: [
          { symbolLatex: String.raw`N`, meaning: 'Averaging window length in samples' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Calibrated random sensor noise standard deviation (°C)' },
          { symbolLatex: String.raw`s^2`, meaning: 'Measured sample variance across the window (°C²)' },
          { symbolLatex: String.raw`\mu[n]`, meaning: 'Time-varying true process temperature during drift or step faults' },
        ],
        evidenceDemonstrates:
          'In Window Comparison mode in the Temperature Lab, Short Window (N=100) reacts quickly with noisier wobble while Long Window (N=1,000) stabilizes steady mean—and under Step Change, s² jumps far above σ² with a bimodal histogram.',
        theoryVsObservation:
          'Under Stable regime, observed SE follows σ/√N cleanly. Under Step Change or Gradual Drift, observed s² far exceeds calibrated σ², violating stationary convergence.',
        engineeringSignificance:
          'Drives dual-window industrial alarm design: long baselines eliminate nuisance false trips while short windows and variance monitoring catch sudden thermal runaway within seconds.',
        limitations:
          'Synthetic measurement log without thermocouple thermal lag or closed-loop PID heater dynamics.',
      },
      {
        id: 'inv2-exp-temp-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question:
          'How many temperature readings N do we need to estimate the baseline reliably without hiding a real heating fault?',
        directAnswer:
          'About N = 200 to 1,000 samples cuts random sensor noise error to under 7% of σ during steady operation, while pairing that baseline with a shorter window (N ≈ 100) and monitoring s² against σ² prevents real overheating faults from being averaged away.',
        scientificReason:
          'Because SE = σ/√N has diminishing returns (4× more samples only halves error), N = 400 already achieves 20× noise reduction over a single sample. Beyond N = 1,000, responsiveness to step faults degrades faster than precision improves.',
        formulaLatex: String.raw`N_{\text{target}} \approx \left(\frac{z_{\alpha/2}\,\sigma}{\epsilon_{\text{tol}}}\right)^2`,
        formulaCaption: 'Required stationary sample count scales quadratically with tighter error tolerance ε_tol.',
        symbols: [
          { symbolLatex: String.raw`N_{\text{target}}`, meaning: 'Minimum samples needed for desired baseline tolerance' },
          { symbolLatex: String.raw`\epsilon_{\text{tol}}`, meaning: 'Maximum acceptable random error in °C' },
          { symbolLatex: String.raw`z_{\alpha/2}`, meaning: 'Confidence multiplier (1.96 for 95% confidence)' },
        ],
        evidenceDemonstrates:
          'Comparing N = 100, 1,000, and 10,000 in the convergence table and toggling Short vs. Long windows in the Temperature Simulator demonstrates the exact 1/√N curve alongside alarm exceedance counts.',
        theoryVsObservation:
          'Theoretical SE matches steady-state runs within expected confidence intervals; non-stationary faults diverge immediately into elevated s² and alarm exceedances.',
        engineeringSignificance:
          'Turns vague noise complaints into an explicit sample-budget equation N_target = (z·σ/ε)² so instrumentation engineers neither waste bandwidth oversampling nor under-sample baselines.',
        limitations:
          'Assumes uncorrelated white sensor jitter; correlated thermal drift increases required N by (1+a)/(1−a).',
      },
      {
        id: 'inv2-temp-q1',
        sourceType: 'Expected Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question: 'Why does taking 4 times more readings only cut the average error in half instead of by 4×?',
        directAnswer:
          'Because independent random fluctuations cancel partially like a random walk rather than deterministically: averaging N samples cuts variance by 1/N, so standard deviation (the square root of variance) only shrinks by 1/√N.',
        scientificReason:
          'The variance of the sum of N independent errors is N·σ². Dividing the sum by N divides variance by N² (giving N·σ²/N² = σ²/N). Taking the square root gives standard error σ/√N, so 4× samples gives √4 = 2× tighter precision.',
        formulaLatex: String.raw`\text{Var}(\bar{x}) = \frac{N\,\sigma^2}{N^2} = \frac{\sigma^2}{N} \quad \Longrightarrow \quad \text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}`,
        formulaCaption: 'Variance drops linearly as 1/N, so standard error drops as its square root 1/√N.',
        symbols: [
          { symbolLatex: String.raw`\text{Var}(\bar{x})`, meaning: 'Variance of the sample average' },
          { symbolLatex: String.raw`\text{SE}(\bar{x})`, meaning: 'Standard error (standard deviation of the sample average)' },
          { symbolLatex: String.raw`N`, meaning: 'Number of averaged independent samples' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Single-sample noise standard deviation' },
        ],
        evidenceDemonstrates:
          'The N = 100, 1,000, and 10,000 convergence table proves mathematically and visually that 100× more samples (100 → 10,000) reduces theoretical and empirical error by ~10× (√100 = 10).',
        theoryVsObservation:
          'Theoretical SE drops strictly by 1/√N; individual sample runs show realistic scatter around that envelope because one realization is a single random draw.',
        engineeringSignificance:
          'Explains the steep diminishing-returns cost of brute-force averaging: cutting residual noise by 10× demands 100× more hardware integration time or sample memory.',
        limitations:
          'Breaks down if samples are positively correlated (errors drop slower than 1/√N) or if the process mean drifts during measurement.',
      },
      {
        id: 'inv2-temp-q2',
        sourceType: 'Expected Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question: 'Why does sample variance s² jump far above sensor σ² when a machine drifts or overheats?',
        directAnswer:
          'Because s² measures squared deviations around one single window average x̄. When the real temperature shifts from 75 °C to 79 °C, s² sums both random sensor jitter AND the large deterministic temperature jump across the window.',
        scientificReason:
          'Decomposing total spread yields s² ≈ σ_noise² + σ_trend², where σ_trend² is the variance of the moving process mean μ[n]. Even a +4 °C step halfway through a run adds (4/2)² = 4.0 °C² to s², dwarfing σ² = 0.56 °C².',
        formulaLatex: String.raw`s^2 \approx \sigma_{\text{sensor}}^2 + \frac{1}{N-1}\sum_{n=0}^{N-1}(\mu[n] - \bar{\mu})^2`,
        formulaCaption: 'Sample variance blends random noise variance with deterministic mean movement.',
        symbols: [
          { symbolLatex: String.raw`s^2`, meaning: 'Measured unbiased sample variance across the window' },
          { symbolLatex: String.raw`\sigma_{\text{sensor}}^2`, meaning: 'True calibrated random sensor noise variance' },
          { symbolLatex: String.raw`\mu[n]`, meaning: 'True underlying temperature at sample n' },
          { symbolLatex: String.raw`\bar{\mu}`, meaning: 'Average underlying temperature across the window' },
        ],
        evidenceDemonstrates:
          'Switching Condition B in the Temperature Simulator from Stable to Step Change (+4 °C) or Unstable Cycling causes s² to jump dramatically above Cond A while splitting the histogram into two humps.',
        theoryVsObservation:
          'Theory assumes stationarity (μ[n] constant); whenever s² >> σ² is observed, it proves the stationary assumption is broken and signals a process fault.',
        engineeringSignificance:
          'Uses a single variance ratio check (s² vs. calibrated σ²) as an automatic non-stationarity fault detector, stopping engineers from averaging across shifting machine states.',
        limitations:
          'A very brief spike inside a massive window (e.g., 5 hot samples inside N = 10,000) only slightly raises global s² and can go unnoticed without short-window checks.',
      },
      {
        id: 'inv2-temp-q3',
        sourceType: 'Expected Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question: 'Why do engineers divide sample variance by N − 1 instead of N?',
        directAnswer:
          'Because the sample average x̄ is calculated from the same data, it always sits slightly closer to those specific points than the true unknown mean μ—making ∑(x[n] − x̄)² systematically too small by a factor of (N − 1)/N. Dividing by N − 1 removes this downward bias.',
        scientificReason:
          'Algebraically, ∑(x[n] − μ)² = ∑(x[n] − x̄)² + N(x̄ − μ)². Since E[(x̄ − μ)²] = σ²/N, taking expectations gives E[∑(x[n] − x̄)²] = (N − 1)σ². Thus dividing by (N − 1) yields E[s²] = σ² exactly (Bessel’s correction).',
        formulaLatex: String.raw`\mathbb{E}\!\left[\frac{1}{N}\sum_{n=0}^{N-1}(x[n]-\bar{x})^2\right] = \frac{N-1}{N}\sigma^2 \quad \Longrightarrow \quad s^2 = \frac{1}{N-1}\sum_{n=0}^{N-1}(x[n]-\bar{x})^2`,
        formulaCaption: 'Bessel correction (N − 1) eliminates the (N − 1)/N bias present in short windows.',
        symbols: [
          { symbolLatex: String.raw`s^2`, meaning: 'Unbiased sample variance (ddof = 1)' },
          { symbolLatex: String.raw`N`, meaning: 'Number of samples in the window' },
          { symbolLatex: String.raw`\bar{x}`, meaning: 'Sample mean computed from the N samples' },
          { symbolLatex: String.raw`\sigma^2`, meaning: 'True population variance' },
        ],
        evidenceDemonstrates:
          'The Bessel Check readout in the Process Convergence Workbench compares 1/N vs. 1/(N−1) directly, showing a 5% difference at N = 20 that shrinks to 0.1% at N = 1,000.',
        theoryVsObservation:
          'Over many small-N trials, the average of (1/N) estimates falls consistently below σ², whereas the average of (1/(N−1)) estimates centers squarely on σ².',
        engineeringSignificance:
          'Prevents systematic under-estimation of sensor jitter and quality-control control-chart limits whenever short batch windows (N = 5–30) are evaluated on factory lines.',
        limitations:
          'Bessel correction guarantees unbiased variance s², though standard deviation √s² still has minor bias at very small N (and difference between N and N−1 becomes negligible for N > 500).',
      },
      {
        id: 'inv2-temp-q4',
        sourceType: 'Expected Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question: 'If larger N lowers error, why not always use N = 10,000 in factory alarms?',
        directAnswer:
          'Because a 10,000-sample average blends hours of old normal readings with new overheating readings, delaying alarm detection far too long while equipment or product quality is damaged.',
        scientificReason:
          'A rectangular moving average of length N acts as a low-pass filter with group delay ≈ (N − 1)/2 samples. A sudden +4 °C overheating step only pushes the 10,000-point mean up by +0.4 °C after 1,000 samples of fault have already passed.',
        formulaLatex: String.raw`\tau_{\text{lag}} \approx \frac{N - 1}{2}\,T_s, \qquad \Delta\bar{x}(k\text{ fault samples}) \approx \frac{k}{N}\,\Delta T_{\text{step}}`,
        formulaCaption: 'Window lag grows linearly with N, diluting early fault steps by k/N.',
        symbols: [
          { symbolLatex: String.raw`\tau_{\text{lag}}`, meaning: 'Approximate detection delay in seconds' },
          { symbolLatex: String.raw`N`, meaning: 'Window sample length' },
          { symbolLatex: String.raw`T_s`, meaning: 'Time between consecutive sensor readings' },
          { symbolLatex: String.raw`\Delta T_{\text{step}}`, meaning: 'Sudden temperature fault jump (°C)' },
        ],
        evidenceDemonstrates:
          'Switching the Temperature Lab to Window mode with Step Change active shows the Short Window crossing the alarm line rapidly while the Long Window averages past normal data and reacts sluggishly.',
        theoryVsObservation:
          'Theory proves an unavoidable variance-vs-responsiveness trade-off; live alarm exceedance counts confirm long windows smooth steady noise better but lag during steps.',
        engineeringSignificance:
          'Guides safety-critical control engineering away from blindly huge rectangular averages toward fast-response sequential detectors (EWMA/CUSUM) or short-plus-long monitors.',
        limitations:
          'EWMA or CUSUM sequential detectors outperform simple fixed rectangular averages in industrial alarm systems.',
      },
      {
        id: 'inv2-temp-q5',
        sourceType: 'Expected Question',
        applicationKey: 'temperature',
        applicationTitle: 'Industrial Temperature Monitoring Simulator (Synthetic)',
        assignedApplication: 'Noise characterization in measurement systems',
        question: 'What real-world sensor behaviors are excluded from this temperature model?',
        directAnswer:
          'This teaching model uses synthetic uncorrelated Gaussian readings and excludes physical probe thermal lag, spatial heat gradients across a tank, sensor drift calibration curves, and closed-loop PID heater dynamics.',
        scientificReason:
          'Physical temperature probes behave like first-order thermal low-pass filters (time constant τ_th) and sit inside closed-loop control loops that actively fight heat disturbances.',
        formulaLatex: String.raw`T_{\text{meas}}[n] = T_{\text{true}}[n] + w[n], \qquad w[n] \stackrel{\text{i.i.d.}}{\sim} \mathcal{N}(0, \sigma^2)`,
        formulaCaption: 'Simplified additive white-noise thermal model used to isolate 1/√N and stationarity principles.',
        symbols: [
          { symbolLatex: String.raw`T_{\text{meas}}[n]`, meaning: 'Simulated temperature reading (°C)' },
          { symbolLatex: String.raw`T_{\text{true}}[n]`, meaning: 'Synthetic regime baseline (stable, drift, step, or cycling)' },
          { symbolLatex: String.raw`w[n]`, meaning: 'Independent Gaussian sensor noise' },
        ],
        evidenceDemonstrates:
          'The Temperature Simulator focuses cleanly on how N and non-stationary shifts change sample mean, s², histograms, and alarm counts without conflating thermal time constants.',
        theoryVsObservation:
          'Because synthetic noise is strictly i.i.d., steady-state runs obey 1/√N cleanly, whereas real plant sensors often show correlated thermal inertia.',
        engineeringSignificance:
          'Clarifies what must still be characterized experimentally on physical hardware—probe thermal time constants and loop dynamics—before deploying statistical alarm thresholds to production plants.',
        limitations:
          'Never calibrate real factory safety interlocks using synthetic model numbers alone without physical probe characterization.',
      },
      {
        id: 'inv2-exp-img-practical',
        sourceType: 'Application Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Image noise and camera sensor noise',
        question:
          'How do noise model, noise strength σ, and 8-bit [0, 255] clipping alter image PSNR, luminance histograms, and denoising trade-offs?',
        directAnswer:
          'Increasing noise strength σ raises pixel MSE quadratically (dropping PSNR by ~6 dB per doubling of σ), widens luminance histograms across 0–255, and causes Gaussian tails to slam into 0 and 255 limits sooner than Uniform noise—while 3×3 spatial averaging cuts flat-region grain at the expense of blurring sharp edges.',
        scientificReason:
          'Each 8-bit RGB channel is clamped to integers in [0, 255]. Before clipping, MSE ≈ σ² (so PSNR = 10 log₁₀(255²/σ²)). Once pixels hit 0 or 255, tails pile up on the boundary bins, compressing realized variance below σ² and permanently erasing shadow/highlight detail.',
        formulaLatex: String.raw`\text{MSE} = \frac{1}{3WH}\sum (I_{\text{noisy}} - I_{\text{orig}})^2, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
        formulaCaption: 'Doubling σ quadruples MSE and lowers PSNR by ~6 dB until 8-bit [0, 255] clipping occurs.',
        symbols: [
          { symbolLatex: String.raw`W, H`, meaning: 'Image width and height in pixels' },
          { symbolLatex: String.raw`I_{\text{noisy}}, I_{\text{orig}}`, meaning: 'Noisy and original 8-bit RGB channel values [0..255]' },
          { symbolLatex: String.raw`\text{MSE}`, meaning: 'Mean squared pixel error across all R, G, B channels' },
          { symbolLatex: String.raw`\text{PSNR}`, meaning: 'Peak Signal-to-Noise Ratio in dB' },
        ],
        evidenceDemonstrates:
          'The Image Noise Lab displays live side-by-side noisy canvases, luminance histograms, clipped channel counts, PSNR/MSE readouts, and a live 3×3 smoothed preview.',
        theoryVsObservation:
          'At moderate σ (e.g., 12–18), observed MSE matches σ² closely; at high σ (e.g., 36–50) or non-zero brightness bias, observed noise variance drops below σ² because of 0/255 byte clipping.',
        engineeringSignificance:
          'Guides camera ISP exposure headroom and denoising pipeline tuning: preserving RAW headroom avoids unrecoverable clipping distortion while edge-aware filters beat naive box blurs.',
        limitations:
          'Models signal-independent additive RGB noise rather than light-dependent Poisson photon shot noise or JPEG compression artifacts.',
      },
      {
        id: 'inv2-exp-img-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Statistical analysis of noisy images',
        question:
          'How does increasing spatial pixel noise change image histograms, byte clipping, MSE, and PSNR?',
        directAnswer:
          'Higher pixel noise σ widens and flattens sharp luminance histogram peaks, increases the fraction of pixels clipped at 0 and 255, multiplies pixel MSE roughly by σ², and drives PSNR steadily downward.',
        scientificReason:
          'Adding zero-mean noise to an image convolves the clean pixel histogram with the noise PDF, smoothing sharp intensity spikes into broad humps. Any value pushed below 0 or above 255 truncates at the boundary, producing spikes at 0 and 255 while reducing overall image PSNR.',
        formulaLatex: String.raw`Y = 0.299R + 0.587G + 0.114B, \qquad \text{PSNR} \approx 20\log_{10}(255) - 20\log_{10}(\sigma)\;\;(\text{before clipping})`,
        formulaCaption: 'BT.601 luminance tracks brightness spread; PSNR drops ~6 dB each time noise σ doubles.',
        symbols: [
          { symbolLatex: String.raw`Y`, meaning: 'Perceptual BT.601 pixel luminance (0–255)' },
          { symbolLatex: String.raw`R, G, B`, meaning: 'Red, green, and blue 8-bit channel values' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Added pixel noise standard deviation (levels)' },
        ],
        evidenceDemonstrates:
          'In Intensity comparison mode (e.g., σ_A = 18 vs. σ_B = 36), Cond B exhibits ~4× higher MSE, ~6 dB lower PSNR, wider histogram spread, and higher clipped channel percentage.',
        theoryVsObservation:
          'Theory predicts −6.02 dB PSNR per doubling of σ when unclipped; observed PSNR drop shrinks slightly below 6 dB once heavy 0/255 clipping sets in.',
        engineeringSignificance:
          'Translates analog camera ISO/sensor read noise directly into objective dB PSNR degradation budgets and reveals saturation bottlenecks via boundary spikes at 0 and 255.',
        limitations:
          'Global MSE/PSNR weights flat sky error and busy texture error equally, unlike human perceptual SSIM.',
      },
      {
        id: 'inv2-img-q1',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Image noise and camera sensor noise',
        question: 'Why does measured pixel noise variance sometimes turn out smaller than the target σ² you selected?',
        directAnswer:
          'Because 8-bit image channels cannot go below 0 or above 255. Any pixel pushed outside [0, 255] gets clamped to the wall, squishing extreme noise values inward and making the realized post-clipping variance smaller than target σ².',
        scientificReason:
          'On a dark shadow (e.g., pixel = 10) or bright highlight (pixel = 245), negative or positive noise excursions exceeding the wall distance are truncated to 0 or 255. This asymmetrically shifts the pixel mean toward mid-gray and truncates variance σ_realized² < σ².',
        formulaLatex: String.raw`I_{\text{rx}} = \operatorname{clip}\!\left(\operatorname{round}(I_{\text{orig}} + w),\, 0,\, 255\right) \;\Longrightarrow\; \operatorname{Var}(I_{\text{rx}} - I_{\text{orig}}) \le \sigma^2`,
        formulaCaption: 'Hard 8-bit clamping at 0 and 255 truncates outer noise tails and compresses realized variance.',
        symbols: [
          { symbolLatex: String.raw`I_{\text{rx}}`, meaning: 'Stored 8-bit noisy pixel value in [0, 255]' },
          { symbolLatex: String.raw`w`, meaning: 'Uncapped random noise sample with variance σ²' },
          { symbolLatex: String.raw`\sigma^2`, meaning: 'Target pre-clipping noise variance' },
        ],
        evidenceDemonstrates:
          'Raising noise std to 40+ or adding brightness offset on the Calibration Chart causes Clipped RGB Channels to surge and triggers the 8-bit Clipping engineering warning.',
        theoryVsObservation:
          'Theory predicts realized variance equals σ² only on mid-tone unclipped pixels; observed image statistics verify variance shrinkage whenever clipped channel count exceeds ~2%.',
        engineeringSignificance:
          'Prevents camera calibration engineers from under-estimating sensor read noise when measuring dark frames or bright scenes that silently clip at 0 or 255.',
        limitations:
          'Real 12-bit/16-bit RAW camera pipelines avoid premature clipping until final 8-bit tone mapping.',
      },
      {
        id: 'inv2-img-q2',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Statistical analysis of noisy images',
        question: 'What is the difference between MSE, RMSE, PSNR, and Image SNR?',
        directAnswer:
          'MSE is the average squared pixel error (levels²), RMSE is its square root back in pixel levels, PSNR compares peak white (255) against RMSE in dB, and Image SNR compares the actual image signal power against noise MSE in dB.',
        scientificReason:
          'PSNR uses a fixed 255 ceiling so two noisy versions of different pictures stay comparable on a standard dB scale, whereas Image SNR depends on how bright or high-contrast the specific original image is (a very dark image has lower SNR than a bright image at the same MSE).',
        formulaLatex: String.raw`\text{RMSE} = \sqrt{\text{MSE}}, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right), \qquad \text{SNR} = 10\log_{10}\!\left(\frac{\frac{1}{3WH}\sum I_{\text{orig}}^2}{\text{MSE}}\right)`,
        formulaCaption: 'PSNR benchmarks error against fixed peak 255, while SNR benchmarks error against actual image power.',
        symbols: [
          { symbolLatex: String.raw`\text{MSE}`, meaning: 'Mean squared error in pixel levels²' },
          { symbolLatex: String.raw`\text{RMSE}`, meaning: 'Root-mean-square error in pixel levels (0–255)' },
          { symbolLatex: String.raw`255`, meaning: 'Maximum 8-bit pixel channel intensity' },
          { symbolLatex: String.raw`I_{\text{orig}}`, meaning: 'Clean reference pixel intensity' },
        ],
        evidenceDemonstrates:
          'In the Image Noise Lab numerical table, switching between Constant Gray (dark/mid) and Calibration Chart changes Image SNR even when MSE and PSNR stay identical.',
        theoryVsObservation:
          'Both metrics satisfy PSNR − SNR = 10 log₁₀(255² / P_signal) before clipping, matching live table calculations exactly.',
        engineeringSignificance:
          'Standardizes cross-dataset codec benchmarking (PSNR) separately from scene-dependent low-light camera sensitivity testing (Image SNR).',
        limitations:
          'A completely black image (P_signal = 0) has undefined/negative-infinity SNR even when PSNR is finite.',
      },
      {
        id: 'inv2-img-q3',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Statistical analysis of noisy images',
        question: 'If a 3×3 smoothing filter reduces random grain, why doesn’t it always improve every photo?',
        directAnswer:
          'Averaging 9 neighboring pixels cuts independent random noise variance by up to 9× in flat regions, but it blurs sharp object edges and thin text—creating new deterministic edge-blur error that can actually lower PSNR on detailed or low-noise images.',
        scientificReason:
          'Total post-filter error equals residual noise variance (σ²/9) plus squared smoothing bias around edges. When σ is large on smooth images, variance savings exceed blur loss (PSNR rises); when σ is small on sharp edges, blur error exceeds noise savings (PSNR drops).',
        formulaLatex: String.raw`\text{MSE}_{\text{smooth}} \approx \text{Bias}_{\text{edge\_blur}}^2 + \frac{\sigma^2}{9}`,
        formulaCaption: 'Spatial averaging trades an edge-blur bias penalty for a 9× reduction in uncorrelated pixel noise variance.',
        symbols: [
          { symbolLatex: String.raw`\text{MSE}_{\text{smooth}}`, meaning: 'Total squared error after 3×3 spatial mean filtering' },
          { symbolLatex: String.raw`\text{Bias}_{\text{edge\_blur}}^2`, meaning: 'Error introduced by smearing sharp edges and textures' },
          { symbolLatex: String.raw`\sigma^2 / 9`, meaning: 'Remaining independent pixel noise variance after averaging 9 neighbors' },
        ],
        evidenceDemonstrates:
          'The live 3×3 Mean Denoising Preview in the Image Lab reports positive PSNR gain when Cond B noise σ is high (e.g., 36) and negative PSNR gain when σ is very low (e.g., 5) on crisp edge charts.',
        theoryVsObservation:
          'Theory predicts net gain only when (8/9)σ² > Bias_edge_blur². Live measurements verify this crossover point directly on the Calibration Chart vs. Smooth Gradient presets.',
        engineeringSignificance:
          'Explains the core bias-variance design rule behind modern camera denoisers: only apply strong spatial smoothing when noise variance clearly exceeds edge-blur distortion, or use edge-preserving bilateral filters.',
        limitations:
          'A plain 3×3 box filter ignores edges; bilateral or Non-Local Means filters preserve edges far better in production cameras.',
      },
      {
        id: 'inv2-img-q4',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Camera Sensor Noise & Statistical Image Quality Lab',
        assignedApplication: 'Image noise and camera sensor noise',
        question: 'How do Gaussian and Uniform pixel noise look different at equal σ?',
        directAnswer:
          'At equal σ, Gaussian noise produces occasional harsher bright and dark outlier specks from its long tails and hits 0/255 clipping sooner, whereas Uniform grain stays tightly capped within ±1.732·σ around the true pixel color.',
        scientificReason:
          'A 256×256 RGB image contains 196,608 independent channel samples. Under Gaussian noise, ~530 channels exceed ±3·σ (creating visible extreme salt-and-pepper specks), while zero channels exceed ±1.732·σ under Uniform noise.',
        formulaLatex: String.raw`N_{\text{outliers}>3\sigma} \approx 0.0027 \times 3WH \quad (\text{Gaussian}) \qquad \text{vs.} \qquad 0 \quad (\text{Uniform})`,
        formulaCaption: 'Across 196,608 RGB channels, Gaussian tails guarantee hundreds of >3σ specks while Uniform guarantees none.',
        symbols: [
          { symbolLatex: String.raw`W, H`, meaning: 'Image dimensions in pixels (3 channels per pixel)' },
          { symbolLatex: String.raw`\sigma`, meaning: 'Pixel noise standard deviation' },
        ],
        evidenceDemonstrates:
          'Comparing Cond A (Gaussian) and Cond B (Uniform) at equal σ in the Image Lab shows nearly identical PSNR (~0.1 dB difference) alongside higher clipped channel counts and wider histogram tails on Gaussian.',
        theoryVsObservation:
          'Because 65,536 pixels is a very large sample N, empirical luminance histograms follow the theoretical Gaussian vs. Uniform shapes smoothly unless heavy clipping occurs.',
        engineeringSignificance:
          'Helps vision engineers distinguish impulsive tail noise (Gaussian read noise requiring outlier-robust filtering) from bounded quantization grain at identical RMS MSE.',
        limitations:
          'On busy photographic textures, subtle tail differences are harder to spot by eye than on the Smooth Gradient or Constant Gray presets.',
      },
    ],
    engineeringInterpretation:
      'Sample size N and stationarity govern whether statistical averages can be trusted. More stationary samples tighten estimates smoothly at rate 1/√N, while sudden rises in s² above calibrated σ² or spikes at [0, 255] histogram walls immediately signal broken assumptions (process drift or hardware saturation).',
    practicalSignificance:
      'Understanding 1/√N convergence, Bessel N−1 correction, and histogram clipping keeps industrial alarms responsive without false triggers and lets camera engineers diagnose sensor grain versus hardware saturation accurately.',
    finalConclusion:
      'Increasing stationary sample count N improves mean precision as σ/√N and aligns empirical histograms with true PDFs. However, non-stationary temperature shifts inflate s² beyond σ², long windows delay fault detection, and 8-bit [0, 255] clipping compresses realized image variance—requiring engineers to pair statistics with domain diagnostics.',
  },

  inv03: {
    investigatorId: 'inv03',
    main: {
      question:
        'How does the correlation parameter affect the temporal dependence of random signals?',
      directAnswer:
        'In a first-order autoregressive process x[n] = a·x[n−1] + w[n] (with |a| < 1), the correlation parameter a controls both the strength and sign of temporal memory: normalized autocorrelation decays geometrically as ρ[k] = a^|k|. Larger |a| creates longer-lasting memory across many lags, positive a produces smooth slow-drifting waves, negative a creates rapid alternating oscillations, and a = 0 yields memoryless white noise whose nonzero lags fluctuate inside ±1.96/√N.',
      scientificReason:
        'Because each sample retains fraction a of the preceding sample, after k steps the linear influence of x[n] on x[n+k] multiplies by a^k. Meanwhile, stationary signal variance grows as σ_x² = σ_w²/(1 − a²). When a is near +1, energy piles up into slow smooth trajectories; when a is negative, (-|a|)^k flips sign every lag step; and when periodic signals are present, repeating peaks rebound every cycle period k_p = f_s / f_0.',
      formulaLatex: String.raw`x[n] = a\,x[n-1] + w[n] \;\;(|a|<1), \qquad \rho_{\text{theory}}[k] = a^{|k|}, \qquad \sigma_x^2 = \frac{\sigma_w^2}{1-a^2}, \qquad \text{Bound}_{95\%} = \pm\frac{1.96}{\sqrt{N}}`,
      formulaCaption:
        'Correlation parameter a sets geometric ACF decay a^|k| and stationary variance amplification 1/(1 − a²).',
      symbols: [
        { symbolLatex: String.raw`a`, meaning: 'AR(1) correlation parameter (−1 < a < 1)' },
        { symbolLatex: String.raw`k`, meaning: 'Time lag in samples' },
        { symbolLatex: String.raw`\rho[k]`, meaning: 'Normalized autocorrelation R[k] / R[0] at lag k' },
        { symbolLatex: String.raw`\sigma_w^2`, meaning: 'White innovation noise variance' },
        { symbolLatex: String.raw`N`, meaning: 'Number of samples in the signal' },
      ],
      theoryVsObservation:
        'Theory predicts ρ[k] = a^|k| (and exact zero for white noise at k > 0). In finite N realizations, sample ACF fluctuates around a^|k| due to estimation variance—for white noise, ~95% of stems sit within ±1.96/√N—and unbiased (1/(N − k)) scaling inflates variance at large lags while biased (1/N) tapers smoothly.',
      connectedApplications: [
        'Audio pitch and periodicity detection',
        'Speech signal analysis',
        'Machine vibration and periodic signal detection',
        'Temporal patterns in video sequences',
      ],
      engineeringSignificance:
        'Equips engineers with a clean time-domain detector that separates random static from slow AR(1) drift and repeating mechanical, vocal, or video cycles while guarding against false discoveries via ±1.96/√N.',
      limitations:
        'Stationarity requires |a| < 1 (|a| ≥ 1 produces a non-stationary random walk). Autocorrelation alone detects linear lag dependence and repeat periods, not specific mechanical part faults or time-varying frequency sweeps (chirps).',
    },
    expectedQuestions: [
      {
        id: 'inv3-exp-vib-practical',
        sourceType: 'Application Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question:
          'How can autocorrelation distinguish repeating periodic machine vibration from random background noise?',
        directAnswer:
          'Random background noise forgets itself as delay k increases so ρ[k] decays toward zero inside ±1.96/√N, whereas periodic machine vibration repeats every shaft turn and creates recurring positive peaks at integer multiples k_p, 2k_p, 3k_p regardless of large lag.',
        scientificReason:
          'Because x_total[n] = s_periodic[n] + w_noise[n] with uncorrelated noise and signal, R_total[k] = R_periodic[k] + R_noise[k]. As lag k grows, R_noise[k] fades to 0 (immediately for white noise or as a^|k| for AR(1)), leaving pure periodic cosine peaks standing cleanly at τ_p = k_p / f_s = 60 / RPM.',
        formulaLatex: String.raw`R_{\text{total}}[k] = R_{\text{periodic}}[k] + R_{\text{noise}}[k], \qquad k_p = \frac{f_s}{f_0} = \frac{60 f_s}{\text{RPM}}`,
        formulaCaption: 'Noise correlation vanishes with lag while periodic machine cycles reinforce every k_p samples.',
        symbols: [
          { symbolLatex: String.raw`R_{\text{total}}[k]`, meaning: 'Autocovariance of measured vibration at lag k' },
          { symbolLatex: String.raw`k_p`, meaning: 'Fundamental lag period in samples' },
          { symbolLatex: String.raw`f_s`, meaning: 'Accelerometer sampling rate (Hz)' },
          { symbolLatex: String.raw`\text{RPM}`, meaning: 'Machine shaft rotational speed (revolutions per minute)' },
        ],
        evidenceDemonstrates:
          'In the Machine Vibration Lab (Scenario A Normal vs. Scenario B Periodic at 1,800 RPM / 600 Hz), Scenario A stays near zero inside ±1.96/√N while Scenario B rebounds strongly at lags 20, 40, and 60.',
        theoryVsObservation:
          'Theory places peaks at exact k_p = 600/30 = 20 samples. Finite-sample runs show small random jitter on peak amplitudes and linear tapering under Biased (1/N) normalization.',
        engineeringSignificance:
          'Permits non-invasive tachometer-free shaft speed and periodic vibration detection directly from noisy accelerometer streams in industrial monitoring.',
        limitations:
          'ACF confirms repeating periodic energy at f_0 = f_s / k_p, NOT which exact bearing, gear, or coupling failed.',
      },
      {
        id: 'inv3-exp-vib-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question:
          'How can random signal analysis distinguish repeating machine vibration faults from harmless random background noise?',
        directAnswer:
          'By checking normalized autocorrelation ρ[k] against the 95% white-noise threshold (±1.96/√N) and separating monotonic short-lag decay (AR(1) turbulence) from repeating multi-cycle peaks at k_p = f_s/(RPM/60).',
        scientificReason:
          'Time-domain waveforms mix periodic bumps and random jitter together, making RMS vibration alone ambiguous. Autocorrelation projects the signal onto delayed copies of itself, averaging zero-mean turbulence toward zero while aligning periodic impacts in phase.',
        formulaLatex: String.raw`\rho[k] = \frac{R[k]}{R[0]}, \qquad |\rho[k_{\text{white}}]| \le \frac{1.96}{\sqrt{N}}\;(95\%\;\text{CI})`,
        formulaCaption: 'Peaks repeating above ±1.96/√N distinguish periodic machinery faults from random turbulence.',
        symbols: [
          { symbolLatex: String.raw`\rho[k]`, meaning: 'Normalized sample autocorrelation at lag k' },
          { symbolLatex: String.raw`R[0]`, meaning: 'Total AC vibration variance' },
          { symbolLatex: String.raw`N`, meaning: 'Recording length in samples' },
        ],
        evidenceDemonstrates:
          'Toggling Scenario B between Normal, AR(1), and Periodic Vibration updates both RMS vibration and the stem plot immediately, proving periodic faults stand cleanly outside ±1.96/√N.',
        theoryVsObservation:
          'Biased (1/N) scaling keeps tail bounds reliable; switching to Unbiased (1/(N−k)) at large lags causes false tail amplification that can look misleading.',
        engineeringSignificance:
          'Establishes quantitative hypothesis-testing thresholds (±1.96/√N) so automated condition monitors separate harmless ambient noise from genuine cyclic faults.',
        limitations:
          'Constant-speed 600 Hz simulation; ramping machine speed requires STFT spectrograms (Inv 04).',
      },
      {
        id: 'inv3-vib-q1',
        sourceType: 'Expected Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question: 'Why does autocorrelation cancel random noise while keeping repeating shaft vibration?',
        directAnswer:
          'Random noise values at distant time shifts are unrelated, so positive and negative products average out near zero inside ±1.96/√N. A repeating wave lines up crest-with-crest every full turn T = f_s/f_0, reinforcing a strong positive peak.',
        scientificReason:
          'For periodic signal A cos(2πf_0 n/f_s), multiplying by a copy shifted by k_p = f_s/f_0 squares the cosine, averaging to +A²/2 > 0 at every integer multiple m·k_p. Uncorrelated noise has E[w[n]w[n+k]] = 0 for all k ≠ 0.',
        formulaLatex: String.raw`\rho[k_{\text{white}}] \approx 0 \;\left(\text{within } \pm\frac{1.96}{\sqrt{N}}\right), \qquad \rho[m\,k_p] \approx \frac{A^2/2}{A^2/2 + \sigma_n^2} > 0`,
        formulaCaption: 'Periodic signal power reinforces at multiples m·k_p while uncorrelated noise averages out.',
        symbols: [
          { symbolLatex: String.raw`A`, meaning: 'Amplitude of the periodic shaft vibration' },
          { symbolLatex: String.raw`\sigma_n^2`, meaning: 'Background random noise variance' },
          { symbolLatex: String.raw`m`, meaning: 'Integer cycle multiple (1, 2, 3, …)' },
          { symbolLatex: String.raw`k_p`, meaning: 'Samples per shaft rotation' },
        ],
        evidenceDemonstrates:
          'Even when background noise σ is strong enough to hide the sine wave in the raw time trace, the ACF stem plot shows rhythmic lobes at k = 20, 40, 60 for 1,800 RPM.',
        theoryVsObservation:
          'Notice that stronger noise raises R[0] = A²/2 + σ_n², which shrinks the height of normalized peaks ρ[m·k_p] even though their spacing remains exact.',
        engineeringSignificance:
          'Enables early mechanical wear alerts even when broadband floor noise exceeds the amplitude of the buried repeating shaft oscillation in raw waveform plots.',
        limitations:
          'If noise is overwhelmingly louder than the periodic tone (SNR < −10 dB over short N), peaks shrink into the ±1.96/√N floor.',
      },
      {
        id: 'inv3-vib-q2',
        sourceType: 'Expected Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question: 'If autocorrelation finds a strong peak at 30 Hz, does that prove a bearing is broken?',
        directAnswer:
          'No. Autocorrelation proves there is a repeating motion every 1/30 s (matching 1,800 RPM), which could be rotor imbalance, shaft misalignment, a loose mount, or normal load pulsing. Engineers use Welch PSD and physical inspection to identify the exact mechanical part.',
        scientificReason:
          'Multiple different mechanical issues share the 1× shaft rotation frequency (30 Hz), whereas specific bearing inner-race, outer-race, or gear-mesh defects generate distinct non-integer harmonic ratios and high-frequency sidebands better resolved in frequency spectra.',
        formulaLatex: String.raw`f_0 = \frac{f_s}{k_p} = \frac{600}{20} = 30.0\;\text{Hz} \;\Longleftrightarrow\; 1{,}800\;\text{RPM}`,
        formulaCaption: 'ACF peak lag identifies repetition frequency (1× shaft rate), not the root mechanical component.',
        symbols: [
          { symbolLatex: String.raw`f_0`, meaning: 'Detected repetition frequency in Hz' },
          { symbolLatex: String.raw`f_s`, meaning: 'Sampling rate (600 Hz)' },
          { symbolLatex: String.raw`k_p`, meaning: 'Detected peak lag (20 samples)' },
        ],
        evidenceDemonstrates:
          'The Machine Vibration Simulator outputs Detected Frequency and Scope Notice explicitly reminding presenters that periodicity alone does not name a specific broken bearing.',
        theoryVsObservation:
          'Matches engineering practice: time-lag ACF detects rhythmic oscillation; spectral Welch PSD (Inv 04) and teardown confirm exact fault origin.',
        engineeringSignificance:
          'Prevents costly premature part replacements by pairing ACF periodicity triage with spectral harmonic diagnosis (Inv 04) and physical teardown verification.',
        limitations:
          'Diagnostic over-claiming from ACF alone leads to replacing healthy parts unnecessarily.',
      },
      {
        id: 'inv3-vib-q3',
        sourceType: 'Expected Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question: 'Why do Unbiased (1/(N − k)) ACF plots look wild and noisy near the right edge?',
        directAnswer:
          'At large delay lag k, only (N − k) overlapping sample pairs remain. Dividing by a small (N − k) amplifies random chance fluctuations wildly, whereas Biased (1/N) divides by constant N so tail variance stays controlled and mathematically well-behaved.',
        scientificReason:
          'Unbiased ACF scales sample covariance by 1/(N − k), causing variance of R_unbiased[k] to grow roughly inversely with (N − k). Furthermore, Unbiased ACF is not guaranteed to be positive semidefinite (occasionally yielding |ρ[k]| > 1 or invalid negative power spectra).',
        formulaLatex: String.raw`R_{\text{unbiased}}[k] = \frac{1}{N-k}\sum_{n=0}^{N-1-k}\tilde{x}[n]\tilde{x}[n+k], \qquad R_{\text{biased}}[k] = \frac{1}{N}\sum_{n=0}^{N-1-k}\tilde{x}[n]\tilde{x}[n+k]`,
        formulaCaption: 'Unbiased divides by shrinking (N − k) and inflates tail noise; Biased tapers by (N − k)/N safely.',
        symbols: [
          { symbolLatex: String.raw`\tilde{x}[n]`, meaning: 'Mean-centered signal x[n] − x̄' },
          { symbolLatex: String.raw`N`, meaning: 'Total signal length' },
          { symbolLatex: String.raw`k`, meaning: 'Lag offset in samples' },
        ],
        evidenceDemonstrates:
          'Switching Normalization from Biased to Unbiased with high Max Lag in the Theory Sandbox triggers the tail-variance warning and visibly amplifies right-edge stem swings.',
        theoryVsObservation:
          'Unbiased matches E[R[k]] exactly on average, yet single finite runs show huge variance spikes when k > N/4.',
        engineeringSignificance:
          'Explains why DSP toolboxes default to Biased (1/N) normalization for spectral estimation and safe automated lag-peak thresholding.',
        limitations:
          'If Unbiased mode is needed to compare exact decay height against a^k, always keep max lag k ≤ N/4.',
      },
      {
        id: 'inv3-vib-q4',
        sourceType: 'Expected Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question: 'When should an engineer switch from autocorrelation to Welch PSD or STFT?',
        directAnswer:
          'Use Welch PSD when multiple independent vibration frequencies or closely spaced harmonics mix together, and use an STFT spectrogram when machine speed ramps up or down over time so the period is not constant.',
        scientificReason:
          'ACF collapses all frequencies into a single delay curve where overlapping cosines interfere and variable periods smear out. Fourier methods (Welch PSD / STFT) separate distinct frequencies onto orthogonal frequency bins and track time-varying speeds.',
        formulaLatex: String.raw`S_{xx}(f) = \sum_{k=-\infty}^{\infty} R_{xx}[k]\,e^{-j2\pi f k/f_s}`,
        formulaCaption: 'Welch PSD (Inv 04) transforms autocorrelation into frequency bins where multiple tones separate cleanly.',
        symbols: [
          { symbolLatex: String.raw`S_{xx}(f)`, meaning: 'Power Spectral Density at frequency f' },
          { symbolLatex: String.raw`R_{xx}[k]`, meaning: 'Autocorrelation function at lag k' },
        ],
        evidenceDemonstrates:
          'Multi-tone harmonics or sweeping chirps look ambiguous in ACF alone, motivating Investigator 04’s Welch PSD and STFT spectrogram tools.',
        theoryVsObservation:
          'ACF excels for finding one dominant fundamental period quickly in time; spectral methods excel when resolving harmonic families or speed ramps.',
        engineeringSignificance:
          'Defines clean tool-selection boundaries in predictive maintenance workflows: ACF for fundamental period check, Welch PSD for multi-tone faults, and STFT for speed ramps.',
        limitations:
          'Welch PSD requires choosing segment size N_seg to trade frequency resolution against floor smoothness.',
      },
      {
        id: 'inv3-vib-q5',
        sourceType: 'Expected Question',
        applicationKey: 'vibration',
        applicationTitle: 'Industrial Machine Vibration Analysis (Synthetic)',
        assignedApplication: 'Machine vibration and periodic signal detection',
        question: 'How do you tell slow AR(1) background rumble apart from periodic shaft vibration?',
        directAnswer:
          'Slow AR(1) background rumble starts positive at lag 1 and decays smoothly down toward zero like a^|k| without bouncing back up, whereas periodic shaft vibration oscillates down and rebounds into repeating positive peaks at k_p, 2k_p, and 3k_p.',
        scientificReason:
          'AR(1) memory has a single real pole at z = a, producing monotonic exponential decay a^k (for a > 0). Periodic motion has complex conjugate energy at e^(±j2πf_0/f_s), producing sustained cosine oscillation across lag.',
        formulaLatex: String.raw`\rho_{\text{AR(1)}}[k] = a^{|k|} \to 0 \;\;(\text{monotonic for } a>0) \qquad \text{vs.} \qquad \rho_{\text{periodic}}[k] \propto \cos\!\left(\frac{2\pi k}{k_p}\right)`,
        formulaCaption: 'Exponential decay without rebound indicates colored AR(1) noise; multi-cycle rebounds prove periodicity.',
        symbols: [
          { symbolLatex: String.raw`a`, meaning: 'AR(1) persistence parameter (0 < a < 1)' },
          { symbolLatex: String.raw`k_p`, meaning: 'Fundamental repeat period in samples' },
        ],
        evidenceDemonstrates:
          'Comparing Scenario A (Correlated AR(1) Noise) against Scenario B (Periodic Vibration) in the Vibration Lab displays monotonic lag decay vs. oscillating multi-lobe rebounds.',
        theoryVsObservation:
          'Strong AR(1) noise exceeds ±1.96/√N at early lags (k = 1..10), so engineers must check for recurring peaks at k_p, 2k_p rather than stopping at lag 1.',
        engineeringSignificance:
          'Eliminates false periodicity alarms triggered by slow turbulent flow or structural rumble that exceed ±1.96/√N at lag 1 without ever repeating cyclically.',
        limitations:
          'If a periodic cycle is very slow (k_p > maxLag), its first rebound occurs off the right edge of the plot.',
      },
      {
        id: 'inv3-exp-aud-practical',
        sourceType: 'Application Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        assignedApplication: 'Audio pitch and periodicity detection',
        question:
          'How do autocorrelation peaks separate voiced speech formants and periodic audio from white noise, correlated AR(1) noise, and non-stationary chirps?',
        directAnswer:
          'Voiced speech vowels and harmonic instruments repeat every pitch period k_p and generate strong positive ACF peaks at k_p, 2k_p, …, white noise drops immediately into ±1.96/√N at lag 1, AR(1) noise decays monotonically at short lags without periodic rebounds, and sliding chirps smear peaks across lags so the pitch safety gate reports unreliable.',
        scientificReason:
          'Even when upper speech formants carry more energy than the fundamental frequency, the entire harmonic series shares the fundamental period T_0 = 1/f_0—so all harmonics align simultaneously at lag k_p = f_s / f_0.',
        formulaLatex: String.raw`f_0 = \frac{f_s}{k_p}, \qquad \tau_p = \frac{k_p}{f_s}`,
        formulaCaption: 'All harmonics of a voiced vowel align in phase at the fundamental period k_p.',
        symbols: [
          { symbolLatex: String.raw`f_0`, meaning: 'Fundamental voice or instrument pitch in Hz' },
          { symbolLatex: String.raw`f_s`, meaning: 'Audio sampling rate (16,000 Hz)' },
          { symbolLatex: String.raw`k_p`, meaning: 'Lag index of the first strong repeating ACF peak' },
          { symbolLatex: String.raw`\tau_p`, meaning: 'Fundamental pitch period in seconds' },
        ],
        evidenceDemonstrates:
          'Switching Audio Source presets in the Audio Pitch Lab confirms 220 Hz on Harmonic Stack (k_p ≈ 73), 140 Hz on Speech-Like Formant (k_p ≈ 114), and safe "No Reliable Pitch" rejection on Chirp and Broadband Noise.',
        theoryVsObservation:
          'Theory expects exact k_p = 16000/140 ≈ 114.3 samples for 140 Hz speech; integer lag discretization yields k_p = 114 (~140.4 Hz), matching closely.',
        engineeringSignificance:
          'Forms the classic time-domain backbone of voiced/unvoiced speech coding (CELP/LPC) and noise-robust vocal pitch tracking with explicit confidence gating.',
        limitations:
          'Clip-wide global ACF assumes constant pitch across the entire analyzed segment.',
      },
      {
        id: 'inv3-exp-aud-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        assignedApplication: 'Speech signal analysis',
        question:
          'How does time-lag autocorrelation detect steady audio/speech pitch and tell white hiss apart from correlated rumble?',
        directAnswer:
          'Autocorrelation finds steady pitch by locating the first strong repeating lag peak k_p and computing f_0 = f_s/k_p, while lag-1 correlation ρ[1] on the noise component separates white hiss (ρ[1] ≈ 0) from correlated AR(1) rumble (ρ[1] ≈ a).',
        scientificReason:
          'Time-domain alignment is invariant to formant spectral tilt, catching the fundamental pitch period directly, while lag-1 similarity measures how tightly consecutive noise samples track each other.',
        formulaLatex: String.raw`f_0 = \frac{f_s}{k_p}, \qquad \rho_{\text{white}}[1] \approx 0, \qquad \rho_{\text{AR(1)}}[1] \approx a`,
        formulaCaption: 'Lag peak k_p yields pitch frequency; ρ[1] separates white hiss from AR(1) rumble.',
        symbols: [
          { symbolLatex: String.raw`f_0`, meaning: 'Estimated pitch frequency (Hz)' },
          { symbolLatex: String.raw`k_p`, meaning: 'Fundamental repeat lag (samples)' },
          { symbolLatex: String.raw`\rho[1]`, meaning: 'Normalized lag-1 autocorrelation' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) noise correlation parameter' },
        ],
        evidenceDemonstrates:
          'The Audio Pitch Lab isolates and displays White Noise ρ[1] vs. AR(1) Noise ρ[1] benchmarks alongside Condition A and B pitch detections.',
        theoryVsObservation:
          'Observed pitch aligns within ±1 lag bin (~1–2 Hz) on clean/moderate SNR steady tones and hides pitch cleanly when heavy noise pushes peaks near ±1.96/√N.',
        engineeringSignificance:
          'Allows speech pipelines to extract pitch frequency reliably while simultaneously classifying residual background noise texture (broadband hiss vs. low-frequency wind rumble).',
        limitations:
          'Cannot track syllable-by-syllable rising/falling intonation across long clips without short 25 ms framing.',
      },
      {
        id: 'inv3-aud-q1',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        assignedApplication: 'Audio pitch and periodicity detection',
        question: 'How does autocorrelation calculate musical or speech pitch in Hertz from lag samples?',
        directAnswer:
          'If a sound waveform repeats every k_p samples at sampling rate f_s (samples per second), each cycle lasts τ_p = k_p / f_s seconds, so the fundamental pitch frequency is f_0 = 1 / τ_p = f_s / k_p Hz.',
        scientificReason:
          'Lag k counts discrete sample intervals of duration Δt = 1/f_s. Multiplying k_p by Δt converts sample count into physical seconds, and taking the reciprocal converts seconds per cycle into cycles per second (Hertz).',
        formulaLatex: String.raw`\tau_p = \frac{k_p}{f_s}\;[\text{s}], \qquad f_0 = \frac{1}{\tau_p} = \frac{f_s}{k_p}\;[\text{Hz}]`,
        formulaCaption: 'Discrete peak lag k_p divided into sampling rate f_s yields fundamental pitch in Hz.',
        symbols: [
          { symbolLatex: String.raw`k_p`, meaning: 'Sample lag of the first repeating ACF peak' },
          { symbolLatex: String.raw`f_s`, meaning: 'Audio sampling rate (Hz)' },
          { symbolLatex: String.raw`\tau_p`, meaning: 'Period duration in seconds' },
          { symbolLatex: String.raw`f_0`, meaning: 'Fundamental pitch frequency in Hertz' },
        ],
        evidenceDemonstrates:
          'Clicking any peak stem on the Audio ACF plot updates the interactive Lag-to-Frequency readout directly (e.g., k_p = 73 at 16,000 Hz → 219.2 Hz).',
        theoryVsObservation:
          'Because k_p is an integer sample lag, higher pitch frequencies have slightly coarser Hz spacing between adjacent integer lags.',
        engineeringSignificance:
          'Lets embedded tuners and speech analyzers achieve exact Hz estimation via a lightweight time-domain delay scan without running full floating-point FFTs.',
        limitations:
          'Assumes the peak at k_p is the fundamental period, not a half-period harmonic or sub-harmonic octave.',
      },
      {
        id: 'inv3-aud-q2',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        assignedApplication: 'Speech signal analysis',
        question: 'Why does the pitch detector hide its answer on a chirp or very noisy clip?',
        directAnswer:
          'A chirp sweeps frequency continuously so no single lag aligns the whole clip (destructive phase cancellation), while heavy noise inflates zero-lag variance R[0] and pushes normalized peaks ρ[k] down near the ±1.96/√N random floor.',
        scientificReason:
          'Normalized peak height scales as S / (S + N_noise). As noise variance N_noise dominates or as frequency changes mid-clip, no single lag achieves strong, repeating, statistically significant correlation—so the safety gate refuses to guess a fake pitch.',
        formulaLatex: String.raw`\rho[k_p] \approx \frac{P_{\text{signal}}}{P_{\text{signal}} + P_{\text{noise}}}, \qquad \text{Reliable only if } \rho[k_p] \gg \frac{1.96}{\sqrt{N}}`,
        formulaCaption: 'Heavy noise or frequency sweeping collapses normalized ACF peak height below reliable thresholds.',
        symbols: [
          { symbolLatex: String.raw`\rho[k_p]`, meaning: 'Normalized autocorrelation peak height' },
          { symbolLatex: String.raw`P_{\text{signal}}`, meaning: 'Periodic signal power' },
          { symbolLatex: String.raw`P_{\text{noise}}`, meaning: 'Added noise power' },
        ],
        evidenceDemonstrates:
          'Selecting Linear Chirp or Broadband Noise in the Audio Pitch Lab triggers the safety gate and displays "No Reliable Pitch" instead of fabricating a random Hz number.',
        theoryVsObservation:
          'Matches statistical hypothesis testing: a stem inside or barely above ±1.96/√N cannot be distinguished reliably from random white noise.',
        engineeringSignificance:
          'Protects downstream tuners, vocoders, and diagnostics from hallucinating false pitch estimates when SNR collapses or frequencies chirp non-stationarily.',
        limitations:
          'For chirps or conversational speech, switch to Investigation 04’s STFT Spectrogram to watch pitch move over time.',
      },
      {
        id: 'inv3-aud-q3',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Pitch, Periodicity & Speech Signal Analysis Lab',
        assignedApplication: 'Speech signal analysis',
        question: 'How can you tell white hiss from smooth AR(1) noise just by looking at the ACF plot?',
        directAnswer:
          'White hiss drops straight from 1.0 at lag 0 into tiny random wiggles inside ±1.96/√N by lag k = 1, whereas smooth positive AR(1) noise forms a gradual exponential ramp a^|k| across lags 1, 2, 3, and beyond.',
        scientificReason:
          'White noise samples are uncorrelated at every k ≥ 1 (ρ[1] ≈ 0), while AR(1) samples share correlation a^k that remains strongly positive across early lags before fading toward zero.',
        formulaLatex: String.raw`\rho_{\text{white}}[k] = \delta[k], \qquad \rho_{\text{AR(1)}}[k] = a^{|k|}`,
        formulaCaption: 'Lag-0 impulse vs. smooth geometric decay distinguishes white noise from AR(1) noise visually.',
        symbols: [
          { symbolLatex: String.raw`\delta[k]`, meaning: 'Kronecker delta (1 at k = 0, 0 for all k ≠ 0)' },
          { symbolLatex: String.raw`a`, meaning: 'AR(1) correlation factor' },
        ],
        evidenceDemonstrates:
          'In White vs. AR(1) comparison mode, the two stem plots diverge visibly across lags 1–15 even when total noise variance is matched.',
        theoryVsObservation:
          'Real white-noise runs show tiny non-zero stems inside ±1.96/√N rather than literally 0.000, while AR(1) tracks the dashed a^|k| curve closely.',
        engineeringSignificance:
          'Gives engineers a fast visual check for pre-whitening filter performance and hidden sample-to-sample correlation inside residual error streams.',
        limitations:
          'Very small correlation (e.g., |a| < 0.08) can sit close to the ±1.96/√N bound on short audio clips.',
      },
      {
        id: 'inv3-exp-vid-practical',
        sourceType: 'Application Question',
        applicationKey: 'video',
        applicationTitle: 'Temporal Patterns in Video Sequences Lab',
        assignedApplication: 'Temporal patterns in video sequences',
        question:
          'How does temporal autocorrelation across video frames uncover repeating cycles while rejecting random pixel noise and slow AR(1) lighting drift?',
        directAnswer:
          'Converting each video frame into a 1D feature trace (ROI brightness or frame-to-frame motion) and running temporal autocorrelation produces multi-cycle rebounds at frame period k_p (giving frequency fps/k_p Hz) for repeating motion, drops into ±1.96/√T for random pixel flicker, and decays smoothly without rebounding for AR(1) lighting drift.',
        scientificReason:
          'Although video frames are 2D images, cyclic motion or strobe lighting modulates frame-to-frame region brightness periodically over time index t. Temporal ACF isolates that repeat period k_p = fps / f_video while canceling zero-mean spatial pixel noise.',
        formulaLatex: String.raw`T_{\text{cycle}} = \frac{k_p}{\text{fps}}\;[\text{s}], \qquad f_{\text{video}} = \frac{\text{fps}}{k_p}\;[\text{Hz}], \qquad \text{Bound}_{95\%} = \pm\frac{1.96}{\sqrt{T}}`,
        formulaCaption: 'Frame lag k_p converts via fps into physical motion frequency, validated against the 95% frame-count bound.',
        symbols: [
          { symbolLatex: String.raw`k_p`, meaning: 'First repeating peak lag in video frames' },
          { symbolLatex: String.raw`\text{fps}`, meaning: 'Video frame rate (frames per second)' },
          { symbolLatex: String.raw`T`, meaning: 'Total number of analyzed video frames' },
          { symbolLatex: String.raw`f_{\text{video}}`, meaning: 'Detected visual cycle frequency (Hz)' },
        ],
        evidenceDemonstrates:
          'In the Video Temporal Lab, Periodic ROI Brightness and Frame Motion show repeating positive ACF peaks aligned to the synthetic rotor cycles, whereas AR(1) Drift decays monotonically.',
        theoryVsObservation:
          'With 3 cycles over 60 frames at 12 fps (period 20 frames = 0.60 Hz), observed ACF peaks land squarely at k_p = 20 frames unless heavy noise or aliasing obscures them.',
        engineeringSignificance:
          'Enables lightweight optical tachometry, respiratory/heartbeat video monitoring, and automated strobe inspection from ordinary camera feeds.',
        limitations:
          'Cannot resolve visual frequencies above Nyquist (fps / 2 Hz) without wagon-wheel aliasing.',
      },
      {
        id: 'inv3-exp-vid-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'video',
        applicationTitle: 'Temporal Patterns in Video Sequences Lab',
        assignedApplication: 'Temporal patterns in video sequences',
        question:
          'How does temporal autocorrelation reveal repeating patterns across video frames despite pixel noise and lighting drift?',
        directAnswer:
          'Averaging pixels within a target ROI suppresses spatial camera grain, and temporal autocorrelation aligns repeating motion cycles every k_p frames above ±1.96/√T while separating non-rebounding AR(1) drift from periodic cycles.',
        scientificReason:
          'Spatial averaging across M pixels inside the ROI cuts random per-pixel sensor noise variance by 1/M before temporal ACF even runs, leaving clean temporal cycles to reinforce at multiples of k_p.',
        formulaLatex: String.raw`y[t] = \frac{1}{|ROI|}\sum_{(r,c)\in ROI} I_t(r,c), \qquad f_{\text{video}} = \frac{\text{fps}}{k_p}`,
        formulaCaption: 'Spatial ROI averaging boosts temporal SNR before ACF extracts cycle lag k_p.',
        symbols: [
          { symbolLatex: String.raw`y[t]`, meaning: 'Extracted 1D luminance trace at frame t' },
          { symbolLatex: String.raw`I_t(r,c)`, meaning: 'Pixel luminance at row r, column c in frame t' },
          { symbolLatex: String.raw`k_p`, meaning: 'Detected cycle lag in frames' },
        ],
        evidenceDemonstrates:
          'The Video Temporal Lab compares Clean Periodic ROI Brightness against Noisy/AR(1) Drift traces, displaying frame-lag stems and physical frequency in Hz.',
        theoryVsObservation:
          'Short frame sequences (e.g., T = 48–60) have wider ±1.96/√T bounds (±0.25) than long audio clips, so signals must repeat at least 2–3 times for confident detection.',
        engineeringSignificance:
          'Demonstrates how combining spatial pixel averaging (variance / M) with temporal ACF extracts reliable motion cadence from low-SNR surveillance or industrial cameras.',
        limitations:
          'Fixed center ROI misses cyclic targets moving strictly outside the ROI box unless Frame Motion mode is selected.',
      },
      {
        id: 'inv3-vid-q1',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Temporal Patterns in Video Sequences Lab',
        assignedApplication: 'Temporal patterns in video sequences',
        question: 'How can autocorrelation find frequency in a video without running a 2D FFT on every pixel?',
        directAnswer:
          'By summarizing each frame into a 1D time-series feature—mean brightness inside a Region of Interest (ROI) or frame-to-frame motion difference—turning the video into a 1D signal whose ACF peaks every k_p frames, giving f_0 = fps / k_p Hz.',
        scientificReason:
          'Running a 2D spatial FFT on every frame measures spatial textures, not temporal repetition. Extracting a 1D temporal feature per frame collapses W×H pixels into one clean temporal waveform ready for standard 1D ACF.',
        formulaLatex: String.raw`m[t] = \frac{1}{WH}\sum_{r,c} |I_t(r,c) - I_{t-1}(r,c)|, \qquad f_{\text{video}} = \frac{\text{fps}}{k_p}`,
        formulaCaption: 'Frame-to-frame motion difference m[t] captures cyclic object motion even when total brightness stays constant.',
        symbols: [
          { symbolLatex: String.raw`m[t]`, meaning: 'Inter-frame motion (mean absolute difference) at frame t' },
          { symbolLatex: String.raw`I_t`, meaning: 'Luminance frame at index t' },
          { symbolLatex: String.raw`\text{fps}`, meaning: 'Frames per second' },
        ],
        evidenceDemonstrates:
          'Switching Feature Mode between ROI Brightness and Frame Motion in the Video Temporal Lab produces clean cyclic ACF stems in real time with minimal computation.',
        theoryVsObservation:
          'Notice that inter-frame absolute difference |I_t − I_{t-1}| can double apparent cycle frequency if symmetric forward/back motion repeats twice per cycle.',
        engineeringSignificance:
          'Dramatically lowers CPU/GPU cost in real-time embedded vision systems by compressing megapixel frame streams into 1D scalar series prior to temporal cadence analysis.',
        limitations:
          'Requires at least 2–3 full cycles inside the extracted frame window (up to 72 frames).',
      },
      {
        id: 'inv3-vid-q2',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Temporal Patterns in Video Sequences Lab',
        assignedApplication: 'Temporal patterns in video sequences',
        question: 'What limits the fastest repeating video motion autocorrelation can detect?',
        directAnswer:
          'The camera frame rate (fps) sets the hard Nyquist limit at fps / 2 Hz. Any motion repeating faster than half the frame rate aliases down to a misleading slower apparent cycle (the wagon-wheel effect).',
        scientificReason:
          'Sampling a continuous cycle at discrete instants spaced by 1/fps loses phase direction whenever more than half a rotation occurs between frames, folding high frequencies f > fps/2 back into [0, fps/2].',
        formulaLatex: String.raw`f_{\max} = \frac{\text{fps}}{2}\;[\text{Hz}] \quad \Longleftrightarrow \quad k_{p,\min} \ge 2\;\text{frames/cycle}`,
        formulaCaption: 'Nyquist sampling caps resolvable video cycles at half the frame rate.',
        symbols: [
          { symbolLatex: String.raw`f_{\max}`, meaning: 'Nyquist frequency limit in Hz' },
          { symbolLatex: String.raw`\text{fps}`, meaning: 'Camera frame rate (frames/s)' },
          { symbolLatex: String.raw`k_{p,\min}`, meaning: 'Minimum frames required per cycle (≥ 2)' },
        ],
        evidenceDemonstrates:
          'At 12 fps in the Video Temporal Lab, cycles up to ~4 Hz (k_p ≥ 3) are cleanly resolved; pushing cycles faster than 6 Hz folds peaks into false lower apparent frequencies.',
        theoryVsObservation:
          'Matches discrete sampling theory identically across audio, sensors, and video frames.',
        engineeringSignificance:
          'Governs high-speed machine vision camera selection: capture frame rate fps must exceed at least 2× (practically ≥ 4×) the fastest cyclic motion of interest.',
        limitations:
          'Rolling-shutter distortion in smartphone cameras can introduce additional geometric skew on very fast motion.',
      },
      {
        id: 'inv3-vid-q3',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Temporal Patterns in Video Sequences Lab',
        assignedApplication: 'Temporal patterns in video sequences',
        question: 'How do you tell AR(1) lighting drift apart from repeating object motion in video ACF?',
        directAnswer:
          'AR(1) lighting drift starts high at lag 1 and slides monotonically toward zero without bouncing back up, whereas repeating object motion drops negative at half-period and rebounds strongly into positive peaks at k_p, 2k_p, and 3k_p.',
        scientificReason:
          'Slow lighting drift has temporal memory without oscillation (ρ[k] = a^|k|), whereas cyclic motion or flickering lights exhibit oscillatory correlation across integer lag multiples.',
        formulaLatex: String.raw`\rho_{\text{drift}}[k] = a^{|k|} > 0 \;\;(\text{no rebound}) \qquad \text{vs.} \qquad \rho_{\text{cycle}}[k_p/2] < 0,\;\; \rho_{\text{cycle}}[k_p] > 0`,
        formulaCaption: 'Negative half-period dip followed by positive full-period rebound separates cyclic video motion from AR(1) drift.',
        symbols: [
          { symbolLatex: String.raw`a`, meaning: 'AR(1) lighting drift correlation factor' },
          { symbolLatex: String.raw`k_p`, meaning: 'Repeat period in video frames' },
        ],
        evidenceDemonstrates:
          'Selecting AR(1) Lighting Drift on Condition B in the Video Temporal Lab displays smooth monotonic decay, triggering the AR(1) drift diagnostic notice instead of falsely reporting a cycle frequency.',
        theoryVsObservation:
          'On short clips (T = 60 frames), high a (e.g., 0.85) can stay positive across many lags, so checking for negative troughs and periodic rebounds is essential.',
        engineeringSignificance:
          'Prevents outdoor vision analytics from triggering false cyclic-motion alerts during gradual cloud shadows, auto-exposure drift, or dimming ambient illumination.',
        limitations:
          'If a cyclic period exceeds maxLag, the negative dip and rebound will fall outside the plotted lag range.',
      },
    ],
    engineeringInterpretation:
      'Autocorrelation transforms raw noisy time traces into clear measures of signal memory and repetition. Checking ρ[1] and decay shape exposes colored drift vs. white static, the ±1.96/√N band prevents over-interpreting random finite-sample ripples, and recurring multi-cycle peaks reveal hidden pitch, shaft RPM, or video cycles.',
    practicalSignificance:
      'Provides a unified time-lag diagnostic across rotating machinery maintenance, voiced/unvoiced speech analysis, and vision-based cycle tracking—without needing expensive hardware tachometers or complex phase unwrapping.',
    finalConclusion:
      'The correlation parameter a governs geometric temporal memory ρ[k] = a^|k| and variance amplification 1/(1 − a²). Biased (1/N) ACF preserves safe tail stability while ±1.96/√N guards against false white-noise discoveries, cleanly separating AR(1) drift from periodic machine, audio, and video cycles—while recognizing that multi-tone mixtures and chirps require frequency-domain tools (Investigation 04).',
  },
};
