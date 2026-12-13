"""
Random Signal Analysis Laboratory — Streamlit & SciPy Parity Application
Investigators: 01: Investigator 01 | 02: Investigator 02 | 03: Investigator 03 | 04: Investigator 04 | 05: Investigator 05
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
