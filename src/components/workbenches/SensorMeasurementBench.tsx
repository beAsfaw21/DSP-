import React, { useState } from 'react';
import { Activity, ArrowRight, Gauge, Sliders } from 'lucide-react';

interface SensorMeasurementBenchProps {
  mode: 'medical' | 'audio';
  noiseStd: number;
  dcOffset: number;
  numSamples: number;
  correlatedNoise: boolean;
  correlationA: number;
  distALabel: string;
  distBLabel: string;
  peakAbsA: number;
  peakAbsB: number;
  snrA: number;
  snrB: number;
  rmseA?: number;
  rmseB?: number;
  interRunRms?: number;
  unitLabel: string;
  sourceName: string;
}

type SensorStage = 'source' | 'bias' | 'noise' | 'capture';

export const SensorMeasurementBench: React.FC<SensorMeasurementBenchProps> = ({
  mode,
  noiseStd,
  dcOffset,
  numSamples,
  correlatedNoise,
  correlationA,
  distALabel,
  distBLabel,
  peakAbsA,
  peakAbsB,
  snrA,
  snrB,
  rmseA,
  rmseB,
  interRunRms,
  unitLabel,
  sourceName,
}) => {
  const [activeStage, setActiveStage] = useState<SensorStage>('noise');
  const uniformBound = Math.sqrt(3) * noiseStd;
  const maxObserved = Math.max(uniformBound * 1.45, peakAbsA, peakAbsB, 0.05);

  const boundPct = Math.min(100, (uniformBound / maxObserved) * 100);
  const peakAPct = Math.min(100, (peakAbsA / maxObserved) * 100);
  const peakBPct = Math.min(100, (peakAbsB / maxObserved) * 100);

  const stages: { id: SensorStage; step: string; title: string; metric: string }[] = [
    {
      id: 'source',
      step: '01',
      title: mode === 'medical' ? 'Reference Waveform' : 'Audio Source',
      metric: sourceName,
    },
    {
      id: 'bias',
      step: '02',
      title: 'DC Offset / Calibration',
      metric: `${dcOffset >= 0 ? '+' : ''}${dcOffset.toFixed(2)} ${unitLabel}`,
    },
    {
      id: 'noise',
      step: '03',
      title: correlatedNoise ? 'AR(1) Colored Noise' : 'Stochastic Noise',
      metric: `σ = ${noiseStd.toFixed(2)} ${unitLabel}`,
    },
    {
      id: 'capture',
      step: '04',
      title: 'Sample Acquisition',
      metric: `N = ${numSamples.toLocaleString()}`,
    },
  ];

  const renderStageDetail = () => {
    if (activeStage === 'source') {
      return (
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-slate-100">Stage 01 · Deterministic Signal Reference: </strong>
          {mode === 'medical'
            ? 'Generates a synthetic periodic test waveform s(t) at 100 Hz acquisition rate with 1.2 Hz fundamental and 2.4 Hz harmonic—serving as a known ground-truth reference to measure additive sensor error.'
            : `Loads "${sourceName}" at 16 kHz mono PCM scale without modifying the original clean audio buffer.`}
        </div>
      );
    }
    if (activeStage === 'bias') {
      return (
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-slate-100">Stage 02 · Systematic Bias vs. Random Variance: </strong>
          Current offset <span className="font-mono text-cyan-300">{dcOffset.toFixed(2)} {unitLabel}</span> shifts every recorded sample equally, increasing total MSE by <span className="font-mono text-amber-300">μ² = {(dcOffset * dcOffset).toFixed(4)} {unitLabel}²</span> independently of zero-mean noise variance.
        </div>
      );
    }
    if (activeStage === 'noise') {
      return (
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-slate-100">Stage 03 · Distribution Tail Support: </strong>
          {correlatedNoise
            ? `AR(1) memory (a = ${correlationA.toFixed(2)}) correlates consecutive perturbations while scaling innovation variance by (1 − a²) to preserve marginal σ = ${noiseStd.toFixed(2)} ${unitLabel}.`
            : `At matched standard deviation σ = ${noiseStd.toFixed(2)} ${unitLabel}, Uniform noise strictly caps peak excursion at ±√3·σ = ±${uniformBound.toFixed(3)} ${unitLabel}, whereas Gaussian tails exceed that cap (${peakAbsA > uniformBound || peakAbsB > uniformBound ? 'observed in current run' : 'unbounded in theory'}).`}
        </div>
      );
    }
    return (
      <div className="text-xs text-slate-300 leading-relaxed">
        <strong className="text-slate-100">Stage 04 · Realization &amp; SNR Telemetry: </strong>
        Across <span className="font-mono text-cyan-300">N = {numSamples.toLocaleString()}</span> samples, {distALabel} achieved SNR = <span className="font-mono text-cyan-200">{Number.isFinite(snrA) ? `${snrA.toFixed(2)} dB` : 'Clean'}</span> vs {distBLabel} SNR = <span className="font-mono text-amber-200">{Number.isFinite(snrB) ? `${snrB.toFixed(2)} dB` : 'Clean'}</span>
        {interRunRms !== undefined ? ` (inter-seed RMS diff = ${interRunRms.toFixed(4)} ${unitLabel})` : ''}.
      </div>
    );
  };

  return (
    <section
      aria-label="Interactive Sensor Measurement Workbench"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv1-sensor-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
          <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Interactive Signal Acquisition &amp; Tail-Bound Workbench</span>
        </div>
        <span className="text-xs font-mono text-slate-400">
          Click any pipeline stage to inspect equation behavior
        </span>
      </div>

      {/* Clickable 4-stage measurement pipeline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {stages.map((st, idx) => {
          const active = activeStage === st.id;
          return (
            <div key={st.id} className="flex items-stretch gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`flex-1 min-w-0 text-left rounded-md border px-3.5 py-2.5 transition-colors ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400/70 text-slate-50'
                    : 'bg-[#070B14] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-cyan-400">{st.step}</span>
                  <Sliders className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                </div>
                <div className="text-xs font-semibold mt-1 truncate">{st.title}</div>
                <div className="text-xs font-mono tabular-nums text-slate-400 mt-0.5 truncate">
                  {st.metric}
                </div>
              </button>
              {idx < stages.length - 1 && (
                <div className="hidden xl:flex items-center text-slate-600 shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Stage explanation banner */}
      <div className="bg-[#070B14] border border-slate-800 rounded-md px-4 py-3">
        {renderStageDetail()}
      </div>

      {/* Live Gaussian vs Uniform Peak Excursion Envelope Meter */}
      <div className="lab-grid-surface border border-slate-800 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-200">
            <Gauge className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Measured Peak Noise Excursion vs. Uniform Cap (±√3·σ = ±{uniformBound.toFixed(3)} {unitLabel})</span>
          </div>
          {rmseA !== undefined && rmseB !== undefined && (
            <span className="font-mono tabular-nums text-slate-300">
              RMSE: <span className="text-cyan-300">{rmseA.toFixed(4)}</span> vs{' '}
              <span className="text-amber-300">{rmseB.toFixed(4)}</span> {unitLabel}
            </span>
          )}
        </div>

        <div className="space-y-2.5 text-xs font-mono tabular-nums">
          {/* Condition A bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-cyan-200">
              <span>{distALabel} Peak |e|</span>
              <span>
                {peakAbsA.toFixed(3)} {unitLabel}{' '}
                {peakAbsA > uniformBound + 1e-6 ? '(exceeds ±√3·σ cap)' : '(inside ±√3·σ cap)'}
              </span>
            </div>
            <div className="relative h-3 bg-slate-900 border border-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-cyan-400/80 transition-all duration-200"
                style={{ width: `${peakAPct}%` }}
              />
              {noiseStd > 0 && (
                <div
                  title={`Uniform limit ±${uniformBound.toFixed(3)} ${unitLabel}`}
                  className="absolute inset-y-0 w-0.5 bg-emerald-400"
                  style={{ left: `${boundPct}%` }}
                />
              )}
            </div>
          </div>

          {/* Condition B bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-amber-200">
              <span>{distBLabel} Peak |e|</span>
              <span>
                {peakAbsB.toFixed(3)} {unitLabel}{' '}
                {peakAbsB > uniformBound + 1e-6 ? '(exceeds ±√3·σ cap)' : '(inside ±√3·σ cap)'}
              </span>
            </div>
            <div className="relative h-3 bg-slate-900 border border-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-amber-400/80 transition-all duration-200"
                style={{ width: `${peakBPct}%` }}
              />
              {noiseStd > 0 && (
                <div
                  title={`Uniform limit ±${uniformBound.toFixed(3)} ${unitLabel}`}
                  className="absolute inset-y-0 w-0.5 bg-emerald-400"
                  style={{ left: `${boundPct}%` }}
                />
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-emerald-400 rounded-xs" />
            Emerald vertical marker = Uniform hard limit √3·σ ({uniformBound.toFixed(3)} {unitLabel})
          </span>
        </div>
      </div>
    </section>
  );
};
