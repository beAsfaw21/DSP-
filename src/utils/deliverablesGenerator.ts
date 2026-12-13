import { INVESTIGATORS, InvestigatorId } from '../data/investigators';

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function mdCell(lines: string[]) {
  return {
    cell_type: 'markdown',
    metadata: {},
    source: lines.map((l) => (l.endsWith('\n') ? l : `${l}\n`)),
  };
}

function codeCell(lines: string[]) {
  return {
    cell_type: 'code',
    execution_count: null,
    metadata: {},
    outputs: [],
    source: lines.map((l) => (l.endsWith('\n') ? l : `${l}\n`)),
  };
}

export function buildColabNotebookJson(names: Record<InvestigatorId, string>): string {
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3.11' },
      colab: { name: 'random_signal_analysis.ipynb' },
    },
    cells: [
      mdCell([
        '# Random Signal Analysis Laboratory',
        '## Interactive Simulation and Real-World Applications of Random Signals',
        '',
        'Group Investigators:',
        ...INVESTIGATORS.map((i) => `- **${names[i.id]}** (Investigation ${i.number}): ${i.title} — *${i.applicationTitle}*`),
      ]),
      codeCell([
        'import numpy as np',
        'import matplotlib.pyplot as plt',
        'from scipy import signal, special',
        '',
        'plt.rcParams["figure.dpi"] = 120',
        'plt.rcParams["axes.grid"] = True',
        'print("Random Signal Analysis Laboratory environment ready.")',
      ]),
      mdCell([
        `## Experiment 1 (${names.inv01}): Random Signal Generation & Medical Sensor Simulator`,
        '**Question:** How do Gaussian and uniform random signals differ, and why can two realizations from the same distribution produce different waveforms?',
      ]),
      codeCell([
        'def generate_signal(dist="gaussian", n=1000, mean=0.0, var=1.0, seed=42):',
        '    rng = np.random.default_rng(seed)',
        '    std = np.sqrt(var)',
        '    if dist == "gaussian":',
        '        return rng.normal(mean, std, size=n)',
        '    half = np.sqrt(3.0 * var)',
        '    return rng.uniform(mean - half, mean + half, size=n)',
        '',
        'g1 = generate_signal("gaussian", 500, 0.0, 1.0, seed=101)',
        'g2 = generate_signal("gaussian", 500, 0.0, 1.0, seed=202)',
        'u1 = generate_signal("uniform", 500, 0.0, 1.0, seed=101)',
        'print(f"Gaussian Seed 101: mean={g1.mean():.4f}, var={g1.var(ddof=1):.4f}, max|x|={np.max(np.abs(g1)):.3f}")',
        'print(f"Gaussian Seed 202: mean={g2.mean():.4f}, var={g2.var(ddof=1):.4f}, RMS diff={np.sqrt(np.mean((g1-g2)**2)):.3f}")',
        'print(f"Uniform  Seed 101: mean={u1.mean():.4f}, var={u1.var(ddof=1):.4f}, max|x|={np.max(np.abs(u1)):.3f} (bound sqrt(3)=1.732)")',
        '',
        '# Non-clinical synthetic medical sensor test waveform',
        'fs = 100.0',
        't = np.arange(300) / fs',
        'ref = 1.0 + 0.55 * np.sin(2*np.pi*1.2*t) + 0.22 * np.sin(2*np.pi*2.4*t + 0.6)',
        'meas_gauss = ref + generate_signal("gaussian", 300, 0.0, 0.18**2, seed=101)',
        'meas_unif = ref + generate_signal("uniform", 300, 0.0, 0.18**2, seed=101)',
        'fig, ax = plt.subplots(figsize=(9, 3.2))',
        'ax.plot(t, ref, label="Synthetic Reference", lw=2)',
        'ax.plot(t, meas_gauss, label="Gaussian Noise", alpha=0.8)',
        'ax.plot(t, meas_unif, label="Uniform Noise", alpha=0.8)',
        'ax.set(title="Synthetic Sensor Reference vs Noisy Measurements", xlabel="Time (s)", ylabel="Amplitude (mV)")',
        'ax.legend(); plt.tight_layout(); plt.show()',
      ]),
      mdCell([
        `## Experiment 2 (${names.inv02}): Statistical Properties & Industrial Temperature Monitoring`,
        '**Question:** How does increasing the number of random samples affect the accuracy of estimated mean, variance, and probability distributions?',
      ]),
      codeCell([
        'mu_true, var_true = 75.0, 0.75**2',
        'for idx, N in enumerate([100, 1000, 10000]):',
        '    x = generate_signal("gaussian", N, mu_true, var_true, seed=303 + idx*101)',
        '    se_theory = np.sqrt(var_true / N)',
        '    print(f"N={N:5d} | mean={x.mean():.4f} (|err|={abs(x.mean()-mu_true):.4f}, SE={se_theory:.4f}) | s^2={x.var(ddof=1):.4f}")',
        '',
        'fig, axes = plt.subplots(1, 3, figsize=(11, 3))',
        'x_grid = np.linspace(mu_true - 3.5, mu_true + 3.5, 200)',
        'pdf_true = (1/np.sqrt(2*np.pi*var_true)) * np.exp(-0.5*(x_grid - mu_true)**2 / var_true)',
        'for ax, N in zip(axes, [100, 1000, 10000]):',
        '    samp = generate_signal("gaussian", N, mu_true, var_true, seed=404)',
        '    ax.hist(samp, bins=24, density=True, alpha=0.6, label="Empirical")',
        '    ax.plot(x_grid, pdf_true, "r-", lw=1.8, label="Analytical PDF")',
        '    ax.set_title(f"N = {N}")',
        'axes[0].legend(); plt.tight_layout(); plt.show()',
      ]),
      mdCell([
        `## Experiment 3 (${names.inv03}): Autocorrelation Analysis & Machine Vibration Simulator`,
        '**Question:** How does the correlation parameter affect the temporal dependence of random signals?',
      ]),
      codeCell([
        'def generate_ar1(n, a, innov_var=1.0, seed=601):',
        '    rng = np.random.default_rng(seed)',
        '    x = np.zeros(n)',
        '    prev = rng.normal(0, np.sqrt(innov_var / (1 - a**2))) if abs(a) < 1 else 0.0',
        '    w = rng.normal(0, np.sqrt(innov_var), size=n)',
        '    for i in range(n):',
        '        x[i] = a * prev + w[i]',
        '        prev = x[i]',
        '    return x',
        '',
        'def sample_acf(x, max_lag=30, unbiased=False):',
        '    xc = x - np.mean(x)',
        '    n = len(xc)',
        '    r = np.array([np.dot(xc[:n-k], xc[k:]) / ((n - k) if unbiased else n) for k in range(max_lag + 1)])',
        '    return r / r[0]',
        '',
        'N_acf = 1200',
        'lags = np.arange(31)',
        'for a_val in [0.0, 0.8, -0.7]:',
        '    seq = generate_ar1(N_acf, a_val, 1.0, seed=601)',
        '    rho = sample_acf(seq, 30)',
        '    print(f"a={a_val:+.2f} | rho[1]={rho[1]:+.4f} | rho[5]={rho[5]:+.4f} (theory={a_val**5:+.4f})")',
      ]),
      mdCell([
        `## Experiment 4 (${names.inv04}): Welch Power Spectral Density & Wireless Interference`,
        '**Question:** How does temporal correlation affect the frequency distribution of random signal power?',
      ]),
      codeCell([
        'fs = 1000.0',
        'n_psd = 4096',
        'a_psd = 0.8',
        'innov_var = 1.0 * (1 - a_psd**2)',
        'x_white = generate_ar1(n_psd, 0.0, 1.0, seed=801)',
        'x_corr = generate_ar1(n_psd, a_psd, innov_var, seed=801)',
        'f_w, p_w = signal.welch(x_white, fs=fs, window="hann", nperseg=256, noverlap=128, scaling="density")',
        'f_c, p_c = signal.welch(x_corr, fs=fs, window="hann", nperseg=256, noverlap=128, scaling="density")',
        'p_theory = 2.0 * (innov_var / fs) / (1 + a_psd**2 - 2*a_psd*np.cos(2*np.pi*f_c/fs))',
        'p_theory[0] /= 2; p_theory[-1] /= 2',
        '',
        'print(f"Parseval check (AR1): sample var={np.var(x_corr, ddof=1):.4f}, integral PSD={np.trapz(p_c, f_c):.4f}")',
        'fig, ax = plt.subplots(figsize=(9, 3.5))',
        'ax.semilogy(f_w, p_w, label="White Noise Welch PSD")',
        'ax.semilogy(f_c, p_c, label=f"AR(1) a={a_psd} Welch PSD")',
        'ax.semilogy(f_c, p_theory, "--", label="Wiener-Khinchin Theory")',
        'ax.set(title="Welch PSD Comparison (fs=1000 Hz, nperseg=256)", xlabel="Frequency (Hz)", ylabel="PSD (V^2/Hz)")',
        'ax.legend(); plt.tight_layout(); plt.show()',
      ]),
      mdCell([
        `## Experiment 5 (${names.inv05}): Independent Investigation — Digital Communication Under AWGN`,
        '**Question:** How does random noise affect the reliability of a digital communication signal?',
      ]),
      codeCell([
        'def simulate_bpsk_ber(snr_db, n_bits=10000, seed=505):',
        '    rng = np.random.default_rng(seed)',
        '    bits = rng.integers(0, 2, size=n_bits)',
        '    tx = 2 * bits - 1',
        '    eb_n0 = 10 ** (snr_db / 10.0)',
        '    noise_std = np.sqrt(1.0 / (2.0 * eb_n0))',
        '    rx = tx + rng.normal(0.0, noise_std, size=n_bits)',
        '    rx_bits = (rx >= 0).astype(int)',
        '    return np.mean(rx_bits != bits)',
        '',
        'snrs = np.arange(0, 11, 2)',
        'emp_ber = [simulate_bpsk_ber(s, 20000, seed=505+s) for s in snrs]',
        'th_ber = 0.5 * special.erfc(np.sqrt(10 ** (snrs / 10.0)))',
        'for s, eb, tb in zip(snrs, emp_ber, th_ber):',
        '    print(f"Eb/N0 = {s:2d} dB | Empirical BER = {eb:.5f} | Theoretical Q = {tb:.5f}")',
      ]),
    ],
  };
  return JSON.stringify(nb, null, 2);
}

