# Random Signal Analysis Laboratory — Technical Engineering Report

## 1. Introduction
Random signals arise in virtually every physical measurement, industrial sensor network, and communication link. This engineering report documents five coordinated investigations connecting stochastic signal theory with interactive real-world applications.

## 2. Project Objectives
1. Compare Gaussian and Uniform random signal generation and explain realization-to-realization variability.
2. Quantify how sample length ($N = 100, 1000, 10000$) reduces mean/variance estimation error and refines normalized histograms.
3. Measure temporal memory in white and AR(1) correlated signals using biased/unbiased autocorrelation estimators.
4. Connect time-domain correlation to frequency-domain power via Welch PSD and the Wiener-Khinchin theorem.
5. Evaluate end-to-end digital BPSK/QPSK reliability over AWGN channels using SNR and BER metrics.

## 3. Theoretical Background & Mathematical Equations
- **Gaussian vs. Variance-Matched Uniform**: $f_{\mathcal{N}}(x)$ has unbounded support, whereas $f_{\mathcal{U}}(x)$ is strictly bounded on $[\mu - \sqrt{3}\sigma, \mu + \sqrt{3}\sigma]$.
- **Sample Moments**: $\bar{x} = \frac{1}{N}\sum x[n]$, $s^2 = \frac{1}{N-1}\sum (x[n]-\bar{x})^2$, $\text{SE}(\bar{x}) = \sigma/\sqrt{N}$.
- **AR(1) Autocorrelation**: $x[n] = a x[n-1] + w[n]$ ($|a|<1$), $\rho_{xx}[k] = a^{|k|}$, 95% white-noise bound $= \pm 1.96/\sqrt{N}$.
- **Welch PSD**: One-sided Hann-windowed periodogram averaging (50% overlap, units $\text{V}^2/\text{Hz}$); Parseval relation $\int_0^{f_s/2} P(f)\,df = \sigma_x^2$.
- **AWGN Bit Error Rate**: $P_b = Q(\sqrt{2 E_b / N_0}) = \frac{1}{2}\operatorname{erfc}(\sqrt{E_b / N_0})$.

## 4. Methodology & Investigator Responsibilities
- **Investigator 01 (Investigation 01)**: Random Signal Generation & Realization Variability — *Medical Sensor Measurement Simulator*
- **Investigator 02 (Investigation 02)**: Statistical Properties & Probability Distributions — *Industrial Temperature Monitoring Simulator*
- **Investigator 03 (Investigation 03)**: Autocorrelation Analysis & Temporal Dependence — *Industrial Machine Vibration Simulator*
- **Investigator 04 (Investigation 04)**: Power Spectral Density & Frequency-Domain Power — *Wireless Communication Interference Analyzer*
- **Investigator 05 (Investigation 05)**: Independent Investigation: Digital Communication Under Random Noise — *Digital Communication System Simulator*

## 5. Experiment Results & Real-World Applications
Each investigation validates closed-form analytical laws against seeded deterministic simulations and Condition A vs. Condition B application scenarios (Medical Sensor Uncertainty, Industrial Temperature Drift, Machine Vibration Periodicity, Wireless RF Interference, and Digital Baseband Transmission).

## 6. Independent Investigation (Investigator 05)
Digital BPSK and Gray-coded QPSK simulations over AWGN demonstrate exponential BER reduction from $\sim 3.75\times 10^{-2}$ at $E_b/N_0 = 2\text{ dB}$ to $< 10^{-5}$ above $10\text{ dB}$, visually confirmed by I/Q constellation tightening.

## 7. Discussion, Limitations & Assumptions
- All simulations rely on deterministic seeded PRNGs and stationary/baseband assumptions unless explicit drift or step changes are enabled.
- The medical sensor model uses synthetic non-clinical waveforms for educational uncertainty analysis only.
- Autocorrelation identifies temporal periodicity but does not diagnose mechanical faults in isolation.

## 8. Final Conclusions
Random signal analysis provides a unified mathematical toolkit linking amplitude probability (PDFs), finite-sample estimation ($\text{SE} \propto 1/\sqrt{N}$), time dependence ($R_{xx}[k]$), spectral power ($S_{xx}(f)$), and communication reliability (BER vs. SNR).

## 9. References
1. Oppenheim, A. V., & Schafer, R. W. (2010). *Discrete-Time Signal Processing*.
2. Proakis, J. G., & Salehi, M. (2008). *Digital Communications*.
3. Welch, P. D. (1967). *IEEE Trans. Audio Electroacoustics*, 15(2), 70–73.
