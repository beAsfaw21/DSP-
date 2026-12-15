import React, { useState } from 'react';
import { ArrowRight, BarChart2, Radio } from 'lucide-react';
import { SpectralMethodComparison } from '../../dsp';
import { MathFormula } from '../engineering/MathFormula';
import {
  ChallengeAction,
  ChallengeMetricSnapshot,
  EngineeringChallengeCard,
} from './EngineeringChallengeCard';

interface WirelessSpectrumBenchProps {
  mode: 'wireless' | 'audio' | 'sensor';
  fs: number;
  nperseg: number;
  overlapRatio: number;
  windowType: 'hann' | 'rectangular';
  spectralComparison: SpectralMethodComparison;
  desiredPower?: number;
  noisePower?: number;
  interferencePower?: number;
  sinrDb?: number;
  snrDb?: number;
  peakFreqHz: number;
  peakPsdDb: number;
  condALabel: string;
  condBLabel: string;
  centroidA?: number;
  centroidB?: number;
  onApplyChallengePatch?: (patch: Record<string, unknown>) => void;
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
  onApplyChallengePatch,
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
      title: mode === 'wireless' ? 'Target Signal' : mode === 'sensor' ? 'Physical Sensor' : 'Clean Audio',
      detail:
        mode === 'wireless'
          ? desiredPower > 0
            ? `${desiredPower.toFixed(3)} V²`
            : 'Off'
          : mode === 'sensor'
            ? `${desiredPower.toFixed(3)} V²`
            : `${fs} Hz mono`,
    },
    {
      id: 'noise',
      num: '02',
      title: mode === 'sensor' ? 'Sensor Noise' : 'Background Noise',
      detail:
        mode === 'wireless' || mode === 'sensor'
          ? `${noisePower.toFixed(3)} V²`
          : `Center ${centroidB.toFixed(0)} Hz`,
    },
    {
      id: 'jammer',
      num: '03',
      title:
        mode === 'wireless'
          ? 'Interfering Tone'
          : mode === 'sensor'
            ? 'Unwanted Hum / Tone'
            : 'Buzz / Whistle Tone',
      detail:
        mode === 'wireless' || mode === 'sensor'
          ? interferencePower > 1e-6
            ? `${interferencePower.toFixed(3)} V²`
            : 'Off'
          : `Peak ${peakFreqHz.toFixed(0)} Hz`,
    },
    {
      id: 'window',
      num: '04',
      title: 'Smooth Edges (Window)',
      detail: `${windowType === 'hann' ? 'Hann (smooth)' : 'Rect (sharp)'}`,
    },
    {
      id: 'welch',
      num: '05',
      title: 'Welch Averager',
      detail: `K=${spectralComparison.welchActive.numSegments} · Δf=${spectralComparison.welchActive.df.toFixed(1)} Hz`,
    },
  ];

  const liveMetrics: ChallengeMetricSnapshot[] =
    mode === 'wireless' || mode === 'sensor'
      ? [
          {
            label: 'Sidelobe Leakage Floor',
            value: `${
              windowType === 'hann'
                ? spectralComparison.hannSidelobeFloorDb.toFixed(1)
                : spectralComparison.rectSidelobeFloorDb.toFixed(1)
            } dB/Hz`,
          },
          {
            label: 'Freq Step Δf',
            value: `${spectralComparison.welchActive.df.toFixed(1)} Hz`,
          },
          {
            label: 'Noise Floor Ripple',
            value: `${spectralComparison.welchFloorRippleStdDb.toFixed(2)} dB`,
          },
        ]
      : [
          {
            label: 'Sidelobe Leakage Floor',
            value: `${
              windowType === 'hann'
                ? spectralComparison.hannSidelobeFloorDb.toFixed(1)
                : spectralComparison.rectSidelobeFloorDb.toFixed(1)
            } dB/Hz`,
          },
          {
            label: 'Freq Step Δf',
            value: `${spectralComparison.welchActive.df.toFixed(1)} Hz`,
          },
          {
            label: 'Peak Frequency',
            value: `${peakFreqHz.toFixed(1)} Hz`,
          },
        ];

  const challengeSolutions: ChallengeAction[] =
    mode === 'wireless'
      ? [
          {
            id: 'hann-window',
            label: '1. Switch to Hann Window',
            onApply: () => onApplyChallengePatch?.({ rxWindow: 'hann' }),
            explanation:
              'Smoothing the block edges with a Hann window cuts side leakage skirts by 15+ dB so the weak target signal stops hiding under the jammer skirt.',
          },
          {
            id: 'sharper-bins',
            label: '2. Sharpen Frequency Steps (N_seg = 512)',
            onApply: () => onApplyChallengePatch?.({ rxNperseg: 512, rxWindow: 'hann' }),
            explanation:
              'Making each block longer cuts Δf in half so close tones separate cleanly, while Hann keeps leakage low.',
          },
        ]
      : mode === 'sensor'
        ? [
            {
              id: 'sensor-hann',
              label: '1. Switch Sensor Window to Hann',
              onApply: () => onApplyChallengePatch?.({ windowType: 'hann' }),
              explanation:
                'Hann tapering cuts 60 Hz hum leakage skirts below -31 dB so nearby physical sensor peaks stand out clearly.',
            },
            {
              id: 'sensor-n256',
              label: '2. Sharpen Resolution (N_seg = 256) + Hann',
              onApply: () => onApplyChallengePatch?.({ windowType: 'hann', nperseg: 256 }),
              explanation:
                'Doubling chunk size halves Δf to separate 47.5 Hz sensor vibration and 60 Hz mains hum cleanly while keeping K = 15 averaged blocks.',
            },
          ]
        : [
            {
              id: 'audio-hann',
              label: '1. Switch Cond B to Hann Window',
              onApply: () => onApplyChallengePatch?.({ windowB: 'hann' }),
              explanation:
                'Hann tapering stops off-bin tone power from spilling into neighboring frequencies across the audio spectrum.',
            },
            {
              id: 'audio-n512',
              label: '2. Sharpen Bins (N_seg = 512) + Hann',
              onApply: () => onApplyChallengePatch?.({ windowB: 'hann', npersegB: 512, fftSizeB: 512 }),
              explanation:
                'Doubling block length halves frequency bin spacing Δf so nearby harmonics and whistle tones stay cleanly separated.',
            },
          ];

  return (
    <section
      aria-label="Interactive Spectral Analyzer and Method Workbench"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-5 sm:p-6 space-y-5"
      data-testid="inv4-spectrum-workbench"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
          <Radio className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          <span>
            E1. Interactive System Diagram:{' '}
            {mode === 'wireless'
              ? 'How Welch PSD Separates Signals, Noise & Interference'
              : mode === 'sensor'
                ? 'How Welch PSD Isolates Sensor Resonances From Hum & Noise'
                : 'How Windowing & Averaging Reveal Audio Frequencies'}
          </span>
        </div>
        <span className="text-[15px] font-mono tabular-nums text-[#52647A]">
          Peak {peakFreqHz.toFixed(1)} Hz ({peakPsdDb.toFixed(1)} dB/Hz) · Overlap {Math.round(overlapRatio * 100)}%
        </span>
      </div>

      {/* Clickable 5-stage receiver / analyzer signal chain */}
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
                <div className="text-[14px] font-mono font-semibold text-[#175CD3]">{st.num}</div>
                <div className="text-[16px] font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[14px] font-mono tabular-nums text-[#52647A] mt-0.5 truncate">
                  {st.detail}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Stage telemetry / Power budget */}
        <div className="lg:col-span-5 lab-grid-surface border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
          {mode === 'wireless' || mode === 'sensor' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
                <span className="font-semibold text-[#172B4D]">Where the Power Goes (Cond B)</span>
                <span className="font-mono font-semibold tabular-nums text-[#B45309]">
                  SINR = {Number.isFinite(sinrDb) ? `${sinrDb.toFixed(2)} dB` : 'N/A'}
                </span>
              </div>

              <div className="space-y-2">
                <div className="h-4 bg-[#FFFFFF] border border-[#DCE3EB] rounded overflow-hidden flex">
                  <div
                    title={`Target Signal: ${desiredPct.toFixed(1)}%`}
                    className="h-full bg-[#15803D]"
                    style={{ width: `${desiredPct}%` }}
                  />
                  <div
                    title={`Noise Floor: ${noisePct.toFixed(1)}%`}
                    className="h-full bg-[#175CD3]"
                    style={{ width: `${noisePct}%` }}
                  />
                  <div
                    title={`Unwanted Tone: ${intPct.toFixed(1)}%`}
                    className="h-full bg-[#B45309]"
                    style={{ width: `${intPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-[15px] font-mono font-medium tabular-nums">
                  <span className="text-[#15803D]">Signal {desiredPct.toFixed(1)}%</span>
                  <span className="text-[#175CD3]">Noise {noisePct.toFixed(1)}%</span>
                  <span className="text-[#B45309]">
                    {mode === 'sensor' ? 'Unwanted Tone' : 'Jammer'} {intPct.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 text-[16px] text-[#52647A] leading-[1.6]">
                {activeStage === 'source' &&
                  `${mode === 'sensor' ? 'The physical transducer signal puts' : 'Our useful target carrier puts'} ${desiredPower.toFixed(4)} V² into the measurement (SNR without interferer = ${Number.isFinite(snrDb) ? `${snrDb.toFixed(2)} dB` : 'N/A'}).`}
                {activeStage === 'noise' &&
                  `Random ${mode === 'sensor' ? 'sensor' : 'channel'} noise adds ${noisePower.toFixed(4)} V² across [0, ${fs / 2} Hz]. AR(1) memory tilts more of that noise toward low frequencies.`}
                {activeStage === 'jammer' &&
                  `The narrowband ${mode === 'sensor' ? 'hum / unwanted pickup' : 'interference spike'} adds ${interferencePower.toFixed(4)} V², bringing overall SINR to ${Number.isFinite(sinrDb) ? `${sinrDb.toFixed(2)} dB` : 'N/A'}.`}
                {activeStage === 'window' && (
                  <span>
                    {windowType === 'hann' ? 'Hann' : 'Rectangular'} window sets filter width{' '}
                    <MathFormula tex={`\\text{ENBW} = ${spectralComparison.welchActive.enbwBins.toFixed(2)}`} /> bins ({spectralComparison.welchActive.enbwHz.toFixed(1)} Hz).
                  </span>
                )}
                {activeStage === 'welch' && (
                  <span>
                    Averaging <MathFormula tex={`K = ${spectralComparison.welchActive.numSegments}`} /> segments (
                    <MathFormula tex={`\\Delta f = f_s / N_{\\text{seg}} = ${spectralComparison.welchActive.df.toFixed(1)}\\text{ Hz}`} />) cuts floor ripple down to {spectralComparison.welchFloorRippleStdDb.toFixed(2)} dB.
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="text-[17px] font-semibold text-[#172B4D]">
                Brightness Center Shift ({condALabel} vs {condBLabel})
              </div>
              <div className="grid grid-cols-2 gap-3 text-[16px] font-mono tabular-nums">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5">
                  <div className="text-[#175CD3] font-sans font-semibold text-[15px]">Cond A Center</div>
                  <div className="text-[20px] font-bold text-[#172B4D] mt-1">
                    {centroidA.toFixed(0)} Hz
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5">
                  <div className="text-[#B45309] font-sans font-semibold text-[15px]">Cond B Center</div>
                  <div className="text-[20px] font-bold text-[#172B4D] mt-1">
                    {centroidB.toFixed(0)} Hz
                  </div>
                </div>
              </div>
              <p className="text-[16px] text-[#52647A] leading-[1.6]">
                White hiss pushes the frequency center upward; smooth AR(1) rumble pulls it downward.
              </p>
            </div>
          )}
        </div>

        {/* Right: Live Method Comparison on Exact Active Signal */}
        <div className="lg:col-span-7 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[17px] font-semibold text-[#172B4D]">
              <BarChart2 className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
              Live Method Check (Same Signal, Different Tools)
            </span>

            <div className="inline-flex items-center gap-1 p-1 bg-[#FFFFFF] border border-[#DCE3EB] rounded">
              <button
                type="button"
                onClick={() => setMethodTab('periodogram')}
                className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
                  methodTab === 'periodogram'
                    ? 'bg-[#175CD3] text-[#FFFFFF]'
                    : 'text-[#52647A] hover:text-[#172B4D]'
                }`}
              >
                Welch vs. Raw FFT
              </button>
              <button
                type="button"
                onClick={() => setMethodTab('window')}
                className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
                  methodTab === 'window'
                    ? 'bg-[#175CD3] text-[#FFFFFF]'
                    : 'text-[#52647A] hover:text-[#172B4D]'
                }`}
              >
                Hann vs. Rectangular
              </button>
            </div>
          </div>

          {methodTab === 'periodogram' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px]">
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                <div className="text-[#175CD3] font-semibold">
                  Welch PSD (Averaged K = {spectralComparison.welchActive.numSegments})
                </div>
                <div className="font-mono tabular-nums text-[#172B4D] font-semibold">
                  Floor Wobble: {spectralComparison.welchFloorRippleStdDb.toFixed(2)} dB
                </div>
                <div className="font-mono tabular-nums text-[#52647A]">
                  Bin width <MathFormula tex={`\\Delta f = ${spectralComparison.welchActive.df.toFixed(2)}`} /> Hz
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                <div className="text-[#B45309] font-semibold">
                  Raw Unaveraged FFT (K = 1)
                </div>
                <div className="font-mono tabular-nums text-[#172B4D] font-semibold">
                  Floor Wobble: {spectralComparison.periodogramFloorRippleStdDb.toFixed(2)} dB
                </div>
                <div className="font-mono tabular-nums text-[#52647A]">
                  Bin width <MathFormula tex={`\\Delta f = ${spectralComparison.singlePeriodogram.df.toFixed(2)}`} /> Hz
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px]">
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                <div className="text-[#15803D] font-semibold">Hann Window (Smooth Edges)</div>
                <div className="font-mono tabular-nums text-[#172B4D] font-semibold">
                  Spillover Skirt: {spectralComparison.hannSidelobeFloorDb.toFixed(1)} dB/Hz
                </div>
                <div className="font-mono tabular-nums text-[#52647A]">
                  Width = {spectralComparison.welchHann.enbwHz.toFixed(2)} Hz
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-4 space-y-1.5">
                <div className="text-[#B45309] font-semibold">Rectangular Window (Sharp Cut)</div>
                <div className="font-mono tabular-nums text-[#172B4D] font-semibold">
                  Spillover Skirt: {spectralComparison.rectSidelobeFloorDb.toFixed(1)} dB/Hz
                </div>
                <div className="font-mono tabular-nums text-[#52647A]">
                  Hann cuts spillover by {spectralComparison.sidelobeSuppressionGainDb >= 0 ? '+' : ''}
                  {spectralComparison.sidelobeSuppressionGainDb.toFixed(1)} dB
                </div>
              </div>
            </div>
          )}

          <p className="text-[16px] text-[#52647A] leading-[1.6]">
            {methodTab === 'periodogram'
              ? 'One giant FFT (K = 1) gives very fine frequency steps but always leaves a jagged ~5.6 dB random floor. Welch averaging smooths that noise floor.'
              : 'A sharp rectangular cut has the thinnest peak, but leaks strong side skirts when a frequency falls between bins—covering up weaker nearby signals.'}
          </p>
        </div>
      </div>

      {/* Part F: Engineering Challenge */}
      {onApplyChallengePatch && (
        <EngineeringChallengeCard
          testId="inv4-challenge-card"
          accentColor="sky"
          title={
            mode === 'wireless'
              ? 'Uncover a Weak Target Signal Hidden by Spectral Leakage'
              : mode === 'sensor'
                ? 'Isolate a Sensor Resonance Masked by 60 Hz Mains Hum'
                : 'Stop an Off-Bin Whistle From Flooding the Audio Spectrum'
          }
          problemStory={
            mode === 'wireless'
              ? 'A strong off-bin jammer at 233 Hz combined with a Rectangular window and short segments (N_seg = 128) smears power across the plot, hiding a weak target carrier at 340 Hz.'
              : mode === 'sensor'
                ? 'A strong 60 Hz mains-hum pickup analyzed with a Rectangular window and short segments (N_seg = 128) leaks wide side skirts that mask an adjacent 47.5 Hz sensor signal.'
                : 'An off-bin 1,237 Hz interference tone analyzed with a Rectangular window spills fake energy across nearby frequencies in Condition B.'
          }
          goalText={
            mode === 'wireless'
              ? 'Lower the sidelobe skirt floor by more than 10 dB and sharpen frequency steps so the 340 Hz carrier stands out clearly.'
              : mode === 'sensor'
                ? 'Drop leakage skirts by >15 dB and sharpen frequency resolution Δf so both the sensor oscillation and 60 Hz interference separate cleanly.'
                : 'Cut spectral leakage in Condition B so the 220 Hz harmonic stack and 1,237 Hz tone look clean and sharp.'
          }
          onLoadProblem={() =>
            onApplyChallengePatch(
              mode === 'wireless'
                ? {
                    desiredSignalEnabled: true,
                    desiredCenterFreqHz: 340,
                    desiredSignalAmp: 0.45,
                    intModeB: 'single',
                    freq1Hz: 233,
                    amp1: 2.2,
                    rxWindow: 'rectangular',
                    rxNperseg: 128,
                    noiseStd: 0.35,
                  }
                : mode === 'sensor'
                  ? {
                      signalFreqHz: 47.5,
                      harmonicAmp: 0.25,
                      noiseProfile: 'white',
                      noiseStd: 0.25,
                      interferenceEnabled: true,
                      interferenceFreqHz: 60,
                      interferenceAmp: 1.8,
                      windowType: 'rectangular',
                      nperseg: 128,
                    }
                  : {
                      intEnabledB: true,
                      intFreqB: 1237,
                      intAmpB: 0.55,
                      windowB: 'rectangular',
                      npersegB: 256,
                      fftSizeB: 256,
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