export function buildStreamlitAppPython(names: Record<InvestigatorId, string>): string {
  return `"""
Random Signal Analysis Laboratory — Streamlit & SciPy Parity Application
Investigators: ${INVESTIGATORS.map((i) => `${i.number}: ${names[i.id]}`).join(' | ')}
Run locally: streamlit run random_signal_lab_app.py
"""
import numpy as np
import streamlit as st
from scipy import signal, special
import matplotlib.pyplot as plt

st.set_page_config(page_title="Random Signal Analysis Laboratory", layout="wide")
st.title("Random Signal Analysis Laboratory")
st.caption("Interactive Simulation and Real-World Applications of Random Signals")

page = st.sidebar.radio("Navigation", [
    "01. Signal Generation (Medical Sensor)",
    "02. Statistical Properties (Temperature)",
    "03. Autocorrelation (Vibration)",
    "04. Welch PSD (Wireless Interference)",
    "05. Digital Communication (AWGN BER)",
])

if page.startswith("01"):
    st.header(f"Investigator 01 ({names.inv01}): Signal Generation")
    dist = st.selectbox("Noise Type", ["gaussian", "uniform"])
    sigma = st.slider("Noise Std (sigma)", 0.05, 0.8, 0.2)
    seed = st.number_input("Seed", value=101)
    rng = np.random.default_rng(int(seed))
    t = np.arange(300) / 100.0
    ref = 1.0 + 0.55 * np.sin(2*np.pi*1.2*t)
    noise = rng.normal(0, sigma, 300) if dist == "gaussian" else rng.uniform(-np.sqrt(3)*sigma, np.sqrt(3)*sigma, 300)
    st.line_chart({"Reference": ref, "Noisy": ref + noise})

elif page.startswith("02"):
    st.header(f"Investigator 02 ({names.inv02}): Statistical Properties")
    n = st.select_slider("Sample Size N", options=[100, 1000, 10000], value=1000)
    samples = np.random.default_rng(404).normal(75.0, 0.75, size=n)
    st.write(f"Sample Mean: {samples.mean():.4f} C | Unbiased Variance: {samples.var(ddof=1):.4f} C^2")
    fig, ax = plt.subplots()
    ax.hist(samples, bins=25, density=True)
    st.pyplot(fig)

elif page.startswith("03"):
    st.header(f"Investigator 03 ({names.inv03}): Autocorrelation Analysis")
    a = st.slider("AR(1) Correlation a", -0.9, 0.9, 0.8)
    rng = np.random.default_rng(601)
    x = np.zeros(1200)
    for i in range(1, 1200):
        x[i] = a * x[i-1] + rng.normal(0, 1)
    xc = x - x.mean()
    acf = np.array([np.dot(xc[:1200-k], xc[k:]) / 1200 for k in range(31)])
    st.bar_chart(acf / acf[0])

elif page.startswith("04"):
    st.header(f"Investigator 04 ({names.inv04}): Welch PSD Analysis")
    a = st.slider("Noise Correlation a", 0.0, 0.9, 0.75)
    f1 = st.slider("Interferer Frequency (Hz)", 50, 450, 220)
    fs = 1000.0
    rng = np.random.default_rng(801)
    n = 4096
    x = np.zeros(n)
    for i in range(1, n):
        x[i] = a * x[i-1] + rng.normal(0, np.sqrt(1 - a**2))
    x += 1.5 * np.sin(2*np.pi*f1*np.arange(n)/fs)
    f, p = signal.welch(x, fs=fs, nperseg=256, noverlap=128)
    st.line_chart({"PSD (dB/Hz)": 10*np.log10(p)})

else:
    st.header(f"Investigator 05 ({names.inv05}): Digital Communication BER")
    snr_db = st.slider("Eb/N0 (dB)", 0.0, 12.0, 4.0)
    n_bits = 5000
    rng = np.random.default_rng(505)
    bits = rng.integers(0, 2, size=n_bits)
    tx = 2 * bits - 1
    rx = tx + rng.normal(0, np.sqrt(1/(2 * 10**(snr_db/10))), size=n_bits)
    ber = np.mean((rx >= 0).astype(int) != bits)
    theory = 0.5 * special.erfc(np.sqrt(10**(snr_db/10)))
    st.metric("Empirical BER", f"{ber:.5f}", delta=f"Theory: {theory:.5f}")
`;
}

