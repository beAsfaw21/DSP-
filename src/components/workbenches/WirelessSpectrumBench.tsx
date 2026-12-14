import React, { useState } from 'react';
import { ArrowRight, BarChart2, Radio } from 'lucide-react';
import { SpectralMethodComparison } from '../../dsp';

interface WirelessSpectrumBenchProps {
  mode: 'wireless' | 'audio';
  fs: number;
  nperseg: number;
  overlapRatio: number;
  windowType: 'hann' | 'rectangular';
  spectralComparison: SpectralMethodComparison;
  // Wireless power budget metrics
  desiredPower?: number;
  noisePower?: number;
  interferencePower?: number;
  sinrDb?: number;
  snrDb?: number;
  peakFreqHz: number;
  peakPsdDb: number;
  condALabel: string;
  condBLabel: string;
  // Audio spectral extras
  centroidA?: number;
  centroidB?: number;
}

type RxStage = 'source' | 'noise' | 'jammer' | 'window' | 'welch';

export const WirelessSpectrumBench: React.FC<WirelessSpectrumBenchProps> = ({
  mode,
  fs,
  nperseg,
  overlapRatio,
  windowType,
  spectralComparison,
  desiredPower = 0,
  noisePower = 0,
  interferencePower = 0,
  sinrDb = 0,
  snrDb = 0,
  peakFreqHz,
  peakPsdDb,
  condALabel,
  condBLabel,
  centroidA = 0,
  centroidB = 0,
}) => {
  const [activeStage, setActiveStage] = useState<RxStage>('welch');
  const [methodTab, setMethodTab] = useState<'periodogram' | 'window'>('periodogram');

  const totalPower = Math.max(desiredPower + noisePower + interferencePower, 1e-12);
  const desiredPct = (desiredPower / totalPower) * 100;
  const noisePct = (noisePower / totalPower) * 100;
  const intPct = (interferencePower / totalPower) * 100;

  const stages: { id: RxStage; num: string; title: string; detail: string }[] = [
    {
      id: 'source',
      num: '01',
      title: mode === 'wireless' ? 'Desired Carrier' : 'Audio Input',
      detail: mode === 'wireless' ? (desiredPower > 0 ? `${desiredPower.toFixed(3)} V²` : 'Disabled') : `${fs} Hz mono`,
    },
    {
      id: 'noise',
      num: '02',
      title: 'Channel Noise',
      detail: mode === 'wireless' ? `${noisePower.toFixed(3)} V²` : `Centroid ${centroidB.toFixed(0)} Hz`,
    },
    {
      id: 'jammer',
      num: '03',
      title: mode === 'wireless' ? 'Narrowband Jammer' : 'Interference Tone',
      detail: mode === 'wireless' ? `${interferencePower.toFixed(3)} V²` : `Peak ${peakFreqHz.toFixed(0)} Hz`,
    },
    {
      id: 'window',
      num: '04',
      title: 'Window Taper',
      detail: `${windowType === 'hann' ? 'Hann (1.50)' : 'Rect (1.00)'}`,
    },
    {
      id: 'welch',
      num: '05',
      title: 'Welch Averager',
      detail: `K=${spectralComparison.welchActive.numSegments} · Δf=${spectralComparison.welchActive.df.toFixed(1)} Hz`,
    },
  ];

  return (
    <section
      aria-label="Interactive Spectral Analyzer and Method Workbench"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv4-spectrum-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {mode === 'wireless'
              ? 'RF Receiver Signal Chain, Power Budget & Spectral Method Sandbox'
              : 'Audio Spectral Chain, Window Leakage & Periodogram Variance Sandbox'}
          </span>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-400">
          Peak {peakFreqHz.toFixed(1)} Hz ({peakPsdDb.toFixed(1)} dB/Hz) · Overlap {Math.round(overlapRatio * 100)}%
        </span>
      </div>

      {/* Clickable 5-stage receiver / analyzer signal chain */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {stages.map((st, idx) => {
          const active = activeStage === st.id;
          return (
            <div key={st.id} className="flex items-stretch gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`flex-1 min-w-0 text-left rounded-md border px-3 py-2 transition-colors ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/70 text-slate-50'
                    : 'bg-[#070B14] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-[11px] font-mono text-sky-400">{st.num}</div>
                <div className="text-xs font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 truncate">
                  {st.detail}
                </div>
              </button>
              {idx < stages.length - 1 && (
                <div className="hidden lg:flex items-center text-slate-600 shrink-0">
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Stage telemetry / Power budget */}
        <div className="lg:col-span-5 lab-grid-surface border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3">
          {mode === 'wireless' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">Condition B Receiver Power Budget</span>
                <span className="font-mono tabular-nums text-amber-300">
                  SINR = {Number.isFinite(sinrDb) ? `${sinrDb.toFixed(2)} dB` : 'N/A'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="h-4 bg-slate-900 border border-slate-800 rounded overflow-hidden flex">
                  <div
                    title={`Desired Signal: ${desiredPct.toFixed(1)}%`}
                    className="h-full bg-emerald-400/85"
                    style={{ width: `${desiredPct}%` }}
                  />
                  <div
                    title={`Noise Floor: ${noisePct.toFixed(1)}%`}
                    className="h-full bg-cyan-400/80"
                    style={{ width: `${noisePct}%` }}
                  />
                  <div
                    title={`Narrowband Interference: ${intPct.toFixed(1)}%`}
                    className="h-full bg-amber-400/90"
                    style={{ width: `${intPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-slate-300">
                  <span className="text-emerald-300">Signal {desiredPct.toFixed(1)}%</span>
                  <span className="text-cyan-300">Noise {noisePct.toFixed(1)}%</span>
                  <span className="text-amber-300">Jammer {intPct.toFixed(1)}%</span>
                </div>
              </div>

              <div className="bg-[#070B14] border border-slate-800 rounded p-2.5 text-xs text-slate-300 leading-relaxed">
                {activeStage === 'source' &&
                  `Desired BPSK IF signal contributes ${desiredPower.toFixed(4)} V² (white-noise SNR = ${Number.isFinite(snrDb) ? `${snrDb.toFixed(2)} dB` : 'N/A'}).`}
                {activeStage === 'noise' &&
                  `Channel noise adds ${noisePower.toFixed(4)} V² across [0, ${fs / 2} Hz]; AR(1) correlation tilts power toward low frequencies via Wiener-Khinchin.`}
                {activeStage === 'jammer' &&
                  `Narrowband interferers contribute ${interferencePower.toFixed(4)} V², compressing SINR to ${Number.isFinite(sinrDb) ? `${sinrDb.toFixed(2)} dB` : 'N/A'}.`}
                {activeStage === 'window' &&
                  `${windowType === 'hann' ? 'Hann' : 'Rectangular'} taper sets ENBW = ${spectralComparison.welchActive.enbwBins.toFixed(2)} bins (${spectralComparison.welchActive.enbwHz.toFixed(1)} Hz).`}
                {activeStage === 'welch' &&
                  `Averaging K = ${spectralComparison.welchActive.numSegments} segments (N=${nperseg}) cuts floor ripple std to ${spectralComparison.welchFloorRippleStdDb.toFixed(2)} dB.`}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-200">
                Active Audio Spectral Shift ({condALabel} vs {condBLabel})
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-cyan-300 font-sans text-[11px]">Cond A Centroid</div>
                  <div className="text-base font-bold text-slate-100 mt-0.5">
                    {centroidA.toFixed(0)} Hz
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-amber-300 font-sans text-[11px]">Cond B Centroid</div>
                  <div className="text-base font-bold text-slate-100 mt-0.5">
                    {centroidB.toFixed(0)} Hz
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Higher centroid indicates broadband high-frequency noise lift; lower centroid under AR(1) indicates low-frequency rumble dominance.
              </p>
            </div>
          )}
        </div>

        {/* Right: Live Computational Method Comparison on Exact Active Signal */}
        <div className="lg:col-span-7 bg-[#070B14] border border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <BarChart2 className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              Live Method Comparison (Computed on Active Cond B Signal)
            </span>

            <div className="inline-flex items-center gap-1 p-0.5 bg-[#0B1220] border border-slate-800 rounded">
              <button
                type="button"
                onClick={() => setMethodTab('periodogram')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                  methodTab === 'periodogram'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Welch vs. Raw FFT
              </button>
              <button
                type="button"
                onClick={() => setMethodTab('window')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                  methodTab === 'window'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Hann vs. Rectangular
              </button>
            </div>
          </div>

          {methodTab === 'periodogram' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-[#0B1220] border border-cyan-500/35 rounded p-3 space-y-1">
                <div className="text-cyan-300 font-semibold">
                  Welch PSD (K = {spectralComparison.welchActive.numSegments} segments)
                </div>
                <div className="font-mono tabular-nums text-slate-100">
                  Floor Ripple Std: {spectralComparison.welchFloorRippleStdDb.toFixed(2)} dB
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  Bin spacing Δf = {spectralComparison.welchActive.df.toFixed(2)} Hz
                </div>
              </div>
              <div className="bg-[#0B1220] border border-amber-500/35 rounded p-3 space-y-1">
                <div className="text-amber-300 font-semibold">
                  Raw Single-Block Periodogram (K = 1)
                </div>
                <div className="font-mono tabular-nums text-slate-100">
                  Floor Ripple Std: {spectralComparison.periodogramFloorRippleStdDb.toFixed(2)} dB
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  Bin spacing Δf = {spectralComparison.singlePeriodogram.df.toFixed(2)} Hz
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-[#0B1220] border border-emerald-500/35 rounded p-3 space-y-1">
                <div className="text-emerald-300 font-semibold">Hann Window (ENBW 1.50 bins)</div>
                <div className="font-mono tabular-nums text-slate-100">
                  Skirt Sidelobe: {spectralComparison.hannSidelobeFloorDb.toFixed(1)} dB/Hz
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  ENBW = {spectralComparison.welchHann.enbwHz.toFixed(2)} Hz
                </div>
              </div>
              <div className="bg-[#0B1220] border border-amber-500/35 rounded p-3 space-y-1">
                <div className="text-amber-300 font-semibold">Rectangular Window (ENBW 1.00 bin)</div>
                <div className="font-mono tabular-nums text-slate-100">
                  Skirt Sidelobe: {spectralComparison.rectSidelobeFloorDb.toFixed(1)} dB/Hz
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  Hann suppression gain: {spectralComparison.sidelobeSuppressionGainDb >= 0 ? '+' : ''}
                  {spectralComparison.sidelobeSuppressionGainDb.toFixed(1)} dB
                </div>
              </div>
            </div>
          )}

          <p className="text-xs text-slate-400 leading-relaxed">
            {methodTab === 'periodogram'
              ? 'An unaveraged K = 1 FFT achieves finer bin spacing Δf but suffers constant ~5.6 dB exponential variance across the noise floor; Welch averaging stabilizes the floor so weak signals remain readable.'
              : 'Rectangular windows offer the narrowest main lobe (1.00 bin) for equal-height closely spaced tones, but leak strong off-bin energy (+18 dB+ higher sidelobes) that masks weaker neighbors.'}
          </p>
        </div>
      </div>
    </section>
  );
};
