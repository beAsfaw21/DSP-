import React, { useMemo, useState } from 'react';
import { ArrowRight, Presentation } from 'lucide-react';
import { INVESTIGATORS, InvestigatorId, RouteId } from '../../data/investigators';
import {
  computeAutocorrelation,
  computeNormalizedHistogram,
  computeStatistics,
  computeWelchPsd,
  generateAR1Signal,
  runDigitalCommSimulation,
} from '../../dsp';
import {
  AutocorrelationStemPlot,
  HistogramPdfPlot,
  LineSeriesPlot,
} from '../plots/ScientificPlot';
import { INVESTIGATION_QA, UNIFIED_CONCLUSION_SPEC } from '../../data/investigationQA';
import { MainAndExpectedQaPanel } from '../engineering/MainAndExpectedQaPanel';
import { QuestionCoverageChecklist } from '../engineering/QuestionCoverageChecklist';

interface NavProps {
  investigatorNames: Record<InvestigatorId, string>;
  onNavigate: (route: RouteId) => void;
  onOpenGroupPresentation: () => void;
  onOpenUnifiedPresentation?: () => void;
}

const FOCUSED_INVESTIGATOR_LABELS: Record<InvestigatorId, string> = {
  inv01: 'Random Signal Generation',
  inv02: 'Probability Distributions and Statistical Properties',
  inv03: 'Autocorrelation Analysis',
  inv04: 'Power Spectral Density',
  inv05: 'Digital Communication Under Random Noise',
};

const DEFAULT_APPLICATION_LABELS: Record<InvestigatorId, string> = {
  inv01: 'Generate Noise and Listen to It',
  inv02: 'Add Noise to a Photograph',
  inv03: 'Detect Musical Pitch Using Autocorrelation',
  inv04: 'Identify Unwanted Sound Frequencies Using PSD',
  inv05: 'Send and Reconstruct an Image Through a Noisy Channel',
};

