import React from 'react';
import { BarChart3, Thermometer, Image as ImageIcon } from 'lucide-react';
import { ConvergencePoint, VarianceEstimatorComparison } from '../../dsp';

interface ProcessConvergenceBenchProps {
  mode: 'temperature' | 'image';
  convergence: ConvergencePoint[];
  besselCheck: VarianceEstimatorComparison;
  // Temperature fields
  nominalTempC?: number;
  alarmThresholdC?: number;
  meanA?: number;
  meanB?: number;
  exceedA?: number;
  exceedB?: number;
  condALabel: string;
  condBLabel: string;
  // Image fields
  lumaMeanA?: number;
  lumaMeanB?: number;
  clippedA?: number;
  clippedB?: number;
  totalChannels?: number;
  psnrA?: string;
  psnrB?: string;
}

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
}) => {
  const maxSe = Math.max(...convergence.map((c) => c.theoreticalSE), 1e-6);

  // Temperature meter scale helper
  const tempMin = nominalTempC - 3;
  const tempMax = nominalTempC + 6.5;
  const toTempPct = (v: number) =>
    Math.max(2, Math.min(98, ((v - tempMin) / Math.max(tempMax - tempMin, 1)) * 100));

  return (
    <section
      aria-label="Process Convergence and Control Workbench"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv2-process-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
          {mode === 'temperature' ? (
            <Thermometer className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {mode === 'temperature'
              ? 'Process Control & 1/√N Estimation Funnel Workbench'
              : 'Spatial RGB Quantization & 8-Bit Clipping Workbench'}
          </span>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-400">
          Bessel Correction Factor N/(N−1) = {besselCheck.besselRatio.toFixed(5)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Standard Error Funnel & Live Bessel (N-1 vs N) Comparison */}
        <div className="lg:col-span-6 lab-grid-surface border border-slate-800 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              1/√N Standard-Error Funnel (Theoretical Lab)
            </span>
            <span className="font-mono text-emerald-300">SE = σ / √N</span>
          </div>

          <div className="space-y-2 text-xs font-mono tabular-nums">
            {convergence.map((pt) => {
              const pct = Math.max(6, (pt.theoreticalSE / maxSe) * 100);
              return (
                <div key={pt.n} className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>N = {pt.n.toLocaleString()}</span>
                    <span>
                      SE = {pt.theoreticalSE.toFixed(4)} · |x̄−μ| = {pt.meanAbsError.toFixed(4)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-900 border border-slate-800 rounded overflow-hidden">
                    <div
                      className="h-full bg-emerald-400/80 transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Bessel Estimator Comparison on Active Theory Signal */}
          <div className="pt-2.5 border-t border-slate-800/80 grid grid-cols-2 gap-3 text-xs">
            <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Unbiased s² (÷ N−1)</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-emerald-300 mt-0.5">
                {besselCheck.unbiasedVariance.toFixed(4)}
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
              <div className="text-slate-400">Biased σ̂² (÷ N)</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-amber-300 mt-0.5">
                {besselCheck.biasedVariance.toFixed(4)}{' '}
                <span className="text-[11px] text-slate-400">
                  (−{besselCheck.relativeBiasPct.toFixed(2)}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Mode-specific Application Monitor */}
        <div className="lg:col-span-6 bg-[#070B14] border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-4">
          {mode === 'temperature' ? (
            <>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-200">
                  Thermal Setpoint vs. +3.0 °C Alarm Boundary
                </div>
                <p className="text-xs text-slate-400">
                  Tracks Condition A vs. B sample means relative to nominal {nominalTempC.toFixed(1)} °C and alarm threshold {alarmThresholdC.toFixed(1)} °C.
                </p>
              </div>

              <div className="space-y-2">
                <div className="relative h-7 bg-slate-900 border border-slate-800 rounded overflow-hidden">
                  {/* Alarm zone */}
                  <div
                    className="absolute inset-y-0 right-0 bg-rose-500/20 border-l border-rose-400/70"
                    style={{ left: `${toTempPct(alarmThresholdC)}%` }}
                  />
                  {/* Nominal marker */}
                  <div
                    title={`Nominal ${nominalTempC.toFixed(1)} °C`}
                    className="absolute inset-y-0 w-0.5 bg-slate-300"
                    style={{ left: `${toTempPct(nominalTempC)}%` }}
                  />
                  {/* Cond A mean marker */}
                  <div
                    title={`${condALabel}: ${meanA.toFixed(2)} °C`}
                    className="absolute top-1 bottom-1 w-2 -ml-1 rounded-xs bg-cyan-400"
                    style={{ left: `${toTempPct(meanA)}%` }}
                  />
                  {/* Cond B mean marker */}
                  <div
                    title={`${condBLabel}: ${meanB.toFixed(2)} °C`}
                    className="absolute top-1 bottom-1 w-2 -ml-1 rounded-xs bg-amber-400"
                    style={{ left: `${toTempPct(meanB)}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                  <span>{tempMin.toFixed(1)} °C</span>
                  <span className="text-slate-200">Nominal {nominalTempC.toFixed(1)} °C</span>
                  <span className="text-rose-300">Alarm {alarmThresholdC.toFixed(1)} °C</span>
                  <span>{tempMax.toFixed(1)} °C</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#0B1220] border border-slate-800 rounded p-2.5">
                  <div className="text-cyan-300 font-medium truncate">{condALabel}</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    Mean {meanA.toFixed(2)} °C · {exceedA} alarms
                  </div>
                </div>
                <div className="bg-[#0B1220] border border-slate-800 rounded p-2.5">
                  <div className="text-amber-300 font-medium truncate">{condBLabel}</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    Mean {meanB.toFixed(2)} °C · {exceedB} alarms
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-200">
                  8-Bit Pixel Range [0, 255] Saturation &amp; PSNR Telemetry
                </div>
                <p className="text-xs text-slate-400">
                  Pixels exceeding [0, 255] after additive noise are hard-clamped, compressing tail variance near shadows and highlights.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#0B1220] border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-cyan-300 font-medium truncate">{condALabel}</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-slate-100">
                    {psnrA} <span className="text-xs font-normal text-slate-400">dB PSNR</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-400">
                    Luma μ={lumaMeanA.toFixed(1)} · Clipped {((clippedA / Math.max(1, totalChannels)) * 100).toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#0B1220] border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-amber-300 font-medium truncate">{condBLabel}</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-slate-100">
                    {psnrB} <span className="text-xs font-normal text-slate-400">dB PSNR</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-400">
                    Luma μ={lumaMeanB.toFixed(1)} · Clipped {((clippedB / Math.max(1, totalChannels)) * 100).toFixed(2)}%
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