export function buildProjectReportMarkdown(names: Record<InvestigatorId, string>): string {
  return `# Random Signal Analysis Laboratory — Technical Engineering Report

## 1. Introduction
Random signals arise in virtually every physical measurement, industrial sensor network, and communication link. This engineering report documents five coordinated investigations connecting stochastic signal theory with interactive real-world applications.

## 2. Project Objectives
1. Compare Gaussian and Uniform random signal generation and explain realization-to-realization variability.
2. Quantify how sample length ($N = 100, 1000, 10000$) reduces mean/variance estimation error and refines normalized histograms.
3. Measure temporal memory in white and AR(1) correlated signals using biased/unbiased autocorrelation estimators.
4. Connect time-domain correlation to frequency-domain power via Welch PSD and the Wiener-Khinchin theorem.
5. Evaluate end-to-end digital BPSK/QPSK reliability over AWGN channels using SNR and BER metrics.

## 3. Theoretical Background & Mathematical Equations
- **Gaussian vs. Variance-Matched Uniform**: $f_{\\mathcal{N}}(x)$ has unbounded support, whereas $f_{\\mathcal{U}}(x)$ is strictly bounded on $[\\mu - \\sqrt{3}\\sigma, \\mu + \\sqrt{3}\\sigma]$.
- **Sample Moments**: $\\bar{x} = \\frac{1}{N}\\sum x[n]$, $s^2 = \\frac{1}{N-1}\\sum (x[n]-\\bar{x})^2$, $\\text{SE}(\\bar{x}) = \\sigma/\\sqrt{N}$.
- **AR(1) Autocorrelation**: $x[n] = a x[n-1] + w[n]$ ($|a|<1$), $\\rho_{xx}[k] = a^{|k|}$, 95% white-noise bound $= \\pm 1.96/\\sqrt{N}$.
- **Welch PSD**: One-sided Hann-windowed periodogram averaging (50% overlap, units $\\text{V}^2/\\text{Hz}$); Parseval relation $\\int_0^{f_s/2} P(f)\\,df = \\sigma_x^2$.
- **AWGN Bit Error Rate**: $P_b = Q(\\sqrt{2 E_b / N_0}) = \\frac{1}{2}\\operatorname{erfc}(\\sqrt{E_b / N_0})$.

## 4. Methodology & Investigator Responsibilities
${INVESTIGATORS.map((i) => `- **${names[i.id]} (Investigation ${i.number})**: ${i.title} — *${i.applicationTitle}*`).join('\n')}

## 5. Experiment Results & Real-World Applications
Each investigation validates closed-form analytical laws against seeded deterministic simulations and Condition A vs. Condition B application scenarios (Medical Sensor Uncertainty, Industrial Temperature Drift, Machine Vibration Periodicity, Wireless RF Interference, and Digital Baseband Transmission).

## 6. Independent Investigation (Investigator 05)
Digital BPSK and Gray-coded QPSK simulations over AWGN demonstrate exponential BER reduction from $\\sim 3.75\\times 10^{-2}$ at $E_b/N_0 = 2\\text{ dB}$ to $< 10^{-5}$ above $10\\text{ dB}$, visually confirmed by I/Q constellation tightening.

## 7. Discussion, Limitations & Assumptions
- All simulations rely on deterministic seeded PRNGs and stationary/baseband assumptions unless explicit drift or step changes are enabled.
- The medical sensor model uses synthetic non-clinical waveforms for educational uncertainty analysis only.
- Autocorrelation identifies temporal periodicity but does not diagnose mechanical faults in isolation.

## 8. Final Conclusions
Random signal analysis provides a unified mathematical toolkit linking amplitude probability (PDFs), finite-sample estimation ($\\text{SE} \\propto 1/\\sqrt{N}$), time dependence ($R_{xx}[k]$), spectral power ($S_{xx}(f)$), and communication reliability (BER vs. SNR).

## 9. References
1. Oppenheim, A. V., & Schafer, R. W. (2010). *Discrete-Time Signal Processing*.
2. Proakis, J. G., & Salehi, M. (2008). *Digital Communications*.
3. Welch, P. D. (1967). *IEEE Trans. Audio Electroacoustics*, 15(2), 70–73.
`;
}

