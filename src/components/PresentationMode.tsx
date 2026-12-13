import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, X } from 'lucide-react';
import {
  simulateDigitalCommunication,
  simulateMachineVibration,
  simulateMedicalSensor,
  simulateTemperatureMonitoring,
  simulateWirelessInterference,
} from '../applications/models';
import { INVESTIGATORS, InvestigatorId } from '../data/investigators';
import {
  computeAutocorrelation,
  computeNormalizedHistogram,
  computeSampleSizeConvergence,
  computeWelchPsd,
  generateAR1Signal,
  generateRandomSignal,
} from '../dsp';
import {
  AutocorrelationStemPlot,
  ConstellationPlot,
  HistogramPdfPlot,
  LineSeriesPlot,
} from './plots/ScientificPlot';

export type PresentationTarget =
  | { mode: 'group' }
  | { mode: 'investigator'; investigatorId: InvestigatorId };

interface PresentationModeProps {
  target: PresentationTarget;
  investigatorNames: Record<InvestigatorId, string>;
  onClose: () => void;
}

interface SlideItem {
  id: string;
  sectionLabel: string;
  title: string;
  presenter: string;
  body: React.ReactNode;
  notes: string[];
}

export const PresentationMode: React.FC<PresentationModeProps> = ({
  target,
  investigatorNames,
  onClose,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  // Live demo slider inside presentation slides
  const [demoParam, setDemoParam] = useState(0.75);
  const [demoSnr, setDemoSnr] = useState(3.0);

  // Live deterministic simulation outputs for presentation evidence
  const evidence = useMemo(() => {
    const g1 = generateRandomSignal({ distribution: 'gaussian', length: 300, mean: 0, variance: 1, seed: 101 });
    const g2 = generateRandomSignal({ distribution: 'gaussian', length: 300, mean: 0, variance: 1, seed: 202 });
    const medG = simulateMedicalSensor({
      noiseType: 'gaussian',
      noiseStd: 0.2,
      dcOffset: 0,
      numSamples: 250,
      correlatedNoise: false,
      correlationA: 0.7,
      seed: 101,
    });
    const medU = simulateMedicalSensor({
      noiseType: 'uniform',
      noiseStd: 0.2,
      dcOffset: 0,
      numSamples: 250,
      correlatedNoise: false,
      correlationA: 0.7,
      seed: 101,
    });

    const conv = computeSampleSizeConvergence('gaussian', 75, 0.75 * 0.75, 303, [100, 1000, 10000]);
    const tempStable = simulateTemperatureMonitoring({
      regime: 'stable',
      nominalTempC: 75,
      noiseStd: 0.75,
      sensorOffset: 0,
      numObservations: 1000,
      seed: 404,
    });
    const tempStep = simulateTemperatureMonitoring({
      regime: 'step_change',
      nominalTempC: 75,
      noiseStd: 0.75,
      sensorOffset: 0,
      numObservations: 1000,
      seed: 505,
    });
    const hist1000 = computeNormalizedHistogram(
      generateRandomSignal({ distribution: 'gaussian', length: 1000, mean: 75, variance: 0.75 * 0.75, seed: 303 }),
      24,
      'gaussian',
      75,
      0.75 * 0.75,
    );

    const ar1 = generateAR1Signal({ length: 1200, a: demoParam, innovationVariance: 1 - demoParam * demoParam, seed: 601 });
    const ar1Acf = computeAutocorrelation(ar1, 30, 'biased', demoParam);
    const vibPeriodic = simulateMachineVibration({
      mode: 'periodic',
      rpm: 1800,
      periodicAmplitude: 1.2,
      correlationA: 0.4,
      backgroundNoiseStd: 0.6,
      fs: 600,
      numSamples: 1200,
      maxLag: 50,
      normalization: 'biased',
      seed: 707,
    });

    const whitePsd = computeWelchPsd(
      generateAR1Signal({ length: 4096, a: 0, innovationVariance: 1, seed: 801 }),
      1000,
      256,
      0.5,
    );
    const corrPsd = computeWelchPsd(
      generateAR1Signal({ length: 4096, a: demoParam, innovationVariance: 1 - demoParam * demoParam, seed: 801 }),
      1000,
      256,
      0.5,
      { a: demoParam, innovationVariance: 1 - demoParam * demoParam },
    );
    const wirelessInt = simulateWirelessInterference({
      noiseType: 'correlated',
      correlationA: demoParam,
      noiseVariance: 0.35,
      interferenceMode: 'multi',
      freq1Hz: 220,
      amp1: 1.6,
      freq2Hz: 580,
      amp2: 1.1,
      fs: 2000,
      nperseg: 256,
      numSamples: 4096,
      seed: 902,
    });

    const commHi = simulateDigitalCommunication({ modulation: 'bpsk', numBits: 2500, snrDb: 8.5, seed: 505 });
    const commLo = simulateDigitalCommunication({ modulation: 'bpsk', numBits: 2500, snrDb: demoSnr, seed: 505 });

    return { g1, g2, medG, medU, conv, tempStable, tempStep, hist1000, ar1Acf, vibPeriodic, whitePsd, corrPsd, wirelessInt, commHi, commLo };
  }, [demoParam, demoSnr]);

  const slides: SlideItem[] = useMemo(() => {
    const buildInvestigatorSlides = (invId: InvestigatorId): SlideItem[] => {
      const spec = INVESTIGATORS.find((i) => i.id === invId)!;
      const name = investigatorNames[invId];

      const overviewSlide: SlideItem = {
        id: `${invId}-intro`,
        sectionLabel: `Investigation ${spec.number} · Theory & Problem`,
        title: spec.title,
        presenter: name,
        notes: spec.presenterNotes,
        body: (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Investigation Question
                </div>
                <p className="text-base font-medium text-slate-50 leading-snug">
                  {spec.investigationQuestion}
                </p>
              </div>
              <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Real-World Engineering Problem ({spec.applicationTitle})
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{spec.problemStatement}</p>
              </div>
            </div>
            <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Mathematical Equations & Hypothesis
              </div>
              {spec.equations.map((eq) => (
                <div key={eq.label} className="bg-[#080D18] border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-xs font-semibold text-cyan-300">{eq.label}</div>
                  <div className="text-xs font-mono text-slate-100">{eq.formula}</div>
                </div>
              ))}
              <p className="text-xs text-amber-200/90 leading-relaxed pt-1">
                <strong>Hypothesis:</strong> {spec.hypothesis}
              </p>
            </div>
          </div>
        ),
      };

      let demoSlide: SlideItem;
      if (invId === 'inv01') {
        demoSlide = {
          id: 'inv01-demo',
          sectionLabel: `Investigation 01 · Live Evidence & Answer`,
          title: 'Gaussian vs. Uniform Realizations & Medical Sensor Uncertainty',
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <LineSeriesPlot
                  title="Two Gaussian Realizations (Seed 101 vs Seed 202)"
                  xLabel="Sample Index n"
                  yLabel="Amplitude"
                  height={215}
                  series={[
                    { id: 'g1', label: 'Seed 101', color: '#06B6D4', points: evidence.g1.slice(0, 120).map((y, x) => ({ x, y })) },
                    { id: 'g2', label: 'Seed 202', color: '#F59E0B', points: evidence.g2.slice(0, 120).map((y, x) => ({ x, y })) },
                  ]}
                />
                <LineSeriesPlot
                  title="Medical Sensor: Gaussian vs Uniform Noise (sigma = 0.20 mV)"
                  xLabel="Time (s)"
                  yLabel="Amplitude (mV)"
                  height={215}
                  series={[
                    { id: 'ref', label: 'Reference', color: '#10B981', points: evidence.medG.time.slice(0, 160).map((x, i) => ({ x, y: evidence.medG.reference[i] })) },
                    { id: 'mg', label: `Gaussian (RMSE ${evidence.medG.rmse.toFixed(3)})`, color: '#06B6D4', points: evidence.medG.time.slice(0, 160).map((x, i) => ({ x, y: evidence.medG.measured[i] })) },
                    { id: 'mu', label: `Uniform (RMSE ${evidence.medU.rmse.toFixed(3)})`, color: '#F59E0B', dashed: true, points: evidence.medU.time.slice(0, 160).map((x, i) => ({ x, y: evidence.medU.measured[i] })) },
                  ]}
                />
              </div>
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 text-sm text-slate-100">
                <strong className="text-cyan-300">Answer: </strong>
                Gaussian noise produces unbounded outlier tails while Uniform noise stays strictly within +/- sqrt(3)*sigma (+/- 0.346 mV here). Independent seeds draw distinct trajectories from the same ensemble distribution.
              </div>
            </div>
          ),
        };
      } else if (invId === 'inv02') {
        demoSlide = {
          id: 'inv02-demo',
          sectionLabel: `Investigation 02 · Live Evidence & Answer`,
          title: 'Sample-Size Convergence & Industrial Temperature Regimes',
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <HistogramPdfPlot
                  title="Normalized Histogram vs Analytical PDF (N = 1,000)"
                  xLabel="Temperature (°C)"
                  bins={evidence.hist1000.bins}
                  pdfCurve={evidence.hist1000.pdfCurve}
                  sampleMean={75.0}
                  theoreticalMean={75.0}
                  height={215}
                />
                <LineSeriesPlot
                  title="Industrial Temperature: Stable vs Step Change (+4 °C)"
                  xLabel="Observation Index"
                  yLabel="Temperature (°C)"
                  height={215}
                  series={[
                    { id: 'st', label: `Stable (s^2=${evidence.tempStable.stats.unbiasedVariance.toFixed(2)})`, color: '#06B6D4', points: evidence.tempStable.index.slice(0, 300).map((x, i) => ({ x, y: evidence.tempStable.readings[i] })) },
                    { id: 'sc', label: `Step Change (s^2=${evidence.tempStep.stats.unbiasedVariance.toFixed(2)})`, color: '#F59E0B', points: evidence.tempStep.index.slice(0, 300).map((x, i) => ({ x, y: evidence.tempStep.readings[i] })) },
                  ]}
                />
              </div>
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 text-sm text-slate-100">
                <strong className="text-cyan-300">Answer: </strong>
                Increasing N from 100 to 10,000 drops standard error by 10x (from {evidence.conv[0].theoreticalSE.toFixed(4)} to {evidence.conv[2].theoreticalSE.toFixed(4)} °C) and aligns empirical histograms tightly to the true PDF.
              </div>
            </div>
          ),
        };
      } else if (invId === 'inv03') {
        demoSlide = {
          id: 'inv03-demo',
          sectionLabel: `Investigation 03 · Live Evidence & Answer`,
          title: 'AR(1) Correlation Decay & Machine Vibration Periodicity',
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="flex items-center gap-4 bg-[#0F1624] border border-slate-800 rounded px-4 py-2 text-xs">
                <label htmlFor="pres-ar1" className="text-slate-300">Interactive AR(1) a:</label>
                <input id="pres-ar1" type="range" min={-0.9} max={0.9} step={0.05} value={demoParam} onChange={(e) => setDemoParam(Number(e.target.value))} className="w-48" />
                <span className="font-mono text-cyan-300">{demoParam.toFixed(2)} (Lag-1 rho = {evidence.ar1Acf.lag1Correlation.toFixed(3)})</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AutocorrelationStemPlot
                  title={`AR(1) Autocorrelation (a = ${demoParam.toFixed(2)})`}
                  lags={evidence.ar1Acf.lags}
                  normalized={evidence.ar1Acf.normalized}
                  theoreticalNormalized={evidence.ar1Acf.theoreticalNormalized}
                  confidenceBound95={evidence.ar1Acf.confidenceBound95}
                  height={210}
                />
                <AutocorrelationStemPlot
                  title="Machine Vibration (1800 RPM Periodic Signature)"
                  lags={evidence.vibPeriodic.acf.lags}
                  normalized={evidence.vibPeriodic.acf.normalized}
                  theoreticalNormalized={evidence.vibPeriodic.acf.theoreticalNormalized}
                  confidenceBound95={evidence.vibPeriodic.acf.confidenceBound95}
                  height={210}
                />
              </div>
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 text-sm text-slate-100">
                <strong className="text-cyan-300">Answer: </strong>
                Correlation parameter a governs geometric memory decay rho[k] = a^|k|. Larger |a| prolongs temporal dependence, whereas periodic machine motion yields recurring ACF lobes every 20 samples at 1800 RPM / 600 Hz.
              </div>
            </div>
          ),
        };
      } else if (invId === 'inv04') {
        demoSlide = {
          id: 'inv04-demo',
          sectionLabel: `Investigation 04 · Live Evidence & Answer`,
          title: 'Welch PSD Spectral Shaping & Wireless Interference Peaks',
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="flex items-center gap-4 bg-[#0F1624] border border-slate-800 rounded px-4 py-2 text-xs">
                <label htmlFor="pres-psd-a" className="text-slate-300">Interactive AR(1) a:</label>
                <input id="pres-psd-a" type="range" min={-0.85} max={0.85} step={0.05} value={demoParam} onChange={(e) => setDemoParam(Number(e.target.value))} className="w-48" />
                <span className="font-mono text-cyan-300">{demoParam.toFixed(2)}</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <LineSeriesPlot
                  title={`White vs AR(1) (a = ${demoParam.toFixed(2)}) Welch PSD`}
                  xLabel="Frequency (Hz)"
                  yLabel="PSD (dB/Hz)"
                  height={210}
                  series={[
                    { id: 'c', label: 'AR(1) Welch', color: '#06B6D4', points: evidence.corrPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })) },
                    { id: 't', label: 'Wiener-Khinchin', color: '#10B981', dashed: true, points: evidence.corrPsd.points.map((p) => ({ x: p.freq, y: p.theoreticalPsdDb ?? p.psdDb })) },
                    { id: 'w', label: 'White Welch', color: '#F59E0B', points: evidence.whitePsd.points.map((p) => ({ x: p.freq, y: p.psdDb })) },
                  ]}
                />
                <LineSeriesPlot
                  title="Wireless Receiver Multi-Tone Interference (220 Hz & 580 Hz)"
                  xLabel="Frequency (Hz)"
                  yLabel="PSD (dB/Hz)"
                  height={210}
                  series={[
                    { id: 'rx', label: `Peak ${evidence.wirelessInt.welchPsd.peakFreq.toFixed(0)} Hz`, color: '#F59E0B', points: evidence.wirelessInt.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })) },
                  ]}
                />
              </div>
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 text-sm text-slate-100">
                <strong className="text-cyan-300">Answer: </strong>
                Temporal correlation tilts spectral power according to the Wiener-Khinchin transform while conserving total variance. Welch averaging suppresses noise ripple so narrowband interferers stand out sharply.
              </div>
            </div>
          ),
        };
      } else {
        demoSlide = {
          id: 'inv05-demo',
          sectionLabel: `Investigation 05 · Live Evidence & Answer`,
          title: 'BPSK Constellation Dispersion & Empirical BER Waterfall',
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="flex items-center gap-4 bg-[#0F1624] border border-slate-800 rounded px-4 py-2 text-xs">
                <label htmlFor="pres-snr" className="text-slate-300">Low-SNR Comparison (Eb/N0):</label>
                <input id="pres-snr" type="range" min={0} max={8} step={0.5} value={demoSnr} onChange={(e) => setDemoSnr(Number(e.target.value))} className="w-48" />
                <span className="font-mono text-amber-300">{demoSnr.toFixed(1)} dB (BER = {evidence.commLo.empiricalBer.toExponential(2)})</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <ConstellationPlot
                  title={`High SNR: 8.5 dB (BER ${evidence.commHi.empiricalBer.toExponential(1)})`}
                  points={evidence.commHi.constellation}
                  modulation="bpsk"
                  height={210}
                />
                <ConstellationPlot
                  title={`Low SNR: ${demoSnr.toFixed(1)} dB (BER ${evidence.commLo.empiricalBer.toExponential(2)})`}
                  points={evidence.commLo.constellation}
                  modulation="bpsk"
                  height={210}
                />
                <LineSeriesPlot
                  title="BER vs Eb/N0 Waterfall"
                  xLabel="Eb / N0 (dB)"
                  yLabel="BER (log10)"
                  logY
                  yDomain={[1e-5, 0.25]}
                  height={210}
                  series={[
                    { id: 'th', label: 'Q(sqrt(2*Eb/N0))', color: '#10B981', dashed: true, points: evidence.commLo.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.theoreticalBer, 1e-6) })) },
                    { id: 'em', label: 'Simulated', color: '#06B6D4', points: evidence.commLo.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.empiricalBer, 1e-6) })) },
                  ]}
                />
              </div>
              <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-4 text-sm text-slate-100">
                <strong className="text-cyan-300">Answer: </strong>
                Gaussian noise expands constellation variance as N0/2, causing bit errors when symbols cross the decision boundary. Increasing Eb/N0 drives BER down exponentially along Q(sqrt(2*Eb/N0)).
              </div>
            </div>
          ),
        };
      }

      return [overviewSlide, demoSlide];
    };

    if (target.mode === 'investigator') {
      return buildInvestigatorSlides(target.investigatorId);
    }

    // Unified 16-slide Group Presentation
    const introSlides: SlideItem[] = [
      {
        id: 'g-title',
        sectionLabel: 'Slide 01 · Group Engineering Presentation',
        title: 'Random Signal Analysis Laboratory',
        presenter: 'Full Research Team',
        notes: [
          'Welcome the audience and introduce the five investigators and real-world applications.',
          'Highlight that every waveform, histogram, ACF, PSD, and BER metric on screen is computed live.',
        ],
        body: (
          <div className="space-y-6 py-4">
            <p className="text-lg text-slate-300 max-w-3xl leading-relaxed">
              Interactive Simulation and Real-World Applications of Random Signals—bridging stochastic theory, numerical DSP experiments, and engineering diagnostics.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {INVESTIGATORS.map((inv) => (
                <div key={inv.id} className="bg-[#0F1624] border border-slate-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-xs font-mono text-cyan-400">Inv {inv.number}</div>
                  <div className="text-sm font-semibold text-slate-100">{investigatorNames[inv.id]}</div>
                  <div className="text-xs text-slate-400">{inv.shortTitle}</div>
                </div>
              ))}
            </div>
          </div>
        ),
      },
      {
        id: 'g-arch',
        sectionLabel: 'Slide 02 · Project Objectives & Scientific Pipeline',
        title: 'From Amplitude Probability to System Reliability',
        presenter: 'Full Research Team',
        notes: [
          'Explain how the five investigations form one continuous mathematical chain.',
        ],
        body: (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {[
              { s: '01', t: 'PDF & Seeds', d: 'Gaussian vs Uniform distribution shape & realization independence' },
              { s: '02', t: 'Moments & N', d: '1/sqrt(N) mean precision & Bessel-corrected variance' },
              { s: '03', t: 'Time Memory', d: 'AR(1) autocorrelation rho[k] = a^|k| & periodic detection' },
              { s: '04', t: 'Spectral Power', d: 'Welch PSD & Wiener-Khinchin frequency shaping' },
              { s: '05', t: 'Link BER', d: 'BPSK/QPSK reliability under AWGN noise variance' },
            ].map((item) => (
              <div key={item.s} className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-2">
                <div className="text-xs font-mono text-cyan-400">Stage {item.s}</div>
                <div className="text-sm font-semibold text-slate-100">{item.t}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{item.d}</p>
              </div>
            ))}
          </div>
        ),
      },
      {
        id: 'g-math',
        sectionLabel: 'Slide 03 · Unified Mathematical Framework',
        title: 'Core Equations Governing All Five Experiments',
        presenter: 'Full Research Team',
        notes: [
          'Walk briefly through the five equations linking sample moments, AR(1) ACF, Welch PSD, and AWGN BER.',
        ],
        body: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { l: 'Sample Mean & Unbiased Variance', eq: 'x_bar = (1/N) sum(x[n]),   s^2 = (1/(N-1)) sum((x[n]-x_bar)^2)' },
              { l: 'AR(1) Process & Normalized ACF', eq: 'x[n] = a*x[n-1] + w[n],   rho[k] = a^|k|,   95% Bound = +/- 1.96/sqrt(N)' },
              { l: 'Wiener-Khinchin & Welch PSD', eq: 'S_xx(f) = F{R_xx[k]},   integral_0^{fs/2} P_hat(f) df = sigma_x^2' },
              { l: 'AWGN BPSK / Gray-QPSK BER', eq: 'sigma^2 = N0/2 = 1/(2*Eb/N0),   P_b = Q(sqrt(2*Eb/N0))' },
            ].map((m) => (
              <div key={m.l} className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-1.5">
                <div className="text-xs font-semibold text-cyan-300">{m.l}</div>
                <div className="text-xs font-mono text-slate-100">{m.eq}</div>
              </div>
            ))}
          </div>
        ),
      },
    ];

    const invSlides = INVESTIGATORS.flatMap((inv) => buildInvestigatorSlides(inv.id));

    const closingSlides: SlideItem[] = [
      {
        id: 'g-synthesis',
        sectionLabel: 'Slide 14 · Cross-Domain Synthesis',
        title: 'Unified Findings Across Time, Frequency & Digital Links',
        presenter: 'Full Research Team',
        notes: [
          'Summarize the mathematical thread uniting all five investigations.',
        ],
        body: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              '1. Matched mean & variance do not imply identical extremes: Gaussian tails exceed Uniform +/- sqrt(3)*sigma bounds.',
              '2. Increasing N improves stationary estimation accuracy as 1/sqrt(N), but drift/step changes require sliding windows.',
              '3. Autocorrelation quantifies AR(1) memory and extracts periodic shaft speeds, while white-noise lags stay within +/- 1.96/sqrt(N).',
              '4. Wiener-Khinchin duality links temporal correlation directly to Welch PSD tilt, isolating interference peaks; AWGN variance sets BPSK/QPSK BER via Q(sqrt(2*Eb/N0)).',
            ].map((pt, i) => (
              <div key={i} className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 text-sm text-slate-200 leading-relaxed">
                {pt}
              </div>
            ))}
          </div>
        ),
      },
      {
        id: 'g-limitations',
        sectionLabel: 'Slide 15 · Limitations, Safeguards & Conclusions',
        title: 'Assumptions, Engineering Scope & Final Takeaways',
        presenter: 'Full Research Team',
        notes: [
          'Highlight scientific honesty: non-clinical medical model, autocorrelation diagnostic bounds, and Colab/Python reproducibility.',
        ],
        body: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Key Model Assumptions & Safeguards
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                <li>Medical sensor model uses synthetic non-clinical waveforms strictly for measurement uncertainty analysis.</li>
                <li>Autocorrelation surfaces periodic repetition periods but does not diagnose mechanical faults in isolation.</li>
                <li>Welch PSD segment length balances frequency resolution against chi-squared periodogram variance.</li>
              </ul>
            </div>
            <div className="bg-[#080D18] border border-cyan-500/40 rounded-lg p-5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Final Engineering Conclusion
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">
                Every stochastic simulation in this laboratory confirms analytical probability theory within finite-sample bounds—and demonstrates how probability density, correlation, spectral shaping, and SNR directly govern real-world sensor and communication reliability.
              </p>
            </div>
          </div>
        ),
      },
    ];

    return [...introSlides, ...invSlides, ...closingSlides];
  }, [target, investigatorNames, evidence, demoParam, demoSnr]);

  const clampedIdx = Math.min(slideIdx, slides.length - 1);
  const current = slides[clampedIdx];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, slides.length]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Laboratory Presentation Mode"
      className="fixed inset-0 z-50 bg-[#070B14] text-slate-100 flex flex-col"
    >
      {/* Top Bar */}
      <div className="border-b border-slate-800 px-6 py-3 flex items-center justify-between gap-4 bg-[#0B111E]">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-cyan-400">Presentation Mode</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-slate-300">{current.sectionLabel}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono text-slate-400">Presenter: {current.presenter}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 border border-slate-700 rounded hover:border-slate-500"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            {showNotes ? 'Hide Notes' : 'Show Notes'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Presentation Mode"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 text-slate-100 rounded hover:bg-slate-700"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Exit
          </button>
        </div>
      </div>

      {/* Main Slide Body */}
      <div className="flex-1 overflow-y-auto px-6 lg:px-12 py-6 max-w-6xl w-full mx-auto space-y-5">
        <h2 className="text-2xl sm:text-3xl font-semibold text-slate-50">{current.title}</h2>
        <div>{current.body}</div>

        {showNotes && (
          <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Presenter Speaking Notes
            </div>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
              {current.notes.map((n, idx) => (
                <li key={idx}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="border-t border-slate-800 px-6 py-3 bg-[#0B111E] flex items-center justify-between">
        <button
          type="button"
          disabled={clampedIdx === 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded border border-slate-700 text-slate-200 disabled:opacity-40 hover:border-slate-500"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          Previous Slide
        </button>
        <div className="text-xs font-mono tabular-nums text-slate-400">
          Slide {clampedIdx + 1} / {slides.length}
        </div>
        <button
          type="button"
          disabled={clampedIdx === slides.length - 1}
          onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded bg-cyan-400 text-slate-950 disabled:opacity-40 hover:bg-cyan-300"
        >
          Next Slide
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
