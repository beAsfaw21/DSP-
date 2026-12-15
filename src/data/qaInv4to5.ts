import type { InvestigatorQaSpec, UnifiedConclusionSpec } from './qaTypes';

export const QA_INV4_TO_5: Record<'inv04' | 'inv05', InvestigatorQaSpec> = {
  inv04: {
    investigatorId: 'inv04',
    main: {
      question: 'How does temporal correlation affect the frequency distribution of random signal power?',
      directAnswer:
        'Temporal correlation reshapes how fixed total signal power is spread across frequencies without creating or destroying total energy. Uncorrelated white noise spreads power evenly across every frequency from 0 Hz to fs/2 (flat PSD), positive correlation (a > 0) piles power into low frequencies near 0 Hz while lowering high-frequency noise, and negative correlation (a < 0) pushes power up toward the Nyquist limit fs/2.',
      scientificReason:
        'By the Wiener-Khinchin theorem, the Power Spectral Density S_xx(f) is the discrete-time Fourier transform of the autocorrelation sequence R_xx[k]. When noise is memoryless (white), R_xx[k] = σ²·δ[k] is a single spike at lag 0 whose Fourier transform is completely flat across frequency. When consecutive samples are positively correlated (ρ[k] = a^|k| with a > 0), slow smooth waves dominate, causing low-frequency sinusoids to sum constructively near 0 Hz. By Parseval’s theorem, the area under the one-sided PSD from 0 to fs/2 always equals total signal variance σ_x².',
      formulaLatex: String.raw`S_{xx}(f) = \sum_{k=-\infty}^{\infty} R_{xx}[k]\,e^{-j2\pi f k/f_s}, \qquad S_{\text{AR(1)}}(f) = \frac{2\,\sigma_w^2/f_s}{1 + a^2 - 2a\cos(2\pi f/f_s)}, \qquad \int_0^{f_s/2} S_{\text{1-sided}}(f)\,df = \sigma_x^2`,
      formulaCaption:
        'Wiener-Khinchin maps time autocorrelation directly to frequency power shape while Parseval conserves total variance.',
      symbols: [
        { symbolLatex: String.raw`S_{xx}(f)`, meaning: 'Power Spectral Density at frequency f (V²/Hz or FS²/Hz)' },
        { symbolLatex: String.raw`R_{xx}[k]`, meaning: 'Time-domain autocorrelation at lag k' },
        { symbolLatex: String.raw`a`, meaning: 'AR(1) temporal correlation parameter (|a| < 1)' },
        { symbolLatex: String.raw`\sigma_w^2`, meaning: 'Fresh white innovation noise variance added per step' },
        { symbolLatex: String.raw`f_s`, meaning: 'Sampling rate in Hz (Nyquist upper edge = fs/2)' },
        { symbolLatex: String.raw`\sigma_x^2`, meaning: 'Total stationary signal variance equal to area under PSD' },
      ],
      theoryVsObservation:
        'Theory predicts an exact flat PSD for a = 0 and smooth low-pass or high-pass Wiener-Khinchin curves for a ≠ 0. In live Welch PSD runs, finite-length periodogram variance produces small chi-squared ripples around the analytical dashed curve, while integrated band power closely matches measured time-domain variance s².',
      connectedApplications: [
        'Audio frequency analysis',
        'Identification of unwanted frequency components',
        'Wireless interference analysis',
        'Frequency-domain analysis of sensor signals',
      ],
      engineeringSignificance:
        'Connects time-domain correlation directly to spectrum design so RF, audio, and sensor engineers locate narrowband interferers, choose proper Hann window tapers, and size Welch segment lengths cleanly.',
      limitations:
        'Stationary Welch PSD averages across the entire recording, so it assumes spectral statistics remain steady over time and blurs rapidly chirping or frequency-hopping signals unless paired with an STFT spectrogram.',
    },
    expectedQuestions: [
      {
        id: 'inv4-exp-wire-practical',
        sourceType: 'Application Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question:
          'How do colored noise and narrowband interference degrade receiver SINR, and how do Welch PSD and window tapers isolate them?',
        directAnswer:
          'Colored AR(1) noise raises the receiver floor inside the desired signal band (especially at low frequencies when a > 0), and narrowband jammers dump concentrated tone energy onto specific frequencies, cutting SINR. Averaged Welch PSD smooths out random floor spikes so real jammers stand out clearly, while a Hann window cuts off-bin sidelobe skirts by >18 dB so a strong jammer does not bury weak nearby carriers.',
        scientificReason:
          'SINR compares desired carrier power against the sum of integrated broadband noise power and narrowband jammer power. A single unaveraged FFT leaves ~5.6 dB of chi-squared noise ripple regardless of N, whereas averaging K overlapping segments drops floor variance by ~1/K. Meanwhile, multiplying each segment by a smooth Hann taper eliminates the sharp step discontinuities at block edges that cause Rectangular −13 dB spectral leakage.',
        formulaLatex: String.raw`\hat{P}(f) = \frac{2}{K\,f_s\sum h[n]^2}\sum_{m=0}^{K-1}|\text{FFT}(x_m h)|^2, \qquad \text{SINR}_{\text{dB}} = 10\log_{10}\!\left(\frac{P_{\text{desired}}}{P_{\text{noise}} + P_{\text{int}}}\right)`,
        formulaCaption:
          'Welch averages K tapered chunks to stabilize the spectral floor while SINR compares carrier power against noise plus interferer.',
        symbols: [
          { symbolLatex: String.raw`\hat{P}(f)`, meaning: 'Estimated one-sided Welch PSD (V²/Hz)' },
          { symbolLatex: String.raw`K`, meaning: 'Number of overlapping averaged segments' },
          { symbolLatex: String.raw`h[n]`, meaning: 'Window taper sequence (Hann or Rectangular)' },
          { symbolLatex: String.raw`P_{\text{desired}}, P_{\text{noise}}, P_{\text{int}}`, meaning: 'Integrated desired, noise, and interference band powers' },
        ],
        evidenceDemonstrates:
          'In the Wireless Interference Lab, Condition B Welch PSD exposes narrowband interferer spikes (e.g., 220/233 Hz) atop colored AR(1) floors, shows SINR drop live, and proves Rectangular leakage hides adjacent weak carriers that Hann reveals.',
        theoryVsObservation:
          'Theoretical Wiener-Khinchin noise floors track right through the middle of the measured Welch PSD, and observed SINR drops match integrated band-power predictions within finite-segment resolution Δf.',
        engineeringSignificance:
          'Enables RF and mixed-signal engineers to size channel filters, choose low-leakage Hann tapers before diagnosing weak adjacent carriers, and quantify SINR margin recovery accurately.',
        limitations:
          'Baseband real-valued model without RF mixer image rejection, fading multipath, or rapidly frequency-hopping jammers.',
      },
      {
        id: 'inv4-exp-wire-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question:
          'How can Welch Power Spectral Density separate hidden narrowband interference and colored noise from a noisy wireless receiver signal?',
        directAnswer:
          'Welch PSD splits the receiver capture into K overlapping tapered segments, averages their squared FFT magnitudes per Hertz to calm random floor fluctuations, and concentrates periodic interference into sharp frequency spikes while revealing the smooth colored slope of AR(1) background noise.',
        scientificReason:
          'Coherent periodic interference adds amplitude constructively across every segment inside one narrow frequency bin (height scales with tone power and 1/ENBW), whereas random noise averages incoherently across K blocks to trace the true smooth Wiener-Khinchin floor.',
        formulaLatex: String.raw`\hat{S}_{xx}^{\text{Welch}}(f) = \frac{1}{K}\sum_{m=1}^{K}\hat{P}_{m}(f), \qquad \Delta f = \frac{f_s}{N_{\text{seg}}}`,
        formulaCaption: 'Block averaging suppresses broadband variance while preserving sharp coherent interference peaks.',
        symbols: [
          { symbolLatex: String.raw`\hat{P}_{m}(f)`, meaning: 'Modified periodogram of overlapping segment m' },
          { symbolLatex: String.raw`K`, meaning: 'Total averaged overlapping segments' },
          { symbolLatex: String.raw`\Delta f`, meaning: 'Frequency bin resolution (Hz)' },
          { symbolLatex: String.raw`N_{\text{seg}}`, meaning: 'Samples per Welch FFT segment' },
        ],
        evidenceDemonstrates:
          'Live Condition A (White reference) vs. Condition B (Colored + Jammer) spectra show exact peak Hz location, integrated band power matching time variance, and clear peak-to-floor separation.',
        theoryVsObservation:
          'Sharp peaks appear cleanly at exact jammer frequencies modulo Δf, and broadband variance drops roughly 1/K relative to a single raw periodogram.',
        engineeringSignificance:
          'Turns raw noisy ADC captures into calibrated V²/Hz spectral diagnostics that isolate interfering spurs reliably without false noise-floor peaks.',
        limitations:
          'Two tones spaced closer than ENBW (1.5·Δf for Hann) merge into one peak unless N_seg is increased.',
      },
      {
        id: 'inv4-wire-q1',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'Why use Welch PSD instead of just taking one big FFT of the whole recording?',
        directAnswer:
          'A single raw FFT (periodogram) never gets smoother as you record more samples—its random floor spikes always keep ~5.6 dB of standard deviation. Splitting the capture into K overlapping segments and averaging them (Welch) shrinks floor variance by ~1/K so true slopes and weak peaks become readable.',
        scientificReason:
          'Each bin of a single FFT of Gaussian noise follows a chi-squared distribution with only 2 degrees of freedom, whose standard deviation equals 100% of its mean regardless of N. Averaging K half-overlapping Hann segments increases degrees of freedom toward ~2K, driving random estimation error down as 1/√K.',
        formulaLatex: String.raw`\text{Var}\!\left(\hat{P}_{\text{Welch}}(f)\right) \approx \frac{\text{Var}\!\left(\hat{P}_{\text{single}}(f)\right)}{K_{\text{eff}}} \propto \frac{1}{K}`,
        formulaCaption: 'Welch trades segment resolution Δf for 1/K reduction in random noise-floor variance.',
        symbols: [
          { symbolLatex: String.raw`\hat{P}_{\text{single}}(f)`, meaning: 'Unaveraged single-FFT periodogram estimate' },
          { symbolLatex: String.raw`\hat{P}_{\text{Welch}}(f)`, meaning: 'Averaged Welch PSD estimate' },
          { symbolLatex: String.raw`K_{\text{eff}}`, meaning: 'Effective number of independent overlapping blocks' },
        ],
        evidenceDemonstrates:
          'Lowering N_seg in the Wireless or Audio workbench increases K (shown in telemetry) and visibly calms wild jagged spikes across the green dashed Wiener-Khinchin line.',
        theoryVsObservation:
          'Theory states single-periodogram variance stays fixed even at N = 1,000,000, while Welch variance drops steadily with K at the cost of wider Δf bins.',
        engineeringSignificance:
          'Prevents engineers from wasting longer recordings on single unaveraged FFTs when detecting subtle colored noise slopes or low-level interference spurs.',
        limitations:
          'On very short captures, increasing K shrinks N_seg and widens Δf, potentially blurring closely spaced signals.',
      },
      {
        id: 'inv4-wire-q2',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'Why did the weak desired signal disappear under a Rectangular window and reappear under Hann?',
        directAnswer:
          'When a loud interferer does not land on an exact FFT grid line, cutting the segment abruptly with a Rectangular window throws tall −13 dB sidelobe skirts across hundreds of neighbor bins, burying nearby weak signals. Tapering segment edges smoothly to zero with a Hann window drops sidelobes below −31 dB, exposing the weak carrier.',
        scientificReason:
          'Multiplying time samples by a finite window convolves the true tone spectrum with the window’s Fourier transform. A Rectangular step has discontinuities at both endpoints whose transform decays slowly as 1/f (first sidelobe −13 dB). A raised-cosine Hann window has continuous values and slopes at the endpoints, causing sidelobes to plunge rapidly (first sidelobe −31.5 dB, −18 dB/octave decay).',
        formulaLatex: String.raw`h_{\text{Hann}}[n] = \frac{1}{2}\!\left(1 - \cos\!\left(\frac{2\pi n}{N_{\text{seg}}-1}\right)\right) \;\Longrightarrow\; \text{Sidelobe} \le -31.5\text{ dB vs } -13.3\text{ dB (Rect)}`,
        formulaCaption: 'Smooth Hann endpoint tapering suppresses spectral leakage skirts by more than 18 dB.',
        symbols: [
          { symbolLatex: String.raw`h_{\text{Hann}}[n]`, meaning: 'Smooth raised-cosine Hann window weights' },
          { symbolLatex: String.raw`N_{\text{seg}}`, meaning: 'Segment length in samples' },
        ],
        evidenceDemonstrates:
          'Toggling Window Type from Hann to Rectangular in the Wireless Leakage challenge floods the spectrum floor around an off-bin interferer and masks the weak target peak until Hann is restored.',
        theoryVsObservation:
          'Theory predicts −13.3 dB first sidelobe for Rectangular vs. −31.5 dB for Hann (and 1.5·Δf vs. 1.0·Δf ENBW), matching the observed floor rise and slightly wider Hann main peak.',
        engineeringSignificance:
          'Protects high-dynamic-range spectrum analyzers and audio tools from false noise floors and missed weak channels caused by non-coherent asynchronous sampling.',
        limitations:
          'If an interferer sits at an exact integer bin frequency (coherent sampling), Rectangular has zero bin leakage; in practical asynchronous receivers, tones rarely hit bin centers.',
      },
      {
        id: 'inv4-wire-q3',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'What is the difference between Amplitude Spectrum |X(f)| and Power Spectral Density (PSD)?',
        directAnswer:
          'Amplitude Spectrum |X(f)| tells you the peak voltage or full-scale height of steady sine tones (in V or FS), whereas PSD tells you noise/signal power per 1 Hz frequency slice (in V²/Hz or dB/Hz). Changing FFT length shifts the random noise floor in |X(f)|, but leaves broadband PSD levels unchanged and lets area under PSD equal total variance.',
        scientificReason:
          'A pure sine wave keeps all its energy inside one narrow bin, so normalizing FFT by coherent window sum ∑h[n] keeps its peak equal to true tone amplitude V_p regardless of FFT size. Random broadband noise spreads across N_seg bins of width Δf = fs/N_seg; normalizing squared magnitude by (fs · ∑h[n]²) divides by bin bandwidth Δf so noise density stays invariant at 2σ²/fs.',
        formulaLatex: String.raw`|X_{\text{1-sided}}(f)| = \frac{2}{\sum h[n]}|\text{FFT}(xh)| \;[\text{V}], \qquad \hat{P}(f) = \frac{2}{K f_s \sum h[n]^2}\sum |\text{FFT}(x_m h)|^2 \;[\text{V}^2/\text{Hz}]`,
        formulaCaption: 'Coherent ∑h[n] scaling reads pure tone Volts; energy ∑h[n]² and fs scaling preserves broadband V²/Hz.',
        symbols: [
          { symbolLatex: String.raw`|X_{\text{1-sided}}(f)|`, meaning: 'Single-sided coherent amplitude spectrum (V or FS)' },
          { symbolLatex: String.raw`\sum h[n]`, meaning: 'Coherent window sum preserving sine amplitude' },
          { symbolLatex: String.raw`\sum h[n]^2`, meaning: 'Incoherent window energy sum preserving power density' },
        ],
        evidenceDemonstrates:
          'Toggling between Welch PSD and Amplitude Spectrum |X(f)| in the Wireless and Audio labs confirms pure interferer tones read exact V amplitude in |X(f)| while broadband noise stays constant per Hz in Welch PSD.',
        theoryVsObservation:
          'In |X(f)|, doubling N_seg drops the white-noise floor by ~3 dB (√2× in linear V) while keeping pure tone height unchanged; in Welch PSD, the white floor stays flat at 2σ²/fs.',
        engineeringSignificance:
          'Stops calibration bugs caused by mixing FFT amplitude vs. PSD units across instruments: use |X(f)| for tone peak Volts and Welch PSD for broadband noise floors and integrated channel power.',
        limitations:
          'PSD peak height of a pure sine tone rises with N_seg (because fixed tone power sits in a narrower Δf bin), so use |X(f)| or integrated band power to measure sine amplitude.',
      },
      {
        id: 'inv4-wire-q4',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'What happens if you make Welch segment length N_seg huge to get super-thin Δf bins?',
        directAnswer:
          'Bin spacing Δf = fs / N_seg shrinks so closely spaced tones separate sharply, but on a fixed recording length N, giant segments leave very few chunks K to average—so the broadband noise floor becomes bumpy and noisy again.',
        scientificReason:
          'Every Welch setup faces an unavoidable bias-variance trade-off governed by total observation duration T_total = N / fs. Frequency resolution Δf ≈ 1 / T_seg requires long segments, while low floor variance requires many segments K ≈ N / (N_seg(1 − overlap)). Making N_seg → N reduces Welch back into a single unaveraged periodogram (K = 1).',
        formulaLatex: String.raw`\Delta f = \frac{f_s}{N_{\text{seg}}}, \qquad K \approx \frac{N - N_{\text{seg}}}{N_{\text{seg}}(1 - \text{overlap})} + 1`,
        formulaCaption: 'Longer segments sharpen Δf inversely while reducing available averaged segments K.',
        symbols: [
          { symbolLatex: String.raw`\Delta f`, meaning: 'Frequency resolution spacing (Hz)' },
          { symbolLatex: String.raw`N`, meaning: 'Total samples in the captured signal' },
          { symbolLatex: String.raw`N_{\text{seg}}`, meaning: 'Samples per Welch FFT segment' },
          { symbolLatex: String.raw`K`, meaning: 'Number of overlapping blocks averaged' },
        ],
        evidenceDemonstrates:
          'Raising N_seg from 128 to 1024 in the workbench telemetry immediately drops Δf by 8× while slashing segment count K and visibly roughening the broadband PSD curve.',
        theoryVsObservation:
          'Product Δf · (variance reduction) remains roughly bounded by total capture length fs / N; only recording more total samples N improves both simultaneously.',
        engineeringSignificance:
          'Guides capture-duration and FFT-block sizing in real hardware spectrum analyzers so analysts neither blur closely spaced channels nor bury broadband noise in variance spikes.',
        limitations:
          'If signals vary over time, very long N_seg also smears short transient bursts across the entire segment.',
      },
      {
        id: 'inv4-wire-q5',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'Once Welch PSD spots an interferer at 233 Hz, what can an engineer actually do?',
        directAnswer:
          'The engineer can place a narrow digital notch filter centered at 233 Hz to strip out the jammer, retune/hop the desired wireless carrier into an empty clean band shown by the PSD, or track down and shield the physical 233 Hz clock/motor harmonic.',
        scientificReason:
          'Knowing the exact center frequency f_int and bandwidth from Welch PSD lets you target mitigation surgically without attenuating the rest of the spectrum. Removing P_int from the SINR denominator immediately boosts receiver SINR back toward the thermal noise limit.',
        formulaLatex: String.raw`\text{SINR}_{\text{after notch}} = 10\log_{10}\!\left(\frac{P_{\text{desired}}}{P_{\text{noise}} + \epsilon_{\text{residual}}}\right) \gg \text{SINR}_{\text{before}}`,
        formulaCaption: 'Eliminating narrowband P_int restores receiver SINR up toward the broadband noise ceiling.',
        symbols: [
          { symbolLatex: String.raw`P_{\text{desired}}`, meaning: 'Wanted communication carrier power' },
          { symbolLatex: String.raw`P_{\text{noise}}`, meaning: 'Broadband noise power across channel bandwidth' },
          { symbolLatex: String.raw`\epsilon_{\text{residual}}`, meaning: 'Small residual interferer power after notch filtering' },
        ],
        evidenceDemonstrates:
          'Using the Wireless Analyzer band-power readout and Engineering Alerts quick-fix demonstrates SINR recovery when interference amplitude is reduced or isolated outside the signal band.',
        theoryVsObservation:
          'Theory predicts full SINR recovery if desired and interfering tones occupy separate bands; if the jammer sits directly atop the desired carrier, notching cuts both.',
        engineeringSignificance:
          'Connects Welch spectral peak identification directly to actionable RF/sensor countermeasures—narrow IIR notch filter placement, carrier hopping, and hardware EMI shielding.',
        limitations:
          'Notch filters introduce group delay/phase distortion near the notched frequency and erase any wanted modulation energy overlapping 233 Hz.',
      },
      {
        id: 'inv4-wire-q6',
        sourceType: 'Expected Question',
        applicationKey: 'wireless',
        applicationTitle: 'Wireless Interference & Spectrum Analyzer (Baseband/IF)',
        assignedApplication: 'Wireless interference analysis',
        question: 'What happens if an interferer frequency is set above fs/2?',
        directAnswer:
          'By the Nyquist-Shannon sampling theorem, any tone above fs/2 aliases (folds back like a mirror) into a lower false frequency inside [0, fs/2], fooling the spectrum analyzer unless fs is raised or an analog anti-aliasing filter blocks it before sampling.',
        scientificReason:
          'Discrete sampling at rate fs cannot distinguish frequencies f and |k·fs ± f| because cos(2π(fs − f)n/fs) = cos(2πfn/fs) at every integer sample index n. Once aliased into the digital samples, no digital FFT or notch filter can tell a folded frequency apart from a real baseband tone.',
        formulaLatex: String.raw`f_{\text{alias}} = \left|\,f - f_s \cdot \text{round}\!\left(\frac{f}{f_s}\right)\right| \in \left[0, \frac{f_s}{2}\right]`,
        formulaCaption: 'Frequencies exceeding Nyquist fs/2 fold back cleanly into false peaks inside [0, fs/2].',
        symbols: [
          { symbolLatex: String.raw`f`, meaning: 'True physical input tone frequency (Hz)' },
          { symbolLatex: String.raw`f_s`, meaning: 'Analog-to-digital sampling frequency (Hz)' },
          { symbolLatex: String.raw`f_{\text{alias}}`, meaning: 'Apparent folded peak frequency displayed by PSD (Hz)' },
        ],
        evidenceDemonstrates:
          'Setting an interferer near or above fs/2 in the Wireless or Sensor lab triggers Nyquist folding alerts and causes peaks to bounce back across the upper spectrum edge.',
        theoryVsObservation:
          'A tone at 0.6·fs appears identically at 0.4·fs in Welch PSD and |X(f)|, matching exact trigonometric folding.',
        engineeringSignificance:
          'Explains why hardware data-acquisition systems must place an analog anti-aliasing low-pass filter ahead of every ADC—because folded tones are mathematically indistinguishable after sampling.',
        limitations:
          'Digital simulations with analytical sine generators fold instantly upon evaluation; physical ADCs require analog front-end low-pass anti-aliasing filters.',
      },
      {
        id: 'inv4-exp-aud-practical',
        sourceType: 'Application Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Frequency & STFT Spectrogram Lab',
        assignedApplication: 'Audio frequency analysis',
        question: 'When should an engineer use Amplitude Spectrum |X(f)|, Welch PSD, or an STFT Spectrogram to analyze audio?',
        directAnswer:
          'Use Amplitude Spectrum |X(f)| when measuring the exact voltage/full-scale height of steady musical harmonics, use Welch PSD when measuring steady background noise floors, noise color (white vs. AR(1)), and Parseval band power, and use an STFT Spectrogram whenever frequencies move over time (chirps or speech).',
        scientificReason:
          'Each tool normalizes energy differently: |X(f)| preserves coherent sine amplitude, Welch averages blocks across time to reduce noise variance per Hz (losing time timing), and STFT computes windowed spectra sequentially along sliding time frames to map frequency vs. time.',
        formulaLatex: String.raw`|X(f)|\;[\text{FS}] \;\text{(tone height)}, \quad \hat{P}_{\text{Welch}}(f)\;[\text{FS}^2/\text{Hz}] \;\text{(steady noise floor)}, \quad \text{STFT}(t,f) \;\text{(moving pitch)}`,
        formulaCaption: 'Each spectral view answers a distinct physical question about steady tones, noise floors, or time-varying sweeps.',
        symbols: [
          { symbolLatex: String.raw`|X(f)|`, meaning: 'Single-sided coherent amplitude spectrum' },
          { symbolLatex: String.raw`\hat{P}_{\text{Welch}}(f)`, meaning: 'Time-averaged one-sided Welch PSD' },
          { symbolLatex: String.raw`\text{STFT}(t,f)`, meaning: 'Short-Time Fourier Transform time-frequency spectrogram' },
        ],
        evidenceDemonstrates:
          'Switching between Harmonic, Speech-Like, and Chirp audio in the Audio Lab demonstrates crisp harmonic peaks in |X(f)|, clean noise slopes in Welch PSD, and clear diagonal frequency tracks in the STFT heatmap for chirps.',
        theoryVsObservation:
          'For a linear chirp sweeping 200→1,200 Hz, Welch PSD smears the sweep into a wide flat plateau, whereas STFT displays a sharp diagonal trace.',
        engineeringSignificance:
          'Prevents analysts from misinterpreting time-varying speech or chirps as broadband noise plateaus by pairing stationary Welch PSD with time-resolved STFT spectrograms.',
        limitations:
          'STFT obeys the Gabor time-frequency uncertainty limit (Δt·Δf ≥ 1/(4π)): shorter windows blur Hz while longer windows blur time.',
      },
      {
        id: 'inv4-exp-aud-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Frequency & STFT Spectrogram Lab',
        assignedApplication: 'Audio frequency analysis',
        question:
          'How do Welch segment size, windowing, and amplitude vs PSD plots work together to inspect audio frequencies clearly?',
        directAnswer:
          'Welch segment size N_seg tunes the balance between sharp frequency separation (Δf = fs / N_seg) and smooth floor averaging (K segments), Hann windowing stops loud bass or hum from spilling sidelobes onto quiet upper harmonics, Amplitude |X(f)| gives true harmonic heights, and PSD + STFT reveal background noise color and time-varying sweeps.',
        scientificReason:
          'Audio mixes narrow steady pitches with broadband room noise and time-varying transients. No single normalization handles all three: coherent window scaling keeps harmonic FS exact in |X(f)|, energy-normalized Welch PSD keeps noise floors invariant to FFT length, and STFT recovers when frequencies change.',
        formulaLatex: String.raw`\int_0^{f_s/2} S_{xx}(f)\,df \approx \sigma_x^2, \qquad \Delta f = \frac{f_s}{N_{\text{seg}}}`,
        formulaCaption: 'Segment size sets frequency resolution Δf while Welch PSD integrates to total audio signal variance.',
        symbols: [
          { symbolLatex: String.raw`S_{xx}(f)`, meaning: 'One-sided audio Power Spectral Density' },
          { symbolLatex: String.raw`\sigma_x^2`, meaning: 'Total mean-square audio power (FS²)' },
          { symbolLatex: String.raw`\Delta f`, meaning: 'Frequency bin spacing (Hz)' },
          { symbolLatex: String.raw`N_{\text{seg}}`, meaning: 'Welch window segment length' },
        ],
        evidenceDemonstrates:
          'Side-by-side Cond A vs. Cond B audio spectra in the Audio Lab display Δf, segment count K, Spectral Centroid, peak frequency, integrated power, and synchronized STFT spectrograms.',
        theoryVsObservation:
          'Observed integrated PSD power tracks time-domain audio variance closely, and changing N_seg or Window updates Δf, sidelobe width, and floor smoothness instantaneously.',
        engineeringSignificance:
          'Establishes a complete audio measurement workflow combining calibrated harmonic peak levels (|X(f)|), noise color identification (Welch PSD), and transient/pitch tracking (STFT).',
        limitations:
          'Mono audio capped at 24 kHz without perceptual A-weighting or stereo spatial imaging.',
      },
      {
        id: 'inv4-aud-q1',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Frequency & STFT Spectrogram Lab',
        assignedApplication: 'Audio frequency analysis',
        question: 'When is a Spectrogram (STFT) strictly better than Welch PSD?',
        directAnswer:
          'A Spectrogram (STFT) is strictly better whenever the audio changes pitch or turns sounds on and off over time—such as linear chirps, spoken syllables, or intermittent whistles. Welch averages the whole clip into one curve, erasing all timing.',
        scientificReason:
          'Welch averages periodograms across the entire duration T, discarding the time coordinate t. A 300→1,200 Hz chirp spends equal energy at every intermediate frequency, so its time-averaged Welch PSD looks like a broad flat box indistinguishable from bandpass noise—whereas STFT keeps frame time t on the horizontal axis so the upward diagonal chirp line is unmistakable.',
        formulaLatex: String.raw`\text{STFT}[m, f] = \left|\sum_{n=0}^{N_{\text{win}}-1} x[n + mH]\,h[n]\,e^{-j2\pi f n/f_s}\right|^2`,
        formulaCaption: 'STFT computes localized spectra per hop H so moving frequencies trace clear paths across time.',
        symbols: [
          { symbolLatex: String.raw`m`, meaning: 'Time frame index along the audio clip' },
          { symbolLatex: String.raw`H`, meaning: 'Hop step size in samples between frames' },
          { symbolLatex: String.raw`N_{\text{win}}`, meaning: 'Short-time window length' },
          { symbolLatex: String.raw`h[n]`, meaning: 'Smooth Hann window taper' },
        ],
        evidenceDemonstrates:
          'Selecting the Chirp or Speech-Like preset in the Audio Lab shows a clean sweeping diagonal or formant pattern in the STFT Spectrogram canvas while Welch PSD blends the sweep across the frequency band.',
        theoryVsObservation:
          'Stationary harmonic tones appear as flat horizontal bars in STFT and razor-sharp peaks in Welch PSD; non-stationary chirps appear cleanly only in STFT.',
        engineeringSignificance:
          'Essential for speech recognition, bioacoustics, and ramp-up machinery diagnostics where pitch and resonant crossings evolve millisecond-by-millisecond.',
        limitations:
          'STFT has coarser frequency resolution Δf = fs / N_win than long stationary Welch segments and trades time sharpness against frequency sharpness.',
      },
      {
        id: 'inv4-aud-q2',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Frequency & STFT Spectrogram Lab',
        assignedApplication: 'Audio frequency analysis',
        question: 'Why does changing FFT size change the noise level in Amplitude Spectrum |X(f)| but NOT in Welch PSD?',
        directAnswer:
          'Amplitude Spectrum |X(f)| shows total amplitude inside each FFT bin without dividing by bin width Δf. Making FFT size N_seg larger halves each bin’s frequency width Δf, so half as much random broadband noise falls inside each bin—dropping the |X(f)| noise line by 3 dB—whereas Welch PSD divides by Δf so density per Hz stays identical.',
        scientificReason:
          'Broadband noise has constant power density S₀ per Hz, so each bin of width Δf = fs/N_seg captures power P_bin = S₀·(fs/N_seg). Amplitude Spectrum plots √P_bin, which shrinks as 1/√N_seg when N_seg grows. Welch PSD divides P_bin by Δf, canceling N_seg completely so random noise always sits accurately at S₀.',
        formulaLatex: String.raw`P_{\text{bin}} \approx S_0\,\Delta f = \frac{S_0 f_s}{N_{\text{seg}}} \;\Longrightarrow\; |X_{\text{noise}}| \propto \frac{1}{\sqrt{N_{\text{seg}}}}, \qquad \hat{P}_{\text{Welch}} = \frac{P_{\text{bin}}}{\Delta f} = S_0\;(\text{invariant})`,
        formulaCaption: 'Dividing bin power by bandwidth Δf makes Welch PSD independent of FFT length on broadband noise.',
        symbols: [
          { symbolLatex: String.raw`S_0`, meaning: 'True broadband noise power per Hz' },
          { symbolLatex: String.raw`\Delta f`, meaning: 'FFT bin width fs / N_seg' },
          { symbolLatex: String.raw`N_{\text{seg}}`, meaning: 'Welch FFT segment length' },
        ],
        evidenceDemonstrates:
          'Comparing Cond A (N_seg = 256) vs. Cond B (N_seg = 1024) in the Audio Lab shows identical average broadband dB/Hz height in Welch PSD while Amplitude Spectrum |X(f)| drops its noise floor.',
        theoryVsObservation:
          'Theory predicts a 3.01 dB drop in |X(f)| noise floor per 2× increase in N_seg and 0 dB shift in Welch PSD; measured plots verify this invariance directly.',
        engineeringSignificance:
          'Eliminates FFT processing-gain confusion when engineers compare broadband noise measurements taken with different FFT block sizes across lab analyzers.',
        limitations:
          'Conversely, for a pure zero-bandwidth sine wave, |X(f)| stays constant while Welch PSD peak height grows with N_seg.',
      },
      {
        id: 'inv4-aud-q3',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Frequency & STFT Spectrogram Lab',
        assignedApplication: 'Audio frequency analysis',
        question: 'Why does positive AR(1) noise shift the Spectral Centroid downward while white noise shifts it up?',
        directAnswer:
          'Spectral Centroid is the power-weighted average frequency ("center of gravity") of the PSD. Positive AR(1) noise piles most of its power near 0 Hz, pulling the centroid down toward bass frequencies, whereas flat white noise spreads equal power all the way up to fs/2, pulling the centroid up near fs/4 (or higher on log floors).',
        scientificReason:
          'By definition, f_centroid = ∑f·P(f) / ∑P(f). When noise dominates, flat white PSD P(f) = c has its uniform center of mass midway across [0, fs/2] at fs/4. Positive AR(1) correlation concentrates power near f = 0 via 1/(1 + a² − 2a·cos(2πf/fs)), shrinking weights at high frequencies and lowering the weighted mean.',
        formulaLatex: String.raw`f_{\text{centroid}} = \frac{\sum_{k} f_k\,\hat{P}(f_k)}{\sum_{k} \hat{P}(f_k)}`,
        formulaCaption: 'Spectral Centroid tracks the power-weighted balance point of frequency energy.',
        symbols: [
          { symbolLatex: String.raw`f_k`, meaning: 'Center frequency of PSD bin k (Hz)' },
          { symbolLatex: String.raw`\hat{P}(f_k)`, meaning: 'Estimated linear PSD power density at bin k' },
        ],
        evidenceDemonstrates:
          'Switching noise color from White to Positive AR(1) in the Audio Lab drops the Spectral Centroid readout by hundreds or thousands of Hz while total variance remains conserved.',
        theoryVsObservation:
          'For pure white noise sampled at 16 kHz, theoretical linear-PSD centroid is 4,000 Hz (fs/4); strong positive AR(1) drops it steeply toward low audio bands.',
        engineeringSignificance:
          'Provides a compact single-number acoustic brightness and spectral-tilt feature widely used in machine health monitoring and audio classification pipelines.',
        limitations:
          'Strong low-frequency harmonics or DC offset can also pull centroid downward even when noise is white.',
      },
      {
        id: 'inv4-exp-sens-practical',
        sourceType: 'Application Question',
        applicationKey: 'sensor',
        applicationTitle: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        assignedApplication: 'Frequency-domain analysis of sensor signals',
        question:
          'How do Welch PSD, window selection, and band-power integration isolate unwanted frequency components and sensor noise color?',
        directAnswer:
          'Welch PSD separates narrowband unwanted pickups (like 60 Hz hum) as razor-sharp spikes above continuous broadband noise slopes (flat white vs. sloped AR(1)), Hann windowing prevents strong hum leakage from hiding weak nearby sensor resonances, and integrating PSD inside specific Hz limits quantifies exactly how much variance lives in each band.',
        scientificReason:
          'In the time domain, wanted sensor vibrations, 60 Hz powerline hum, and random electronic noise sum into one blurry trace. Because discrete Fourier transforms map each sinusoid to its own frequency coordinate and Parseval’s theorem guarantees total variance equals the integral of PSD, band-power integration cleanly isolates target, hum, and noise budgets.',
        formulaLatex: String.raw`\text{SINR}_{\text{sensor}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{P_{\text{noise}} + P_{\text{unwanted}}}\right), \qquad P_{[f_1,f_2]} = \int_{f_1}^{f_2}\hat{P}(f)\,df`,
        formulaCaption: 'Band-power integration turns Welch PSD into separate power budgets for signal, noise, and interference.',
        symbols: [
          { symbolLatex: String.raw`P_{[f_1,f_2]}`, meaning: 'Total signal variance contained between f₁ and f₂ Hz' },
          { symbolLatex: String.raw`P_{\text{signal}}`, meaning: 'Integrated power around the wanted sensor frequency band' },
          { symbolLatex: String.raw`P_{\text{noise}}`, meaning: 'Broadband noise power floor across the sensor bandwidth' },
          { symbolLatex: String.raw`P_{\text{unwanted}}`, meaning: 'Integrated power inside unwanted pickup spikes (e.g., 60 Hz hum)' },
        ],
        evidenceDemonstrates:
          'In the Sensor Frequency Lab, Condition A (clean White) vs. Condition B (colored AR(1) + 60 Hz hum) compares PSD slopes, dominant peak frequencies, band-power readouts, and SINR directly.',
        theoryVsObservation:
          'Measured integrated PSD over [0, fs/2] agrees closely with time-domain sensor variance s², and Hann tapering isolates weak adjacent tones hidden under Rectangular skirts.',
        engineeringSignificance:
          'Enables instrumentation engineers to budget exact signal, broadband noise, and 60 Hz hum variance in V² before designing digital notch/bandpass filters.',
        limitations:
          'Assumes stationary 500 Hz sensor capture (Nyquist 250 Hz); frequencies above 250 Hz alias unless low-pass filtered before ADC.',
      },
      {
        id: 'inv4-exp-sens-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'sensor',
        applicationTitle: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        assignedApplication: 'Identification of unwanted frequency components',
        question:
          'How do Welch PSD and band-power integration isolate unwanted frequency components and noise color in physical sensor signals?',
        directAnswer:
          'Welch PSD collapses periodic interference (such as 60 Hz mains hum) into tall narrow spikes while smoothing random floor variance across K segments so white (flat) vs. AR(1) (low-pass) noise slopes are unmistakable; integrating PSD over chosen [f_min, f_max] bands then measures the exact variance contributed by the signal versus unwanted interference.',
        scientificReason:
          'Periodic hum has zero statistical bandwidth so its power concentrates into one bin, whereas stochastic noise spreads energy continuously across [0, fs/2] with shape set by the Wiener-Khinchin transform of its autocorrelation.',
        formulaLatex: String.raw`\text{SINR}_{\text{sensor}} = 10\log_{10}\!\left(\frac{P_{\text{signal}}}{P_{\text{noise}} + P_{\text{unwanted}}}\right), \qquad \int_0^{f_s/2}\hat{S}_{xx}(f)\,df \approx \sigma_x^2`,
        formulaCaption: 'Welch PSD reveals unwanted peaks and noise color; integrating area verifies total signal variance.',
        symbols: [
          { symbolLatex: String.raw`\hat{S}_{xx}(f)`, meaning: 'Estimated one-sided Welch PSD (V²/Hz)' },
          { symbolLatex: String.raw`\sigma_x^2`, meaning: 'Total time-domain variance of the sensor signal (V²)' },
          { symbolLatex: String.raw`\text{SINR}_{\text{sensor}}`, meaning: 'Sensor Signal-to-Interference-plus-Noise Ratio (dB)' },
        ],
        evidenceDemonstrates:
          'The Sensor Frequency workbench displays live peak Hz, Band Power inside user-selected f_min..f_max, total PSD variance, and SINR comparing clean White reference against noisy/interfered runs.',
        theoryVsObservation:
          'Measured peak Hz locates unwanted interference within ±Δf/2, and Parseval total variance agrees closely with integrated PSD across both White and AR(1) runs.',
        engineeringSignificance:
          'Quantifies exactly how much sensor variance sits inside a targeted frequency band so filter designers verify expected SNR improvements prior to embedded deployment.',
        limitations:
          'Cannot distinguish two independent signals occupying the exact same frequency bin or non-stationary transient glitches without time-frequency STFT.',
      },
      {
        id: 'inv4-sens-q1',
        sourceType: 'Expected Question',
        applicationKey: 'sensor',
        applicationTitle: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        assignedApplication: 'Identification of unwanted frequency components',
        question: 'How does Welch PSD separate 60 Hz powerline hum from random white or AR(1) sensor noise?',
        directAnswer:
          '60 Hz powerline hum repeats identically every 1/60 second, so it concentrates nearly all its power into a razor-sharp narrow spike at 60 Hz. Random sensor noise spreads continuously across frequency—flat from 0 to 250 Hz for white noise, or smoothly sloped downward from 0 Hz for positive AR(1) drift.',
        scientificReason:
          'A pure sinusoid A·sin(2π·60t) has line-spectrum energy strictly at f = 60 Hz (spread only across ~1.5·Δf by the Hann main lobe). In contrast, stochastic noise lacks long-term phase coherence, distributing its variance smoothly across the entire Nyquist band according to Wiener-Khinchin.',
        formulaLatex: String.raw`P_{\text{hum}}(f) \propto A_{\text{hum}}^2\,\delta(f - 60\text{ Hz}) \quad \text{vs.} \quad S_{\text{AR(1)}}(f) = \frac{2\sigma_w^2/f_s}{1 + a^2 - 2a\cos(2\pi f/f_s)}`,
        formulaCaption: 'Periodic hum produces a narrow discrete line spike while random noise forms a continuous smooth floor.',
        symbols: [
          { symbolLatex: String.raw`A_{\text{hum}}`, meaning: 'Amplitude of unwanted 60 Hz periodic pickup' },
          { symbolLatex: String.raw`\delta(f - 60\text{ Hz})`, meaning: 'Spectral line concentrated at 60 Hz' },
          { symbolLatex: String.raw`S_{\text{AR(1)}}(f)`, meaning: 'Continuous random noise spectral density' },
        ],
        evidenceDemonstrates:
          'Enabling the 60 Hz Unwanted Interference toggle in the Sensor Frequency Lab immediately grows a sharp 60 Hz spike towering over the smooth White or AR(1) baseline.',
        theoryVsObservation:
          'The 60 Hz spike stays fixed in height on |X(f)| and narrows as Δf shrinks, while the random floor traces the continuous Wiener-Khinchin prediction.',
        engineeringSignificance:
          'Distinguishes deterministic EMI pickup (solvable by shielding, twisted pairs, or a 60 Hz notch filter) from stochastic electronic/thermal noise (requiring lower bandwidth or quieter front-ends).',
        limitations:
          'If mains hum has harmonics (120 Hz, 180 Hz) from nonlinear power supplies, multiple narrow spikes appear.',
      },
      {
        id: 'inv4-sens-q2',
        sourceType: 'Expected Question',
        applicationKey: 'sensor',
        applicationTitle: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        assignedApplication: 'Frequency-domain analysis of sensor signals',
        question: 'Why did a weak 95 Hz sensor signal hide next to loud interference under a Rectangular window?',
        directAnswer:
          'An off-bin interferer truncated abruptly by a Rectangular window leaks tall −13 dB sidelobes outward across surrounding Hz bins, raising the floor around 95 Hz above the weak signal. Switching to a Hann window cuts those skirts below −31 dB so the 95 Hz sensor peak pops right out.',
        scientificReason:
          'If segment boundaries cut through the middle of an interferer cycle, a sharp Rectangular edge acts like a step discontinuity containing wide spectral energy. Hann tapering attenuates edge jumps smoothly to zero, trading a slightly wider 1.5·Δf main peak for >18 dB cleaner neighbors.',
        formulaLatex: String.raw`\text{Leakage Attenuation:}\;\; -13.3\text{ dB (Rectangular)} \;\longrightarrow\; -31.5\text{ dB (Hann)}`,
        formulaCaption: 'Hann windowing clears off-bin sidelobe clutter so adjacent weak sensor peaks remain visible.',
        symbols: [
          { symbolLatex: String.raw`-13.3\text{ dB}`, meaning: 'First sidelobe height of a sharp Rectangular truncation' },
          { symbolLatex: String.raw`-31.5\text{ dB}`, meaning: 'First sidelobe height of a smooth Hann taper' },
        ],
        evidenceDemonstrates:
          'Comparing Rectangular vs. Hann in the Sensor Frequency Lab visibly collapses broad skirts around unwanted tones and restores the weak sensor resonance peak.',
        theoryVsObservation:
          'Matches exact theoretical Fourier transforms of Rectangular vs. Hann windows.',
        engineeringSignificance:
          'Prevents missed weak sensor faults and acoustic harmonics sitting near loud mains interference by making smooth windowing (Hann/Blackman) mandatory in general spectral testing.',
        limitations:
          'Even Hann (−31.5 dB) can miss a −60 dB tiny signal right next to a giant jammer—in that extreme case, use Blackman-Harris (−92 dB) or notch the jammer first.',
      },
      {
        id: 'inv4-sens-q3',
        sourceType: 'Expected Question',
        applicationKey: 'sensor',
        applicationTitle: 'Sensor Signal Frequency Analysis & Unwanted Component Lab',
        assignedApplication: 'Frequency-domain analysis of sensor signals',
        question: 'Why does integrating PSD give total signal variance even across different noise shapes?',
        directAnswer:
          'By Parseval’s theorem, Fourier transforms simply rotate energy into frequency coordinates without creating or losing any signal power. Whether variance sits near 0 Hz (positive AR(1)) or spreads evenly (white), summing PSD height × bin width Δf across [0, fs/2] always recovers total AC signal variance σ_x².',
        scientificReason:
          'Because complex exponentials e^(j2πfk/fs) form an orthogonal basis, total mean-square energy in time equals total integrated energy in frequency. Welch scaling divides squared FFT values by (fs · ∑h[n]²) and doubles positive bins for a one-sided plot so area ∑P_hat(f_k)·Δf equals mean-square AC power.',
        formulaLatex: String.raw`\sigma_x^2 = \frac{1}{N}\sum_{n=0}^{N-1}(x[n] - \bar{x})^2 \approx \int_0^{f_s/2}\hat{P}(f)\,df \approx \sum_k \hat{P}(f_k)\,\Delta f`,
        formulaCaption: 'Parseval’s theorem guarantees total PSD area equals time-domain variance for any correlation shape.',
        symbols: [
          { symbolLatex: String.raw`\sigma_x^2`, meaning: 'Time-domain signal variance (V²)' },
          { symbolLatex: String.raw`\hat{P}(f_k)`, meaning: 'One-sided Welch PSD height in bin k (V²/Hz)' },
          { symbolLatex: String.raw`\Delta f`, meaning: 'Frequency bin width (Hz)' },
        ],
        evidenceDemonstrates:
          'Even as AR(1) correlation a changes from 0.0 to 0.85—drastically reshaping the PSD slope—the Total Integrated PSD Power metric in the telemetry table remains matched near the fixed signal variance.',
        theoryVsObservation:
          'Theoretical equality holds exactly in the limit; in finite Welch runs with segment mean removal, integrated power matches sample variance within ~1–3%.',
        engineeringSignificance:
          'Provides a built-in Parseval self-check validating FFT scaling, window normalization, and one-sided doubling across every frequency-domain measurement pipeline.',
        limitations:
          'Segment-level mean removal (detrending) strips DC power at 0 Hz, so integrated Welch PSD equals AC variance rather than DC² + AC variance.',
      },
    ],
    engineeringInterpretation:
      'Power Spectral Density exposes hidden structure invisible in raw waveforms: Wiener-Khinchin explains why correlated drift creates low-frequency humps while white noise stays flat, Welch averaging suppresses chi-squared floor ripple, and Hann windowing prevents loud jammers or 60 Hz hum from hiding weak nearby channels.',
    practicalSignificance:
      'Properly scaled PSD (V²/Hz) lets radio, audio, and sensor engineers separate narrowband interference from broadband noise floors, keep noise-floor measurements independent of FFT size, size digital notch filters accurately, and switch to STFT spectrograms when signals vary in time.',
    finalConclusion:
      'Temporal correlation shapes the frequency distribution of random power via the Wiener-Khinchin Fourier pair while conserving total variance by Parseval’s theorem; pairing Hann-windowed Welch PSD with Amplitude spectra, band-power integration, and STFT spectrograms turns noisy measurements into actionable frequency diagnostics.',
  },

  inv05: {
    investigatorId: 'inv05',
    main: {
      question: 'How does random noise affect the reliability of a digital communication signal?',
      directAnswer:
        'Random Additive White Gaussian Noise (AWGN) scatters received symbols into cloudy clusters of variance σ² = N₀/2 around ideal constellation points. Whenever a random noise excursion kicks a received symbol across the zero decision boundary, the receiver decodes the wrong bit—so reliability (Bit Error Rate) worsens sharply as Eb/N0 drops and improves exponentially along P_b = Q(√(2·Eb/N0)) as Eb/N0 rises.',
      scientificReason:
        'Each received matched-filter coordinate is r_k = s_k + n_k where s_k = ±1 (normalized Eb = 1) and n_k ~ N(0, N₀/2). Because the Gaussian bell curve decays as exp(−x²/(2σ²)), even a small drop in Eb/N0 rapidly expands the tail probability lying past the decision boundary at 0. At low SNR (e.g., 2 dB), wide clouds spill across the axis (~3.8% BER); raising Eb/N0 to 10 dB shrinks noise variance by 6.3× and slashes BER below 4×10⁻⁶. Meanwhile, Gray-coded QPSK packs 2 bits onto perpendicular I and Q axes so throughput doubles at identical bit error probability.',
      formulaLatex: String.raw`r_k = s_k + n_k,\quad n_k \sim \mathcal{N}\!\left(0, \frac{N_0}{2}\right),\quad \sigma^2 = \frac{1}{2\cdot 10^{(E_b/N_0)_{\text{dB}}/10}}, \qquad P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right) = \frac{1}{2}\,\text{erfc}\!\left(\sqrt{\frac{E_b}{N_0}}\right)`,
      formulaCaption:
        'AWGN variance shrinks exponentially in dB, driving BPSK and Gray-QPSK Bit Error Rate steeply down the Q-function waterfall.',
      symbols: [
        { symbolLatex: String.raw`r_k`, meaning: 'Received noisy baseband symbol coordinate' },
        { symbolLatex: String.raw`s_k`, meaning: 'Transmitted clean symbol coordinate (±1 per bit axis)' },
        { symbolLatex: String.raw`n_k`, meaning: 'Zero-mean Gaussian channel noise sample' },
        { symbolLatex: String.raw`E_b / N_0`, meaning: 'Energy per bit divided by noise spectral density (linear or dB)' },
        { symbolLatex: String.raw`P_b`, meaning: 'Theoretical bit error probability (BER)' },
        { symbolLatex: String.raw`Q(\cdot)`, meaning: 'Standard Gaussian tail probability function' },
      ],
      theoryVsObservation:
        'Theory predicts an exponential BER waterfall following Q(√(2·Eb/N0)) for both BPSK and Gray-QPSK. In live Monte Carlo runs, simulated BER closely hugs the theoretical curve at low/moderate SNR, while at high SNR (≥ 9–10 dB) finite bit counts N occasionally record 0 errors (meaning P_b < 1/N rather than literal zero), even as RMS EVM % still measures real constellation spread.',
      connectedApplications: [
        'Audio transmission through noisy channels',
        'Image transmission and reconstruction',
        'Video transmission through noisy communication channels',
        'Wireless digital communication',
      ],
      engineeringSignificance:
        'Connects physical channel SNR directly to bit-level BER waterfalls, spectral throughput (BPSK vs. Gray-QPSK), and multimedia distortion so link budgets allocate power, modulation, and FEC protection cleanly.',
      limitations:
        'Models uncoded baseband coherent BPSK and Gray-QPSK over flat memoryless AWGN assuming ideal timing and carrier phase lock; excludes multipath fading, Doppler shift, and Forward Error Correction (LDPC/Turbo codes).',
    },
    expectedQuestions: [
      {
        id: 'inv5-exp-comm-practical',
        sourceType: 'Application Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question:
          'How do channel SNR (Eb/N0) and modulation choice (BPSK vs. Gray-QPSK) control constellation scatter, BER, and throughput?',
        directAnswer:
          'Increasing Eb/N0 shrinks I/Q constellation scatter (RMS EVM %) inversely with √(Eb/N0) and plunges Bit Error Rate exponentially along Q(√(2·Eb/N0)). Switching from BPSK to Gray-coded QPSK at matched Eb/N0 doubles bit throughput (2 bits/symbol vs. 1 bit/symbol) while keeping bit error probability P_b identical.',
        scientificReason:
          'In QPSK, one bit rides on the real I axis and an independent second bit rides on the orthogonal Q axis with twice the total symbol energy (Es = 2·Eb). Because I and Q Gaussian noise components are independent and Gray labeling ensures adjacent quadrants differ by only 1 bit, each bit sees the exact same margin as BPSK.',
        formulaLatex: String.raw`P_b(\text{BPSK}) = P_b(\text{Gray-QPSK}) = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad \text{EVM}_{\text{rms}} = \sqrt{\frac{P_n}{E_s}} \times 100\%`,
        formulaCaption: 'Gray-QPSK doubles spectral efficiency without sacrificing bit error rate at equal Eb/N0.',
        symbols: [
          { symbolLatex: String.raw`E_b / N_0`, meaning: 'Bit energy-to-noise power spectral density ratio' },
          { symbolLatex: String.raw`E_s`, meaning: 'Total energy per symbol (Eb for BPSK, 2·Eb for QPSK)' },
          { symbolLatex: String.raw`\text{EVM}_{\text{rms}}`, meaning: 'Root-mean-square constellation error vector magnitude (%)' },
        ],
        evidenceDemonstrates:
          'Comparing Condition A (High SNR) vs. Condition B (Low SNR) and BPSK vs. QPSK constellations plus the log-scale BER waterfall confirms tight clusters and low BER at 8–10 dB, wide boundary-crossing red × errors at 2 dB, and matching BER at 2× symbol throughput for Gray-QPSK.',
        theoryVsObservation:
          'Empirical BER matches Q(√(2·Eb/N0)) closely whenever N·P_b ≥ 10; QPSK symbol error rate P_s ≈ 2·P_b doubles relative to BPSK even while bit error rate P_b stays equal.',
        engineeringSignificance:
          'Demonstrates how quadrature I/Q multiplexing and Gray bit labeling double spectral efficiency (bits/s/Hz) in modern Wi-Fi, 4G, and 5G links without raising bit error probability at matched Eb/N0.',
        limitations:
          'Assumes ideal carrier phase recovery; small phase rotation mixes I into Q and hurts QPSK faster than BPSK.',
      },
      {
        id: 'inv5-exp-comm-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question:
          'How does channel noise power (Eb/N0) control bit errors and constellation spread across BPSK and Gray-QPSK digital links?',
        directAnswer:
          'Lower Eb/N0 increases per-axis noise variance σ² = N₀/2, inflating constellation scatter (RMS EVM %) and pushing more symbols across the I = 0 or Q = 0 decision thresholds, so Bit Error Rate rises steeply according to P_b = Q(√(2·Eb/N0)). Gray-QPSK maintains identical P_b to BPSK while carrying two orthogonal bits per symbol.',
        scientificReason:
          'Because decision boundaries lie at distance 1 from each normalized bit symbol, error probability equals the integral of the Gaussian PDF beyond 1/σ = √(2·Eb/N0). Doubling linear Eb/N0 (+3 dB) halves noise variance and cuts error rates by orders of magnitude on the steep waterfall slope.',
        formulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad \text{EVM}_{\text{rms}} = \sqrt{\frac{P_n}{E_s}} \times 100\%`,
        formulaCaption: 'Gaussian boundary-crossing probability sets BER while normalized cloud radius sets RMS EVM %.',
        symbols: [
          { symbolLatex: String.raw`P_b`, meaning: 'Bit error probability' },
          { symbolLatex: String.raw`P_n`, meaning: 'Noise power inside the received constellation' },
          { symbolLatex: String.raw`E_s`, meaning: 'Average transmitted symbol energy' },
        ],
        evidenceDemonstrates:
          'Live Condition A vs. B telemetry shows exact bit errors, empirical vs. theoretical BER, RMS EVM %, and SNR waterfall placement.',
        theoryVsObservation:
          'At 2 dB, simulated BER sits near 3.7%; at 10 dB, finite N (e.g., 2,000 bits) often shows 0 errors while theory equals 3.87×10⁻⁶, illustrating the < 1/N Monte Carlo resolution bound.',
        engineeringSignificance:
          'Lets RF link-budget engineers read fade margin directly off the waterfall curve and verify receiver health from continuous RMS EVM % before bit errors erupt.',
        limitations:
          'Uncoded baseband link without Forward Error Correction (FEC) or multipath fading.',
      },
      {
        id: 'inv5-comm-q1',
        sourceType: 'Expected Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question: 'Why did my simulation show 0 bit errors at 10 dB when the theory curve is NOT zero?',
        directAnswer:
          'At 10 dB Eb/N0, theoretical BER is ~3.87×10⁻⁶ (only about 1 flipped bit every 258,000 bits). Over a finite 2,000-bit simulation, seeing 0 errors is completely expected—it only proves true BER is roughly below 1/N (5×10⁻⁴), NOT literally zero.',
        scientificReason:
          'Monte Carlo counting estimates P_b by K_err / N_bits. The expected number of errors is λ = N_bits · P_b; when λ = 2,000 × 3.87×10⁻⁶ ≈ 0.0077 ≪ 1, Poisson statistics yield P(0 errors) = e^(−λ) ≈ 99.2%. Measuring BER ≈ 10⁻⁶ reliably requires at least N_bits ≥ 10 / P_b ≈ 2.6 million bits.',
        formulaLatex: String.raw`\mathbb{P}(0\text{ errors in } N\text{ bits}) \approx e^{-N P_b}, \qquad N_{\text{reliable}} \ge \frac{10}{P_b}`,
        formulaCaption: 'Rare theoretical error probabilities require N ≥ 10/P_b bits before empirical counting observes errors reliably.',
        symbols: [
          { symbolLatex: String.raw`N`, meaning: 'Number of simulated bits in the run' },
          { symbolLatex: String.raw`P_b`, meaning: 'Theoretical bit error probability' },
          { symbolLatex: String.raw`N_{\text{reliable}}`, meaning: 'Minimum bit count needed to observe ~10 bit errors on average' },
        ],
        evidenceDemonstrates:
          'Setting Condition A to 10 dB in the Digital Comm Bench produces 0 bit errors and triggers the Finite Sample Floor alert reminding presenters to pair empirical BER with the analytical Q-curve.',
        theoryVsObservation:
          'Theory states P_b > 0 for every finite Eb/N0; finite simulations hit an empirical floor of 1/N below which errors rarely appear in short runs.',
        engineeringSignificance:
          'Prevents telecom test engineers from prematurely signing off a link from 0 observed errors on a tiny packet capture; validates pairing Monte Carlo sweeps with analytical Q-curves and RMS EVM.',
        limitations:
          'Importance sampling or analytical formulas are used in real modem design at BER < 10⁻⁹ because brute-force bit counting takes too long.',
      },
      {
        id: 'inv5-comm-q2',
        sourceType: 'Expected Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question: 'How can Gray-QPSK send TWICE as many bits per symbol as BPSK without worsening BER?',
        directAnswer:
          'Gray-QPSK transmits 1 bit along the horizontal I cosine carrier and an independent 2nd bit along the vertical Q sine carrier simultaneously. That doubles total energy per symbol (Es = 2·Eb) so each individual bit keeps the exact same energy Eb/N0 and distance from its zero threshold, and Gray labeling prevents 1-axis noise slips from flipping 2 bits.',
        scientificReason:
          'Cosine and sine carriers at the same frequency are mathematically orthogonal over a symbol period, so I and Q matched filters never leak noise into each other under ideal phase lock. Each dimension behaves identically to an independent BPSK link at the same Eb/N0.',
        formulaLatex: String.raw`P_b(\text{BPSK}) = P_b(\text{Gray-QPSK}) = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right)`,
        formulaCaption: 'Orthogonal I/Q axes plus Gray bit mapping preserve identical BER at twice the bit rate per symbol.',
        symbols: [
          { symbolLatex: String.raw`P_b`, meaning: 'Bit error probability per transmitted bit' },
          { symbolLatex: String.raw`E_b / N_0`, meaning: 'Energy per bit to noise spectral density ratio' },
        ],
        evidenceDemonstrates:
          'Switching Modulation between BPSK and QPSK in the Digital Comm Lab at equal Eb/N0 doubles the Bits/Symbol throughput metric while both empirical and theoretical BER stay closely matched.',
        theoryVsObservation:
          'While BER per bit stays equal, QPSK symbol error rate P_s ≈ 2·P_b is roughly twice BPSK because either the I axis OR the Q axis can err.',
        engineeringSignificance:
          'Explains why practical adaptive modulation tables step smoothly from BPSK to Gray-QPSK whenever channel power supports Es = 2·Eb without altering required per-bit Eb/N0.',
        limitations:
          'Demands accurate carrier phase synchronization; phase offset leaks I into Q and degrades QPSK much faster than BPSK.',
      },
      {
        id: 'inv5-comm-q3',
        sourceType: 'Expected Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question: 'Why check RMS EVM % if BER is already zero?',
        directAnswer:
          'RMS EVM % measures how wide the I/Q dot cloud is spreading around its targets BEFORE dots actually cross the decision lines. High EVM gives an early warning that the radio link is nearing the steep BER cliff even while 0 bit errors have occurred yet.',
        scientificReason:
          'Because BER follows an exponential Q-function cliff, a link can show 0 errors in 2,000 bits at 8 dB (EVM ≈ 28% for BPSK) and suddenly fail at 4 dB. RMS EVM scales smoothly as √(Pn/Es), letting technicians measure exact link margin continuously in real receivers without waiting for packet drops.',
        formulaLatex: String.raw`\text{RMS EVM} = \sqrt{\frac{\mathbb{E}[|r - s|^2]}{\mathbb{E}[|s|^2]}} \times 100\% \approx \sqrt{\frac{N_0}{2E_b}} \times 100\%\;\text{(BPSK)}`,
        formulaCaption: 'EVM tracks continuous constellation dispersion smoothly even in high-SNR regimes where BER = 0.',
        symbols: [
          { symbolLatex: String.raw`r`, meaning: 'Received noisy constellation symbol vector' },
          { symbolLatex: String.raw`s`, meaning: 'Ideal noise-free target constellation symbol' },
          { symbolLatex: String.raw`\text{RMS EVM}`, meaning: 'Normalized constellation cluster spread (%)' },
        ],
        evidenceDemonstrates:
          'Raising Eb/N0 from 6 dB to 10 dB in the Digital Comm Bench still visibly shrinks RMS EVM % and tightens the blue I/Q dot clusters even after observed bit errors drop to 0.',
        theoryVsObservation:
          'Every +6 dB increase in Eb/N0 halves RMS EVM %, tracking theory smoothly across all SNR values.',
        engineeringSignificance:
          'Makes RMS EVM % the primary live factory-floor and base-station diagnostic metric for tracking link margin long before bit-level FEC decoders drop packets.',
        limitations:
          'EVM measures total cluster radius without distinguishing pure random Gaussian noise from systematic I/Q imbalance or phase jitter.',
      },
      {
        id: 'inv5-comm-q4',
        sourceType: 'Expected Question',
        applicationKey: 'comm',
        applicationTitle: 'Digital Communication Link Simulator (BPSK & Gray-QPSK)',
        assignedApplication: 'Wireless digital communication',
        question: 'What prevents a real phone or Wi-Fi link from falling apart at 2–4 dB SNR?',
        directAnswer:
          'Real phones and Wi-Fi routers never send raw uncoded bits at 2–4 dB SNR—they wrap data in Forward Error Correction (LDPC, Turbo, or Polar codes), scramble bits via interleaving, use packet checksums with retransmission (HARQ/ARQ), and automatically step down to robust modulation when noise climbs.',
        scientificReason:
          'By Shannon’s noisy-channel coding theorem, adding structured redundant parity bits lets the decoder repair individual flipped bits across blocks—pushing practical operating BER below 10⁻⁶ at Eb/N0 values as low as 1–3 dB where uncoded links suffer 2–6% errors.',
        formulaLatex: String.raw`C = B\log_2(1 + \text{SNR}), \qquad \text{Uncoded } P_b(3\text{ dB}) \approx 2.3\% \;\xrightarrow{\text{FEC}}\; < 10^{-6}`,
        formulaCaption: 'Error-correcting codes trade slight parity redundancy to survive noisy 2–4 dB wireless channels reliably.',
        symbols: [
          { symbolLatex: String.raw`C`, meaning: 'Shannon channel capacity in bits per second' },
          { symbolLatex: String.raw`B`, meaning: 'Channel bandwidth in Hz' },
          { symbolLatex: String.raw`\text{SNR}`, meaning: 'Linear Signal-to-Noise Ratio' },
        ],
        evidenceDemonstrates:
          'Running the uncoded Digital Comm Bench at 2.5 dB yields ~2.9% BER—showing directly why uncoded links fail on images/audio and motivating the conceptual FEC comparison.',
        theoryVsObservation:
          'Uncoded simulation closely matches the raw Q-function; FEC codes push the waterfall cliff dramatically leftward toward the Shannon limit.',
        engineeringSignificance:
          'Bridges foundational physical-layer AWGN curves to real cellular/Wi-Fi modems using LDPC, Polar, interleaving, and Adaptive Modulation & Coding (AMC).',
        limitations:
          'FEC consumes parity bandwidth (lowering net payload rate) and adds encoding/decoding latency.',
      },
      {
        id: 'inv5-exp-img-practical',
        sourceType: 'Application Question',
        applicationKey: 'image',
        applicationTitle: 'Image Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Image transmission and reconstruction',
        question: 'Why do tiny channel bit-error rates create giant bright RGB speckles in transmitted images?',
        directAnswer:
          'Because each RGB pixel channel is encoded as 8 binary bits whose numerical weights range from 128 (Most Significant Bit) down to 1 (Least Significant Bit). When a rare bit error flips the top bit (weight 128) or 2nd bit (weight 64), that pixel leaps half-way across the entire color scale, creating glaring neon speckles even at just 1% BER.',
        scientificReason:
          'Averaging squared distortion across all 8 bit positions gives E[MSE_channel] ≈ P_b · ∑_{k=0}^7 2^(2k) = 21,845 · P_b, where bit 7 alone (128² = 16,384) causes 75% of all distortion and bits 7–6 cause 93.8%. Thus P_b = 0.01 multiplies up to MSE ≈ 218.5 (PSNR ≈ 24.7 dB).',
        formulaLatex: String.raw`\mathbb{E}[\text{MSE}_{\text{channel}}] \approx P_b \sum_{k=0}^{7} 2^{2k} = 21{,}845 \cdot P_b`,
        formulaCaption: 'Binary bit weighting multiplies a tiny bit error rate P_b by 21,845× in RGB image MSE.',
        symbols: [
          { symbolLatex: String.raw`P_b`, meaning: 'Channel bit error probability' },
          { symbolLatex: String.raw`k`, meaning: 'Bit significance index (0 = LSB weight 1, 7 = MSB weight 128)' },
          { symbolLatex: String.raw`\text{MSE}_{\text{channel}}`, meaning: 'Expected squared pixel error across RGB channels' },
        ],
        evidenceDemonstrates:
          'In the Image Transmission Lab, a ~1–3% BER run (2–3 dB SNR) visibly splatters bright green, magenta, and cyan speckles on the reconstructed canvas and amplifies the 4× |Rx − Tx| difference map while dropping PSNR below 25 dB.',
        theoryVsObservation:
          'Measured image MSE at low BER follows 21,845 · P_b closely (with slightly lower MSE at very high BER because double-flips and saturation cap at [0, 255]).',
        engineeringSignificance:
          'Motivates Unequal Error Protection (UEP) in wireless image/telemetry transmitters—investing extra FEC parity on Most Significant Bits saves disproportionate visual PSNR.',
        limitations:
          'Uses uncompressed 24-bpp raw pixel bytes (64×64 Web Worker scale) so bit errors map directly to speckles without JPEG header crashes.',
      },
      {
        id: 'inv5-exp-img-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'image',
        applicationTitle: 'Image Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Image transmission and reconstruction',
        question:
          'How do AWGN channel bit flips degrade transmitted digital image quality (PSNR) compared with clean transmission?',
        directAnswer:
          'Channel noise flips bits throughout the 24-bit RGB bitstream at rate P_b = Q(√(2·Eb/N0)). Because upper pixel bits carry weights 128 and 64, bit flips explode image MSE by ≈21,845·P_b and slash PSNR sharply at low SNR (< 6 dB), whereas raising SNR above 8–9 dB drops P_b below 10⁻⁴ and restores near-lossless 35–50+ dB PSNR.',
        scientificReason:
          'Each RGB byte reconstructs as ∑ r_b · 2^(7−b). Whenever AWGN kicks a transmitted symbol across the zero decision boundary on a high-order bit plane, pixel brightness jumps by ±128 or ±64 levels, turning isolated bit errors into high-contrast RGB dots.',
        formulaLatex: String.raw`\text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right), \qquad \mathbb{E}[\text{MSE}] \approx \frac{255^2}{3}\,P_b \approx 21{,}845\,P_b`,
        formulaCaption: 'MSB bit errors dominate denominator MSE, driving steep PSNR degradation below 7 dB SNR.',
        symbols: [
          { symbolLatex: String.raw`\text{PSNR}`, meaning: 'Peak Signal-to-Noise Ratio image quality score (dB)' },
          { symbolLatex: String.raw`\text{MSE}`, meaning: 'Mean Squared Error across all R, G, B channel bytes' },
          { symbolLatex: String.raw`P_b`, meaning: 'AWGN channel bit error probability' },
        ],
        evidenceDemonstrates:
          'Side-by-side Condition A vs. B image canvases, corrupted pixel counters, bit-flip logs, and PSNR gauges confirm exact theoretical dependence.',
        theoryVsObservation:
          'Condition A (High SNR) yields crisp images with near-zero speckles and high/infinite PSNR; Condition B (Low SNR) closely tracks 10·log₁₀(255² / (21,845·P_b)).',
        engineeringSignificance:
          'Translates target visual quality requirements (e.g., PSNR ≥ 35 dB) directly into minimum required wireless Eb/N0 thresholds via BER-to-MSE coupling.',
        limitations:
          'Models uncoded raw pixel bytes rather than compressed JPEG/PNG codecs.',
      },
      {
        id: 'inv5-img-q1',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Image Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Image transmission and reconstruction',
        question: 'Why does a tiny 1% BER ruin an image with bright wrong-color dots when 99% of bits arrived fine?',
        directAnswer:
          'Even though 99% of bits arrive intact, a 24-bit pixel carries 24 chances for a flip—meaning ~21% of pixels catch at least one error—and 1 in 8 flips hits the Most Significant Bit (weight 128), turning dark pixels blazing bright or vice-versa.',
        scientificReason:
          'Probability that a 24-bit RGB pixel escapes any bit flip is (1 − P_b)^24 ≈ 1 − 24·P_b ≈ 78.6% at P_b = 0.01. Among corrupted pixels, bits 7 and 6 flip pixel intensity by 128 or 64 out of 255 in one color channel, producing vivid wrong-color primary dots.',
        formulaLatex: String.raw`\mathbb{P}(\text{pixel corrupted}) = 1 - (1 - P_b)^{24} \approx 24\,P_b, \qquad \Delta I_{\text{MSB}} = \pm 128`,
        formulaCaption: 'A 1% bit error rate corrupts roughly 21% of 24-bit RGB pixels, with MSB hits shifting colors by ±128.',
        symbols: [
          { symbolLatex: String.raw`P_b`, meaning: 'Per-bit error probability' },
          { symbolLatex: String.raw`\Delta I_{\text{MSB}}`, meaning: 'Pixel intensity jump caused by flipping bit 7' },
        ],
        evidenceDemonstrates:
          'Inspecting the Corrupted Pixels count and the 4× |Rx − Tx| difference canvas in the Image Transmission Lab at ~3–4 dB SNR (~1% BER) confirms ~20% speckled pixels with harsh ±128 color jumps.',
        theoryVsObservation:
          'Measured corrupted pixel fraction matches 1 − (1 − P_b)^24 very tightly across all simulated SNR levels.',
        engineeringSignificance:
          'Shows multimedia engineers that packet/pixel corruption compounds exponentially with bit-depth (24× per pixel), demanding much lower target BER (< 10⁻⁵) than raw 1-bit telemetry.',
        limitations:
          'Assumes natural 8-bit unsigned binary encoding; Gray-coded pixel representations would reduce ±128 jumps only slightly at the cost of scrambling mid-scale weights.',
      },
      {
        id: 'inv5-img-q2',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Image Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Image transmission and reconstruction',
        question: 'What would happen if we sent a compressed JPEG or PNG file through this same noisy channel?',
        directAnswer:
          'Instead of isolated salt-and-pepper dots, a few uncoded bit flips in a JPEG or PNG file usually break the file header or desynchronize variable-length Huffman entropy coding—causing massive color blocks, green garbled strips, or total decoder failure.',
        scientificReason:
          'Compressed image formats pack hundreds of pixels into bitstreams whose byte boundaries depend sequentially on previous decoded symbols. A single corrupted Huffman length prefix misaligns every bit that follows until a restart marker or file end.',
        formulaLatex: String.raw`\text{Uncoded Raw RGB: local error} \quad \text{vs.} \quad \text{Compressed JPEG/PNG: bitstream desynchronization}`,
        formulaCaption: 'Compressed codecs pack higher efficiency per bit, making every uncoded bit error catastrophic without FEC.',
        symbols: [
          { symbolLatex: String.raw`\text{Raw RGB}`, meaning: 'Fixed-width 24-bit pixel format isolating errors to single pixels' },
          { symbolLatex: String.raw`\text{JPEG/PNG}`, meaning: 'Variable-length entropy-coded format sensitive to single header/bit slips' },
        ],
        evidenceDemonstrates:
          'Seeing even raw pixels suffer harsh speckles at 2 dB SNR explains immediately why real wireless image protocols combine compression with strong Forward Error Correction (FEC) and packet retries (ARQ).',
        theoryVsObservation:
          'Demonstrated conceptually alongside our raw 24-bpp pipeline so AWGN physics stays smooth and measurable rather than crashing image decoders.',
        engineeringSignificance:
          'Explains why real internet image transfer uses packet framing, CRC error detection, ARQ retransmission, and FEC rather than sending raw entropy-coded files unprotected over RF.',
        limitations:
          'Lab intentionally keeps pixels uncompressed so PSNR vs. Eb/N0 remains smooth and directly comparable to theory.',
      },
      {
        id: 'inv5-img-q3',
        sourceType: 'Expected Question',
        applicationKey: 'image',
        applicationTitle: 'Image Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Image transmission and reconstruction',
        question: 'Does switching to Gray-QPSK hurt image PSNR at the same Eb/N0?',
        directAnswer:
          'No. Because Gray-coded QPSK achieves the exact same bit error probability P_b = Q(√(2·Eb/N0)) as BPSK at matched energy per bit (Eb/N0), image MSE and PSNR stay virtually identical while transmitting the image in half the channel symbols.',
        scientificReason:
          'Image MSE depends only on per-bit error probability P_b (via 21,845·P_b), not directly on whether bits ride on 1 axis (BPSK) or 2 orthogonal axes (Gray-QPSK) as long as Eb/N0 is matched.',
        formulaLatex: String.raw`P_b(\text{Gray-QPSK}) = P_b(\text{BPSK}) \;\Longrightarrow\; \mathbb{E}[\text{PSNR}_{\text{QPSK}}] \approx \mathbb{E}[\text{PSNR}_{\text{BPSK}}]`,
        formulaCaption: 'Matched bit error probability yields matched image PSNR at double symbol throughput.',
        symbols: [
          { symbolLatex: String.raw`\text{PSNR}_{\text{QPSK}}, \text{PSNR}_{\text{BPSK}}`, meaning: 'Reconstructed image PSNR under QPSK and BPSK links' },
        ],
        evidenceDemonstrates:
          'Setting Condition A to BPSK and Condition B to QPSK at equal Eb/N0 in the Image Transmission Lab yields matching PSNR readouts (within small random realization luck) with 50% fewer QPSK channel symbols.',
        theoryVsObservation:
          'Observed PSNRs agree within ~0.2–0.5 dB randomness while symbol count halves under QPSK.',
        engineeringSignificance:
          'Validates doubling image/telemetry transmission speed via Gray-QPSK in power-sufficient RF links without sacrificing image reconstruction PSNR.',
        limitations:
          'Holds at equal Eb/N0 (energy per bit); if total symbol power Es/N0 were held fixed instead, QPSK has 3 dB lower Eb/N0 per bit and lower PSNR.',
      },
      {
        id: 'inv5-exp-vid-practical',
        sourceType: 'Application Question',
        applicationKey: 'video',
        applicationTitle: 'Video Frame Sequence Transmission Lab (AWGN)',
        assignedApplication: 'Video transmission through noisy communication channels',
        question: 'How does channel SNR shape aggregate BER, frame-by-frame PSNR stability, and synchronized video playback?',
        directAnswer:
          'Raising channel SNR reduces aggregate BER exponentially across all video frames and lifts mean PSNR while narrowing the frame-to-frame dip between min and max PSNR—eliminating flashing RGB noise sparkles during synchronized side-by-side playback.',
        scientificReason:
          'Each transmitted video frame undergoes independent AWGN draws over its 24-bpp payload. Average BER converges tightly across tens of thousands of frames toward Q(√(2·Eb/N0)), while individual frames experience random binomial counts of MSB bit flips causing slight frame-to-frame PSNR jitter.',
        formulaLatex: String.raw`\text{PSNR}_t = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}_t}\right), \qquad \text{BER}_{\text{agg}} = \frac{\sum_t E_t}{\sum_t N_{\text{bits},t}}`,
        formulaCaption: 'Per-frame AWGN noise fluctuates randomly around Q-function BER, creating min-to-max frame PSNR spread.',
        symbols: [
          { symbolLatex: String.raw`\text{PSNR}_t`, meaning: 'Reconstructed PSNR of individual video frame t (dB)' },
          { symbolLatex: String.raw`E_t`, meaning: 'Bit errors occurring during frame t' },
          { symbolLatex: String.raw`N_{\text{bits},t}`, meaning: 'Total bitstream bits transmitted per frame' },
        ],
        evidenceDemonstrates:
          'The synchronized Video Frame Sequence player plays Tx, Cond A, and Cond B clips side-by-side while plotting per-frame BER and PSNR curves plus Min/Mean/Max PSNR statistics.',
        theoryVsObservation:
          'Aggregate BER across all frames tracks theoretical P_b even tighter than single frames because total bit count is F× larger; frame PSNR jitter shrinks rapidly above 8 dB SNR.',
        engineeringSignificance:
          'Demonstrates why streaming systems track worst-case (min) frame PSNR and outage variance rather than average quality alone when engineering reliable video delivery.',
        limitations:
          'Frames are downsampled to 48×36 independent uncompressed RGB snapshots without H.264 inter-frame motion compensation.',
      },
      {
        id: 'inv5-exp-vid-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'video',
        applicationTitle: 'Video Frame Sequence Transmission Lab (AWGN)',
        assignedApplication: 'Video transmission through noisy communication channels',
        question:
          'How does channel SNR impact frame-by-frame bit errors and PSNR consistency across a streaming digital video sequence?',
        directAnswer:
          'Low channel SNR keeps mean frame PSNR low (~18–26 dB) with constant twinkling RGB sparkles and fluctuating per-frame quality, whereas high SNR (≥ 8.5 dB) drives aggregate BER near zero and holds every frame consistently clean (> 35 dB or lossless).',
        scientificReason:
          'Each frame represents an independent finite sample of channel noise. At low SNR, random MSB bit flips vary slightly in count from frame to frame, producing visible PSNR bounce; at high SNR, errors become so rare that nearly all frames survive intact.',
        formulaLatex: String.raw`\overline{\text{PSNR}} = \frac{1}{F}\sum_{t=1}^{F} 10\log_{10}\!\left(\frac{255^2}{\text{MSE}_t}\right), \qquad P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right)`,
        formulaCaption: 'Aggregate video quality tracks mean frame PSNR while channel Eb/N0 sets error rate per frame.',
        symbols: [
          { symbolLatex: String.raw`F`, meaning: 'Total number of transmitted video frames' },
          { symbolLatex: String.raw`\text{MSE}_t`, meaning: 'Mean squared RGB error on frame t' },
          { symbolLatex: String.raw`P_b`, meaning: 'Channel bit error probability' },
        ],
        evidenceDemonstrates:
          'Live Condition A vs. Condition B frame timelines show per-frame PSNR variation, Min/Mean/Max bounds, aggregate BER, and synchronized canvas video playback.',
        theoryVsObservation:
          'Aggregate BER hugs the Q-function curve cleanly across all F frames while per-frame PSNR oscillates mildly around the expected mean.',
        engineeringSignificance:
          'Identifies the sharp physical SNR threshold (~8.5 dB uncoded) separating unusable flickering video from consistently smooth frame playback.',
        limitations:
          'Frame-independent raw RGB simulation without MP4 temporal compression or FEC packet protection.',
      },
      {
        id: 'inv5-vid-q1',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Video Frame Sequence Transmission Lab (AWGN)',
        assignedApplication: 'Video transmission through noisy communication channels',
        question: 'Why does PSNR bounce slightly from frame to frame even when SNR stays fixed?',
        directAnswer:
          'Each frame passes through a fresh random draw of Gaussian noise. Because bit errors—and especially high-weight MSB flips (±128)—are random events occurring at average rate P_b, some frames catch slightly more MSB hits than others, causing PSNR to bounce.',
        scientificReason:
          'Although channel noise power N₀/2 is stationary across time, finite-frame error counts follow a binomial/Poisson variance around F_bits · P_b. Furthermore, MSE weights bit 7 errors 16,384× heavier than bit 0 errors, magnifying frame-to-frame variance.',
        formulaLatex: String.raw`E_t \sim \text{Binomial}(N_{\text{bits},t},\, P_b), \qquad \text{PSNR}_t = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}_t}\right)`,
        formulaCaption: 'Fresh random draws per frame create natural statistical scatter around average frame PSNR.',
        symbols: [
          { symbolLatex: String.raw`E_t`, meaning: 'Random number of bit errors inside frame t' },
          { symbolLatex: String.raw`N_{\text{bits},t}`, meaning: 'Bits transmitted in one frame' },
        ],
        evidenceDemonstrates:
          'The Frame-by-Frame PSNR chart in the Video Lab shows a visible jagged ribbon between Min and Max frame PSNR at 2–5 dB even with constant SNR.',
        theoryVsObservation:
          'Observed standard deviation of frame BER matches √(P_b(1−P_b)/N_bits,t) closely.',
        engineeringSignificance:
          'Stops system testers from mistaking normal binomial MSB jitter across frames for transient channel interference when overall Eb/N0 is steady.',
        limitations:
          'In real fading wireless channels (Rayleigh/Rician), signal SNR itself also drops and recovers over time, causing far bigger PSNR swings.',
      },
      {
        id: 'inv5-vid-q2',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Video Frame Sequence Transmission Lab (AWGN)',
        assignedApplication: 'Video transmission through noisy communication channels',
        question: 'Why does this lab transmit each frame independently instead of MP4 inter-frame encoding?',
        directAnswer:
          'MP4/H.264 predicts new frames from earlier frames. One broken bit inside a reference frame smears corrupted green blocks across dozens of following frames or stalls the video decoder completely, whereas independent raw frames let us measure exact channel BER and PSNR cleanly per frame.',
        scientificReason:
          'Inter-frame prediction (P-frames and B-frames) creates temporal error propagation across Group-of-Pictures (GOP) intervals. Isolating each 48×36 RGB frame turns every frame into a clean independent Monte Carlo experiment.',
        formulaLatex: String.raw`\text{Independent Frames: }\text{MSE}_t \perp \text{MSE}_{t-1} \quad \text{vs.} \quad \text{Inter-Frame Codec: error propagates across } t+1, t+2,\dots`,
        formulaCaption: 'Frame-independent transmission isolates pure AWGN physics without codec error propagation.',
        symbols: [
          { symbolLatex: String.raw`\text{MSE}_t`, meaning: 'Pixel error measured inside frame t' },
        ],
        evidenceDemonstrates:
          'In synchronized playback, speckles twinkle independently on each frame without smearing or freezing playback even at 1–2 dB SNR.',
        theoryVsObservation:
          'Frame errors show zero lag correlation between frame t and frame t−1, matching independent AWGN channel trials.',
        engineeringSignificance:
          'Clarifies the architectural trade-off between compression efficiency and error resilience—explaining why real-time H.264/HEVC streams require periodic I-frame refreshes and FEC/ARQ.',
        limitations:
          'Raw frames consume far more bits per second than compressed H.264/HEVC streams, so real video links must pair compression with FEC/ARQ.',
      },
      {
        id: 'inv5-vid-q3',
        sourceType: 'Expected Question',
        applicationKey: 'video',
        applicationTitle: 'Video Frame Sequence Transmission Lab (AWGN)',
        assignedApplication: 'Video transmission through noisy communication channels',
        question: 'Does switching a video link from BPSK to Gray-QPSK double video bandwidth efficiency at the same PSNR?',
        directAnswer:
          'Yes, when Eb/N0 (energy per bit) is held equal: Gray-QPSK sends 2 bits per symbol instead of 1, doubling video throughput per symbol while keeping bit error rate P_b and average frame PSNR virtually identical to BPSK.',
        scientificReason:
          'Each orthogonal I and Q quadrature dimension carries its own video bit with identical noise margin √(2·Eb/N0). With Gray labeling ensuring 1-bit quadrant transitions, overall video BER and MSE = 21,845·P_b remain unchanged at half the symbol count.',
        formulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad R_{\text{QPSK}} = 2\,R_{\text{BPSK}}\;\text{bits/sym}`,
        formulaCaption: 'Doubling bits per symbol via orthogonal Gray-QPSK preserves per-bit error probability and frame PSNR.',
        symbols: [
          { symbolLatex: String.raw`R_{\text{QPSK}}, R_{\text{BPSK}}`, meaning: 'Spectral bit throughput per symbol (2 vs. 1 bits/sym)' },
          { symbolLatex: String.raw`P_b`, meaning: 'Shared bit error probability at equal Eb/N0' },
        ],
        evidenceDemonstrates:
          'Comparing Condition A (BPSK) vs. Condition B (Gray-QPSK) at identical Eb/N0 in the Video Lab shows nearly equal Mean PSNR and Aggregate BER with half as many channel symbols.',
        theoryVsObservation:
          'Measured video PSNR aligns within ~0.3 dB statistical noise while symbol count drops by 50%.',
        engineeringSignificance:
          'Shows video link architects how Gray-QPSK halves symbol airtime or bandwidth occupancy for streaming payloads once per-bit Eb/N0 margin is secured.',
        limitations:
          'Requires coherent I/Q orthogonality and twice as much total symbol energy Es = 2·Eb to hold Eb/N0 fixed.',
      },
      {
        id: 'inv5-exp-aud-practical',
        sourceType: 'Application Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Audio transmission through noisy channels',
        question:
          'How do channel SNR (Eb/N0) and modulation scheme affect reconstructed audio SNR, waveform pops, and audible playback clarity?',
        directAnswer:
          'Low channel Eb/N0 creates bit flips in 16-bit PCM words; whenever an error hits the sign/MSB bits, the reconstructed audio jumps instantaneously by ±1.0 full scale, causing harsh audible clicks and collapsing Audio SNR. Raising Eb/N0 above ~8.5 dB stops pops completely, while Gray-QPSK delivers twice the audio sample rate at matching Audio SNR.',
        scientificReason:
          'In 16-bit offset-binary PCM, bit 15 controls half the full-scale range (weight 32,768 out of 65,536, or ±1.0 FS jump). Even a tiny 0.5% BER flips bit 15 on dozens of samples in a 1.5 s clip, injecting high-energy impulse spikes into the denominator of Audio SNR.',
        formulaLatex: String.raw`\text{SNR}_{\text{audio}} = 10\log_{10}\!\left(\frac{\sum x_{\text{tx}}[n]^2}{\sum (x_{\text{rx}}[n] - x_{\text{tx}}[n])^2}\right)`,
        formulaCaption: 'Upper-bit PCM flips inject huge impulsive denominator errors that drop audio SNR and create audible clicks.',
        symbols: [
          { symbolLatex: String.raw`x_{\text{tx}}[n]`, meaning: 'Clean transmitted 16-bit quantized audio sample' },
          { symbolLatex: String.raw`x_{\text{rx}}[n]`, meaning: 'Reconstructed received audio sample after AWGN channel' },
          { symbolLatex: String.raw`\text{SNR}_{\text{audio}}`, meaning: 'Reconstructed audio Signal-to-Noise Ratio (dB)' },
        ],
        evidenceDemonstrates:
          'Audio playback bars, waveform overlays, bit-error telemetry, and Audio SNR readouts in the Audio Bitstream Lab let presenters audition sharp pops at 2–3 dB versus clean playback at 8.5–10 dB.',
        theoryVsObservation:
          'At 2 dB (P_b ≈ 3.7%), hundreds of upper-bit impulses slash Audio SNR below 10 dB; at 10 dB (P_b ≈ 3.9×10⁻⁶), virtually zero clicks occur and Audio SNR stays bounded only by 16-bit quantization (> 90 dB or lossless).',
        engineeringSignificance:
          'Directly audible proof of why voice/music links prioritize upper-bit protection, packet CRC muting, and SNR thresholds over raw uncoded bitstreams.',
        limitations:
          'Uncoded 16-bit PCM clip capped at 1.5 s / 8 kHz without Opus voice compression or packet error concealment.',
      },
      {
        id: 'inv5-exp-aud-final',
        sourceType: 'Investigation Defense Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Audio transmission through noisy channels',
        question:
          'How do AWGN channel noise and modulation scheme affect reconstructed PCM audio SNR, waveform pops, and listening clarity?',
        directAnswer:
          'AWGN channel noise flips bits along Q(√(2·Eb/N0)); upper-bit PCM flips turn smooth waveforms into sharp ±0.5/±1.0 impulses that sound like loud crackling pops and drop Audio SNR dramatically below ~6 dB Eb/N0. Raising Eb/N0 clears playback rapidly, and Gray-QPSK doubles transmission throughput at equal Audio SNR.',
        scientificReason:
          'Because PCM weights bits exponentially (2^15 down to 2^0), bit errors do not sound like gentle uniform analog hiss—upper-bit errors create huge sparse impulses while lower-bit errors are nearly silent.',
        formulaLatex: String.raw`\text{SNR}_{\text{audio}} = 10\log_{10}\!\left(\frac{\sum x_{\text{tx}}[n]^2}{\sum (x_{\text{rx}}[n] - x_{\text{tx}}[n])^2}\right)`,
        formulaCaption: 'Impulsive upper-bit PCM flips dominate reconstruction error power and listening artifacts.',
        symbols: [
          { symbolLatex: String.raw`x_{\text{tx}}[n], x_{\text{rx}}[n]`, meaning: 'Transmitted and received 16-bit PCM audio waveforms' },
          { symbolLatex: String.raw`\text{SNR}_{\text{audio}}`, meaning: 'Measured audio reconstruction quality in dB' },
        ],
        evidenceDemonstrates:
          'Condition A vs. B audio waveforms, corrupted sample counters, Audio SNR dB values, and live play buttons prove exact digital-to-audible error behavior.',
        theoryVsObservation:
          'Theoretical PCM MSE follows P_b · ∑2^(2k) normalized to [-1, +1] FS; observed Audio SNR closely matches analytical expectations across SNR runs.',
        engineeringSignificance:
          'Links bit-level link metrics (BER, EVM) directly to acoustic distortion metrics and listener-verifiable audio clarity across modulation choices.',
        limitations:
          'Uncoded 16-bit PCM without FEC, interleaving, or speech codec framing.',
      },
      {
        id: 'inv5-aud-q1',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Audio transmission through noisy channels',
        question: 'Why do uncoded channel bit errors sound like sharp pops and clicks rather than gentle tape hiss?',
        directAnswer:
          'Gentle tape hiss comes from small continuous random errors on every sample. Uncoded digital PCM bit errors are rare but huge whenever an error strikes the top sign/MSB bit (weight ±1.0 full scale), snapping one isolated sample to the opposite peak like an electrical click.',
        scientificReason:
          'A sharp isolated spike δ[n − n₀] spreads broad energy instantaneously across all audio frequencies at once, creating the crisp "pop" sound perceived by the human ear, while 99% of untouched neighbor samples stay silent.',
        formulaLatex: String.raw`\Delta x_{\text{bit } 15} = \pm 1.0\text{ FS} \quad \text{vs.} \quad \Delta x_{\text{bit } 0} = \pm \frac{2}{65{,}535} \approx 3\times 10^{-5}\text{ FS}`,
        formulaCaption: 'Bit 15 jumps full scale by 32,768× more amplitude than Bit 0, creating sharp impulse clicks.',
        symbols: [
          { symbolLatex: String.raw`\Delta x_{\text{bit } 15}`, meaning: 'Waveform jump when the Most Significant Bit flips' },
          { symbolLatex: String.raw`\Delta x_{\text{bit } 0}`, meaning: 'Waveform jump when the Least Significant Bit flips' },
        ],
        evidenceDemonstrates:
          'Zooming into the Condition B waveform in the Audio Transmission Lab at 2–3 dB reveals tall vertical spike needles sticking out of an otherwise clean sine/speech wave.',
        theoryVsObservation:
          'Approximately 1/16 of flipped bits hit bit 15 (±1.0 jump) and 1/16 hit bit 14 (±0.5 jump), directly producing the sparse needles visible in the plot.',
        engineeringSignificance:
          'Explains why digital transceiver designers use CRC frame rejection or de-glitching rather than passing corrupted binary PCM words straight to speakers/amplifiers.',
        limitations:
          'Applies to raw linear PCM; logarithmic μ-law or floating-point formats spread bit weights slightly differently, though exponent/MSB flips remain severe.',
      },
      {
        id: 'inv5-aud-q2',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Audio transmission through noisy channels',
        question: 'How does Gray-QPSK compare to BPSK when transmitting the same audio clip at equal Eb/N0?',
        directAnswer:
          'Gray-QPSK transmits the audio clip twice as fast in channel symbols while achieving practically the exact same BER, click rate, and Audio SNR as BPSK when Eb/N0 is matched.',
        scientificReason:
          'Orthogonal I and Q channels carry two independent audio bits per symbol with unchanged per-bit margin √(2·Eb/N0), so identical bit error statistics drive identical 16-bit PCM reconstruction error.',
        formulaLatex: String.raw`P_b(\text{Gray-QPSK}) = P_b(\text{BPSK}) = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right)`,
        formulaCaption: 'Equal Eb/N0 guarantees equal bit error probability and equal average audio SNR.',
        symbols: [
          { symbolLatex: String.raw`P_b`, meaning: 'Shared bit error rate across both modulations' },
          { symbolLatex: String.raw`E_b / N_0`, meaning: 'Energy per bit over noise power density' },
        ],
        evidenceDemonstrates:
          'Comparing BPSK vs. Gray-QPSK in Condition A vs. B of the Audio Bitstream Lab produces nearly equal Audio SNR and click counts while cutting symbol duration in half.',
        theoryVsObservation:
          'Empirical Audio SNR and BER agree within normal Monte Carlo sampling scatter.',
        engineeringSignificance:
          'Confirms that switching digital audio links from BPSK to Gray-QPSK doubles audio sample capacity per Hz with no penalty to click rate at fixed Eb/N0.',
        limitations:
          'Requires coherent carrier phase synchronization.',
      },
      {
        id: 'inv5-aud-q3',
        sourceType: 'Expected Question',
        applicationKey: 'audio',
        applicationTitle: 'Audio Bitstream Transmission Lab (AWGN)',
        assignedApplication: 'Audio transmission through noisy channels',
        question: 'Why don’t Bluetooth headphones or Wi-Fi calls pop like this at 5 dB SNR?',
        directAnswer:
          'Real wireless audio protocols combine Forward Error Correction (FEC) to fix flipped bits, CRC checksums to spot damaged audio packets, and Packet Loss Concealment (PLC) to smoothly interpolate across missing milliseconds instead of playing raw ±1.0 MSB pops.',
        scientificReason:
          'Protecting the upper bits or whole frame with FEC drives residual bit errors near zero, and any packet that still fails its CRC check is muted or bridged smoothly from neighboring vocal frames rather than outputting random corrupted PCM integers.',
        formulaLatex: String.raw`\text{Audio Frame} \xrightarrow{\text{Codec + FEC + CRC}} \text{AWGN} \xrightarrow{\text{Decode / Conceal}} \text{Smooth Playback}`,
        formulaCaption: 'Production audio links pair FEC and CRC packet concealment to prevent harsh MSB clicks.',
        symbols: [
          { symbolLatex: String.raw`\text{FEC}`, meaning: 'Forward Error Correction repairing bit flips inside packets' },
          { symbolLatex: String.raw`\text{CRC}`, meaning: 'Cyclic Redundancy Check flagging unrepairable corrupted frames' },
        ],
        evidenceDemonstrates:
          'Hearing raw MSB pops at 4–5 dB in our uncoded Audio Lab makes the practical necessity of FEC and packet concealment crystal clear.',
        theoryVsObservation:
          'Uncoded simulation obeys raw Q-function PCM MSE, highlighting the exact problem solved by modern Bluetooth/Wi-Fi coding.',
        engineeringSignificance:
          'Connects foundational physical-layer BER math directly to real consumer audio engineering (FEC, CRC frame validation, and Packet Loss Concealment).',
        limitations:
          'Real Bluetooth/Wi-Fi also experiences burst multipath dropouts rather than stationary AWGN alone.',
      },
    ],
    engineeringInterpretation:
      'Random AWGN noise governs digital communication through an exponential waterfall curve: below ~5 dB Eb/N0, uncoded bit flips explode into harsh RGB image speckles, video flicker, and full-scale PCM audio pops because upper binary weights dominate distortion; above ~8–9 dB, errors plunge exponentially while Gray-QPSK doubles throughput without sacrificing BER.',
    practicalSignificance:
      'Demonstrating bit-level constellations alongside live audio, image, and video payloads proves why engineers link RMS EVM margin monitoring, Gray-coded modulation efficiency, Forward Error Correction (FEC), and Unequal Error Protection for upper multimedia bits in every real wireless system.',
    finalConclusion:
      'In coherent BPSK and Gray-QPSK over AWGN, noise variance σ² = N₀/2 controls constellation spread and drives BER along P_b = Q(√(2·Eb/N0)). Increasing Eb/N0 compresses I/Q scatter exponentially, eliminates MSB multimedia distortion, and confirms Gray-QPSK doubles bandwidth efficiency at matched Eb/N0.',
  },
};

