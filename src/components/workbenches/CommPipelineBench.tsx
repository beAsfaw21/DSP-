import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, Radio, XCircle } from 'lucide-react';
import { ModulationScheme, theoreticalBerAwgn, theoreticalSerAwgn } from '../../dsp';

interface CommPipelineBenchProps {
  mode: 'comm' | 'image' | 'video';
  modulationA: ModulationScheme;
  modulationB: ModulationScheme;
  snrA: number;
  snrB: number;
  noiseVarA: number;
  noiseVarB: number;
  evmPctA: number;
  evmPctB: number;
  berSummaryA: string;
  berSummaryB: string;
  // Sample bits for interactive stage inspection (comm mode)
  txBitsSample?: number[];
  rxBitsSampleA?: number[];
  rxBitsSampleB?: number[];
  // Media PSNR info when in image/video mode
  mediaQualitySummaryA?: string;
  mediaQualitySummaryB?: string;
}

type LinkStage = 'source' | 'modulator' | 'channel' | 'demod' | 'recovery';

const BIT_PLANE_WEIGHTS = [
  { bit: 7, label: 'MSB (b7)', weight: 128, mseShare: '75.0%' },
  { bit: 6, label: 'b6', weight: 64, mseShare: '18.8%' },
  { bit: 5, label: 'b5', weight: 32, mseShare: '4.7%' },
  { bit: 4, label: 'b4', weight: 16, mseShare: '1.2%' },
  { bit: 3, label: 'b3', weight: 8, mseShare: '0.3%' },
  { bit: 2, label: 'b2', weight: 4, mseShare: '<0.1%' },
  { bit: 1, label: 'b1', weight: 2, mseShare: '<0.1%' },
  { bit: 0, label: 'LSB (b0)', weight: 1, mseShare: '<0.1%' },
];

