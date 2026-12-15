import React, { useState } from 'react';
import { ArrowRight, BarChart3, Image as ImageIcon, Thermometer } from 'lucide-react';
import { ConvergencePoint, VarianceEstimatorComparison } from '../../dsp';
import { MathFormula } from '../engineering/MathFormula';
import {
  ChallengeAction,
  ChallengeMetricSnapshot,
  EngineeringChallengeCard,
} from './EngineeringChallengeCard';

interface ProcessConvergenceBenchProps {
  mode: 'temperature' | 'image';
  convergence: ConvergencePoint[];
  besselCheck: VarianceEstimatorComparison;
  nominalTempC?: number;
  alarmThresholdC?: number;
  meanA?: number;
  meanB?: number;
  exceedA?: number;
  exceedB?: number;
  condALabel: string;
  condBLabel: string;
  lumaMeanA?: number;
  lumaMeanB?: number;
  clippedA?: number;
  clippedB?: number;
  totalChannels?: number;
  psnrA?: string;
  psnrB?: string;
  onApplyChallengePatch?: (patch: Record<string, unknown>) => void;
}

type ProcessStage = 'sensor' | 'window' | 'average' | 'decision';

export const ProcessConvergenceBench: React.FC<ProcessConvergenceBenchProps> = ({
  mode,
  convergence,
  besselCheck,
  nominalTempC = 75,
  alarmThresholdC = 78,
  meanA = 75,
  meanB = 75,
  exceedA = 0,
  exceedB = 0,
  condALabel,
  condBLabel,
  lumaMeanA = 128,
  lumaMeanB = 128,
  clippedA = 0,
  clippedB = 0,
  totalChannels = 1,
  psnrA = '0',
  psnrB = '0',
  onApplyChallengePatch,
}) => {
  const [activeStage, setActiveStage] = useState<ProcessStage>('average');
  const maxSe = Math.max(...convergence.map((c) => c.theoreticalSE), 1e-6);

  const tempMin = nominalTempC - 3;
  const tempMax = nominalTempC + 6.5;
  const toTempPct = (v: number) =>
    Math.max(2, Math.min(98, ((v - tempMin) / Math.max(tempMax - tempMin, 1)) * 100));

  const stages: { id: ProcessStage; step: string; title: string; summary: string }[] =
    mode === 'temperature'
      ? [
          {
            id: 'sensor',
            step: '01',
            title: 'Temperature Readings',
            summary: `Target ${nominalTempC.toFixed(1)} °C`,
          },
          {
            id: 'window',
            step: '02',
            title: 'Pick Window Size N',
            summary: 'Short vs. Long N',
          },
          {
            id: 'average',
            step: '03',
            title: 'Average & Spread',
            summary: `Ratio N/(N−1) = ${besselCheck.besselRatio.toFixed(4)}`,
          },
          {
            id: 'decision',
            step: '04',
            title: 'Alarm Decision',
            summary: `> ${alarmThresholdC.toFixed(1)} °C limit`,
          },
        ]
      : [
          {
            id: 'sensor',
            step: '01',
            title: 'Clean Photo Pixels',
            summary: '0 to 255 RGB levels',
          },
          {
            id: 'window',
            step: '02',
            title: 'Add Random Pixel Noise',
            summary: 'Gaussian vs. Uniform',
          },
          {
            id: 'average',
            step: '03',
            title: '8-Bit Range Clamping',
            summary: `Clipped ${((clippedB / Math.max(1, totalChannels)) * 100).toFixed(2)}%`,
          },
          {
            id: 'decision',
            step: '04',
            title: 'Image Quality Score',
            summary: `PSNR ${psnrB} dB`,
          },
        ];

  const liveMetrics: ChallengeMetricSnapshot[] =
    mode === 'temperature'
      ? [
          { label: `${condALabel} Mean`, value: `${meanA.toFixed(2)} °C` },
          { label: `${condBLabel} Mean`, value: `${meanB.toFixed(2)} °C` },
          { label: `${condBLabel} Alarms`, value: `${exceedB}` },
        ]
      : [
          { label: `${condALabel} PSNR`, value: `${psnrA} dB` },
          { label: `${condBLabel} PSNR`, value: `${psnrB} dB` },
          {
            label: `${condBLabel} Clipped`,
            value: `${((clippedB / Math.max(1, totalChannels)) * 100).toFixed(2)}%`,
          },
        ];

  const challengeSolutions: ChallengeAction[] =
    mode === 'temperature'
      ? [
          {
            id: 'longer-window',
            label: '1. Average Over More Readings (N = 1000)',
            onApply: () =>
              onApplyChallengePatch?.({
                compareMode: 'window',
                shortWindowN: 40,
                longWindowN: 1000,
              }),
            explanation:
              'Increasing N from 40 to 1,000 cuts the average error SE by √(1000/40) = 5× so random jitter no longer wobbles the readout.',
          },
          {
            id: 'check-regime',
            label: '2. Compare Steady vs. Overheating',
            onApply: () =>
              onApplyChallengePatch?.({
                compareMode: 'regime',
                regimeA: 'stable',
                regimeB: 'step_change',
              }),
            explanation:
              'Once steady behavior is compared against the sudden step jump, you can see that real faults push the mean past the +3 °C alarm line even with long windows.',
          },
        ]
      : [
          {
            id: 'cut-img-noise',
            label: '1. Cut Camera Noise to σ = 18',
            onApply: () =>
              onApplyChallengePatch?.({
                imgCompareMode: 'intensity',
                imgNoiseStdA: 12,
                imgNoiseStdB: 18,
              }),
            explanation:
              'Reducing σ from 55 to 18 cuts pixel MSE roughly 9×, lifts PSNR by ~9 dB, and stops bright/dark clipping.',
          },
          {
            id: 'remove-img-bias',
            label: '2. Remove Brightness Offset (0)',
            onApply: () => onApplyChallengePatch?.({ imgNoiseMean: 0 }),
            explanation:
              'Centering the noise mean at 0 prevents the whole picture from washing out toward pure white (255) or pure black (0).',
          },
        ];

  return (
    <section
      aria-label="Process Convergence and Control Workbench"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-5 sm:p-6 space-y-5"
      data-testid="inv2-process-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
          {mode === 'temperature' ? (
            <Thermometer className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
          )}
          <span>
            E1. Interactive System Diagram:{' '}
            {mode === 'temperature'
              ? 'How Sample Count N Calms Random Temperature Noise'
              : 'How Pixel Noise & 8-Bit Clipping Affect Image Quality'}
          </span>
        </div>
        <span className="text-[16px] font-mono tabular-nums text-[#52647A]">
          <MathFormula tex={`\\frac{N}{N-1} = ${besselCheck.besselRatio.toFixed(4)}`} />
        </span>
      </div>

      {/* Clickable 4-Step System Flow */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {stages.map((st, idx) => {
          const active = activeStage === st.id;
          return (
            <div key={st.id} className="flex items-stretch gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`flex-1 min-w-0 text-left rounded-md border px-4 py-3 transition-colors ${
                  active
                    ? 'bg-[#F0FDF4] border-[#15803D] text-[#172B4D]'
                    : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#15803D]'
                }`}
              >
                <div className="text-[14px] font-mono font-semibold text-[#15803D]">Step {st.step}</div>
                <div className="text-[16px] font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[14px] font-mono tabular-nums text-[#52647A] mt-0.5 truncate">
                  {st.summary}
                </div>
              </button>
              {idx < stages.length - 1 && (
                <div className="hidden xl:flex items-center text-[#52647A] shrink-0">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-5 py-3.5 text-[17px] text-[#52647A] leading-[1.6]">
        {activeStage === 'sensor' && (
          <span>
            <strong className="text-[#172B4D]">Step 01: </strong>
            {mode === 'temperature'
              ? `Each temperature reading is a noisy snapshot around the true process temperature (${nominalTempC.toFixed(1)} °C). One single reading can easily mislead an operator.`
              : 'Every pixel stores Red, Green, and Blue brightness numbers from 0 (black) to 255 (brightest white).'}
          </span>
        )}
        {activeStage === 'window' && (
          <span>
            <strong className="text-[#172B4D]">Step 02: </strong>
            {mode === 'temperature'
              ? 'We choose how many samples N to average together. Small N reacts fast to sudden faults, while large N smooths out random jitter.'
              : 'Noise is added independently to every color channel across the whole image grid, unlike 1D audio where noise flows in time.'}
          </span>
        )}
        {activeStage === 'average' && (
          <span>
            <strong className="text-[#172B4D]">Step 03: </strong>
            {mode === 'temperature' ? (
              <>
                Averaging shrinks random error by <MathFormula tex="\text{SE} = \sigma/\sqrt{N}" />, and dividing variance by{' '}
                <MathFormula tex="N - 1" /> (Bessel&apos;s correction) prevents under-estimating spread on short windows.
              </>
            ) : (
              'Values below 0 clamp to 0 and values above 255 clamp to 255. Heavy clipping hides detail in bright whites and dark shadows.'
            )}
          </span>
        )}
        {activeStage === 'decision' && (
          <span>
            <strong className="text-[#172B4D]">Step 04: </strong>
            {mode === 'temperature'
              ? `Readings above ${alarmThresholdC.toFixed(1)} °C trigger an alarm. Distinguishing random spikes from a real temperature shift prevents false shutdowns.`
              : `PSNR (${psnrA} dB vs ${psnrB} dB) summarizes average pixel error in decibels: higher PSNR means a cleaner picture.`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Standard Error Funnel & Live Bessel (N-1 vs N) Comparison */}
        <div className="lg:col-span-6 lab-grid-surface border border-[#DCE3EB] rounded-md p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-[16px]">
            <span className="inline-flex items-center gap-2 font-semibold text-[#172B4D]">
              <BarChart3 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              How Averaging Error Shrinks With N
            </span>
            <span className="text-[#15803D]">
              <MathFormula tex="\text{SE} = \frac{\sigma}{\sqrt{N}}" />
            </span>
          </div>

          <div className="space-y-2.5 text-[15px] font-mono tabular-nums">
            {convergence.map((pt) => {
              const pct = Math.max(6, (pt.theoreticalSE / maxSe) * 100);
              return (
                <div key={pt.n} className="space-y-1">
                  <div className="flex justify-between text-[#172B4D]">
                    <span className="font-semibold">N = {pt.n.toLocaleString()}</span>
                    <span className="text-[#52647A]">
                      Expected = {pt.theoreticalSE.toFixed(4)} · Actual |x̄−μ| = {pt.meanAbsError.toFixed(4)}
                    </span>
                  </div>
                  <div className="h-3 bg-[#FFFFFF] border border-[#DCE3EB] rounded overflow-hidden">
                    <div
                      className="h-full bg-[#15803D] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Bessel Estimator Comparison */}
          <div className="pt-3 border-t border-[#DCE3EB] grid grid-cols-2 gap-3 text-[16px]">
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3">
              <div className="text-[#52647A]">
                Unbiased <MathFormula tex="s^2" /> (divide by N−1)
              </div>
              <div className="text-[18px] font-mono font-bold tabular-nums text-[#15803D] mt-1">
                {besselCheck.unbiasedVariance.toFixed(4)}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3">
              <div className="text-[#52647A]">
                Biased <MathFormula tex="\hat{\sigma}^2" /> (divide by N)
              </div>
              <div className="text-[18px] font-mono font-bold tabular-nums text-[#B45309] mt-1">
                {besselCheck.biasedVariance.toFixed(4)}{' '}
                <span className="text-[14px] text-[#52647A]">
                  (−{besselCheck.relativeBiasPct.toFixed(2)}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Mode-specific Application Monitor */}
        <div className="lg:col-span-6 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
          {mode === 'temperature' ? (
            <>
              <div className="space-y-1">
                <div className="text-[18px] font-semibold text-[#172B4D]">
                  Process Temperature vs. +3.0 °C Alarm Line
                </div>
                <p className="text-[16px] text-[#52647A]">
                  Compares Condition A vs. B averages against the target ({nominalTempC.toFixed(1)} °C) and warning limit ({alarmThresholdC.toFixed(1)} °C).
                </p>
              </div>

              <div className="space-y-2">
                <div className="relative h-8 bg-[#FFFFFF] border border-[#DCE3EB] rounded overflow-hidden">
                  <div
                    className="absolute inset-y-0 right-0 bg-[#FEE2E2] border-l-2 border-[#B42318]"
                    style={{ left: `${toTempPct(alarmThresholdC)}%` }}
                  />
                  <div
                    title={`Target ${nominalTempC.toFixed(1)} °C`}
                    className="absolute inset-y-0 w-0.5 bg-[#52647A]"
                    style={{ left: `${toTempPct(nominalTempC)}%` }}
                  />
                  <div
                    title={`${condALabel}: ${meanA.toFixed(2)} °C`}
                    className="absolute top-1 bottom-1 w-2.5 -ml-1 rounded-xs bg-[#175CD3]"
                    style={{ left: `${toTempPct(meanA)}%` }}
                  />
                  <div
                    title={`${condBLabel}: ${meanB.toFixed(2)} °C`}
                    className="absolute top-1 bottom-1 w-2.5 -ml-1 rounded-xs bg-[#B45309]"
                    style={{ left: `${toTempPct(meanB)}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[14px] font-mono tabular-nums text-[#52647A]">
                  <span>{tempMin.toFixed(1)} °C</span>
                  <span className="text-[#172B4D] font-semibold">Target {nominalTempC.toFixed(1)} °C</span>
                  <span className="text-[#B42318] font-semibold">Alarm {alarmThresholdC.toFixed(1)} °C</span>
                  <span>{tempMax.toFixed(1)} °C</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[16px]">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3">
                  <div className="text-[#175CD3] font-semibold truncate">{condALabel}</div>
                  <div className="font-mono tabular-nums text-[#172B4D] mt-1 font-semibold">
                    Mean {meanA.toFixed(2)} °C · {exceedA} alarms
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3">
                  <div className="text-[#B45309] font-semibold truncate">{condBLabel}</div>
                  <div className="font-mono tabular-nums text-[#172B4D] mt-1 font-semibold">
                    Mean {meanB.toFixed(2)} °C · {exceedB} alarms
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <div className="text-[18px] font-semibold text-[#172B4D]">
                  8-Bit Pixel Saturation [0, 255] &amp; Image Clarity (PSNR)
                </div>
                <p className="text-[16px] text-[#52647A] leading-[1.6]">
                  When noise pushes pixel values past 0 or 255, they get chopped off (clipped), erasing detail in bright or dark areas.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[16px]">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                  <div className="text-[#175CD3] font-semibold truncate">{condALabel}</div>
                  <div className="text-[22px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {psnrA} <span className="text-[15px] font-normal text-[#52647A]">dB PSNR</span>
                  </div>
                  <div className="text-[14px] font-mono tabular-nums text-[#52647A]">
                    Avg Brightness={lumaMeanA.toFixed(1)} · Clipped {((clippedA / Math.max(1, totalChannels)) * 100).toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                  <div className="text-[#B45309] font-semibold truncate">{condBLabel}</div>
                  <div className="text-[22px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {psnrB} <span className="text-[15px] font-normal text-[#52647A]">dB PSNR</span>
                  </div>
                  <div className="text-[14px] font-mono tabular-nums text-[#52647A]">
                    Avg Brightness={lumaMeanB.toFixed(1)} · Clipped {((clippedB / Math.max(1, totalChannels)) * 100).toFixed(2)}%
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Part F: Engineering Challenge */}
      {onApplyChallengePatch && (
        <EngineeringChallengeCard
          testId="inv2-challenge-card"
          accentColor="emerald"
          title={
            mode === 'temperature'
              ? 'Stop Noisy False Alarms Without Missing Real Overheating'
              : 'Fix Washed-Out, Clipped Camera Images'
          }
          problemStory={
            mode === 'temperature'
              ? 'A short window (N = 40) with heavy sensor jitter (σ = 1.4 °C) makes the average temperature wobble wildly even during normal operation.'
              : 'Strong noise (σ = 55) plus a brightness shift (+20) pushes many pixels over 255 and drops PSNR below 15 dB.'
          }
          goalText={
            mode === 'temperature'
              ? 'See how a longer window (N = 1,000) calms random error, then compare steady vs. overheating logs.'
              : 'Bring PSNR above 22 dB and cut clipped pixels below 1%.'
          }
          onLoadProblem={() =>
            onApplyChallengePatch(
              mode === 'temperature'
                ? {
                    compareMode: 'window',
                    regimeA: 'stable',
                    regimeB: 'stable',
                    noiseStd: 1.4,
                    shortWindowN: 40,
                    longWindowN: 120,
                  }
                : {
                    imgCompareMode: 'intensity',
                    imgNoiseStdA: 12,
                    imgNoiseStdB: 55,
                    imgNoiseMean: 20,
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
