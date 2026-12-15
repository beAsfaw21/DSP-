import React, { useState } from 'react';
import { Activity, ArrowRight, Gauge, Sliders } from 'lucide-react';
import { MathFormula } from '../engineering/MathFormula';
import {
  ChallengeAction,
  ChallengeMetricSnapshot,
  EngineeringChallengeCard,
} from './EngineeringChallengeCard';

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
  onApplyChallengePatch?: (patch: Record<string, unknown>) => void;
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
  onApplyChallengePatch,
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
      title: mode === 'medical' ? 'True Test Wave' : 'Clean Audio Source',
      metric: sourceName,
    },
    {
      id: 'bias',
      step: '02',
      title: 'Zero Calibration (Offset)',
      metric: `${dcOffset >= 0 ? '+' : ''}${dcOffset.toFixed(2)} ${unitLabel}`,
    },
    {
      id: 'noise',
      step: '03',
      title: correlatedNoise ? 'Smooth AR(1) Noise' : 'Random Sensor Noise',
      metric: `σ = ${noiseStd.toFixed(2)} ${unitLabel}`,
    },
    {
      id: 'capture',
      step: '04',
      title: 'Recorded Samples',
      metric: `N = ${numSamples.toLocaleString()}`,
    },
  ];

  const renderStageDetail = () => {
    if (activeStage === 'source') {
      return (
        <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
          <div>
            <strong className="text-slate-100">Step 01 · Clean Signal Before Noise: </strong>
            {mode === 'medical'
              ? 'Creates a known, clean synthetic test wave s[n] at 100 Hz so we can measure exactly how much error the sensor adds.'
              : `Loads "${sourceName}" at 16,000 samples/sec without changing the clean original sound.`}
          </div>
          <div className="text-slate-400">
            Math rule: <MathFormula tex="x[n] = s[n] + \mu + w[n]" />
          </div>
        </div>
      );
    }
    if (activeStage === 'bias') {
      return (
        <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
          <div>
            <strong className="text-slate-100">Step 02 · Steady Shift (DC Offset) vs. Random Jitter: </strong>
            An offset of <span className="font-mono text-cyan-300">{dcOffset.toFixed(2)} {unitLabel}</span> pushes every sample up or down by the same amount. That adds{' '}
            <span className="font-mono text-amber-300">μ² = {(dcOffset * dcOffset).toFixed(4)} {unitLabel}²</span> to average squared error even if the signal is calm.
          </div>
          <div className="text-slate-400">
            Total error rule: <MathFormula tex="\text{RMSE} = \sqrt{\mu^2 + \sigma^2}" />
          </div>
        </div>
      );
    }
    if (activeStage === 'noise') {
      return (
        <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
          <div>
            <strong className="text-slate-100">Step 03 · How Big Can Noise Spikes Get? </strong>
            {correlatedNoise
              ? `AR(1) memory (a = ${correlationA.toFixed(2)}) makes each noise value follow the previous one, keeping the same overall spread σ = ${noiseStd.toFixed(2)} ${unitLabel} but sounding/looking smoother.`
              : `At the same standard deviation σ = ${noiseStd.toFixed(2)} ${unitLabel}, Uniform noise never crosses ±√3·σ = ±${uniformBound.toFixed(3)} ${unitLabel}. Gaussian noise can occasionally produce larger spikes (${peakAbsA > uniformBound || peakAbsB > uniformBound ? 'happening in this run' : 'possible on rare samples'}).`}
          </div>
          <div className="text-slate-400">
            Uniform hard ceiling: <MathFormula tex="|w[n]| \le \sqrt{3}\,\sigma" />
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
        <div>
          <strong className="text-slate-100">Step 04 · What the Final Recording Shows: </strong>
          Over <span className="font-mono text-cyan-300">N = {numSamples.toLocaleString()}</span> samples, {distALabel} gave SNR ={' '}
          <span className="font-mono text-cyan-200">{Number.isFinite(snrA) ? `${snrA.toFixed(2)} dB` : 'Clean'}</span> and {distBLabel} gave SNR ={' '}
          <span className="font-mono text-amber-200">{Number.isFinite(snrB) ? `${snrB.toFixed(2)} dB` : 'Clean'}</span>
          {interRunRms !== undefined ? ` (difference between two random seeds = ${interRunRms.toFixed(4)} ${unitLabel})` : ''}.
        </div>
      </div>
    );
  };

  const liveMetrics: ChallengeMetricSnapshot[] =
    mode === 'medical'
      ? [
          {
            label: `${distALabel} RMSE`,
            value: rmseA !== undefined ? `${rmseA.toFixed(3)} ${unitLabel}` : '—',
          },
          {
            label: `${distALabel} SNR`,
            value: Number.isFinite(snrA) ? `${snrA.toFixed(1)} dB` : 'Clean',
          },
          {
            label: 'Peak Noise |e|',
            value: `${Math.max(peakAbsA, peakAbsB).toFixed(3)} ${unitLabel}`,
          },
        ]
      : [
          {
            label: 'Cond A SNR',
            value: Number.isFinite(snrA) ? `${snrA.toFixed(1)} dB` : 'Clean',
          },
          {
            label: 'Cond B SNR',
            value: Number.isFinite(snrB) ? `${snrB.toFixed(1)} dB` : 'Clean',
          },
          {
            label: 'Peak Noise |e|',
            value: `${Math.max(peakAbsA, peakAbsB).toFixed(3)} ${unitLabel}`,
          },
        ];

  const challengeSolutions: ChallengeAction[] =
    mode === 'medical'
      ? [
          {
            id: 'fix-offset',
            label: '1. Remove Zero Offset (0.0 mV)',
            onApply: () => onApplyChallengePatch?.({ medOffset: 0.0 }),
            explanation:
              'Setting the DC offset to 0 removes the steady bias μ² from RMSE, while random jitter σ stays the same. Always zero-calibrate first!',
          },
          {
            id: 'quieter-sensor',
            label: '2. Use Quieter Sensor (σ = 0.15 mV)',
            onApply: () => onApplyChallengePatch?.({ medNoiseStd: 0.15 }),
            explanation:
              'Cutting random noise σ drops jitter spikes and improves SNR sharply, though a hidden offset still hurts accuracy if not zeroed.',
          },
          {
            id: 'both-fixed',
            label: '3. Zero Offset + Low Noise',
            onApply: () => onApplyChallengePatch?.({ medOffset: 0.0, medNoiseStd: 0.15 }),
            explanation:
              'Fixing both the steady bias and random noise gives the cleanest waveform, lowest RMSE, and highest SNR.',
          },
        ]
      : [
          {
            id: 'fix-audio-offset',
            label: '1. Remove Audio DC Offset (0.0)',
            onApply: () => onApplyChallengePatch?.({ audioNoiseMean: 0.0 }),
            explanation:
              'Removing the DC shift centers the audio back at zero, cuts wasted signal energy, and lowers speaker clipping risk.',
          },
          {
            id: 'cut-audio-noise',
            label: '2. Cut Audio Noise (σ = 0.08)',
            onApply: () => onApplyChallengePatch?.({ audioNoiseStd: 0.08 }),
            explanation:
              'Lowering the noise spread σ cuts background hiss directly and lifts audio SNR by more than 10 dB.',
          },
        ];

  return (
    <section
      aria-label="Understand the Sensor System and Challenge"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv1-sensor-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
          <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>E1. Interactive System Diagram: How Noise Enters a Sensor</span>
        </div>
        <span className="text-xs font-mono text-slate-400">
          Click any step below to see what happens to the signal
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
            <span>
              Biggest Noise Spike Seen vs. Uniform Limit (
              <MathFormula tex={`\\pm\\sqrt{3}\\sigma = \\pm${uniformBound.toFixed(3)}`} /> {unitLabel})
            </span>
          </div>
          {rmseA !== undefined && rmseB !== undefined && (
            <span className="font-mono tabular-nums text-slate-300">
              RMSE: <span className="text-cyan-300">{rmseA.toFixed(4)}</span> vs{' '}
              <span className="text-amber-300">{rmseB.toFixed(4)}</span> {unitLabel}
            </span>
          )}
        </div>

        <div className="space-y-2.5 text-xs font-mono tabular-nums">
          <div className="space-y-1">
            <div className="flex justify-between text-cyan-200">
              <span>{distALabel} Biggest Spike |e|</span>
              <span>
                {peakAbsA.toFixed(3)} {unitLabel}{' '}
                {peakAbsA > uniformBound + 1e-6 ? '(crossed Uniform limit)' : '(inside Uniform limit)'}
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

          <div className="space-y-1">
            <div className="flex justify-between text-amber-200">
              <span>{distBLabel} Biggest Spike |e|</span>
              <span>
                {peakAbsB.toFixed(3)} {unitLabel}{' '}
                {peakAbsB > uniformBound + 1e-6 ? '(crossed Uniform limit)' : '(inside Uniform limit)'}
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
            Green line = hard Uniform limit ({uniformBound.toFixed(3)} {unitLabel}). Gaussian noise can jump past it.
          </span>
        </div>
      </div>

      {/* Part F: Engineering Challenge */}
      {onApplyChallengePatch && (
        <EngineeringChallengeCard
          testId="inv1-challenge-card"
          accentColor="cyan"
          title={
            mode === 'medical'
              ? 'Fix a Shifted, Noisy Sensor Reading'
              : 'Clean Up Hissy, Off-Center Audio'
          }
          problemStory={
            mode === 'medical'
              ? 'A bench sensor was never zero-calibrated (+0.35 mV offset) and also has heavy random noise (0.40 mV), giving high RMSE and noisy spikes.'
              : 'The audio clip has a steady DC offset (+0.12) plus loud hiss (σ = 0.28), lowering SNR and pushing peaks toward clipping.'
          }
          goalText={
            mode === 'medical'
              ? 'Lower RMSE below 0.20 mV and raise SNR above 10 dB—see whether removing bias or cutting random noise helps more.'
              : 'Raise SNR above 15 dB and re-center the audio waveform at zero.'
          }
          onLoadProblem={() =>
            onApplyChallengePatch(
              mode === 'medical'
                ? {
                    medOffset: 0.35,
                    medNoiseStd: 0.4,
                    medCorrelated: false,
                    medComparisonMode: 'dist',
                    medDistA: 'gaussian',
                  }
                : {
                    audioNoiseMean: 0.12,
                    audioNoiseStd: 0.28,
                    audioComparisonMode: 'dist',
                    audioNoiseChoice: 'gaussian',
                  },
            )
          }
          solutions={challengeSolutions}
          liveMetrics={liveMetrics}
        />
      )}
    </section>
  );
};
