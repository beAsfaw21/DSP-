# Random Signal Analysis Laboratory — 16-Slide Presentation & Speaker Notes

- **Slide 01**: Title — *Random Signal Analysis Laboratory: Interactive Simulation & Engineering Applications*
- **Slide 02**: Project Purpose & Five-Investigator Architecture
- **Slide 03**: Mathematical Foundation (Random Processes, Moments, ACF, Wiener-Khinchin, AWGN)
- **Slide 04**: Inv 01 (Investigator 01) — Question & Theory: Gaussian vs. Uniform & Realization Variability
- **Slide 05**: Inv 01 Demo — Medical Sensor Uncertainty Simulator (Gaussian vs. Uniform & Seed A vs. Seed B)
- **Slide 06**: Inv 02 (Investigator 02) — Question & Theory: 1/sqrt(N) Convergence & Bessel Correction
- **Slide 07**: Inv 02 Demo — Industrial Temperature Monitoring (Stable vs. Step Change / Short vs. Long N)
- **Slide 08**: Inv 03 (Investigator 03) — Question & Theory: AR(1) Memory & Finite-Sample ACF Bounds
- **Slide 09**: Inv 03 Demo — Industrial Machine Vibration (Normal vs. Periodic Shaft Signature)
- **Slide 10**: Inv 04 (Investigator 04) — Question & Theory: Welch PSD & Wiener-Khinchin Spectral Shaping
- **Slide 11**: Inv 04 Demo — Wireless Interference Analyzer (White Baseline vs. Colored + Multi-Tone Jamming)
- **Slide 12**: Inv 05 (Investigator 05) — Independent Investigation: Digital BPSK/QPSK Over AWGN
- **Slide 13**: Inv 05 Demo — Constellation Scatter & Empirical vs. Theoretical BER Waterfall
- **Slide 14**: Cross-Domain Synthesis — From Time Correlation to Frequency Power & System BER
- **Slide 15**: Limitations, Assumptions & Engineering Safeguards
- **Slide 16**: Final Engineering Conclusions & Q&A

## Individual Presenter Speaking Notes
### Investigator 01 — Random Signal Generation & Realization Variability
- Emphasize the difference between a random process (the mathematical law) and a realization (the single recorded trace).
- Toggle Seed A vs Seed B live to prove that two runs with identical parameters yield completely distinct sample trajectories yet similar global moments.
- Switch from Gaussian to Uniform at equal sigma to show the flat histogram plateau and bounded amplitude envelope.

### Investigator 02 — Statistical Properties & Probability Distributions
- Highlight the N = 100 vs N = 1,000 vs N = 10,000 convergence table and explain why 100x more data yields 10x better mean precision.
- Switch the Industrial Temperature Simulator from Stable to Step Change to show how non-stationary shifts distort a stationary histogram into a bimodal spread.
- Remind the audience why dividing by N - 1 instead of N matters especially when sample windows are small.

### Investigator 03 — Autocorrelation Analysis & Temporal Dependence
- Demonstrate first that finite-sample white noise ACF is NOT literally zero at k > 0—point directly to the +/- 1.96/sqrt(N) Bartlett lines.
- Contrast a = +0.85 (slow positive decay) against a = -0.75 (oscillating alternating ACF) to show how sign and magnitude of a govern waveform texture.
- Enable Periodic Vibration in the machine simulator and show the recurring ACF lobes matching fs / (RPM/60).

### Investigator 04 — Power Spectral Density & Frequency-Domain Power
- Show the analytical Wiener-Khinchin curve tracking right through the middle of the Welch PSD estimate.
- Toggle from White Noise to Correlated Noise (a = 0.85) and point out how total variance stays conserved while power shifts into low frequencies.
- Inject single and multiple interference tones in the Wireless Analyzer to demonstrate spectral peak localization.

### Investigator 05 — Independent Investigation: Digital Communication Under Random Noise
- Start by pointing to the constellation plot at Low SNR (2 dB): show the red × symbols that crossed the dashed decision axis.
- Compare Condition A (10 dB) vs Condition B (2 dB) side by side, then compare BPSK vs QPSK to show Gray-QPSK doubles bit throughput without sacrificing BER vs Eb/N0.
- Point to the BER waterfall plot showing empirical markers hugging the analytical Q-function curve.
