import React, { useState } from 'react';
import { Activity, Cog, Compass } from 'lucide-react';
import { AcfEstimatorComparison } from '../../dsp';

interface MachineVibrationRigProps {
  mode: 'vibration' | 'audio';
  // Vibration parameters & executed outputs
  rpm: number;
  vibModeA: 'normal' | 'periodic';
  vibModeB: 'normal' | 'periodic';
  rmsA: number;
  rmsB: number;
  periodicAmp: number;
  bgNoiseStd: number;
  vibCorrA: number;
  expectedPeriodSamples: number;
  fs: number;
  acfComparison: AcfEstimatorComparison;
  // Audio fields when in audio pitch mode
  audioSourceLabel?: string;
  audioReliableA?: boolean;
  audioFreqA?: number | null;
  audioLagA?: number | null;
  audioReliableB?: boolean;
  audioFreqB?: number | null;
  audioLagB?: number | null;
}

export const MachineVibrationRig: React.FC<MachineVibrationRigProps> = ({
  mode,
  rpm,
  vibModeA,
  vibModeB,
  rmsA,
  rmsB,
  periodicAmp,
  bgNoiseStd,
  vibCorrA,
  expectedPeriodSamples,
  fs,
  acfComparison,
  audioSourceLabel,
  audioReliableA,
  audioFreqA,
  audioLagA,
  audioReliableB,
  audioFreqB,
  audioLagB,
}) => {
  const [inspectTarget, setInspectTarget] = useState<'A' | 'B'>('B');
  const [probeLag, setProbeLag] = useState<number>(() =>
    Math.max(1, Math.min(acfComparison.biased.lags.length - 1, Math.round(expectedPeriodSamples))),
  );

  const clampedProbeLag = Math.max(1, Math.min(acfComparison.biased.lags.length - 1, probeLag));
  const probeRhoBiased = acfComparison.biased.normalized[clampedProbeLag] ?? 0;
  const probeRhoUnbiased = acfComparison.unbiased.normalized[clampedProbeLag] ?? 0;
  const probeMs = (clampedProbeLag / Math.max(1, fs)) * 1000;
  const probeHz = fs / clampedProbeLag;

  // Angular rotation period scaled cleanly from executed RPM (visual proxy: 360deg every 60/rpm scaled for readability)
  const rotorPeriodSec = Math.max(0.35, Math.min(4.0, 2400 / Math.max(300, rpm)));
  const activeMode = inspectTarget === 'A' ? vibModeA : vibModeB;
  const activeRms = inspectTarget === 'A' ? rmsA : rmsB;
  const activeToneClass = inspectTarget === 'A' ? 'text-cyan-300' : 'text-amber-300';
  const activeStroke = inspectTarget === 'A' ? '#22d3ee' : '#f59e0b';
  const fundamentalHz = rpm / 60;

  return (
    <section
      aria-label="Interactive Autocorrelation and Vibration Rig"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv3-vibration-rig"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-300">
          <Cog className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {mode === 'vibration'
              ? 'Coupled Rotating Shaft & Accelerometer Diagnostic Rig'
              : 'Audio Lag-to-Period & Biased vs. Unbiased Estimator Bench'}
          </span>
        </div>

        {mode === 'vibration' && (
          <div className="inline-flex items-center gap-1 p-1 bg-[#070B14] border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setInspectTarget('A')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                inspectTarget === 'A'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Inspect Scenario A ({vibModeA})
            </button>
            <button
              type="button"
              onClick={() => setInspectTarget('B')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                inspectTarget === 'B'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Inspect Scenario B ({vibModeB})
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Coupled SVG Rotor Rig (Vibration) or Audio Pitch Readout */}
        <div className="lg:col-span-6 lab-grid-surface border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3">
          {mode === 'vibration' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={`font-semibold ${activeToneClass}`}>
                  Scenario {inspectTarget} · {activeMode === 'periodic' ? 'Periodic Rotor Imbalance Active' : 'Normal Random Vibration'}
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {rpm} RPM ({fundamentalHz.toFixed(1)} Hz)
                </span>
              </div>

              <div className="flex items-center justify-center py-2">
                <svg
                  viewBox="0 0 320 150"
                  className="w-full max-w-[340px] h-auto"
                  role="img"
                  aria-label={`Rotating shaft schematic at ${rpm} RPM in ${activeMode} mode with RMS ${activeRms.toFixed(3)} mm/s`}
                >
                  {/* Bearing pedestal & accelerometer housing */}
                  <rect
                    x="18"
                    y="116"
                    width="284"
                    height="16"
                    rx="2"
                    fill="#0F172A"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                  <rect
                    x="56"
                    y="44"
                    width="88"
                    height="72"
                    rx="4"
                    fill="#0B111E"
                    stroke="#334155"
                    strokeWidth="1.2"
                  />
                  {/* Accelerometer sensor block mounted on top of bearing */}
                  <rect
                    x="86"
                    y="24"
                    width="28"
                    height="20"
                    rx="2"
                    fill="#111827"
                    stroke={activeStroke}
                    strokeWidth="1.5"
                  />
                  <line x1="100" y1="24" x2="100" y2="12" stroke={activeStroke} strokeWidth="1.5" />
                  <text x="122" y="20" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                    Accel fs={fs} Hz
                  </text>

                  {/* Rotating Rotor Assembly driven by executed RPM */}
                  <g
                    className="animate-rotor"
                    style={{ '--rotor-period': `${rotorPeriodSec}s` } as React.CSSProperties}
                  >
                    <circle
                      cx="100"
                      cy="80"
                      r="26"
                      fill="#070B14"
                      stroke={activeStroke}
                      strokeWidth="2"
                    />
                    <line x1="78" y1="80" x2="122" y2="80" stroke="#475569" strokeWidth="2" />
                    <line x1="100" y1="58" x2="100" y2="102" stroke="#475569" strokeWidth="2" />
                    <circle cx="100" cy="80" r="5" fill="#E2E8F0" />
                    {activeMode === 'periodic' && (
                      <circle cx="100" cy="58" r="5.5" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1" />
                    )}
                  </g>

                  {/* Signal Lead to RMS Gauge */}
                  <path
                    d="M 114 34 L 185 34 L 185 52"
                    fill="none"
                    stroke={activeStroke}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <rect
                    x="166"
                    y="52"
                    width="132"
                    height="52"
                    rx="4"
                    fill="#070B14"
                    stroke="#1E293B"
                    strokeWidth="1"
                  />
                  <text x="176" y="69" fill="#94A3B8" fontSize="9" fontFamily="sans-serif">
                    RMS Vibration
                  </text>
                  <text
                    x="176"
                    y="89"
                    fill={activeStroke}
                    fontSize="15"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {activeRms.toFixed(3)} mm/s
                  </text>
                  <text x="176" y="100" fill="#64748B" fontSize="8.5" fontFamily="monospace">
                    T ≈ {expectedPeriodSamples.toFixed(1)} samples
                  </text>
                </svg>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                <div className="bg-[#070B14] border border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-400">AR(1) a</div>
                  <div className="text-slate-100">{vibCorrA.toFixed(2)}</div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-400">Bg Noise σ</div>
                  <div className="text-slate-100">{bgNoiseStd.toFixed(2)}</div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-400">Periodic Amp</div>
                  <div className="text-slate-100">
                    {activeMode === 'periodic' ? `${periodicAmp.toFixed(2)} mm/s` : '0.00 (off)'}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Activity className="w-4 h-4 text-teal-300" aria-hidden="true" />
                <span>Audio Pitch Periodicity Summary ({audioSourceLabel})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-cyan-300 font-medium">Condition A Pitch</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-slate-100">
                    {audioReliableA && audioFreqA ? `${audioFreqA.toFixed(1)} Hz` : 'No Pitch'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {audioLagA ? `Peak lag k_p = ${audioLagA}` : 'Below periodicity gate'}
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
                  <div className="text-amber-300 font-medium">Condition B Pitch</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-slate-100">
                    {audioReliableB && audioFreqB ? `${audioFreqB.toFixed(1)} Hz` : 'Masked / None'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {audioLagB ? `Peak lag k_p = ${audioLagB}` : 'Masked by noise or sweep'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Interactive Lag-to-Period Probe + Live Biased vs Unbiased Estimator Comparator */}
        <div className="lg:col-span-6 bg-[#070B14] border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                <Compass className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
                Interactive Lag-to-Period Probe (k → τ → f₀)
              </span>
              <span className="font-mono tabular-nums text-teal-300">
                k = {clampedProbeLag} samples
              </span>
            </div>

            <input
              type="range"
              aria-label="Probe autocorrelation lag k"
              min={1}
              max={Math.max(1, acfComparison.biased.lags.length - 1)}
              step={1}
              value={clampedProbeLag}
              onChange={(e) => setProbeLag(Number(e.target.value))}
              className="w-full"
            />

            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div className="bg-[#0B1220] border border-slate-800 rounded p-2">
                <div className="text-slate-400 text-[11px]">Lag Time τ</div>
                <div className="text-slate-100 font-semibold">{probeMs.toFixed(2)} ms</div>
              </div>
              <div className="bg-[#0B1220] border border-slate-800 rounded p-2">
                <div className="text-slate-400 text-[11px]">Period Freq</div>
                <div className="text-cyan-300 font-semibold">{probeHz.toFixed(1)} Hz</div>
              </div>
              <div className="bg-[#0B1220] border border-slate-800 rounded p-2">
                <div className="text-slate-400 text-[11px]">Biased ρ[k]</div>
                <div className="text-amber-300 font-semibold">{probeRhoBiased.toFixed(3)}</div>
              </div>
            </div>
          </div>

          {/* Live Computational Method Comparison: Biased vs Unbiased ACF on exact same signal */}
          <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-semibold text-slate-200">
                Live Estimator Check: Biased (1/N) vs. Unbiased (1/(N−k))
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                at k = {clampedProbeLag}: {probeRhoBiased.toFixed(3)} vs {probeRhoUnbiased.toFixed(3)}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Computed live on the exact active signal: tail RMS (lags {Math.floor(acfComparison.tailLag * 0.65)}–{acfComparison.tailLag}) is{' '}
              <span className="font-mono text-emerald-300">{acfComparison.biasedTailRms.toFixed(4)}</span> (Biased) vs{' '}
              <span className="font-mono text-amber-300">{acfComparison.unbiasedTailRms.toFixed(4)}</span> (Unbiased,{' '}
              <span className="font-mono">{acfComparison.tailAmplificationFactor.toFixed(2)}×</span> tail ripple).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
