import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Download, Eye, FileText, Presentation, Users } from 'lucide-react';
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
import {
  buildColabNotebookJson,
  buildPresentationDeckMarkdown,
  buildProjectReportMarkdown,
  buildStreamlitAppPython,
  downloadTextFile,
} from '../../utils/deliverablesGenerator';
import { UNIFIED_CONCLUSION_SPEC } from '../../data/investigationQA';
import { QuestionCoverageChecklist } from '../engineering/QuestionCoverageChecklist';

interface NavProps {
  investigatorNames: Record<InvestigatorId, string>;
  visitedInvestigators: Record<InvestigatorId, boolean>;
  onNavigate: (route: RouteId) => void;
  onUpdateName: (id: InvestigatorId, name: string) => void;
  onOpenGroupPresentation: () => void;
  onOpenInvestigatorPresentation: (id: InvestigatorId) => void;
  onOpenUnifiedPresentation?: () => void;
}

export const OverviewDashboard: React.FC<NavProps> = ({
  investigatorNames,
  visitedInvestigators,
  onNavigate,
  onOpenGroupPresentation,
  onOpenUnifiedPresentation,
}) => {
  const visitedCount = Object.values(visitedInvestigators).filter(Boolean).length;

  return (
    <div className="space-y-8 pb-12">
      {/* Hero Instrument Overview */}
      <section className="lab-grid-surface border border-slate-800 rounded-lg p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <div className="text-xs text-cyan-400 font-mono">
            Digital Signal Processing &amp; Stochastic Systems · Engineering Research Laboratory
          </div>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-50">
            Random Signal Analysis Laboratory
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Interactive engineering workbenches uniting deterministic seeded stochastic engines,
            animated physical/system rigs, live spectral &amp; autocorrelation comparisons, and digital
            communication links over AWGN channels.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('inv01')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Open Investigation 01
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('comparison')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#0B1220] text-cyan-200 border border-cyan-500/40 rounded-md hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              Cross-Domain Synthesis Lab
            </button>
            <button
              type="button"
              onClick={onOpenGroupPresentation}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#080D18] text-slate-200 border border-slate-700 rounded-md hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Presentation className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              Launch Group Presentation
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
        </div>

        {/* Laboratory Progress & System Summary */}
        <div className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 min-w-[240px] space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Session Coverage
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-bold tabular-nums text-slate-50">
              {visitedCount} / 5
            </span>
            <span className="text-xs font-mono text-slate-400">workbenches</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${(visitedCount / 5) * 100}%` }}
            />
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Every plot, machine rig, spectrum analyzer, and link simulation executes live in-browser.
          </p>
        </div>
      </section>

      {/* Five Investigator Workbenches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-100">
            Five Interactive Engineering Workbenches
          </h2>
          <span className="text-xs text-slate-400">
            Select any module to inspect live telemetry, physical/system rigs, and before/after trade-offs
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {INVESTIGATORS.map((inv) => {
            const name = investigatorNames[inv.id];
            const visited = visitedInvestigators[inv.id];
            return (
              <article
                key={inv.id}
                className="bg-[#0B1220] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-cyan-500/40 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono text-cyan-400">
                      Workbench {inv.number} · {name}
                    </span>
                    {visited && (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Reviewed
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-100 leading-snug">
                    {inv.shortTitle}
                  </h3>
                  <p className="text-xs text-cyan-200/90 leading-relaxed">
                    {inv.investigationQuestion}
                  </p>
                  <div className="bg-[#070B14] border border-slate-800/90 rounded px-3 py-2 text-xs text-slate-300 space-y-1.5">
                    <div>
                      <span className="text-slate-400">Assigned Applications: </span>
                      <span className="text-slate-100 font-medium">{inv.applicationTitle}</span>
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
                    Launch Workbench
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {inv.id === 'inv05' && onOpenUnifiedPresentation ? (
                    <button
                      type="button"
                      onClick={onOpenUnifiedPresentation}
                      className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
                    >
                      Unified Deck (All 5) →
                    </button>
                  ) : (
                    <span className="text-xs font-mono text-slate-400">Cond A vs B</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Key Scientific Concepts Strip */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          {
            title: 'Ensemble vs. Realization',
            desc: 'A random process defines probability laws; each seed generates one finite sample path.',
          },
          {
            title: '1 / sqrt(N) Convergence',
            desc: 'Mean standard error shrinks inversely with sqrt(N), while Bessel N-1 removes variance bias.',
          },
          {
            title: 'Wiener-Khinchin Duality',
            desc: 'Temporal autocorrelation R_xx[k] and Welch PSD S_xx(f) form an exact Fourier transform pair.',
          },
          {
            title: 'AWGN Reliability',
            desc: 'Coherent BPSK and Gray-QPSK BER obey P_b = Q(sqrt(2*Eb/N0)) under Gaussian noise.',
          },
        ].map((item) => (
          <div key={item.title} className="bg-[#0F1624] border border-slate-800 rounded-lg p-4 space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-200">{item.title}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
};

export const ProjectObjectivesView: React.FC<{ onNavigate: (r: RouteId) => void }> = ({ onNavigate }) => (
  <div className="space-y-6 pb-12 max-w-5xl">
    <header className="border-b border-slate-800 pb-5 space-y-2">
      <div className="text-xs font-mono text-cyan-400">Main Navigation · Project Scope</div>
      <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Project Objectives</h1>
      <p className="text-sm text-slate-300 leading-relaxed">
        Scientific and engineering objectives uniting theoretical probability, deterministic Python/TypeScript numerical simulation, and practical signal-processing systems.
      </p>
    </header>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {[
        {
          num: '01',
          title: 'Model Stochastic Signal Generation',
          body: 'Generate reproducible Gaussian and Uniform random signals with configurable mean and variance, proving how distribution shape and PRNG seed control waveform excursions.',
          route: 'inv01' as RouteId,
        },
        {
          num: '02',
          title: 'Quantify Finite-Sample Estimation Accuracy',
          body: 'Validate sample mean, unbiased sample variance (ddof=1), and normalized probability-density histograms across sample sizes N = 100, 1,000, and 10,000.',
          route: 'inv02' as RouteId,
        },
        {
          num: '03',
          title: 'Analyze Temporal Memory via Autocorrelation',
          body: 'Compare i.i.d. white noise against first-order AR(1) processes x[n] = a*x[n-1] + w[n] across biased/unbiased estimators, lag decay a^|k|, and +/- 1.96/sqrt(N) null bounds.',
          route: 'inv03' as RouteId,
        },
        {
          num: '04',
          title: 'Characterize Spectral Power via Welch PSD',
          body: 'Compute properly scaled one-sided Welch PSD estimates (V^2/Hz and dB/Hz) using Hann windowing and 50% overlap, verifying Wiener-Khinchin shaping and Parseval variance conservation.',
          route: 'inv04' as RouteId,
        },
        {
          num: '05',
          title: 'Evaluate Digital Link Reliability Under AWGN',
          body: 'Build an end-to-end BPSK/QPSK digital transceiver over AWGN channels and validate empirical Bit Error Rate against theoretical Q(sqrt(2*Eb/N0)) curves.',
          route: 'inv05' as RouteId,
        },
        {
          num: '06',
          title: 'Connect Theory to Real Engineering Systems',
          body: 'Allow interactive manipulation of noise level, drift, shaft RPM, RF interference, and Eb/N0 across five side-by-side Condition A vs. Condition B engineering simulators.',
          route: 'gallery' as RouteId,
        },
      ].map((obj) => (
        <div key={obj.num} className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-mono text-cyan-400">Objective {obj.num}</div>
            <h2 className="text-base font-semibold text-slate-100">{obj.title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{obj.body}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(obj.route)}
            className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
          >
            Inspect Related Experiment
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  </div>
);

export const TheoryBackgroundView: React.FC = () => (
  <div className="space-y-6 pb-12 max-w-5xl">
    <header className="border-b border-slate-800 pb-5 space-y-2">
      <div className="text-xs font-mono text-cyan-400">Mathematical Foundation</div>
      <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
        Theory and Mathematical Background
      </h1>
      <p className="text-sm text-slate-300 leading-relaxed">
        Unified mathematical formulation shared across all five laboratory workspaces and Python/Colab implementations.
      </p>
    </header>

    <div className="space-y-5">
      {[
        {
          title: '1. Random Variables, Random Processes, and Realizations',
          text: 'A random variable X maps random outcomes to real numbers governed by a PDF f_X(x). A discrete-time random process {X[n]} is an indexed family of random variables. When we run a seeded simulation of length N, we obtain one deterministic finite realization x[0], ..., x[N-1].',
          eq: 'E[X] = mu,   Var(X) = E[(X - mu)^2] = sigma^2',
        },
        {
          title: '2. Finite-Sample Moment Estimators & Normalized Histograms',
          text: 'Population parameters (mu, sigma^2) are theoretical constants, whereas finite-sample estimates (x_bar, s^2) fluctuate across realizations. Dividing sample sum-of-squares by (N - 1) removes Bessel bias. Normalized histograms scale bin counts by 1 / (N * Delta_b) so total area equals 1.0.',
          eq: 'x_bar = (1/N) sum(x[n]),   s^2 = (1/(N-1)) sum((x[n]-x_bar)^2),   SE(x_bar) = sigma / sqrt(N)',
        },
        {
          title: '3. First-Order Autoregressive Process AR(1) & Autocorrelation',
          text: 'Temporal dependence is modeled by x[n] = a*x[n-1] + w[n] with |a| < 1 and white Gaussian innovation w[n] ~ N(0, sigma_w^2). Stationary signal variance is sigma_x^2 = sigma_w^2 / (1 - a^2), and normalized ACF decays geometrically as rho[k] = a^|k|. Finite-sample white-noise estimates fluctuate around zero within +/- 1.96/sqrt(N) at 95% confidence.',
          eq: 'R_biased[k] = (1/N) sum((x[n]-x_bar)(x[n+k]-x_bar)),   rho[k] = R[k] / R[0] -> a^|k|',
        },
        {
          title: '4. Wiener-Khinchin Theorem & Welch Power Spectral Density',
          text: 'Power Spectral Density describes how signal variance (average power) distributes per unit frequency (V^2/Hz). Unlike raw amplitude spectra |X(f)|, Welch PSD averages K overlapping Hann-windowed periodograms normalized by fs * sum(h[n]^2), reducing spectral variance while obeying Parseval power conservation.',
          eq: 'S_xx(f) = sum_{k=-inf}^{inf} R_xx[k] e^(-j2*pi*f*k/fs),   integral_0^{fs/2} P_1sided(f) df = sigma_x^2',
        },
        {
          title: '5. Coherent Digital Modulation over AWGN Channels',
          text: 'With normalized bit energy Eb = 1 and noise power spectral density N0, matched-filter outputs experience real/quadrature noise variance sigma^2 = N0/2 = 1 / (2 * Eb/N0). Both coherent BPSK and Gray-coded QPSK achieve identical bit error probability P_b as a function of Eb/N0.',
          eq: 'P_b = Q(sqrt(2 * Eb / N0)) = 0.5 * erfc(sqrt(Eb / N0))',
        },
      ].map((block) => (
        <article key={block.title} className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">{block.title}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{block.text}</p>
          <div className="bg-[#080D18] border border-slate-800 rounded px-3.5 py-2.5 font-mono text-xs text-cyan-300 overflow-x-auto">
            {block.eq}
          </div>
        </article>
      ))}
    </div>
  </div>
);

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

  const handleExportComparisonJson = () => {
    downloadTextFile(
      'cross_domain_results_comparison.json',
      JSON.stringify(
        {
          view: 'Cross-Investigation Results Comparison',
          parameters: { sharedA, sharedSnrDb },
          results: {
            sampleMean: coupled.stats.sampleMean,
            unbiasedVariance: coupled.stats.unbiasedVariance,
            lag1Acf: coupled.acf.lag1Correlation,
            integratedPsd: coupled.psd.totalIntegratedPower,
            empiricalBer: coupled.comm.empiricalBer,
          },
        },
        null,
        2,
      ),
      'application/json',
    );
  };

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-slate-800 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-4xl">
          <div className="text-xs font-mono text-cyan-400">Cross-Investigation Synthesis</div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Results Comparison</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Observe in real time how one shared stochastic parameter—temporal correlation <span className="font-mono text-cyan-300">a</span>—simultaneously governs probability distribution invariance, autocorrelation decay, and Welch PSD spectral shaping, alongside communication SNR reliability.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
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
          <button
            type="button"
            onClick={handleExportComparisonJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-200 bg-[#0F1624] border border-slate-700 rounded-md hover:border-cyan-500/50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </header>

      <div className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between">
            <label htmlFor="cmp-a" className="text-slate-200 font-medium">
              Coupled AR(1) Temporal Correlation (a) — Variance held constant at 1.0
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

      {/* Summary KPI strip */}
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

export const EngineeringGalleryView: React.FC<{
  investigatorNames: Record<InvestigatorId, string>;
  onNavigate: (route: RouteId) => void;
}> = ({ investigatorNames, onNavigate }) => (
  <div className="space-y-6 pb-12">
    <header className="border-b border-slate-800 pb-5 space-y-2">
      <div className="text-xs font-mono text-cyan-400">Practical Systems</div>
      <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
        Engineering Applications Gallery
      </h1>
      <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
        Direct entry points to all five interactive real-world stochastic engineering simulators, each featuring adjustable operating regimes and side-by-side Condition A vs. Condition B comparisons.
      </p>
    </header>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {INVESTIGATORS.map((inv) => (
        <article
          key={inv.id}
          className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2.5">
            <div className="text-xs text-slate-400">
              Application {inv.number} · {investigatorNames[inv.id]}
            </div>
            <h2 className="text-lg font-semibold text-slate-100">{inv.applicationTitle}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{inv.problemStatement}</p>
            <div className="bg-[#080D18] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Owned Applications ({inv.shortTitle})
              </div>
              <ul className="space-y-0.5 text-xs text-slate-300 list-disc pl-4">
                {inv.assignedApplications.map((app) => (
                  <li key={app}>{app}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-400">Includes Condition A vs. B Comparison</span>
            <button
              type="button"
              onClick={() => onNavigate(inv.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Launch Simulator
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </article>
      ))}
    </div>
  </div>
);

export const FinalConclusionsView: React.FC<{
  onOpenGroupPresentation: () => void;
  onOpenUnifiedPresentation?: () => void;
}> = ({ onOpenGroupPresentation, onOpenUnifiedPresentation }) => (
  <div className="space-y-6 pb-12 max-w-5xl">
    <header className="border-b border-slate-800 pb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <div className="text-xs font-mono text-cyan-400">Synthesis</div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
          Final Engineering Conclusions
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
          Present Unified Story
        </button>
      </div>
    </header>

    <div className="space-y-4">
      {[
        {
          heading: '1. Moments Alone Are Incomplete Without Distribution Shape & Realization Awareness',
          detail:
            'Gaussian and Uniform noise with identical mean and variance exhibit distinct tail bounds (+/- 1.732*sigma cap for Uniform vs. unbounded outliers for Gaussian). Engineers must also track systematic DC offsets separately from random variance.',
        },
        {
          heading: '2. Estimation Precision Scales Inversely with sqrt(N) Only Under Stationarity',
          detail:
            'Increasing sample length from 100 to 10,000 reduces mean standard error by 10x and aligns histograms cleanly with analytical PDFs—but non-stationary drift or step changes violate global averaging and require windowed monitoring.',
        },
        {
          heading: '3. Autocorrelation Reveals Hidden Temporal Memory and Shaft Periodicity',
          detail:
            'First-order AR(1) correlation decays geometrically as a^|k|, whereas finite-sample white noise stays bounded within +/- 1.96/sqrt(N). Autocorrelation surfaces periodic machine components amid noise, though diagnosis still requires broader engineering evidence.',
        },
        {
          heading: '4. Temporal Correlation Governs Spectral Power Distribution',
          detail:
            'Via the Wiener-Khinchin theorem, correlating samples concentrates power into low (a > 0) or high (a < 0) frequency bands while conserving total signal variance. Welch averaging isolates narrowband wireless interferers reliably when nperseg balances bias and variance.',
        },
        {
          heading: '5. Noise Variance Directly Governs Digital Communication BER',
          detail:
            'In coherent BPSK and Gray-QPSK links over AWGN, empirical BER follows Q(sqrt(2*Eb/N0)) closely. Raising Eb/N0 compresses constellation clouds away from decision thresholds and lowers bit errors exponentially.',
        },
      ].map((c) => (
        <div key={c.heading} className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-1.5">
          <h2 className="text-sm font-semibold text-cyan-300">{c.heading}</h2>
          <p className="text-sm text-slate-200 leading-relaxed">{c.detail}</p>
        </div>
      ))}
    </div>

    <div className="bg-[#080D18] border border-emerald-500/40 rounded-lg p-5 space-y-2">
      <h2 className="text-sm font-semibold text-emerald-300">{UNIFIED_CONCLUSION_SPEC.title}</h2>
      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
        {UNIFIED_CONCLUSION_SPEC.summary}
      </p>
    </div>

    <QuestionCoverageChecklist />
  </div>
);

export const ReferencesDocumentationView: React.FC<{
  investigatorNames: Record<InvestigatorId, string>;
  onUpdateName: (id: InvestigatorId, name: string) => void;
}> = ({ investigatorNames, onUpdateName }) => {
  const [previewDoc, setPreviewDoc] = useState<'colab' | 'streamlit' | 'report' | 'slides' | null>(null);

  const previewText = useMemo(() => {
    if (previewDoc === 'colab') return buildColabNotebookJson(investigatorNames).slice(0, 6500) + '\n... (download full .ipynb file for complete cells)';
    if (previewDoc === 'streamlit') return buildStreamlitAppPython(investigatorNames);
    if (previewDoc === 'report') return buildProjectReportMarkdown(investigatorNames);
    if (previewDoc === 'slides') return buildPresentationDeckMarkdown(investigatorNames);
    return '';
  }, [previewDoc, investigatorNames]);

  return (
    <div className="space-y-8 pb-12 max-w-5xl">
      <header className="border-b border-slate-800 pb-5 space-y-2">
        <div className="text-xs font-mono text-cyan-400">Documentation & Deliverables</div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">
          References, Group Roster & Academic Deliverables
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          Edit group investigator names below (updates propagate immediately across all workspaces, slides, and exported documents) and download the companion Google Colab notebook, Python Streamlit parity script, Technical Report, and 16-Slide Presentation Package.
        </p>
      </header>

      {/* Group Member Names & Contribution Summary */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Users className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h2>Group Members & Investigator Assignments</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {INVESTIGATORS.map((inv) => (
            <div key={inv.id} className="bg-[#080D18] border border-slate-800 rounded p-3.5 space-y-2">
              <label htmlFor={`roster-${inv.id}`} className="block text-xs font-mono text-cyan-400">
                Investigator {inv.number} · {inv.shortTitle}
              </label>
              <input
                id={`roster-${inv.id}`}
                type="text"
                value={investigatorNames[inv.id]}
                onChange={(e) => onUpdateName(inv.id, e.target.value)}
                className="w-full bg-[#0F1624] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <div className="text-[11px] text-slate-400">App: {inv.applicationTitle}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Exportable Academic Deliverables */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <FileText className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h2>Downloadable Academic Deliverables</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              id: 'colab' as const,
              title: 'Google Colab Notebook (.ipynb)',
              desc: 'Complete executable nbformat v4 notebook covering Experiments 1–5 using Python, NumPy, SciPy, and Matplotlib.',
              filename: 'random_signal_analysis.ipynb',
              mime: 'application/json',
              getContent: () => buildColabNotebookJson(investigatorNames),
            },
            {
              id: 'streamlit' as const,
              title: 'Python Streamlit Parity Lab (app.py)',
              desc: 'Modular Python + Streamlit + SciPy/Matplotlib interactive laboratory parity script.',
              filename: 'random_signal_lab_app.py',
              mime: 'text/x-python',
              getContent: () => buildStreamlitAppPython(investigatorNames),
            },
            {
              id: 'report' as const,
              title: 'Technical Project Report (Markdown)',
              desc: '11-section engineering report: Introduction, Objectives, Theory, Equations, Methodology, Results, Discussion, Limitations, Conclusions, References.',
              filename: 'project_report.md',
              mime: 'text/markdown',
              getContent: () => buildProjectReportMarkdown(investigatorNames),
            },
            {
              id: 'slides' as const,
              title: '16-Slide Presentation & Speaker Notes',
              desc: 'Structured 16-slide academic deck outline with quantitative talking points and individual presenter cues.',
              filename: 'presentation_slides_16.md',
              mime: 'text/markdown',
              getContent: () => buildPresentationDeckMarkdown(investigatorNames),
            },
          ].map((doc) => (
            <div key={doc.id} className="bg-[#080D18] border border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-100">{doc.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{doc.desc}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => downloadTextFile(doc.filename, doc.getContent(), doc.mime)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-400 text-slate-950 rounded hover:bg-cyan-300 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(previewDoc === doc.id ? null : doc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 border border-slate-700 rounded hover:border-slate-500 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  {previewDoc === doc.id ? 'Hide Preview' : 'Preview'}
                </button>
              </div>
            </div>
          ))}
        </div>

        {previewDoc && (
          <div className="bg-[#070B14] border border-slate-800 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono">Document Preview ({previewDoc})</span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-cyan-400 hover:text-cyan-300"
              >
                Close
              </button>
            </div>
            <pre className="text-[11px] font-mono text-slate-200 overflow-x-auto max-h-96 leading-relaxed whitespace-pre-wrap">
              {previewText}
            </pre>
          </div>
        )}
      </section>

      {/* Academic References */}
      <section className="bg-[#0F1624] border border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <BookOpen className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h2>Academic References</h2>
        </div>
        <ol className="space-y-2 text-xs text-slate-300 list-decimal pl-5 leading-relaxed">
          <li>Oppenheim, A. V., & Schafer, R. W. (2010). <em>Discrete-Time Signal Processing</em> (3rd ed.). Prentice Hall.</li>
          <li>Proakis, J. G., & Salehi, M. (2008). <em>Digital Communications</em> (5th ed.). McGraw-Hill.</li>
          <li>Kay, S. M. (2006). <em>Intuitive Probability and Random Processes Using MATLAB</em>. Springer.</li>
          <li>Welch, P. D. (1967). The use of fast Fourier transform for the estimation of power spectra: A method based on time averaging over short, modified periodograms. <em>IEEE Transactions on Audio and Electroacoustics</em>, 15(2), 70–73.</li>
          <li>Virtanen, P., et al. (2020). SciPy 1.0: Fundamental algorithms for scientific computing in Python (<code>scipy.signal.welch</code>). <em>Nature Methods</em>, 17, 261–272.</li>
        </ol>
      </section>
    </div>
  );
};
