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
import { UNIFIED_CONCLUSION_SPEC } from '../../data/investigationQA';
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
      <section className="lab-grid-surface border border-slate-800 rounded-lg p-6 lg:p-8 space-y-4">
        <div className="text-xs text-cyan-400 font-mono">
          Random Signal Analysis · Five Interactive Engineering Investigations
        </div>
        <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-50">
          Random Signal Analysis Laboratory
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-4xl">
          Select any investigator to launch its assigned real-world interactive simulation directly,
          alongside complete investigation Q&amp;As, theory, results analysis, and technical defense.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('inv01')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Open Investigator 1
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('comparison')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B1220] text-cyan-200 border border-cyan-500/40 rounded-md hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0"
          >
            Coupled Cross-Domain Simulation
          </button>
          <button
            type="button"
            onClick={onOpenGroupPresentation}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#080D18] text-slate-200 border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Presentation className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            Present Group
          </button>
          {onOpenUnifiedPresentation && (
            <button
              type="button"
              onClick={onOpenUnifiedPresentation}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-500/40 rounded-md hover:border-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Present Unified Project (All 5)
            </button>
          )}
        </div>
      </section>

      {/* Five Investigators & Assigned Real-World Applications */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-100">
            Five Investigations &amp; Real-World Applications
          </h2>
          <span className="text-xs text-slate-400">
            Selecting any investigator opens its primary application immediately
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {INVESTIGATORS.map((inv) => {
            const name = investigatorNames[inv.id];
            return (
              <article
                key={inv.id}
                className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-cyan-500/40 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="text-xs font-mono text-cyan-400">
                    Investigator {inv.number} · {name}
                  </div>
                  <h3 className="text-base font-semibold text-slate-100 leading-snug">
                    {FOCUSED_INVESTIGATOR_LABELS[inv.id]}
                  </h3>
                  <p className="text-xs text-cyan-200/90 leading-relaxed">
                    {inv.investigationQuestion}
                  </p>
                  <div className="bg-[#070B14] border border-slate-800/90 rounded px-3 py-2 text-xs text-slate-300 space-y-1.5">
                    <div className="text-emerald-300 font-semibold">
                      Default App: {DEFAULT_APPLICATION_LABELS[inv.id]}
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc pl-4">
                      {inv.assignedApplications.map((app) => (
                        <li key={app}>{app}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(inv.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    Open Application
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {inv.id === 'inv05' && onOpenUnifiedPresentation && (
                    <button
                      type="button"
                      onClick={onOpenUnifiedPresentation}
                      className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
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
      <header className="border-b border-slate-800 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-4xl">
          <div className="text-xs font-mono text-cyan-400">Cross-Investigation Synthesis</div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
            Coupled Results Comparison
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Adjust temporal correlation <span className="font-mono text-cyan-300">a</span> and
            channel <span className="font-mono text-amber-300">Eb/N0</span> simultaneously to verify
            how probability distribution, autocorrelation, PSD, and digital link BER interact.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSharedA(0.75);
            setSharedSnrDb(6.0);
          }}
          className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#0F1624] border border-slate-700 rounded-md hover:border-slate-500 whitespace-nowrap"
        >
          Restore Defaults
        </button>
      </header>

      <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <label htmlFor="cmp-a" className="text-slate-200 font-medium">
              Coupled AR(1) Temporal Correlation (a) — Variance held at 1.0
            </label>
            <span className="font-mono tabular-nums text-cyan-300">{sharedA.toFixed(2)}</span>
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
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <label htmlFor="cmp-snr" className="text-slate-200 font-medium">
              Communication Channel Eb/N0
            </label>
            <span className="font-mono tabular-nums text-amber-300">{sharedSnrDb.toFixed(1)} dB</span>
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
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Inv 01/02 Sample Mean', val: coupled.stats.sampleMean.toFixed(4), unit: 'V' },
          { label: 'Inv 02 Unbiased Variance', val: coupled.stats.unbiasedVariance.toFixed(4), unit: 'V^2' },
          { label: 'Inv 03 Lag-1 ACF rho[1]', val: coupled.acf.lag1Correlation.toFixed(4), unit: 'norm' },
          { label: 'Inv 04 Integrated PSD', val: coupled.psd.totalIntegratedPower.toFixed(4), unit: 'V^2' },
          { label: 'Inv 05 Empirical BER', val: coupled.comm.empiricalBer.toExponential(2), unit: 'BPSK' },
        ].map((k) => (
          <div key={k.label} className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-1">
            <div className="text-[11px] text-slate-400">{k.label}</div>
            <div className="text-xl font-mono font-semibold tabular-nums text-slate-100">{k.val}</div>
            <div className="text-[11px] font-mono text-cyan-400">{k.unit}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
              color: '#06B6D4',
              points: coupled.psd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
            },
            {
              id: 'th',
              label: 'Theoretical PSD',
              color: '#10B981',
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
              color: '#10B981',
              dashed: true,
              points: coupled.comm.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.theoreticalBer, 1e-6) })),
            },
            {
              id: 'empBer',
              label: 'Simulated Empirical BER',
              color: '#F59E0B',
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
}> = ({ onOpenGroupPresentation, onOpenUnifiedPresentation }) => (
  <div className="space-y-6 pb-12 max-w-5xl">
    <header className="border-b border-slate-800 pb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <div className="text-xs font-mono text-cyan-400">Synthesis</div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
          Final Conclusions &amp; Complete Q&amp;A Coverage
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onOpenUnifiedPresentation && (
          <button
            type="button"
            onClick={onOpenUnifiedPresentation}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-500/40 rounded-md hover:border-emerald-400 transition-colors"
          >
            <Presentation className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            Present Unified Project (All 5)
          </button>
        )}
        <button
          type="button"
          onClick={onOpenGroupPresentation}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors"
        >
          <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
          Present Group
        </button>
      </div>
    </header>

    <div className="bg-[#080D18] border border-emerald-500/40 rounded-lg p-5 space-y-2">
      <h2 className="text-sm font-semibold text-emerald-300">{UNIFIED_CONCLUSION_SPEC.title}</h2>
      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
        {UNIFIED_CONCLUSION_SPEC.summary}
      </p>
    </div>

    <QuestionCoverageChecklist />
  </div>
);
