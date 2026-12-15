import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, Radio, XCircle } from 'lucide-react';
import { ModulationScheme, theoreticalBerAwgn, theoreticalSerAwgn } from '../../dsp';
import { MathFormula } from '../engineering/MathFormula';
import {
  ChallengeAction,
  ChallengeMetricSnapshot,
  EngineeringChallengeCard,
} from './EngineeringChallengeCard';

interface CommPipelineBenchProps {
  mode: 'comm' | 'image' | 'video' | 'audio';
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
  txBitsSample?: number[];
  rxBitsSampleA?: number[];
  rxBitsSampleB?: number[];
  mediaQualitySummaryA?: string;
  mediaQualitySummaryB?: string;
  onApplyChallengePatch?: (patch: Record<string, unknown>) => void;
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

const AUDIO_PCM_WEIGHTS = [
  { bit: 15, label: 'Sign (b15)', step: '±1.00 FS', impact: 'Loud full-scale pop' },
  { bit: 14, label: 'b14', step: '±0.50 FS', impact: 'Sharp click' },
  { bit: 13, label: 'b13', step: '±0.25 FS', impact: 'Audible crackle' },
  { bit: 12, label: 'b12', step: '±0.125 FS', impact: 'Mild snap' },
  { bit: 8, label: 'b8 (High/Low)', step: '±0.008 FS', impact: 'Soft tick' },
  { bit: 4, label: 'b4', step: '±0.0005 FS', impact: 'Quiet grit' },
  { bit: 1, label: 'b1', step: '±0.00006 FS', impact: 'Inaudible' },
  { bit: 0, label: 'LSB (b0)', step: '±0.00003 FS', impact: 'Faint hiss' },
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
  onApplyChallengePatch,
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
      title:
        mode === 'comm'
          ? '1s & 0s Source'
          : mode === 'image'
            ? 'Image Pixel Bits'
            : mode === 'video'
              ? 'Video Bits'
              : 'Audio PCM Bits',
      subtitle: mode === 'comm' ? 'Random bits' : mode === 'audio' ? '16 bits / sample' : '24 bits / pixel',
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
      title: 'Noisy Channel',
      subtitle: `${snrA.toFixed(1)} vs ${snrB.toFixed(1)} dB`,
    },
    {
      id: 'demod',
      num: '04',
      title: 'Receiver Slicer',
      subtitle: `EVM ${evmPctA.toFixed(1)}% vs ${evmPctB.toFixed(1)}%`,
    },
    {
      id: 'recovery',
      num: '05',
      title: mode === 'comm' ? 'Recovered Bits' : mode === 'audio' ? 'Rebuilt Audio' : 'Rebuilt Picture',
      subtitle: mode === 'comm' ? 'Check errors' : mode === 'audio' ? 'Audio SNR / Clicks' : 'Clarity / PSNR',
    },
  ];

  const thBerAtSnr = theoreticalBerAwgn(activeSnr);
  const bpskSer = theoreticalSerAwgn('bpsk', activeSnr);
  const qpskSer = theoreticalSerAwgn('qpsk', activeSnr);

  const liveMetrics: ChallengeMetricSnapshot[] =
    mode === 'comm'
      ? [
          { label: 'Cond A BER', value: berSummaryA },
          { label: 'Cond B BER', value: berSummaryB },
          { label: 'Cond B EVM', value: `${evmPctB.toFixed(1)}%` },
        ]
      : [
          {
            label: 'Cond A Output',
            value: mediaQualitySummaryA ?? berSummaryA,
          },
          {
            label: 'Cond B Output',
            value: mediaQualitySummaryB ?? berSummaryB,
          },
          {
            label: 'Cond B SNR',
            value: `${snrB.toFixed(1)} dB`,
          },
        ];

  const challengeSolutions: ChallengeAction[] =
    mode === 'comm'
      ? [
          {
            id: 'boost-snr',
            label: '1. Raise Cond B SNR to 7.5 dB',
            onApply: () => onApplyChallengePatch?.({ snrB: 7.5 }),
            explanation:
              'Raising signal strength per bit from 1.5 dB to 7.5 dB pushes noise far inside the decision boundary, cutting bit errors by more than 100×.',
          },
          {
            id: 'compare-mod',
            label: '2. Compare BPSK vs. Gray-QPSK at 7.5 dB',
            onApply: () =>
              onApplyChallengePatch?.({
                modulationA: 'bpsk',
                modulationB: 'qpsk',
                snrA: 7.5,
                snrB: 7.5,
              }),
            explanation:
              'With Gray coding at matched Eb/N0, QPSK matches BPSK bit error rate while sending 2× as many bits per symbol!',
          },
        ]
      : mode === 'audio'
        ? [
            {
              id: 'audio-boost-snr',
              label: '1. Raise Channel SNR to 8.5 dB',
              onApply: () => onApplyChallengePatch?.({ snrB: 8.5 }),
              explanation:
                'Raising Eb/N0 to 8.5 dB drops BER below 10⁻⁴, preventing sign/MSB flips that cause loud full-scale pops and restoring clean waveform SNR.',
            },
            {
              id: 'audio-test-qpsk',
              label: '2. Test Gray-QPSK at 8.5 dB',
              onApply: () => onApplyChallengePatch?.({ modulationB: 'qpsk', snrB: 8.5 }),
              explanation:
                'Gray-QPSK doubles audio bitrate (2 bits/symbol) while keeping almost identical reconstructed audio SNR at matched Eb/N0.',
            },
          ]
        : [
            {
              id: 'media-boost-snr',
              label: '1. Raise Channel SNR to 8.5 dB',
              onApply: () => onApplyChallengePatch?.({ snrB: 8.5 }),
              explanation:
                'Pushing SNR to 8.5 dB cuts bit error probability below 10⁻⁴, stopping random bright/dark RGB speckles caused by MSB bit flips.',
            },
            {
              id: 'media-test-qpsk',
              label: '2. Test Gray-QPSK at 8.5 dB',
              onApply: () => onApplyChallengePatch?.({ modulationB: 'qpsk', snrB: 8.5 }),
              explanation:
                'Gray-QPSK doubles transmission speed (2 bits/symbol) and preserves nearly identical image PSNR at the same Eb/N0.',
            },
          ];

  return (
    <section
      aria-label="Interactive Digital Communication Transceiver Workbench"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-5 sm:p-6 space-y-5"
      data-testid="inv5-comm-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
          <Radio className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          <span>E1. Interactive System Diagram: End-to-End Digital Transmission Chain</span>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md">
          <button
            type="button"
            onClick={() => setInspectCond('A')}
            className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
              inspectCond === 'A'
                ? 'bg-[#175CD3] text-[#FFFFFF]'
                : 'text-[#52647A] hover:text-[#172B4D]'
            }`}
          >
            Inspect A ({modulationA.toUpperCase()} {snrA.toFixed(1)} dB)
          </button>
          <button
            type="button"
            onClick={() => setInspectCond('B')}
            className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
              inspectCond === 'B'
                ? 'bg-[#B45309] text-[#FFFFFF]'
                : 'text-[#52647A] hover:text-[#172B4D]'
            }`}
          >
            Inspect B ({modulationB.toUpperCase()} {snrB.toFixed(1)} dB)
          </button>
        </div>
      </div>

      {/* Clickable 5-Stage Transceiver Block Diagram */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {stages.map((st, idx) => {
          const active = activeStage === st.id;
          return (
            <div key={st.id} className="flex items-stretch gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveStage(st.id)}
                className={`flex-1 min-w-0 text-left rounded-md border px-3.5 py-2.5 transition-colors ${
                  active
                    ? 'bg-[#EFF6FF] border-[#175CD3] text-[#172B4D]'
                    : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                }`}
              >
                <div className="flex items-center justify-between text-[14px] font-mono font-semibold text-[#175CD3]">
                  <span>Step {st.num}</span>
                  <Cpu className="w-4 h-4 text-[#52647A]" aria-hidden="true" />
                </div>
                <div className="text-[16px] font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[14px] font-mono tabular-nums text-[#52647A] mt-0.5 truncate">
                  {st.subtitle}
                </div>
              </button>
              {idx < stages.length - 1 && (
                <div className="hidden lg:flex items-center text-[#52647A] shrink-0">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Dynamic Stage Inspector Panel */}
      <div className="lab-grid-surface border border-[#DCE3EB] rounded-md p-5 space-y-4">
        {activeStage === 'source' && (
          <div className="space-y-3 text-[16px]">
            <div className="font-semibold text-[#172B4D] text-[18px]">
              Step 01 ·{' '}
              {mode === 'comm'
                ? 'Bits Ready to Send (First 24 Bits)'
                : mode === 'audio'
                  ? 'Why High Bits (MSB) Cause Loud Clicks in 16-Bit PCM Audio'
                  : 'Why High Bits (MSB) Matter Most in Pictures'}
            </div>
            {mode === 'comm' ? (
              <div className="flex flex-wrap gap-2 font-mono">
                {txBitsSample.slice(0, 24).map((b, idx) => (
                  <span
                    key={idx}
                    className="w-8 h-8 inline-flex items-center justify-center rounded border border-[#DCE3EB] bg-[#FFFFFF] text-[#172B4D] font-semibold"
                  >
                    {b}
                  </span>
                ))}
              </div>
            ) : mode === 'audio' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono tabular-nums">
                {AUDIO_PCM_WEIGHTS.map((bp) => (
                  <div
                    key={bp.bit}
                    className={`rounded border p-2.5 text-center ${
                      bp.bit >= 13
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B42318]'
                        : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#172B4D]'
                    }`}
                  >
                    <div className="text-[14px] font-semibold">{bp.label}</div>
                    <div className="text-[14px]">{bp.step}</div>
                    <div className="text-[13px] font-sans text-[#52647A]">{bp.impact}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono tabular-nums">
                {BIT_PLANE_WEIGHTS.map((bp) => (
                  <div
                    key={bp.bit}
                    className={`rounded border p-2.5 text-center ${
                      bp.bit >= 6
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B42318]'
                        : 'bg-[#FFFFFF] border-[#DCE3EB] text-[#172B4D]'
                    }`}
                  >
                    <div className="text-[14px] font-semibold">{bp.label}</div>
                    <div className="text-[15px]">±{bp.weight}</div>
                    <div className="text-[13px] text-[#52647A]">{bp.mseShare} MSE</div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[#52647A] text-[16px] leading-[1.6]">
              {mode === 'comm'
                ? 'We send known 1s and 0s so we can count every mistake the noisy channel makes at the end.'
                : mode === 'audio'
                  ? 'Flipping the sign/MSB bit (b15/b14) jumps an audio sample by ±1.0 or ±0.5 full scale, creating an ear-piercing click instead of soft background hiss.'
                  : 'Flipping the top bit (b7) jumps pixel brightness by ±128 levels, making harsh colored speckles across the photo or video.'}
            </p>
          </div>
        )}

        {activeStage === 'modulator' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[16px]">
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
              <div className="font-semibold text-[#175CD3]">How Bits Become Symbols ({activeMod.toUpperCase()})</div>
              <p className="text-[#52647A] leading-[1.6]">
                {activeMod === 'bpsk'
                  ? 'BPSK sends 1 bit per symbol: 0 becomes −1 and 1 becomes +1 on the horizontal line.'
                  : 'Gray-QPSK sends 2 bits per symbol onto (±1, ±1). Adjacent corners differ by only 1 bit so a small noise push usually flips just 1 bit instead of 2.'}
              </p>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5 font-mono tabular-nums">
              <div className="font-sans font-semibold text-[#B45309]">
                Compare at <MathFormula tex={`E_b/N_0 = ${activeSnr.toFixed(1)}`} /> dB
              </div>
              <div className="text-[#172B4D]">
                Expected BER <MathFormula tex="P_b" /> (same for both): {thBerAtSnr.toExponential(3)}
              </div>
              <div className="text-[#52647A]">
                BPSK symbol err: {bpskSer.toExponential(3)} · QPSK symbol err: {qpskSer.toExponential(3)}
              </div>
            </div>
          </div>
        )}

        {activeStage === 'channel' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[16px]">
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
              <div className="text-[#52647A]">
                Condition {inspectCond} <MathFormula tex="E_b/N_0" />
              </div>
              <div className="text-[22px] font-mono font-bold tabular-nums text-[#175CD3]">
                {activeSnr.toFixed(1)} dB
              </div>
              <div className="text-[14px] font-mono text-[#52647A]">
                Power ratio = {Math.pow(10, activeSnr / 10).toFixed(2)}×
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
              <div className="text-[#52647A]">
                Noise Power <MathFormula tex="\sigma^2 = N_0/2" />
              </div>
              <div className="text-[22px] font-mono font-bold tabular-nums text-[#B45309]">
                {activeNoiseVar.toFixed(4)}
              </div>
              <div className="text-[14px] font-mono text-[#52647A]">
                Noise spread σ = {Math.sqrt(activeNoiseVar).toFixed(4)}
              </div>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
              <div className="text-[#52647A]">
                Expected BER <MathFormula tex="Q(\sqrt{2E_b/N_0})" />
              </div>
              <div className="text-[22px] font-mono font-bold tabular-nums text-[#15803D]">
                {thBerAtSnr.toExponential(2)}
              </div>
              <div className="text-[14px] text-[#52647A]">Uncoded link (no error-correction code)</div>
            </div>
          </div>
        )}

        {activeStage === 'demod' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[16px]">
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
              <div className="text-[#172B4D] font-semibold">How the Receiver Guesses Bits</div>
              <p className="text-[#52647A] leading-[1.6]">
                {activeMod === 'bpsk'
                  ? 'If the received signal is above 0, it picks 1; below 0, it picks 0. If random noise pushes +1 past 0, a bit flips!'
                  : 'It checks the sign of I and Q separately. Crossing one axis only flips 1 of the 2 bits thanks to Gray coding.'}
              </p>
            </div>
            <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5 font-mono tabular-nums">
              <div className="font-sans font-semibold text-[#175CD3]">Constellation Blur (EVM)</div>
              <div className="text-[20px] font-bold text-[#172B4D]">
                Cond {inspectCond} RMS EVM = {activeEvm.toFixed(2)}%
              </div>
              <div className="text-[14px] text-[#52647A]">
                Cond A: {berSummaryA} | Cond B: {berSummaryB}
              </div>
            </div>
          </div>
        )}

        {activeStage === 'recovery' && (
          <div className="space-y-3 text-[16px]">
            {mode === 'comm' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#172B4D]">
                    Step 05 · Sent vs. Received Bits (First 24 Bits · Cond {inspectCond})
                  </span>
                  <span className="font-mono text-[#52647A] text-[15px]">
                    Green = correct · Red = bit flipped by noise
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 font-mono">
                  {txBitsSample.slice(0, 24).map((txBit, idx) => {
                    const rxBit = activeRxBits[idx] ?? txBit;
                    const err = txBit !== rxBit;
                    return (
                      <div
                        key={idx}
                        title={`Bit #${idx}: Sent=${txBit}, Got=${rxBit}`}
                        className={`px-2 py-1.5 rounded border text-center min-w-[36px] ${
                          err
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B42318]'
                            : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                        }`}
                      >
                        <div className="text-[15px] font-bold">{rxBit}</div>
                        <div className="flex justify-center mt-0.5">
                          {err ? (
                            <XCircle className="w-3.5 h-3.5 text-[#B42318]" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono tabular-nums">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4">
                  <div className="font-sans font-semibold text-[#175CD3]">Condition A Result</div>
                  <div className="text-[#172B4D] font-bold mt-1">{mediaQualitySummaryA ?? berSummaryA}</div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4">
                  <div className="font-sans font-semibold text-[#B45309]">Condition B Result</div>
                  <div className="text-[#172B4D] font-bold mt-1">{mediaQualitySummaryB ?? berSummaryB}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Part F: Engineering Challenge */}
      {onApplyChallengePatch && (
        <EngineeringChallengeCard
          testId="inv5-challenge-card"
          accentColor="sky"
          title={
            mode === 'comm'
              ? 'Fix a Failing QPSK Link Dropping Too Many Bits'
              : mode === 'image'
                ? 'Remove Harsh RGB Noise Speckles on an Image Link'
                : mode === 'video'
                  ? 'Stabilize Flickering Video Frames Over a Weak Channel'
                  : 'Eliminate Loud Bit-Flip Clicks in Wireless PCM Audio'
          }
          problemStory={
            mode === 'comm'
              ? 'Condition B runs Gray-QPSK at only 1.5 dB Eb/N0. Heavy noise blurs the four clusters together and causes dozens of bit errors.'
              : mode === 'audio'
                ? 'At 2.5 dB SNR, uncoded bit flips hit high 16-bit PCM bits (sign/b14), injecting loud impulse clicks across reconstructed speech/audio.'
                : 'At 2.0 dB SNR, uncoded channel errors flip high RGB pixel bits (b7/b6), filling the picture with distracting bright/dark sparkles.'
          }
          goalText={
            mode === 'comm'
              ? 'Drop BER below 10⁻³ and see how BPSK and Gray-QPSK compare at the same bit energy.'
              : mode === 'audio'
                ? 'Raise SNR to recover clean PCM audio (> 40 dB audio SNR with zero MSB clicks).'
                : 'Raise SNR to recover crisp pixel colors (> 30 dB PSNR).'
          }
          onLoadProblem={() =>
            onApplyChallengePatch(
              mode === 'comm'
                ? {
                    modulationA: 'bpsk',
                    modulationB: 'qpsk',
                    snrA: 7.5,
                    snrB: 1.5,
                  }
                : mode === 'audio'
                  ? {
                      modulationA: 'bpsk',
                      modulationB: 'qpsk',
                      snrA: 9.0,
                      snrB: 2.5,
                    }
                  : {
                      modulationA: 'bpsk',
                      modulationB: 'qpsk',
                      snrA: 9.0,
                      snrB: 2.0,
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