export const OverviewDashboard: React.FC<NavProps> = ({
  investigatorNames,
  onNavigate,
  onOpenGroupPresentation,
  onOpenUnifiedPresentation,
}) => {
  return (
    <div className="space-y-8 pb-12">
      {/* Focused Application & Investigation Overview */}
      <section className="lab-grid-surface border border-[#DCE3EB] rounded-xl p-6 lg:p-8 space-y-4 shadow-xs">
        <div className="text-[16px] text-[#175CD3] font-mono font-semibold">
          Random Signal Analysis · Five Interactive Engineering Investigations
        </div>
        <h1 className="text-[30px] sm:text-[36px] font-bold tracking-tight text-[#172B4D] leading-tight">
          Random Signal Analysis Laboratory
        </h1>
        <p className="text-[18px] text-[#52647A] leading-[1.65] max-w-4xl">
          Select any investigator to launch its assigned real-world interactive simulation directly,
          alongside complete investigation Q&amp;As, theory, results analysis, and technical defense.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('inv01')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[17px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            Open Investigator 1
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('comparison')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[17px] font-semibold bg-[#FFFFFF] text-[#175CD3] border border-[#175CD3]/35 rounded-md hover:bg-[#EFF6FF] transition-colors whitespace-nowrap shrink-0"
          >
            Coupled Cross-Domain Simulation
          </button>
          <button
            type="button"
            onClick={onOpenGroupPresentation}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[17px] font-semibold bg-[#FFFFFF] text-[#172B4D] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
          >
            <Presentation className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
            Present Group
          </button>
          {onOpenUnifiedPresentation && (
            <button
              type="button"
              onClick={onOpenUnifiedPresentation}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[17px] font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#15803D]/35 rounded-md hover:bg-[#DCFCE7] transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              Present Unified Project (All 5)
            </button>
          )}
        </div>
      </section>

      {/* Five Investigators & Assigned Real-World Applications */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[24px] font-semibold text-[#172B4D]">
            Five Investigations &amp; Real-World Applications
          </h2>
          <span className="text-[16px] text-[#52647A]">
            Selecting any investigator opens its primary application immediately
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {INVESTIGATORS.map((inv) => {
            const name = investigatorNames[inv.id];
            return (
              <article
                key={inv.id}
                className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 flex flex-col justify-between gap-4 shadow-xs hover:border-[#175CD3]/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="text-[16px] font-mono font-semibold text-[#175CD3]">
                    Investigator {inv.number} · {name}
                  </div>
                  <h3 className="text-[21px] font-semibold text-[#172B4D] leading-snug">
                    {FOCUSED_INVESTIGATOR_LABELS[inv.id]}
                  </h3>
                  <p className="text-[17px] text-[#172B4D] leading-[1.6]">
                    {inv.investigationQuestion}
                  </p>
                  <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3 text-[16px] text-[#52647A] space-y-2">
                    <div className="text-[#15803D] font-semibold">
                      Default App: {DEFAULT_APPLICATION_LABELS[inv.id]}
                    </div>
                    <ul className="space-y-1 text-[16px] text-[#52647A] list-disc pl-5 leading-relaxed">
                      {inv.assignedApplications.map((app) => (
                        <li key={app}>{app}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#DCE3EB] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(inv.id)}
                    className="inline-flex items-center gap-2 text-[17px] font-semibold text-[#175CD3] hover:text-[#144EB8] transition-colors"
                  >
                    Open Application
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {inv.id === 'inv05' && onOpenUnifiedPresentation && (
                    <button
                      type="button"
                      onClick={onOpenUnifiedPresentation}
                      className="text-[16px] font-semibold text-[#15803D] hover:underline transition-colors"
                    >
                      Unified Deck →
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const ResultsComparisonView: React.FC = () => {
  const [sharedA, setSharedA] = useState(0.75);
  const [sharedSnrDb, setSharedSnrDb] = useState(6.0);

  const coupled = useMemo(() => {
    const n = 2048;
    const fs = 1000;
    const innovVar = 1 - sharedA * sharedA;
    const sig = generateAR1Signal({
      length: n,
      a: sharedA,
      innovationVariance: innovVar,
      seed: 1200,
      steadyStateInit: true,
    });
    const stats = computeStatistics(sig);
    const hist = computeNormalizedHistogram(sig, 24, 'gaussian', 0, 1.0);
    const acf = computeAutocorrelation(sig, 30, 'biased', sharedA);
    const psd = computeWelchPsd(sig, fs, 256, 0.5, { a: sharedA, innovationVariance: innovVar });
    const comm = runDigitalCommSimulation({
      modulation: 'bpsk',
      numBits: 3000,
      snrDb: sharedSnrDb,
      seed: 1200,
    });
    return { sig, stats, hist, acf, psd, comm };
  }, [sharedA, sharedSnrDb]);

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-[#DCE3EB] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-4xl">
          <div className="text-[16px] font-mono font-semibold text-[#175CD3]">
            Cross-Investigation Synthesis
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#172B4D]">
            Coupled Results Comparison
          </h1>
          <p className="text-[18px] text-[#52647A] leading-[1.6]">
            Adjust temporal correlation <span className="font-mono font-semibold text-[#175CD3]">a</span> and
            channel <span className="font-mono font-semibold text-[#B45309]">Eb/N0</span> simultaneously to verify
            how probability distribution, autocorrelation, PSD, and digital link BER interact.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSharedA(0.75);
            setSharedSnrDb(6.0);
          }}
          className="px-4 py-2 text-[17px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] hover:bg-[#F5F7FA] whitespace-nowrap"
        >
          Restore Defaults
        </button>
      </header>

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div className="flex justify-between gap-3 items-baseline">
            <label htmlFor="cmp-a" className="text-[17px] text-[#172B4D] font-semibold">
              Coupled AR(1) Temporal Correlation (a) — Variance held at 1.0
            </label>
            <span className="font-mono text-[17px] font-semibold tabular-nums text-[#175CD3]">
              {sharedA.toFixed(2)}
            </span>
          </div>
          <input
            id="cmp-a"
            type="range"
            min={-0.9}
            max={0.9}
            step={0.05}
            value={sharedA}
            onChange={(e) => setSharedA(Number(e.target.value))}
            className="w-full"
          />
        </div>
        <div className="space-y-2">
          <div className="flex justify-between gap-3 items-baseline">
            <label htmlFor="cmp-snr" className="text-[17px] text-[#172B4D] font-semibold">
              Communication Channel Eb/N0
            </label>
            <span className="font-mono text-[17px] font-semibold tabular-nums text-[#B45309]">
              {sharedSnrDb.toFixed(1)} dB
            </span>
          </div>
          <input
            id="cmp-snr"
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={sharedSnrDb}
            onChange={(e) => setSharedSnrDb(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>

      {/* Live Coupled Telemetry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Inv 01/02 Sample Mean', val: coupled.stats.sampleMean.toFixed(4), unit: 'V' },
          { label: 'Inv 02 Unbiased Variance', val: coupled.stats.unbiasedVariance.toFixed(4), unit: 'V^2' },
          { label: 'Inv 03 Lag-1 ACF rho[1]', val: coupled.acf.lag1Correlation.toFixed(4), unit: 'norm' },
          { label: 'Inv 04 Integrated PSD', val: coupled.psd.totalIntegratedPower.toFixed(4), unit: 'V^2' },
          { label: 'Inv 05 Empirical BER', val: coupled.comm.empiricalBer.toExponential(2), unit: 'BPSK' },
        ].map((k) => (
          <div key={k.label} className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-1.5 shadow-xs">
            <div className="text-[16px] font-medium text-[#52647A]">{k.label}</div>
            <div className="text-2xl font-mono font-bold tabular-nums text-[#172B4D]">{k.val}</div>
            <div className="text-[15px] font-mono font-semibold text-[#175CD3]">{k.unit}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HistogramPdfPlot
          title="1. Marginal Amplitude Distribution (Invariant to Correlation a)"
          xLabel="Amplitude x[n]"
          bins={coupled.hist.bins}
          pdfCurve={coupled.hist.pdfCurve}
          sampleMean={coupled.stats.sampleMean}
          theoreticalMean={0}
        />
        <AutocorrelationStemPlot
          title={`2. Time-Domain Dependence (ACF rho[k] = ${sharedA.toFixed(2)}^k)`}
          lags={coupled.acf.lags}
          normalized={coupled.acf.normalized}
          theoreticalNormalized={coupled.acf.theoreticalNormalized}
          confidenceBound95={coupled.acf.confidenceBound95}
        />
        <LineSeriesPlot
          title="3. Frequency-Domain Power Distribution (Welch PSD vs Wiener-Khinchin)"
          xLabel="Frequency (Hz)"
          yLabel="PSD (dB/Hz)"
          series={[
            {
              id: 'psd',
              label: 'Welch PSD',
              color: '#175CD3',
              points: coupled.psd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
            },
            {
              id: 'th',
              label: 'Theoretical PSD',
              color: '#15803D',
              dashed: true,
              points: coupled.psd.points.map((p) => ({ x: p.freq, y: p.theoreticalPsdDb ?? p.psdDb })),
            },
          ]}
        />
        <LineSeriesPlot
          title="4. Communication Impact (BPSK BER vs Eb/N0 Waterfall)"
          xLabel="Eb / N0 (dB)"
          yLabel="BER (log10)"
          logY
          yDomain={[1e-5, 0.25]}
          series={[
            {
              id: 'thBer',
              label: 'Theoretical Q(sqrt(2*Eb/N0))',
              color: '#15803D',
              dashed: true,
              points: coupled.comm.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.theoreticalBer, 1e-6) })),
            },
            {
              id: 'empBer',
              label: 'Simulated Empirical BER',
              color: '#B45309',
              points: coupled.comm.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.empiricalBer, 1e-6) })),
            },
          ]}
        />
      </div>
    </div>
  );
};

export const FinalConclusionsView: React.FC<{
  onOpenGroupPresentation: () => void;
  onOpenUnifiedPresentation?: () => void;
}> = ({ onOpenGroupPresentation, onOpenUnifiedPresentation }) => {
  const [selectedQaScope, setSelectedQaScope] = useState<'all' | InvestigatorId>('inv01');
  const invOrder: InvestigatorId[] = ['inv01', 'inv02', 'inv03', 'inv04', 'inv05'];
  const displayedInvs = selectedQaScope === 'all' ? invOrder : [selectedQaScope];

  return (
    <div className="space-y-6 pb-12 max-w-6xl">
      <header className="border-b border-[#DCE3EB] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="text-[16px] font-mono font-semibold text-[#175CD3]">Synthesis</div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#172B4D]">
            Final Conclusions &amp; Complete Q&amp;A Coverage
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onOpenUnifiedPresentation && (
            <button
              type="button"
              onClick={onOpenUnifiedPresentation}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[17px] font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#15803D]/35 rounded-md hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
            >
              <Presentation className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              Present Unified Project (All 5)
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGroupPresentation}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[17px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] transition-colors whitespace-nowrap"
          >
            <Presentation className="w-4 h-4" aria-hidden="true" />
            Present Group
          </button>
        </div>
      </header>

      <div className="bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl p-6 space-y-2.5">
        <h2 className="text-[22px] font-semibold text-[#15803D]">{UNIFIED_CONCLUSION_SPEC.title}</h2>
        <p className="text-[18px] text-[#172B4D] leading-[1.65]">
          {UNIFIED_CONCLUSION_SPEC.summary}
        </p>
      </div>

      {/* Unified Pipeline Synthesis & Complete All-5 Q&A Browser */}
      <section
        id="unified-all-qa-browser"
        aria-label="Complete Q&A Across All Five Investigations"
        data-testid="unified-all-qa-browser"
        className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EB] pb-4">
          <div className="space-y-1">
            <h2 className="text-[22px] font-semibold text-[#172B4D]">
              Complete Questions &amp; Answers Across All Five Investigations
            </h2>
            <p className="text-[16px] text-[#52647A]">
              Inspect every preserved main question, application question, and expected defense question with equations, engineering significance, and limitations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[15px]">
            {invOrder.map((id) => {
              const count = 1 + INVESTIGATION_QA[id].expectedQuestions.length;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedQaScope(id)}
                  className={`px-3 py-1.5 rounded-md border font-semibold transition-colors ${
                    selectedQaScope === id
                      ? 'bg-[#175CD3] border-[#175CD3] text-white'
                      : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                  }`}
                >
                  {id.toUpperCase()} ({count})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedQaScope('all')}
              className={`px-3 py-1.5 rounded-md border font-semibold transition-colors ${
                selectedQaScope === 'all'
                  ? 'bg-[#15803D] border-[#15803D] text-white'
                  : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#15803D]'
              }`}
            >
              All 5 (87)
            </button>
          </div>
        </div>

        <div className="space-y-10">
          {displayedInvs.map((invId) => {
            const spec = INVESTIGATORS.find((item) => item.id === invId)!;
            const qa = INVESTIGATION_QA[invId];
            return (
              <div key={invId} className="space-y-4">
                <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[#175CD3] text-[15px]">
                      Investigator {spec.number}
                    </span>{' '}
                    <span className="font-semibold text-[#172B4D] text-[18px]">· {spec.title}</span>
                  </div>
                  <span className="text-[15px] font-mono text-[#52647A]">
                    1 Main + {qa.expectedQuestions.length} Expected Questions
                  </span>
                </div>
                <MainAndExpectedQaPanel
                  investigatorId={invId}
                  conditionALabel="Theoretical Model"
                  conditionBLabel="Simulation Evidence"
                  numericalRows={[]}
                  directAnswerText={qa.main.directAnswer}
                  comparisonAnalysis={{
                    whatChanged: qa.main.theoryVsObservation,
                    whyItChanged: qa.main.scientificReason,
                    mathProperty: qa.main.formulaCaption,
                    engineeringConclusion: qa.finalConclusion,
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>

      <QuestionCoverageChecklist />
    </div>
  );
};