export const UNIFIED_CONCLUSION_SPEC: UnifiedConclusionSpec = {
  title: 'Unified Cross-Investigation Synthesis: From Random Noise Physics to Reliable Digital Systems',
  summary:
    'All five investigations form a single connected stochastic engineering chain: noise models created in Investigation 01 are statistically calibrated in Investigation 02, checked for temporal memory and periodicity in Investigation 03, shaped and filtered in frequency via Investigation 04, and delivered reliably across noisy digital channels in Investigation 05.',
  pipelineSteps: [
    {
      investigatorId: 'inv01',
      stage: '1. Signal & Noise Generation',
      takeaway:
        'Separate DC bias from zero-mean random variance, model Gaussian tails (±∞) vs. bounded Uniform quantization (±√3·σ), and verify ensemble variability across PRNG seeds.',
      formulaLatex: String.raw`\text{RMSE} \approx \sqrt{b_{\text{offset}}^2 + \sigma^2}, \qquad |w_U| \le \sqrt{3}\,\sigma`,
    },
    {
      investigatorId: 'inv02',
      stage: '2. Sample Statistics & Convergence',
      takeaway:
        'Average N stationary samples to shrink mean error at 1/√N, apply Bessel (N−1) variance correction, and flag non-stationary faults or 0/255 image clipping when s² diverges from σ².',
      formulaLatex: String.raw`\text{SE}(\bar{x}) = \frac{\sigma}{\sqrt{N}}, \qquad \text{PSNR} = 10\log_{10}\!\left(\frac{255^2}{\text{MSE}}\right)`,
    },
    {
      investigatorId: 'inv03',
      stage: '3. Temporal Autocorrelation',
      takeaway:
        'Measure lag decay ρ[k] = a^|k| to separate AR(1) memory from white noise inside ±1.96/√N bounds and extract repeating pitch, shaft RPM, or video cycles.',
      formulaLatex: String.raw`\rho_{\text{AR(1)}}[k] = a^{|k|}, \qquad f_0 = \frac{f_s}{k_p}`,
    },
    {
      investigatorId: 'inv04',
      stage: '4. Frequency-Domain Welch PSD',
      takeaway:
        'Apply Wiener-Khinchin duality and Hann-windowed Welch averaging to map colored noise floors, conserve Parseval variance, and pinpoint narrowband hum or RF interference.',
      formulaLatex: String.raw`S_{xx}(f) = \sum R_{xx}[k]e^{-j2\pi f k/f_s}, \qquad \int_0^{f_s/2}\hat{P}(f)\,df \approx \sigma_x^2`,
    },
    {
      investigatorId: 'inv05',
      stage: '5. Digital Link & Media Reliability',
      takeaway:
        'Use Eb/N0 link margins, Gray-QPSK spectral efficiency, and FEC/MSB awareness to prevent AWGN bit flips from causing RGB speckles, video flicker, and PCM clicks.',
      formulaLatex: String.raw`P_b = Q\!\left(\sqrt{\frac{2E_b}{N_0}}\right), \qquad \mathbb{E}[\text{MSE}_{\text{RGB}}] \approx 21{,}845\,P_b`,
    },
  ],
  crossCuttingInsights: [
    'Moments alone are never complete: equal mean and variance can hide extreme Gaussian spikes (Inv 01), non-stationary drift (Inv 02), strong AR(1) drift (Inv 03), colored low-frequency humps (Inv 04), or MSB multimedia sensitivity (Inv 05).',
    'Finite-sample honesty is mandatory across every stage: Seed A vs. Seed B fluctuations (Inv 01), 1/√N uncertainty (Inv 02), ±1.96/√N ACF noise bounds (Inv 03), chi-squared periodogram ripple (Inv 04), and < 1/N Monte Carlo BER ceilings (Inv 05).',
    'Correlation links time and frequency seamlessly: positive AR(1) parameter a simultaneously slows averaging (N_eff), widens time ACF decay a^|k|, and tilts Welch PSD power toward DC while leaving total variance conserved.',
    'Every engineering fix involves explicit trade-offs: averaging length vs. fault lag (Inv 02), ACF lag depth vs. variance (Inv 03), Welch Δf sharpness vs. smooth K averaging (Inv 04), and BPSK/QPSK data rate vs. Eb/N0 and FEC parity overhead (Inv 05).',
  ],
};