export function buildPresentationDeckMarkdown(names: Record<InvestigatorId, string>): string {
  return `# Random Signal Analysis Laboratory — 16-Slide Presentation & Speaker Notes

- **Slide 01**: Title — *Random Signal Analysis Laboratory: Interactive Simulation & Engineering Applications*
- **Slide 02**: Project Purpose & Five-Investigator Architecture
- **Slide 03**: Mathematical Foundation (Random Processes, Moments, ACF, Wiener-Khinchin, AWGN)
- **Slide 04**: Inv 01 (${names.inv01}) — Question & Theory: Gaussian vs. Uniform & Realization Variability
- **Slide 05**: Inv 01 Demo — Medical Sensor Uncertainty Simulator (Gaussian vs. Uniform & Seed A vs. Seed B)
- **Slide 06**: Inv 02 (${names.inv02}) — Question & Theory: 1/sqrt(N) Convergence & Bessel Correction
- **Slide 07**: Inv 02 Demo — Industrial Temperature Monitoring (Stable vs. Step Change / Short vs. Long N)
- **Slide 08**: Inv 03 (${names.inv03}) — Question & Theory: AR(1) Memory & Finite-Sample ACF Bounds
- **Slide 09**: Inv 03 Demo — Industrial Machine Vibration (Normal vs. Periodic Shaft Signature)
- **Slide 10**: Inv 04 (${names.inv04}) — Question & Theory: Welch PSD & Wiener-Khinchin Spectral Shaping
- **Slide 11**: Inv 04 Demo — Wireless Interference Analyzer (White Baseline vs. Colored + Multi-Tone Jamming)
- **Slide 12**: Inv 05 (${names.inv05}) — Independent Investigation: Digital BPSK/QPSK Over AWGN
- **Slide 13**: Inv 05 Demo — Constellation Scatter & Empirical vs. Theoretical BER Waterfall
- **Slide 14**: Cross-Domain Synthesis — From Time Correlation to Frequency Power & System BER
- **Slide 15**: Limitations, Assumptions & Engineering Safeguards
- **Slide 16**: Final Engineering Conclusions & Q&A

## Individual Presenter Speaking Notes
${INVESTIGATORS.map(
  (i) => `### ${names[i.id]} — ${i.title}\n${i.presenterNotes.map((n) => `- ${n}`).join('\n')}`,
).join('\n\n')}
`;
}