export const CommPipelineBench: React.FC<CommPipelineBenchProps> = ({
  mode,
  modulationA,
  modulationB,
  snrA,
  snrB,
  noiseVarA,
  noiseVarB,
  evmPctA,
  evmPctB,
  berSummaryA,
  berSummaryB,
  txBitsSample = [],
  rxBitsSampleA = [],
  rxBitsSampleB = [],
  mediaQualitySummaryA,
  mediaQualitySummaryB,
}) => {
  const [activeStage, setActiveStage] = useState<LinkStage>('channel');
  const [inspectCond, setInspectCond] = useState<'A' | 'B'>('B');

  const activeMod = inspectCond === 'A' ? modulationA : modulationB;
  const activeSnr = inspectCond === 'A' ? snrA : snrB;
  const activeNoiseVar = inspectCond === 'A' ? noiseVarA : noiseVarB;
  const activeEvm = inspectCond === 'A' ? evmPctA : evmPctB;
  const activeRxBits = inspectCond === 'A' ? rxBitsSampleA : rxBitsSampleB;

  const stages: { id: LinkStage; num: string; title: string; subtitle: string }[] = [
    {
      id: 'source',
      num: '01',
      title: mode === 'comm' ? 'Binary Source' : mode === 'image' ? 'RGB Pixel Bits' : 'Frame Bitstream',
      subtitle: mode === 'comm' ? 'Seeded {0, 1}' : '24 bits / pixel',
    },
    {
      id: 'modulator',
      num: '02',
      title: 'Symbol Mapper',
      subtitle: `${modulationA.toUpperCase()} vs ${modulationB.toUpperCase()}`,
    },
    {
      id: 'channel',
      num: '03',
      title: 'AWGN Channel',
      subtitle: `${snrA.toFixed(1)} vs ${snrB.toFixed(1)} dB`,
    },
    {
      id: 'demod',
      num: '04',
      title: 'ML Slicer',
      subtitle: `EVM ${evmPctA.toFixed(1)}% vs ${evmPctB.toFixed(1)}%`,
    },
    {
      id: 'recovery',
      num: '05',
      title: mode === 'comm' ? 'Recovered Bits' : 'Reconstructed Media',
      subtitle: mode === 'comm' ? 'XOR Error Audit' : 'MSE / PSNR Output',
    },
  ];

  // Live BPSK vs Gray-QPSK comparative metrics at active SNR
  const thBerAtSnr = theoreticalBerAwgn(activeSnr);
  const bpskSer = theoreticalSerAwgn('bpsk', activeSnr);
  const qpskSer = theoreticalSerAwgn('qpsk', activeSnr);

  return (
    <section
      aria-label="Interactive Digital Communication Transceiver Workbench"
      className="bg-[#0B1220] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4"
      data-testid="inv5-comm-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Interactive End-to-End Transceiver &amp; Error-Mechanism Inspector</span>
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 bg-[#070B14] border border-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => setInspectCond('A')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              inspectCond === 'A'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Inspect Cond A ({modulationA.toUpperCase()} {snrA.toFixed(1)} dB)
          </button>
          <button
            type="button"
            onClick={() => setInspectCond('B')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              inspectCond === 'B'
                ? 'bg-amber-500/20 text-amber-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Inspect Cond B ({modulationB.toUpperCase()} {snrB.toFixed(1)} dB)
          </button>
        </div>
      </div>

      {/* Clickable 5-Stage Transceiver Block Diagram */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {stages.map((st, idx) => {
          const active = activeStage === st.id;
          return (
            <div key={st.id} className="flex items-stretch gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`flex-1 min-w-0 text-left rounded-md border px-3 py-2.5 transition-colors ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/70 text-slate-50'
                    : 'bg-[#070B14] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-sky-400">
                  <span>Stage {st.num}</span>
                  <Cpu className="w-3 h-3 text-slate-500" aria-hidden="true" />
                </div>
                <div className="text-xs font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 truncate">
                  {st.subtitle}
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

      {/* Dynamic Stage Inspector Panel */}
      <div className="lab-grid-surface border border-slate-800 rounded-md p-4 space-y-3">
        {activeStage === 'source' && (
          <div className="space-y-2.5 text-xs">
            <div className="font-semibold text-slate-100">
              Stage 01 · {mode === 'comm' ? 'Binary Bitstream Source (First 24 Bits)' : '24-bpp RGB MSB Bit-Plane Sensitivity'}
            </div>
            {mode === 'comm' ? (
              <div className="flex flex-wrap gap-1.5 font-mono">
                {txBitsSample.slice(0, 24).map((b, idx) => (
                  <span
                    key={idx}
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-700 bg-[#070B14] text-slate-100"
                  >
                    {b}
                  </span>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 font-mono tabular-nums">
                {BIT_PLANE_WEIGHTS.map((bp) => (
                  <div
                    key={bp.bit}
                    className={`rounded border p-2 text-center ${
                      bp.bit >= 6
                        ? 'bg-rose-950/25 border-rose-500/40 text-rose-200'
                        : 'bg-[#070B14] border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{bp.label}</div>
                    <div className="text-xs">±{bp.weight}</div>
                    <div className="text-[10px] text-slate-400">{bp.mseShare} MSE</div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-slate-400">
              {mode === 'comm'
                ? 'Deterministic seeded bits feed the baseband symbol mapper; custom bit prefixes appear at the start of the frame.'
                : 'Uncoded 8-bit RGB channels obey E[MSE] = 21,845 · P_b: flipping b7 shifts pixel brightness by ±128 levels, dominating visible speckles.'}
            </p>
          </div>
        )}

        {activeStage === 'modulator' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
              <div className="font-semibold text-cyan-300">Active Mapping ({activeMod.toUpperCase()})</div>
              <p className="text-slate-300 leading-relaxed">
                {activeMod === 'bpsk'
                  ? 'BPSK maps 1 bit/symbol: 0 → −1, 1 → +1 along the real In-Phase (I) axis (E_s = E_b = 1).'
                  : 'Gray-QPSK maps 2 bits/symbol onto (±1, ±1) so adjacent quadrants differ by exactly 1 bit: 00→(−1,−1), 01→(−1,+1), 11→(+1,+1), 10→(+1,−1) with E_s = 2·E_b.'}
              </p>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1 font-mono tabular-nums">
              <div className="font-sans font-semibold text-amber-300">
                BPSK vs. Gray-QPSK at E_b/N₀ = {activeSnr.toFixed(1)} dB
              </div>
              <div className="text-slate-200">Theoretical BER P_b (identical): {thBerAtSnr.toExponential(3)}</div>
              <div className="text-slate-300">
                BPSK SER: {bpskSer.toExponential(3)} · QPSK SER: {qpskSer.toExponential(3)} (2 bits/sym)
              </div>
            </div>
          </div>
        )}

        {activeStage === 'channel' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-slate-400">Condition {inspectCond} E_b/N₀</div>
              <div className="text-lg font-mono font-bold tabular-nums text-sky-300">
                {activeSnr.toFixed(1)} dB
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Linear ratio = {Math.pow(10, activeSnr / 10).toFixed(2)}×
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-slate-400">Noise Variance σ² = N₀/2</div>
              <div className="text-lg font-mono font-bold tabular-nums text-amber-300">
                {activeNoiseVar.toFixed(4)}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Std Dev σ = {Math.sqrt(activeNoiseVar).toFixed(4)}
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-slate-400">Theoretical Q(√(2E_b/N₀))</div>
              <div className="text-lg font-mono font-bold tabular-nums text-emerald-300">
                {thBerAtSnr.toExponential(2)}
              </div>
              <div className="text-[11px] text-slate-400">Uncoded memoryless AWGN</div>
            </div>
          </div>
        )}

        {activeStage === 'demod' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-slate-300 font-semibold">Hard-Decision Maximum Likelihood Slicer</div>
              <p className="text-slate-400 leading-relaxed">
                {activeMod === 'bpsk'
                  ? 'Decides bit 1 if Re{r} ≥ 0, else 0. Any AWGN realization more negative than −1 flips a transmitted +1 across the I = 0 axis.'
                  : 'Decides I-bit from sign(Re{r}) and Q-bit from sign(Im{r}) independently. Gray coding ensures a single boundary crossing flips only 1 of the 2 bits.'}
              </p>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1 font-mono tabular-nums">
              <div className="font-sans font-semibold text-cyan-300">Constellation Distortion Readout</div>
              <div className="text-base font-bold text-slate-100">
                Cond {inspectCond} RMS EVM = {activeEvm.toFixed(2)}%
              </div>
              <div className="text-[11px] text-slate-400">
                Cond A: {berSummaryA} | Cond B: {berSummaryB}
              </div>
            </div>
          </div>
        )}

        {activeStage === 'recovery' && (
          <div className="space-y-2.5 text-xs">
            {mode === 'comm' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    Stage 05 · Transmitted vs. Recovered Bits (First 24 Bits · Cond {inspectCond})
                  </span>
                  <span className="font-mono text-slate-400">
                    Green = match · Rose = AWGN bit error
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono">
                  {txBitsSample.slice(0, 24).map((txBit, idx) => {
                    const rxBit = activeRxBits[idx] ?? txBit;
                    const err = txBit !== rxBit;
                    return (
                      <div
                        key={idx}
                        title={`Bit #${idx}: TX=${txBit}, RX=${rxBit}`}
                        className={`px-1.5 py-1 rounded border text-center min-w-[30px] ${
                          err
                            ? 'bg-rose-950/40 border-rose-500/70 text-rose-200'
                            : 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200'
                        }`}
                      >
                        <div className="text-[11px] font-bold">{rxBit}</div>
                        <div className="flex justify-center mt-0.5">
                          {err ? (
                            <XCircle className="w-2.5 h-2.5 text-rose-400" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" aria-hidden="true" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono tabular-nums">
                <div className="bg-[#070B14] border border-cyan-500/35 rounded p-3">
                  <div className="font-sans font-semibold text-cyan-300">Condition A Reconstruction</div>
                  <div className="text-slate-100 mt-1">{mediaQualitySummaryA ?? berSummaryA}</div>
                </div>
                <div className="bg-[#070B14] border border-amber-500/35 rounded p-3">
                  <div className="font-sans font-semibold text-amber-300">Condition B Reconstruction</div>
                  <div className="text-slate-100 mt-1">{mediaQualitySummaryB ?? berSummaryB}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
