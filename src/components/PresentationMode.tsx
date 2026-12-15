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
import { INVESTIGATION_QA, UNIFIED_CONCLUSION_SPEC } from '../data/investigationQA';
import {
  computeAutocorrelation,
  computeNormalizedHistogram,
  computeSampleSizeConvergence,
  computeWelchPsd,
  generateAR1Signal,
  generateRandomSignal,
} from '../dsp';
import { FormattedMathText } from './engineering/FormattedMathText';
import { MathFormula } from './engineering/MathFormula';
import { QuestionCoverageChecklist } from './engineering/QuestionCoverageChecklist';
import {
  AutocorrelationStemPlot,
  ConstellationPlot,
  HistogramPdfPlot,
  LineSeriesPlot,
} from './plots/ScientificPlot';

export type PresentationTarget =
  | { mode: 'group' }
  | { mode: 'investigator'; investigatorId: InvestigatorId }
  | { mode: 'unified_applications' };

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

  useEffect(() => {
    setSlideIdx(0);
  }, [target.mode, target.mode === 'investigator' ? target.investigatorId : undefined]);

  // Live interactive parameters across all 5 investigator demo slides
  const [demoInv1Dist, setDemoInv1Dist] = useState<'gaussian' | 'uniform'>('gaussian');
  const [demoInv1Sigma, setDemoInv1Sigma] = useState(0.2);
  const [demoInv2N, setDemoInv2N] = useState<100 | 1000 | 10000>(1000);
  const [demoInv2Regime, setDemoInv2Regime] = useState<'step_change' | 'unstable'>('step_change');
  const [demoParam, setDemoParam] = useState(0.75);
  const [demoSnr, setDemoSnr] = useState(3.0);
  const [demoMod, setDemoMod] = useState<'bpsk' | 'qpsk'>('bpsk');

  // Live deterministic simulation outputs for presentation evidence
  const evidence = useMemo(() => {
    const g1 = generateRandomSignal({
      distribution: demoInv1Dist,
      length: 300,
      mean: 0,
      variance: 1,
      seed: 101,
    });
    const g2 = generateRandomSignal({
      distribution: demoInv1Dist,
      length: 300,
      mean: 0,
      variance: 1,
      seed: 202,
    });
    const medG = simulateMedicalSensor({
      noiseType: 'gaussian',
      noiseStd: demoInv1Sigma,
      dcOffset: 0,
      numSamples: 250,
      correlatedNoise: false,
      correlationA: 0.7,
      seed: 101,
    });
    const medU = simulateMedicalSensor({
      noiseType: 'uniform',
      noiseStd: demoInv1Sigma,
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
      numObservations: demoInv2N,
      seed: 404,
    });
    const tempFault = simulateTemperatureMonitoring({
      regime: demoInv2Regime,
      nominalTempC: 75,
      noiseStd: 0.75,
      sensorOffset: 0,
      numObservations: demoInv2N,
      seed: 505,
    });
    const histSample = computeNormalizedHistogram(
      generateRandomSignal({
        distribution: 'gaussian',
        length: demoInv2N,
        mean: 75,
        variance: 0.75 * 0.75,
        seed: 303,
      }),
      24,
      'gaussian',
      75,
      0.75 * 0.75,
    );

    const ar1 = generateAR1Signal({
      length: 1200,
      a: demoParam,
      innovationVariance: 1 - demoParam * demoParam,
      seed: 601,
    });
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
      generateAR1Signal({
        length: 4096,
        a: demoParam,
        innovationVariance: 1 - demoParam * demoParam,
        seed: 801,
      }),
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

    const commHi = simulateDigitalCommunication({
      modulation: demoMod,
      numBits: 2500,
      snrDb: 8.5,
      seed: 505,
    });
    const commLo = simulateDigitalCommunication({
      modulation: demoMod,
      numBits: 2500,
      snrDb: demoSnr,
      seed: 505,
    });

    return {
      g1,
      g2,
      medG,
      medU,
      conv,
      tempStable,
      tempFault,
      histSample,
      ar1Acf,
      vibPeriodic,
      whitePsd,
      corrPsd,
      wirelessInt,
      commHi,
      commLo,
    };
  }, [demoInv1Dist, demoInv1Sigma, demoInv2N, demoInv2Regime, demoParam, demoSnr, demoMod]);

  const slides: SlideItem[] = useMemo(() => {
    const getLiveEvidenceLine = (invId: InvestigatorId): string => {
      if (invId === 'inv01') {
        return `Gaussian RMSE = ${evidence.medG.rmse.toFixed(3)} mV (max spike ${Math.max(Math.abs(evidence.medG.noiseStats.min), Math.abs(evidence.medG.noiseStats.max)).toFixed(3)} mV) vs Uniform RMSE = ${evidence.medU.rmse.toFixed(3)} mV (bounded ≤ ±${(Math.sqrt(3) * demoInv1Sigma).toFixed(3)} mV).`;
      }
      if (invId === 'inv02') {
        return `Theory SE drops 10× from ${evidence.conv[0].theoreticalSE.toFixed(4)} °C (N=100) to ${evidence.conv[2].theoreticalSE.toFixed(4)} °C (N=10,000); Stable s² = ${evidence.tempStable.stats.unbiasedVariance.toFixed(3)} vs Fault s² = ${evidence.tempFault.stats.unbiasedVariance.toFixed(3)} °C².`;
      }
      if (invId === 'inv03') {
        return `AR(1) a = ${demoParam.toFixed(2)} gives Lag-1 ρ[1] = ${evidence.ar1Acf.lag1Correlation.toFixed(3)} (95% white bound ±${evidence.ar1Acf.confidenceBound95.toFixed(3)}); Periodic 1800 RPM vibration shows peaks every ${evidence.vibPeriodic.expectedPeriodSamples.toFixed(1)} samples.`;
      }
      if (invId === 'inv04') {
        return `AR(1) Welch PSD integrated power = ${evidence.corrPsd.totalIntegratedPower.toFixed(3)} V² vs White = ${evidence.whitePsd.totalIntegratedPower.toFixed(3)} V²; Wireless jammer peaks sharply at ${evidence.wirelessInt.welchPsd.peakFreq.toFixed(0)} Hz (${evidence.wirelessInt.welchPsd.peakPsdDb.toFixed(1)} dB/Hz).`;
      }
      return `${demoMod.toUpperCase()} @ 8.5 dB: BER = ${evidence.commHi.empiricalBer.toExponential(2)} (EVM ${evidence.commHi.constellationStats.rmsEvmPct.toFixed(1)}%) vs ${demoSnr.toFixed(1)} dB: BER = ${evidence.commLo.empiricalBer.toExponential(2)} (EVM ${evidence.commLo.constellationStats.rmsEvmPct.toFixed(1)}%).`;
    };

    const renderQaSlideBody = (invId: InvestigatorId): React.ReactNode => {
      const qa = INVESTIGATION_QA[invId];
      const liveSummary = getLiveEvidenceLine(invId);
      return (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                Main Investigation Question &amp; Direct Answer
              </span>
              <span className="text-[14px] font-mono font-semibold text-[#15803D]">
                {qa.expectedQuestions.length} Expected Questions Included
              </span>
            </div>
            <p className="text-[19px] sm:text-[21px] font-semibold text-[#172B4D] leading-snug">
              {qa.main.question}
            </p>
            <p className="text-[16px] sm:text-[17px] text-[#172B4D] leading-relaxed">
              <strong className="text-[#15803D]">Direct Answer: </strong>
              <FormattedMathText text={qa.main.directAnswer} />
            </p>
            <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3.5 py-2.5 text-[#172B4D] overflow-x-auto">
              <MathFormula tex={qa.main.formulaLatex} />
            </div>
            <div className="text-[15px] text-[#52647A]">
              <strong className="text-[#175CD3]">Live Simulation Evidence: </strong>
              {liveSummary}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[15px] font-semibold uppercase tracking-wider text-[#B45309]">
              All Expected Questions &amp; Answers (Investigation {invId.replace('inv', '')})
            </div>
            <div className="grid grid-cols-1 gap-3 max-h-[380px] overflow-y-auto pr-1">
              {qa.expectedQuestions.map((q, idx) => (
                <article
                  key={q.id}
                  className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2.5 text-[16px] leading-relaxed shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-mono">
                    <span className="font-semibold text-[#175CD3]">
                      Q{idx + 1} · {q.sourceType}
                    </span>
                    <span className="text-[#52647A]">{q.assignedApplication}</span>
                  </div>
                  <div className="text-[17px] sm:text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {q.question}
                  </div>
                  <p className="text-[#172B4D]">
                    <strong className="text-[#15803D]">Answer: </strong>
                    <FormattedMathText text={q.directAnswer} />
                  </p>
                  <p className="text-[#52647A]">
                    <strong className="text-[#175CD3]">Why &amp; How: </strong>
                    <FormattedMathText text={q.scientificReason} />
                  </p>
                  <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-2 overflow-x-auto text-[#172B4D]">
                    <MathFormula tex={q.formulaLatex} />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[15px] text-[#52647A]">
                    <div>
                      <strong className="text-[#175CD3]">App Evidence: </strong>
                      {q.evidenceDemonstrates}
                    </div>
                    <div>
                      <strong className="text-[#B45309]">Limits: </strong>
                      {q.limitations}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      );
    };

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
              <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-5 space-y-2 shadow-xs">
                <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                  Investigation Question
                </div>
                <p className="text-[20px] font-semibold text-[#172B4D] leading-snug">
                  {spec.investigationQuestion}
                </p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-5 space-y-2 shadow-xs">
                <div className="text-[14px] font-semibold uppercase tracking-wider text-[#52647A]">
                  Real-World Engineering Problem ({spec.applicationTitle})
                </div>
                <p className="text-[17px] text-[#172B4D] leading-relaxed">{spec.problemStatement}</p>
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-5 space-y-3.5 shadow-xs">
              <div className="text-[14px] font-semibold uppercase tracking-wider text-[#52647A]">
                Mathematical Equations &amp; Hypothesis
              </div>
              {spec.equations.map((eq) => (
                <div key={eq.label} className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-3.5 space-y-1">
                  <div className="text-[15px] font-semibold text-[#175CD3]">{eq.label}</div>
                  <div className="text-[15px] font-mono text-[#172B4D]">{eq.formula}</div>
                </div>
              ))}
              <p className="text-[16px] text-[#B45309] leading-relaxed pt-1">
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
              <div className="flex flex-wrap items-center gap-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] shadow-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#172B4D]">Distribution:</span>
                  {(['gaussian', 'uniform'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDemoInv1Dist(d)}
                      className={`px-3 py-1.5 rounded-md capitalize font-semibold border transition-colors ${
                        demoInv1Dist === d
                          ? 'bg-[#175CD3] text-[#FFFFFF] border-[#175CD3]'
                          : 'bg-[#F5F7FA] text-[#52647A] border-[#DCE3EB] hover:text-[#172B4D]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2.5">
                  <label htmlFor="pres-inv1-sigma" className="font-medium text-[#172B4D]">
                    Noise sigma:
                  </label>
                  <input
                    id="pres-inv1-sigma"
                    type="range"
                    min={0.05}
                    max={0.5}
                    step={0.05}
                    value={demoInv1Sigma}
                    onChange={(e) => setDemoInv1Sigma(Number(e.target.value))}
                    className="w-36 accent-[#175CD3]"
                  />
                  <span className="font-mono font-semibold text-[#175CD3] tabular-nums">
                    {demoInv1Sigma.toFixed(2)} mV
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <LineSeriesPlot
                  title={`Two ${demoInv1Dist === 'gaussian' ? 'Gaussian' : 'Uniform'} Realizations (Seed 101 vs Seed 202)`}
                  xLabel="Sample Index n"
                  yLabel="Amplitude"
                  height={210}
                  series={[
                    {
                      id: 'g1',
                      label: 'Seed 101',
                      color: '#175CD3',
                      points: evidence.g1.slice(0, 120).map((y, x) => ({ x, y })),
                    },
                    {
                      id: 'g2',
                      label: 'Seed 202',
                      color: '#B45309',
                      points: evidence.g2.slice(0, 120).map((y, x) => ({ x, y })),
                    },
                  ]}
                />
                <LineSeriesPlot
                  title={`Medical Sensor: Gaussian vs Uniform Noise (sigma = ${demoInv1Sigma.toFixed(2)} mV)`}
                  xLabel="Time (s)"
                  yLabel="Amplitude (mV)"
                  height={210}
                  series={[
                    {
                      id: 'ref',
                      label: 'Reference',
                      color: '#15803D',
                      points: evidence.medG.time
                        .slice(0, 160)
                        .map((x, i) => ({ x, y: evidence.medG.reference[i] })),
                    },
                    {
                      id: 'mg',
                      label: `Gaussian (RMSE ${evidence.medG.rmse.toFixed(3)})`,
                      color: '#175CD3',
                      points: evidence.medG.time
                        .slice(0, 160)
                        .map((x, i) => ({ x, y: evidence.medG.measured[i] })),
                    },
                    {
                      id: 'mu',
                      label: `Uniform (RMSE ${evidence.medU.rmse.toFixed(3)})`,
                      color: '#B45309',
                      dashed: true,
                      points: evidence.medU.time
                        .slice(0, 160)
                        .map((x, i) => ({ x, y: evidence.medU.measured[i] })),
                    },
                  ]}
                />
              </div>
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[17px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">Answer: </strong>
                Gaussian noise produces unbounded outlier tails while Uniform noise stays strictly within +/- sqrt(3)*sigma (+/- {(Math.sqrt(3) * demoInv1Sigma).toFixed(3)} mV here). Independent seeds draw distinct trajectories from the same ensemble distribution.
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
              <div className="flex flex-wrap items-center gap-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] shadow-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#172B4D]">Sample Size N:</span>
                  {([100, 1000, 10000] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setDemoInv2N(n)}
                      className={`px-3 py-1 rounded-md font-mono font-semibold border transition-colors ${
                        demoInv2N === n
                          ? 'bg-[#175CD3] text-[#FFFFFF] border-[#175CD3]'
                          : 'bg-[#F5F7FA] text-[#52647A] border-[#DCE3EB] hover:text-[#172B4D]'
                      }`}
                    >
                      {n.toLocaleString()}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#172B4D]">Fault Regime:</span>
                  {(
                    [
                      { id: 'step_change', label: 'Step +4°C' },
                      { id: 'unstable', label: 'Unstable Cycling' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setDemoInv2Regime(r.id)}
                      className={`px-3 py-1 rounded-md font-semibold border transition-colors ${
                        demoInv2Regime === r.id
                          ? 'bg-[#B45309] text-[#FFFFFF] border-[#B45309]'
                          : 'bg-[#F5F7FA] text-[#52647A] border-[#DCE3EB] hover:text-[#172B4D]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <HistogramPdfPlot
                  title={`Normalized Histogram vs Analytical PDF (N = ${demoInv2N.toLocaleString()})`}
                  xLabel="Temperature (°C)"
                  bins={evidence.histSample.bins}
                  pdfCurve={evidence.histSample.pdfCurve}
                  sampleMean={75.0}
                  theoreticalMean={75.0}
                  height={210}
                />
                <LineSeriesPlot
                  title={`Industrial Temperature: Stable vs ${demoInv2Regime === 'step_change' ? 'Step Change (+4 °C)' : 'Unstable Overheat'}`}
                  xLabel="Observation Index"
                  yLabel="Temperature (°C)"
                  height={210}
                  series={[
                    {
                      id: 'st',
                      label: `Stable (s^2=${evidence.tempStable.stats.unbiasedVariance.toFixed(2)})`,
                      color: '#175CD3',
                      points: evidence.tempStable.index
                        .slice(0, 300)
                        .map((x, i) => ({ x, y: evidence.tempStable.readings[i] })),
                    },
                    {
                      id: 'sc',
                      label: `${demoInv2Regime === 'step_change' ? 'Step' : 'Unstable'} (s^2=${evidence.tempFault.stats.unbiasedVariance.toFixed(2)})`,
                      color: '#B45309',
                      points: evidence.tempFault.index
                        .slice(0, 300)
                        .map((x, i) => ({ x, y: evidence.tempFault.readings[i] })),
                    },
                  ]}
                />
              </div>
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[17px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">Answer: </strong>
                Increasing N from 100 to 10,000 drops standard error by 10x (from{' '}
                {evidence.conv[0].theoreticalSE.toFixed(4)} to{' '}
                {evidence.conv[2].theoreticalSE.toFixed(4)} °C) and aligns empirical histograms tightly to the true PDF.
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
              <div className="flex flex-wrap items-center gap-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] shadow-xs">
                <label htmlFor="pres-ar1" className="font-medium text-[#172B4D]">
                  Interactive AR(1) a:
                </label>
                <input
                  id="pres-ar1"
                  type="range"
                  min={-0.9}
                  max={0.9}
                  step={0.05}
                  value={demoParam}
                  onChange={(e) => setDemoParam(Number(e.target.value))}
                  className="w-48 accent-[#175CD3]"
                />
                <span className="font-mono font-semibold text-[#175CD3]">
                  {demoParam.toFixed(2)} (Lag-1 rho = {evidence.ar1Acf.lag1Correlation.toFixed(3)})
                </span>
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
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[17px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">Answer: </strong>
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
              <div className="flex flex-wrap items-center gap-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] shadow-xs">
                <label htmlFor="pres-psd-a" className="font-medium text-[#172B4D]">
                  Interactive AR(1) a:
                </label>
                <input
                  id="pres-psd-a"
                  type="range"
                  min={-0.85}
                  max={0.85}
                  step={0.05}
                  value={demoParam}
                  onChange={(e) => setDemoParam(Number(e.target.value))}
                  className="w-48 accent-[#175CD3]"
                />
                <span className="font-mono font-semibold text-[#175CD3]">{demoParam.toFixed(2)}</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <LineSeriesPlot
                  title={`White vs AR(1) (a = ${demoParam.toFixed(2)}) Welch PSD`}
                  xLabel="Frequency (Hz)"
                  yLabel="PSD (dB/Hz)"
                  height={210}
                  series={[
                    {
                      id: 'c',
                      label: 'AR(1) Welch',
                      color: '#175CD3',
                      points: evidence.corrPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
                    },
                    {
                      id: 't',
                      label: 'Wiener-Khinchin',
                      color: '#15803D',
                      dashed: true,
                      points: evidence.corrPsd.points.map((p) => ({
                        x: p.freq,
                        y: p.theoreticalPsdDb ?? p.psdDb,
                      })),
                    },
                    {
                      id: 'w',
                      label: 'White Welch',
                      color: '#B45309',
                      points: evidence.whitePsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
                    },
                  ]}
                />
                <LineSeriesPlot
                  title="Wireless Receiver Multi-Tone Interference (220 Hz & 580 Hz)"
                  xLabel="Frequency (Hz)"
                  yLabel="PSD (dB/Hz)"
                  height={210}
                  series={[
                    {
                      id: 'rx',
                      label: `Peak ${evidence.wirelessInt.welchPsd.peakFreq.toFixed(0)} Hz`,
                      color: '#B45309',
                      points: evidence.wirelessInt.welchPsd.points.map((p) => ({
                        x: p.freq,
                        y: p.psdDb,
                      })),
                    },
                  ]}
                />
              </div>
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[17px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">Answer: </strong>
                Temporal correlation tilts spectral power according to the Wiener-Khinchin transform while conserving total variance. Welch averaging suppresses noise ripple so narrowband interferers stand out sharply.
              </div>
            </div>
          ),
        };
      } else {
        demoSlide = {
          id: 'inv05-demo',
          sectionLabel: `Investigation 05 · Live Evidence & Answer`,
          title: `${demoMod.toUpperCase()} Constellation Dispersion & Empirical BER Waterfall`,
          presenter: name,
          notes: spec.presenterNotes,
          body: (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] shadow-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#172B4D]">Modulation:</span>
                  {(['bpsk', 'qpsk'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDemoMod(m)}
                      className={`px-3 py-1 rounded-md uppercase font-semibold border transition-colors ${
                        demoMod === m
                          ? 'bg-[#175CD3] text-[#FFFFFF] border-[#175CD3]'
                          : 'bg-[#F5F7FA] text-[#52647A] border-[#DCE3EB] hover:text-[#172B4D]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2.5">
                  <label htmlFor="pres-snr" className="font-medium text-[#172B4D]">
                    Low-SNR Comparison (Eb/N0):
                  </label>
                  <input
                    id="pres-snr"
                    type="range"
                    min={0}
                    max={8}
                    step={0.5}
                    value={demoSnr}
                    onChange={(e) => setDemoSnr(Number(e.target.value))}
                    className="w-40 accent-[#B45309]"
                  />
                  <span className="font-mono font-semibold text-[#B45309]">
                    {demoSnr.toFixed(1)} dB (BER = {evidence.commLo.empiricalBer.toExponential(2)})
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <ConstellationPlot
                  title={`High SNR: 8.5 dB (BER ${evidence.commHi.empiricalBer.toExponential(1)})`}
                  points={evidence.commHi.constellation}
                  modulation={demoMod}
                  height={210}
                />
                <ConstellationPlot
                  title={`Low SNR: ${demoSnr.toFixed(1)} dB (BER ${evidence.commLo.empiricalBer.toExponential(2)})`}
                  points={evidence.commLo.constellation}
                  modulation={demoMod}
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
                    {
                      id: 'th',
                      label: 'Q(sqrt(2*Eb/N0))',
                      color: '#15803D',
                      dashed: true,
                      points: evidence.commLo.snrSweep.map((p) => ({
                        x: p.snrDb,
                        y: Math.max(p.theoreticalBer, 1e-6),
                      })),
                    },
                    {
                      id: 'em',
                      label: 'Simulated',
                      color: '#175CD3',
                      points: evidence.commLo.snrSweep.map((p) => ({
                        x: p.snrDb,
                        y: Math.max(p.empiricalBer, 1e-6),
                      })),
                    },
                  ]}
                />
              </div>
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[17px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">Answer: </strong>
                Gaussian noise expands constellation variance as N0/2, causing bit errors when symbols cross the decision boundary. Increasing Eb/N0 drives BER down exponentially along Q(sqrt(2*Eb/N0)).
              </div>
            </div>
          ),
        };
      }

      const qaSlide: SlideItem = {
        id: `${invId}-qa`,
        sectionLabel: `Investigation ${spec.number} · All Expected Questions & Answers`,
        title: `Questions & Direct Answers: ${spec.shortTitle}`,
        presenter: name,
        notes: [
          `Cover the Main Investigation Question and all ${INVESTIGATION_QA[invId].expectedQuestions.length} expected application & defense questions with equations and live simulation evidence.`,
          ...spec.presenterNotes,
        ],
        body: renderQaSlideBody(invId),
      };

      return [overviewSlide, demoSlide, qaSlide];
    };

    if (target.mode === 'investigator') {
      return buildInvestigatorSlides(target.investigatorId);
    }

    if (target.mode === 'unified_applications') {
      const p5Name = investigatorNames.inv05;
      const specById = Object.fromEntries(INVESTIGATORS.map((s) => [s.id, s])) as Record<
        InvestigatorId,
        (typeof INVESTIGATORS)[number]
      >;

      const unifiedSlides: SlideItem[] = [
        {
          id: 'u-intro',
          sectionLabel: 'Unified Project · Slide 01 · Five Application Areas',
          title: 'Five Engineering Application Pillars of Random Signal Analysis',
          presenter: `${p5Name} (Unified Capstone Lead)`,
          notes: [
            'Introduce all five real-world application areas side-by-side before walking through Investigators 01 through 05 in order.',
            'Emphasize clear ownership: each investigator owns distinct real-world systems that pass insights downstream into digital communications.',
          ],
          body: (
            <div className="space-y-4">
              <p className="text-[17px] text-[#52647A] leading-relaxed max-w-4xl">
                This unified pathway connects all five investigators’ real-world applications—from generating audio and sensor noise (Inv 01), characterizing image and measurement statistics (Inv 02), extracting audio/speech/vibration/video periodicity (Inv 03), isolating spectral power and wireless interference (Inv 04), to transmitting audio, image, and video reliably over noisy digital channels (Inv 05).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {INVESTIGATORS.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 shadow-xs"
                  >
                    <div className="text-[14px] font-mono font-semibold text-[#175CD3]">
                      Inv {inv.number} · {investigatorNames[inv.id]}
                    </div>
                    <div className="text-[16px] font-semibold text-[#172B4D] leading-snug">
                      {inv.shortTitle}
                    </div>
                    <ul className="space-y-1.5 text-[14px] text-[#52647A] list-disc pl-4 leading-relaxed">
                      {inv.assignedApplications.map((app) => (
                        <li key={app}>{app}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ),
        },
        {
          id: 'u-inv01',
          sectionLabel: 'Unified Project · Slide 02 · Investigation 01 Applications',
          title: '01. Audio Generation, Electronic Noise & Sensor Disturbances',
          presenter: `${p5Name} (presenting ${investigatorNames.inv01}’s App Area)`,
          notes: [
            'Connect each Inv 01 application (audio/speech synthesis, electronic/sensor thermal noise, measurement disturbances) back to the Inv 01 investigation question.',
            'Point to the plot: equal variance sigma still produces unbounded outliers under Gaussian noise vs hard ±sqrt(3)·sigma ceilings under Uniform noise.',
          ],
          body: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-3.5">
                <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-4 space-y-1.5 shadow-xs">
                  <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                    Connected Investigation Question (Inv 01)
                  </div>
                  <p className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {specById.inv01.investigationQuestion}
                  </p>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 text-[16px] text-[#52647A] shadow-xs">
                  <div className="font-semibold text-[#172B4D]">Assigned Real-World Applications</div>
                  <ul className="space-y-2 list-disc pl-5">
                    <li>
                      <strong className="text-[#175CD3]">Audio &amp; speech-like synthesis:</strong> Formant vocal pulses &amp; musical harmonics mixed with controlled noise.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Electronic &amp; sensor noise:</strong> Thermal Gaussian spikes vs. bounded Uniform quantization error.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Measurement disturbances:</strong> Offset bias + correlated environmental drift on synthetic sensor baselines.
                    </li>
                  </ul>
                </div>
              </div>
              <LineSeriesPlot
                title={`Sensor Disturbance Comparison (sigma = ${demoInv1Sigma.toFixed(2)} mV)`}
                xLabel="Time (s)"
                yLabel="Amplitude (mV)"
                height={230}
                series={[
                  {
                    id: 'u1-ref',
                    label: 'Reference',
                    color: '#15803D',
                    points: evidence.medG.time.slice(0, 150).map((x, i) => ({ x, y: evidence.medG.reference[i] })),
                  },
                  {
                    id: 'u1-g',
                    label: `Gaussian (RMSE ${evidence.medG.rmse.toFixed(3)})`,
                    color: '#175CD3',
                    points: evidence.medG.time.slice(0, 150).map((x, i) => ({ x, y: evidence.medG.measured[i] })),
                  },
                  {
                    id: 'u1-u',
                    label: `Uniform (RMSE ${evidence.medU.rmse.toFixed(3)})`,
                    color: '#B45309',
                    dashed: true,
                    points: evidence.medU.time.slice(0, 150).map((x, i) => ({ x, y: evidence.medU.measured[i] })),
                  },
                ]}
              />
            </div>
          ),
        },
        {
          id: 'u-inv01-qa',
          sectionLabel: 'Unified Project · Slide 02B · Inv 01 Questions & Answers',
          title: '01. Full Q&A & Evidence: Signal Generation & Realization Variability',
          presenter: `${p5Name} (presenting ${investigatorNames.inv01}’s Full Q&A)`,
          notes: [
            'Present Investigator 01’s main question, direct answer, and all 13 expected questions covering sensor noise and audio/speech generation.',
          ],
          body: renderQaSlideBody('inv01'),
        },
        {
          id: 'u-inv02',
          sectionLabel: 'Unified Project · Slide 03 · Investigation 02 Applications',
          title: '02. Image Noise, Camera Sensors & Measurement Statistics',
          presenter: `${p5Name} (presenting ${investigatorNames.inv02}’s App Area)`,
          notes: [
            'Connect Inv 02 applications (camera sensor noise, noisy image histograms/PSNR/SNR, industrial measurement characterization) to sample-size convergence.',
            'Highlight why pixel MSE, RMSE, PSNR, and PDF histograms reveal noise statistics invisible to a single glance.',
          ],
          body: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-3.5">
                <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-4 space-y-1.5 shadow-xs">
                  <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                    Connected Investigation Question (Inv 02)
                  </div>
                  <p className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {specById.inv02.investigationQuestion}
                  </p>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 text-[16px] text-[#52647A] shadow-xs">
                  <div className="font-semibold text-[#172B4D]">Assigned Real-World Applications</div>
                  <ul className="space-y-2 list-disc pl-5">
                    <li>
                      <strong className="text-[#175CD3]">Image &amp; camera sensor noise:</strong> Compare unbounded Gaussian sensor grain vs. bounded Uniform quantization across RGB frames.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Statistical analysis of noisy images:</strong> Pixel PDF histograms plus MSE, RMSE, PSNR, and SNR quality readouts.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Measurement noise characterization:</strong> Track 1/sqrt(N) averaging gains while flagging non-stationary drift.
                    </li>
                  </ul>
                </div>
              </div>
              <HistogramPdfPlot
                title={`Normalized Histogram Convergence (N = ${demoInv2N.toLocaleString()})`}
                xLabel="Measured Amplitude"
                bins={evidence.histSample.bins}
                pdfCurve={evidence.histSample.pdfCurve}
                sampleMean={75.0}
                theoreticalMean={75.0}
                height={230}
              />
            </div>
          ),
        },
        {
          id: 'u-inv02-qa',
          sectionLabel: 'Unified Project · Slide 03B · Inv 02 Questions & Answers',
          title: '02. Full Q&A & Evidence: Statistical Properties & Image Noise',
          presenter: `${p5Name} (presenting ${investigatorNames.inv02}’s Full Q&A)`,
          notes: [
            'Present Investigator 02’s main question, direct answer, and all 13 expected questions covering 1/sqrt(N) convergence, temperature monitoring, and noisy images.',
          ],
          body: renderQaSlideBody('inv02'),
        },
        {
          id: 'u-inv03',
          sectionLabel: 'Unified Project · Slide 04 · Investigation 03 Applications',
          title: '03. Audio Pitch, Speech, Vibration & Video Temporal Patterns',
          presenter: `${p5Name} (presenting ${investigatorNames.inv03}’s App Area)`,
          notes: [
            'Connect Inv 03 applications (audio pitch, speech voiced/unvoiced separation, machine vibration RPM, video temporal ROI cycles) to the correlation/ACF question.',
            'Show how repeating peaks at k_p exceed ±1.96/√N to extract physical pitch or rotation speed while AR(1) noise decays monotonically.',
          ],
          body: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-3.5">
                <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-4 space-y-1.5 shadow-xs">
                  <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                    Connected Investigation Question (Inv 03)
                  </div>
                  <p className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {specById.inv03.investigationQuestion}
                  </p>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 text-[16px] text-[#52647A] shadow-xs">
                  <div className="font-semibold text-[#172B4D]">Assigned Real-World Applications</div>
                  <ul className="space-y-2 list-disc pl-5">
                    <li>
                      <strong className="text-[#175CD3]">Audio pitch &amp; speech analysis:</strong> Separate voiced harmonics (f₀ = fs/k_p) from white hiss or chirps.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Machine vibration detection:</strong> Extract shaft rotation cadence hidden beneath shop-floor noise.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Video temporal patterns:</strong> Uncover cyclic rotor/beacon motion (fps/k_p) vs. AR(1) lighting drift.
                    </li>
                  </ul>
                </div>
              </div>
              <AutocorrelationStemPlot
                title="Periodic Vibration ACF vs. +/- 1.96/sqrt(N) Noise Threshold"
                lags={evidence.vibPeriodic.acf.lags}
                normalized={evidence.vibPeriodic.acf.normalized}
                theoreticalNormalized={evidence.vibPeriodic.acf.theoreticalNormalized}
                confidenceBound95={evidence.vibPeriodic.acf.confidenceBound95}
                height={230}
              />
            </div>
          ),
        },
        {
          id: 'u-inv03-qa',
          sectionLabel: 'Unified Project · Slide 04B · Inv 03 Questions & Answers',
          title: '03. Full Q&A & Evidence: Autocorrelation & Temporal Dependence',
          presenter: `${p5Name} (presenting ${investigatorNames.inv03}’s Full Q&A)`,
          notes: [
            'Present Investigator 03’s main question, direct answer, and all 17 expected questions covering AR(1) memory, vibration RPM, audio pitch, and video periodicity.',
          ],
          body: renderQaSlideBody('inv03'),
        },
        {
          id: 'u-inv04',
          sectionLabel: 'Unified Project · Slide 05 · Investigation 04 Applications',
          title: '04. Audio, Interference & Sensor Frequency Analysis (Welch PSD)',
          presenter: `${p5Name} (presenting ${investigatorNames.inv04}’s App Area)`,
          notes: [
            'Connect Inv 04 applications (audio frequency/spectrograms, unwanted hum detection, wireless interference, sensor PSD) to Wiener-Khinchin shaping.',
            'Explain why Hann-windowed Welch averaging lowers variance while preserving Parseval power so narrowband interferers stand out.',
          ],
          body: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-3.5">
                <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-4 space-y-1.5 shadow-xs">
                  <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                    Connected Investigation Question (Inv 04)
                  </div>
                  <p className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {specById.inv04.investigationQuestion}
                  </p>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 text-[16px] text-[#52647A] shadow-xs">
                  <div className="font-semibold text-[#172B4D]">Assigned Real-World Applications</div>
                  <ul className="space-y-2 list-disc pl-5">
                    <li>
                      <strong className="text-[#175CD3]">Audio frequency &amp; unwanted tones:</strong> STFT spectrograms and Welch PSD isolate harmonic bands &amp; hums.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Wireless interference analysis:</strong> Separate broadband colored noise floors from narrowband RF jammers.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Sensor frequency analysis:</strong> Parseval power audit across resonant structural modes and drift bands.
                    </li>
                  </ul>
                </div>
              </div>
              <LineSeriesPlot
                title="Wireless Interference & Colored Noise Welch PSD (220 Hz & 580 Hz)"
                xLabel="Frequency (Hz)"
                yLabel="PSD (dB/Hz)"
                height={230}
                series={[
                  {
                    id: 'u4-int',
                    label: `Interference Peak ${evidence.wirelessInt.welchPsd.peakFreq.toFixed(0)} Hz`,
                    color: '#B45309',
                    points: evidence.wirelessInt.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
                  },
                ]}
              />
            </div>
          ),
        },
        {
          id: 'u-inv04-qa',
          sectionLabel: 'Unified Project · Slide 05B · Inv 04 Questions & Answers',
          title: '04. Full Q&A & Evidence: Power Spectral Density & Interference',
          presenter: `${p5Name} (presenting ${investigatorNames.inv04}’s Full Q&A)`,
          notes: [
            'Present Investigator 04’s main question, direct answer, and all 18 expected questions covering Wiener-Khinchin, Welch PSD, Hann windowing, STFT audio, and sensor hum.',
          ],
          body: renderQaSlideBody('inv04'),
        },
        {
          id: 'u-inv05',
          sectionLabel: 'Unified Project · Slide 06 · Investigation 05 Applications',
          title: '05. Audio, Image, Video & Digital Link Transmission Over AWGN',
          presenter: `${p5Name} (presenting Own Capstone Apps)`,
          notes: [
            'Connect Inv 05 applications (audio PCM transmission, image reconstruction, video streaming, BPSK/QPSK wireless comm) to Q(sqrt(2·Eb/N0)).',
            'Emphasize why MSB flips cause loud PCM clicks in audio and bright RGB speckles in images/video at low SNR, while Gray-QPSK doubles throughput.',
          ],
          body: (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-3.5">
                <div className="bg-[#FFFFFF] border border-[#175CD3]/35 rounded-lg p-4 space-y-1.5 shadow-xs">
                  <div className="text-[14px] font-semibold uppercase tracking-wider text-[#175CD3]">
                    Connected Investigation Question (Inv 05)
                  </div>
                  <p className="text-[18px] font-semibold text-[#172B4D] leading-snug">
                    {specById.inv05.investigationQuestion}
                  </p>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 text-[16px] text-[#52647A] shadow-xs">
                  <div className="font-semibold text-[#172B4D]">Assigned Real-World Applications</div>
                  <ul className="space-y-2 list-disc pl-5">
                    <li>
                      <strong className="text-[#175CD3]">Audio PCM transmission:</strong> 16-bit audio words over AWGN showing MSB clicks vs. clean playback.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Image &amp; video transmission:</strong> 24-bpp RGB payloads showing PSNR drop from MSB speckles.
                    </li>
                    <li>
                      <strong className="text-[#175CD3]">Wireless digital communication:</strong> BPSK vs. Gray-QPSK constellations and BER waterfall curves.
                    </li>
                  </ul>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConstellationPlot
                  title={`Clean Margin: 8.5 dB (BER ${evidence.commHi.empiricalBer.toExponential(1)})`}
                  points={evidence.commHi.constellation}
                  modulation={demoMod}
                  height={230}
                />
                <ConstellationPlot
                  title={`Noisy Channel: ${demoSnr.toFixed(1)} dB (BER ${evidence.commLo.empiricalBer.toExponential(2)})`}
                  points={evidence.commLo.constellation}
                  modulation={demoMod}
                  height={230}
                />
              </div>
            </div>
          ),
        },
        {
          id: 'u-inv05-qa',
          sectionLabel: 'Unified Project · Slide 06B · Inv 05 Questions & Answers',
          title: '05. Full Q&A & Evidence: Digital Communication Over AWGN',
          presenter: `${p5Name} (presenting Own Capstone Full Q&A)`,
          notes: [
            'Present Investigator 05’s main question, direct answer, and all 21 expected questions covering BPSK/QPSK BER, image speckles, video PSNR jitter, and PCM audio pops.',
          ],
          body: renderQaSlideBody('inv05'),
        },
        {
          id: 'u-synergy',
          sectionLabel: 'Unified Project · Slide 07 · Complementary Workflow',
          title: 'How the Five Investigations Work Together as One Connected System',
          presenter: `${p5Name} (System Integration)`,
          notes: [
            'Walk left-to-right across the five-step pipeline so the audience sees how each investigator feeds the next.',
            'For example, an audio/sensor signal generated in Inv 01 is calibrated in Inv 02, pitch/period checked in Inv 03, interference cleaned via Inv 04 PSD, and finally transmitted wirelessly in Inv 05.',
          ],
          body: (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {[
                  {
                    step: 'Inv 01',
                    role: 'Model Source & Noise',
                    bridge: 'Defines clean audio/sensor waveforms and realistic Gaussian or Uniform noise perturbations.',
                  },
                  {
                    step: 'Inv 02',
                    role: 'Validate Quality & Moments',
                    bridge: 'Quantifies amplitude PDFs, MSE, RMSE, PSNR, SNR, and how N controls measurement precision.',
                  },
                  {
                    step: 'Inv 03',
                    role: 'Extract Time Memory',
                    bridge: 'Uses R[k] to uncover speech pitch, shaft RPM, or video cycles hidden beneath AR(1) drift.',
                  },
                  {
                    step: 'Inv 04',
                    role: 'Map Spectral Power',
                    bridge: 'Applies Wiener-Khinchin & Welch PSD to pinpoint unwanted tones, hums, and RF jamming power.',
                  },
                  {
                    step: 'Inv 05',
                    role: 'Protect Digital Links',
                    bridge: 'Combines source/noise stats with Eb/N0 budgets to deliver audio, images, and video reliably.',
                  },
                ].map((stage) => (
                  <div
                    key={stage.step}
                    className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 space-y-2 shadow-xs"
                  >
                    <div className="text-[14px] font-mono font-semibold text-[#175CD3]">{stage.step}</div>
                    <div className="text-[17px] font-semibold text-[#172B4D]">{stage.role}</div>
                    <p className="text-[15px] text-[#52647A] leading-relaxed">{stage.bridge}</p>
                  </div>
                ))}
              </div>
              <div className="bg-[#EFF6FF] border border-[#175CD3]/30 rounded-lg p-4 text-[16px] text-[#172B4D] leading-relaxed">
                <strong className="text-[#175CD3]">End-to-End Example: </strong>
                A field acoustic sensor generates speech plus thermal disturbance (Inv 01), logs baseline SNR and distribution bounds (Inv 02), detects fundamental pitch or machine rumble in time-lag correlation (Inv 03), isolates 60 Hz hum or narrowband RF interference in Welch PSD (Inv 04), and modulates the clean bitstream via Gray-QPSK with sufficient Eb/N0 margin so audio, images, and video arrive without MSB distortion (Inv 05).
              </div>
            </div>
          ),
        },
        {
          id: 'u-importance',
          sectionLabel: 'Unified Project · Slide 08 · Unified Engineering Conclusion',
          title: UNIFIED_CONCLUSION_SPEC.title,
          presenter: `${p5Name} (Capstone Conclusion)`,
          notes: [
            'Deliver the unified conclusion connecting all five investigations from signal generation through AWGN digital communications.',
            'Invite questions covering any of the five main questions or 82 expected questions.',
          ],
          body: (
            <div className="space-y-4">
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-4 text-[16px] sm:text-[17px] text-[#172B4D] leading-relaxed">
                {UNIFIED_CONCLUSION_SPEC.summary}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {UNIFIED_CONCLUSION_SPEC.pipelineSteps.map((step) => (
                  <div
                    key={step.investigatorId}
                    className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2 shadow-xs"
                  >
                    <div className="text-[15px] font-semibold text-[#175CD3]">{step.stage}</div>
                    <p className="text-[14px] text-[#52647A] leading-relaxed">{step.takeaway}</p>
                    <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-2.5 py-1.5 overflow-x-auto text-[#172B4D]">
                      <MathFormula tex={step.formulaLatex} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {UNIFIED_CONCLUSION_SPEC.crossCuttingInsights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg p-4 text-[15px] text-[#172B4D] leading-relaxed shadow-xs"
                  >
                    <strong className="text-[#175CD3]">Unified Principle {idx + 1}: </strong>
                    {insight}
                  </div>
                ))}
              </div>
            </div>
          ),
        },
        {
          id: 'u-coverage',
          sectionLabel: 'Unified Project · Slide 09 · Question-to-Answer Audit',
          title: 'Complete Question Coverage Checklist (All 5 Main + 82 Expected)',
          presenter: `${p5Name} (Coverage Verification)`,
          notes: [
            'Verify 100% question-to-answer coverage across Investigators 01 through 05.',
          ],
          body: <QuestionCoverageChecklist />,
        },
      ];

      return unifiedSlides;
    }

    // Unified 15-slide Group Presentation (3 intro + 10 inv + 2 closing)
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
            <p className="text-[20px] text-[#52647A] max-w-4xl leading-relaxed">
              Interactive Simulation and Real-World Applications of Random Signals—bridging stochastic theory, numerical DSP experiments, and engineering diagnostics.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
              {INVESTIGATORS.map((inv) => (
                <div
                  key={inv.id}
                  className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-1.5 shadow-xs"
                >
                  <div className="text-[14px] font-mono font-semibold text-[#175CD3]">Inv {inv.number}</div>
                  <div className="text-[17px] font-semibold text-[#172B4D]">
                    {investigatorNames[inv.id]}
                  </div>
                  <div className="text-[15px] text-[#52647A] leading-snug">{inv.shortTitle}</div>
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
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
            {[
              {
                s: '01',
                t: 'PDF & Seeds',
                d: 'Gaussian vs Uniform distribution shape & realization independence',
              },
              {
                s: '02',
                t: 'Moments & N',
                d: '1/sqrt(N) mean precision & Bessel-corrected variance',
              },
              {
                s: '03',
                t: 'Time Memory',
                d: 'AR(1) autocorrelation rho[k] = a^|k| & periodic detection',
              },
              {
                s: '04',
                t: 'Spectral Power',
                d: 'Welch PSD & Wiener-Khinchin frequency shaping',
              },
              {
                s: '05',
                t: 'Link BER',
                d: 'BPSK/QPSK reliability under AWGN noise variance',
              },
            ].map((item) => (
              <div
                key={item.s}
                className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-2 shadow-xs"
              >
                <div className="text-[14px] font-mono font-semibold text-[#175CD3]">Stage {item.s}</div>
                <div className="text-[18px] font-semibold text-[#172B4D]">{item.t}</div>
                <p className="text-[15px] text-[#52647A] leading-relaxed">{item.d}</p>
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
              {
                l: 'Sample Mean & Unbiased Variance',
                eq: 'x_bar = (1/N) sum(x[n]),   s^2 = (1/(N-1)) sum((x[n]-x_bar)^2)',
              },
              {
                l: 'AR(1) Process & Normalized ACF',
                eq: 'x[n] = a*x[n-1] + w[n],   rho[k] = a^|k|,   95% Bound = +/- 1.96/sqrt(N)',
              },
              {
                l: 'Wiener-Khinchin & Welch PSD',
                eq: 'S_xx(f) = F{R_xx[k]},   integral_0^{fs/2} P_hat(f) df = sigma_x^2',
              },
              {
                l: 'AWGN BPSK / Gray-QPSK BER',
                eq: 'sigma^2 = N0/2 = 1/(2*Eb/N0),   P_b = Q(sqrt(2*Eb/N0))',
              },
            ].map((m) => (
              <div
                key={m.l}
                className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 space-y-2 shadow-xs"
              >
                <div className="text-[16px] font-semibold text-[#175CD3]">{m.l}</div>
                <div className="text-[15px] font-mono text-[#172B4D] break-words">{m.eq}</div>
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
        notes: ['Summarize the mathematical thread uniting all five investigations.'],
        body: (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              '1. Matched mean & variance do not imply identical extremes: Gaussian tails exceed Uniform +/- sqrt(3)*sigma bounds.',
              '2. Increasing N improves stationary estimation accuracy as 1/sqrt(N), but drift/step changes require sliding windows.',
              '3. Autocorrelation quantifies AR(1) memory and extracts periodic shaft speeds, while white-noise lags stay within +/- 1.96/sqrt(N).',
              '4. Wiener-Khinchin duality links temporal correlation directly to Welch PSD tilt, isolating interference peaks; AWGN variance sets BPSK/QPSK BER via Q(sqrt(2*Eb/N0)).',
            ].map((pt, i) => (
              <div
                key={i}
                className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 text-[17px] text-[#172B4D] leading-relaxed shadow-xs"
              >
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
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 space-y-2.5 shadow-xs">
              <div className="text-[15px] font-semibold uppercase tracking-wider text-[#B45309]">
                Key Model Assumptions &amp; Safeguards
              </div>
              <ul className="space-y-2 text-[16px] text-[#52647A] list-disc pl-5 leading-relaxed">
                <li>
                  Medical sensor model uses synthetic non-clinical waveforms strictly for measurement uncertainty analysis.
                </li>
                <li>
                  Autocorrelation surfaces periodic repetition periods but does not diagnose mechanical faults in isolation.
                </li>
                <li>
                  Welch PSD segment length balances frequency resolution against chi-squared periodogram variance.
                </li>
              </ul>
            </div>
            <div className="bg-[#EFF6FF] border border-[#175CD3]/35 rounded-xl p-5 space-y-2.5">
              <div className="text-[15px] font-semibold uppercase tracking-wider text-[#175CD3]">
                Final Engineering Conclusion
              </div>
              <p className="text-[17px] text-[#172B4D] leading-relaxed">
                Every stochastic simulation in this laboratory confirms analytical probability theory within finite-sample bounds—and demonstrates how probability density, correlation, spectral shaping, and SNR directly govern real-world sensor and communication reliability.
              </p>
            </div>
          </div>
        ),
      },
    ];

    return [...introSlides, ...invSlides, ...closingSlides];
  }, [target, investigatorNames, evidence, demoInv1Dist, demoInv1Sigma, demoInv2N, demoInv2Regime, demoParam, demoSnr, demoMod]);

  const clampedIdx = Math.min(slideIdx, slides.length - 1);
  const current = slides[clampedIdx];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isFormField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (isFormField) return;
      if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
      if (e.key === 'n' || e.key === 'N') setShowNotes((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, slides.length]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Laboratory Presentation Mode"
      className="fixed inset-0 z-50 bg-[#F5F7FA] text-[#172B4D] flex flex-col"
    >
      {/* Top Bar */}
      <div className="border-b border-[#DCE3EB] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[16px] min-w-0">
          <span className="font-semibold text-[#175CD3] whitespace-nowrap">Presentation Mode</span>
          <span aria-hidden="true" className="text-[#DCE3EB] hidden sm:inline">
            ·
          </span>
          <span className="text-[#172B4D] font-medium truncate max-w-[260px] sm:max-w-none">
            {current.sectionLabel}
          </span>
          <span aria-hidden="true" className="text-[#DCE3EB] hidden md:inline">
            ·
          </span>
          <span className="font-mono text-[15px] text-[#52647A] hidden md:inline">
            Presenter: {current.presenter}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label htmlFor="presentation-slide-jump" className="sr-only">
            Jump to Slide
          </label>
          <select
            id="presentation-slide-jump"
            value={clampedIdx}
            onChange={(e) => setSlideIdx(Number(e.target.value))}
            className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg px-3 py-1.5 text-[16px] text-[#172B4D] max-w-[230px]"
          >
            {slides.map((s, idx) => (
              <option key={s.id} value={idx}>
                {idx + 1}. {s.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[16px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg hover:bg-[#F5F7FA] whitespace-nowrap"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            {showNotes ? 'Hide Notes' : 'Show Notes'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Presentation Mode"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[16px] font-semibold bg-[#F5F7FA] text-[#172B4D] border border-[#DCE3EB] rounded-lg hover:bg-[#DCE3EB]/50 whitespace-nowrap"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            Exit
          </button>
        </div>
      </div>

      {/* Main Slide Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-12 py-6 max-w-6xl w-full mx-auto space-y-5">
        <h2 className="text-[26px] sm:text-[32px] font-semibold text-[#172B4D] leading-tight">{current.title}</h2>
        <div>{current.body}</div>

        {showNotes && (
          <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 space-y-2 shadow-xs">
            <div className="text-[15px] font-semibold uppercase tracking-wider text-[#B45309]">
              Presenter Speaking Notes ({current.presenter})
            </div>
            <ul className="space-y-1.5 text-[16px] text-[#52647A] list-disc pl-5 leading-relaxed">
              {current.notes.map((n, idx) => (
                <li key={idx}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="border-t border-[#DCE3EB] px-4 sm:px-6 py-3.5 bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={clampedIdx === 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold rounded-lg border border-[#DCE3EB] bg-[#FFFFFF] text-[#172B4D] disabled:opacity-40 hover:bg-[#F5F7FA] whitespace-nowrap"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          Previous Slide
        </button>

        <div className="flex items-center gap-3 text-[15px] font-mono tabular-nums text-[#52647A]">
          <span>
            Slide {clampedIdx + 1} / {slides.length}
          </span>
          <span className="hidden md:inline text-[14px] font-sans text-[#52647A]">
            Keys: ← / → navigate · N notes · Esc exit
          </span>
        </div>

        <button
          type="button"
          disabled={clampedIdx === slides.length - 1}
          onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold rounded-lg bg-[#175CD3] text-[#FFFFFF] disabled:opacity-40 hover:bg-[#154BB0] whitespace-nowrap"
        >
          Next Slide
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
