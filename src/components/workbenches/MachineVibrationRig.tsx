import React, { useEffect, useState } from 'react';
import { Activity, ArrowRight, Cog, Compass } from 'lucide-react';
import { AcfEstimatorComparison } from '../../dsp';
import { MathFormula } from '../engineering/MathFormula';
import {
  ChallengeAction,
  ChallengeMetricSnapshot,
  EngineeringChallengeCard,
} from './EngineeringChallengeCard';

interface MachineVibrationRigProps {
  mode: 'vibration' | 'audio' | 'video';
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
  audioSourceLabel?: string;
  audioReliableA?: boolean;
  audioFreqA?: number | null;
  audioLagA?: number | null;
  audioReliableB?: boolean;
  audioFreqB?: number | null;
  audioLagB?: number | null;
  videoSourceLabel?: string;
  videoFps?: number;
  videoFeatureBLabel?: string;
  videoReliableA?: boolean;
  videoPeriodFramesA?: number | null;
  videoFreqA?: number | null;
  videoReliableB?: boolean;
  videoPeriodFramesB?: number | null;
  videoFreqB?: number | null;
  onApplyChallengePatch?: (patch: Record<string, unknown>) => void;
}

type RigStage = 'source' | 'sensor' | 'acf' | 'check';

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
  videoSourceLabel,
  videoFps = 12,
  videoFeatureBLabel = 'ROI Brightness',
  videoReliableA,
  videoPeriodFramesA,
  videoFreqA,
  videoReliableB,
  videoPeriodFramesB,
  videoFreqB,
  onApplyChallengePatch,
}) => {
  const [inspectTarget, setInspectTarget] = useState<'A' | 'B'>('B');
  const [activeStage, setActiveStage] = useState<RigStage>('acf');
  const maxProbeLag = Math.max(1, acfComparison.biased.lags.length - 1);
  const defaultProbeLag = Math.max(1, Math.min(maxProbeLag, Math.round(expectedPeriodSamples)));
  const [probeLag, setProbeLag] = useState<number>(defaultProbeLag);

  useEffect(() => {
    setProbeLag(defaultProbeLag);
  }, [mode, defaultProbeLag]);

  const clampedProbeLag = Math.max(1, Math.min(maxProbeLag, probeLag));
  const probeRhoBiased = acfComparison.biased.normalized[clampedProbeLag] ?? 0;
  const probeRhoUnbiased = acfComparison.unbiased.normalized[clampedProbeLag] ?? 0;
  const probeMs = (clampedProbeLag / Math.max(1, fs)) * 1000;
  const probeHz = fs / clampedProbeLag;

  const rotorPeriodSec = Math.max(0.35, Math.min(4.0, 2400 / Math.max(300, rpm)));
  const activeMode = inspectTarget === 'A' ? vibModeA : vibModeB;
  const activeRms = inspectTarget === 'A' ? rmsA : rmsB;
  const activeToneClass = inspectTarget === 'A' ? 'text-[#175CD3]' : 'text-[#B45309]';
  const activeStroke = inspectTarget === 'A' ? '#175CD3' : '#B45309';
  const fundamentalHz = rpm / 60;

  const stages: { id: RigStage; step: string; title: string; summary: string }[] = [
    {
      id: 'source',
      step: '01',
      title:
        mode === 'vibration'
          ? 'Spinning Shaft'
          : mode === 'audio'
            ? 'Sound / Speech Source'
            : 'Video Frame Stream',
      summary:
        mode === 'vibration'
          ? `${rpm} RPM (${fundamentalHz.toFixed(1)} Hz)`
          : mode === 'audio'
            ? (audioSourceLabel ?? 'Audio clip')
            : (videoSourceLabel ?? `${videoFps} FPS sequence`),
    },
    {
      id: 'sensor',
      step: '02',
      title:
        mode === 'vibration'
          ? 'Vibration Sensor'
          : mode === 'audio'
            ? 'Add Noise / Memory'
            : 'Extract Frame Trace',
      summary:
        mode === 'vibration'
          ? `fs = ${fs} Hz`
          : mode === 'audio'
            ? `ρ[1] = ${acfComparison.biased.normalized[1]?.toFixed(2) ?? '0.00'}`
            : `${videoFeatureBLabel} @ ${videoFps} fps`,
    },
    {
      id: 'acf',
      step: '03',
      title: 'Compare Delayed Copies',
      summary:
        mode === 'video'
          ? `Lag k = ${clampedProbeLag} fr (${probeHz.toFixed(2)} Hz)`
          : `Lag k = ${clampedProbeLag} (${probeHz.toFixed(1)} Hz)`,
    },
    {
      id: 'check',
      step: '04',
      title:
        mode === 'vibration'
          ? 'Pattern Check'
          : mode === 'audio'
            ? 'Pitch Estimate'
            : 'Cycle Detection',
      summary:
        mode === 'vibration'
          ? activeMode === 'periodic'
            ? `Repeat every ~${expectedPeriodSamples.toFixed(1)} samp`
            : 'Random decay'
          : mode === 'audio'
            ? audioReliableB && audioFreqB
              ? `${audioFreqB.toFixed(1)} Hz`
              : 'No clear pitch'
            : videoReliableB && videoPeriodFramesB
              ? `Every ${videoPeriodFramesB} fr (${(videoFreqB ?? 0).toFixed(2)} Hz)`
              : 'No periodic cycle',
    },
  ];

  const liveMetrics: ChallengeMetricSnapshot[] =
    mode === 'vibration'
      ? [
          { label: 'Cond A RMS', value: `${rmsA.toFixed(3)} mm/s` },
          { label: 'Cond B RMS', value: `${rmsB.toFixed(3)} mm/s` },
          {
            label: 'Repeat Period',
            value: `${expectedPeriodSamples.toFixed(1)} samp (${fundamentalHz.toFixed(1)} Hz)`,
          },
        ]
      : mode === 'audio'
        ? [
            {
              label: 'Cond A Pitch',
              value: audioReliableA && audioFreqA ? `${audioFreqA.toFixed(1)} Hz` : 'Hidden',
            },
            {
              label: 'Cond B Pitch',
              value: audioReliableB && audioFreqB ? `${audioFreqB.toFixed(1)} Hz` : 'Hidden',
            },
            {
              label: 'Tail Ripple Ratio',
              value: `${acfComparison.tailAmplificationFactor.toFixed(2)}×`,
            },
          ]
        : [
            {
              label: 'Cond A Cycle',
              value:
                videoReliableA && videoPeriodFramesA
                  ? `${videoPeriodFramesA} fr (${(videoFreqA ?? 0).toFixed(2)} Hz)`
                  : 'None',
            },
            {
              label: 'Cond B Cycle',
              value:
                videoReliableB && videoPeriodFramesB
                  ? `${videoPeriodFramesB} fr (${(videoFreqB ?? 0).toFixed(2)} Hz)`
                  : 'Masked / Drift',
            },
            {
              label: 'Frame Rate',
              value: `${videoFps} FPS`,
            },
          ];

  const challengeSolutions: ChallengeAction[] =
    mode === 'vibration'
      ? [
          {
            id: 'reduce-bg-noise',
            label: '1. Lower Background Static (σ = 0.45)',
            onApply: () => onApplyChallengePatch?.({ bgNoiseStd: 0.45, periodicAmp: 1.1 }),
            explanation:
              'When background random shake drops and repeating bounce is clear, the autocorrelation peak at T ≈ 20 samples pops right out—showing a real repeating beat.',
          },
          {
            id: 'check-speed-shift',
            label: '2. Test Faster Shaft (2,400 RPM)',
            onApply: () => onApplyChallengePatch?.({ rpm: 2400 }),
            explanation:
              'If the repeating bump belongs to shaft rotation, raising speed from 1,800 to 2,400 RPM shrinks the repeat lag from 20 to 15 samples (40 Hz). Periodicity proves timing, not the exact broken part.',
          },
        ]
      : mode === 'audio'
        ? [
            {
              id: 'lower-audio-noise',
              label: '1. Reduce Audio Static (σ = 0.12)',
              onApply: () =>
                onApplyChallengePatch?.({
                  compareMode: 'clean_vs_noisy',
                  noiseStd: 0.12,
                  noiseChoice: 'gaussian',
                }),
              explanation:
                'Cutting broadband hiss lets the repeating pitch peak rise above the 95% random threshold so lag-to-pitch finds the true frequency.',
            },
            {
              id: 'compare-biased',
              label: '2. Use Biased 1/N Scale',
              onApply: () => onApplyChallengePatch?.({ normMode: 'biased' }),
              explanation:
                'Biased 1/N shrinks tail ripples at large lags so fake tail spikes do not get mistaken for a low-pitch note.',
            },
          ]
        : [
            {
              id: 'clean-video-trace',
              label: '1. Lower Camera Noise (σ = 4)',
              onApply: () =>
                onApplyChallengePatch?.({
                  featureModeB: 'roi_luma',
                  noiseStd: 4,
                  maxLag: 36,
                }),
              explanation:
                'Reducing frame-to-frame sensor grain pulls the periodic ROI brightness peak cleanly above ±1.96/√T.',
            },
            {
              id: 'compare-ar1-drift',
              label: '2. Compare AR(1) Lighting Drift',
              onApply: () =>
                onApplyChallengePatch?.({
                  featureModeB: 'ar1_drift',
                  arCoef: 0.85,
                  noiseStd: 10,
                }),
              explanation:
                'Shows how correlated lighting drift decays smoothly without rebounding at periodic frame multiples.',
            },
          ];

  return (
    <section
      aria-label="Interactive Autocorrelation and Vibration Rig"
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-lg shadow-xs p-5 sm:p-6 space-y-5"
      data-testid="inv3-vibration-rig"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[20px] font-bold text-[#172B4D]">
          <Cog className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          <span>
            E1. Interactive System Diagram:{' '}
            {mode === 'vibration'
              ? 'How Autocorrelation Finds Repeating Vibration'
              : mode === 'audio'
                ? 'How Autocorrelation Finds Musical & Speech Pitch Through Noise'
                : 'How Temporal Autocorrelation Tracks Cycles Across Video Frames'}
          </span>
        </div>

        {mode === 'vibration' && (
          <div className="inline-flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md">
            <button
              type="button"
              onClick={() => setInspectTarget('A')}
              className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
                inspectTarget === 'A'
                  ? 'bg-[#175CD3] text-[#FFFFFF]'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              View A ({vibModeA})
            </button>
            <button
              type="button"
              onClick={() => setInspectTarget('B')}
              className={`px-3 py-1.5 text-[15px] font-medium rounded transition-colors ${
                inspectTarget === 'B'
                  ? 'bg-[#B45309] text-[#FFFFFF]'
                  : 'text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              View B ({vibModeB})
            </button>
          </div>
        )}
      </div>

      {/* Clickable 4-Step Flow */}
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
                    ? 'bg-[#EFF6FF] border-[#175CD3] text-[#172B4D]'
                    : 'bg-[#F5F7FA] border-[#DCE3EB] text-[#172B4D] hover:border-[#175CD3]'
                }`}
              >
                <div className="text-[14px] font-mono font-semibold text-[#175CD3]">Step {st.step}</div>
                <div className="text-[16px] font-semibold mt-0.5 truncate">{st.title}</div>
                <div className="text-[15px] font-mono tabular-nums text-[#52647A] mt-0.5 truncate">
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
        {activeStage === 'source' && (
          <span>
            <strong className="text-[#172B4D]">Step 01: </strong>
            {mode === 'vibration'
              ? `A shaft spinning at ${rpm} RPM completes ${fundamentalHz.toFixed(1)} turns per second. Any uneven weight creates a repeating bump every ${expectedPeriodSamples.toFixed(1)} samples.`
              : mode === 'audio'
                ? 'A speech vowel or musical tone repeats steadily every pitch period, while broadband hiss does not repeat.'
                : `A ${videoFps} FPS camera captures consecutive frames of moving or flashing scenes across time.`}
          </span>
        )}
        {activeStage === 'sensor' && (
          <span>
            <strong className="text-[#172B4D]">Step 02: </strong>
            {mode === 'vibration'
              ? `The vibration sensor records ${fs} samples/sec. Normal machine rumble has smooth AR(1) memory (a = ${vibCorrA.toFixed(2)}) so nearby samples stay loosely connected.`
              : mode === 'audio'
                ? 'Positive AR(1) noise connects neighboring samples smoothly, creating a tall hump near lag 0 before fading away.'
                : `Measuring Region-of-Interest (ROI) brightness or frame-to-frame motion converts 2D frames into a 1D temporal time series.`}
          </span>
        )}
        {activeStage === 'acf' && (
          <span>
            <strong className="text-[#172B4D]">Step 03: </strong>
            We slide the signal past a copy of itself by lag <MathFormula tex="k" /> and check similarity:{' '}
            <MathFormula tex="\rho[k] = R_{xx}[k]/R_{xx}[0]" />. Random static averages near 0, while repeating waves line up every full cycle!
          </span>
        )}
        {activeStage === 'check' && (
          <span>
            <strong className="text-[#172B4D]">Step 04: </strong>
            {mode === 'vibration'
              ? 'Autocorrelation finds the repeat rate (f₀ = fs / k_p), which warns engineers of repeating motion—though physical inspection is still needed to identify the exact worn part.'
              : mode === 'audio'
                ? 'Converting peak lag k_p to frequency f₀ = fs / k_p gives the musical or speech pitch when the signal is steady and louder than the random threshold.'
                : 'Peaks every k_p frames convert to temporal cycle frequency f₀ = fps / k_p Hz, while AR(1) drift decays smoothly without repeating.'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Coupled SVG Rotor Rig (Vibration) or Audio Pitch Readout */}
        <div className="lg:col-span-6 lab-grid-surface border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
          {mode === 'vibration' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
                <span className={`font-semibold ${activeToneClass}`}>
                  Scenario {inspectTarget} ·{' '}
                  {activeMode === 'periodic' ? 'Repeating Vibration Active' : 'Normal Random Rumble'}
                </span>
                <span className="font-mono tabular-nums text-[#52647A]">
                  {rpm} RPM ({fundamentalHz.toFixed(1)} Hz)
                </span>
              </div>

              <div className="flex items-center justify-center py-2">
                <svg
                  viewBox="0 0 320 150"
                  className="w-full max-w-[360px] h-auto"
                  role="img"
                  aria-label={`Rotating shaft schematic at ${rpm} RPM in ${activeMode} mode with RMS ${activeRms.toFixed(3)} mm/s`}
                >
                  <rect x="18" y="116" width="284" height="16" rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1" />
                  <rect x="56" y="44" width="88" height="72" rx="4" fill="#F5F7FA" stroke="#94A3B8" strokeWidth="1.2" />
                  <rect x="86" y="24" width="28" height="20" rx="2" fill="#FFFFFF" stroke={activeStroke} strokeWidth="1.6" />
                  <line x1="100" y1="24" x2="100" y2="12" stroke={activeStroke} strokeWidth="1.6" />
                  <text x="122" y="20" fill="#52647A" fontSize="10" fontFamily="monospace">
                    Sensor fs={fs} Hz
                  </text>
                  <g
                    className="animate-rotor"
                    style={{ '--rotor-period': `${rotorPeriodSec}s` } as React.CSSProperties}
                  >
                    <circle cx="100" cy="80" r="26" fill="#FFFFFF" stroke={activeStroke} strokeWidth="2.2" />
                    <line x1="78" y1="80" x2="122" y2="80" stroke="#64748B" strokeWidth="2" />
                    <line x1="100" y1="58" x2="100" y2="102" stroke="#64748B" strokeWidth="2" />
                    <circle cx="100" cy="80" r="5" fill="#172B4D" />
                    {activeMode === 'periodic' && (
                      <circle cx="100" cy="58" r="5.5" fill="#B45309" stroke="#FFFFFF" strokeWidth="1.2" />
                    )}
                  </g>
                  <path d="M 114 34 L 185 34 L 185 52" fill="none" stroke={activeStroke} strokeWidth="1.3" strokeDasharray="3 3" />
                  <rect x="164" y="52" width="136" height="54" rx="4" fill="#FFFFFF" stroke="#DCE3EB" strokeWidth="1.2" />
                  <text x="174" y="69" fill="#52647A" fontSize="9.5" fontFamily="sans-serif">
                    Total Vibration (RMS)
                  </text>
                  <text x="174" y="89" fill={activeStroke} fontSize="15" fontWeight="bold" fontFamily="monospace">
                    {activeRms.toFixed(3)} mm/s
                  </text>
                  <text x="174" y="101" fill="#52647A" fontSize="9" fontFamily="monospace">
                    T ≈ {expectedPeriodSamples.toFixed(1)} samples
                  </text>
                </svg>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-[15px] font-mono tabular-nums">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded px-3 py-2">
                  <div className="text-[#52647A] text-[14px]">Memory a</div>
                  <div className="text-[#172B4D] font-semibold">{vibCorrA.toFixed(2)}</div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded px-3 py-2">
                  <div className="text-[#52647A] text-[14px]">Bg Static σ</div>
                  <div className="text-[#172B4D] font-semibold">{bgNoiseStd.toFixed(2)}</div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded px-3 py-2">
                  <div className="text-[#52647A] text-[14px]">Repeat Bump</div>
                  <div className="text-[#172B4D] font-semibold">
                    {activeMode === 'periodic' ? `${periodicAmp.toFixed(2)} mm/s` : 'Off'}
                  </div>
                </div>
              </div>
            </>
          ) : mode === 'audio' ? (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-[17px] font-semibold text-[#172B4D]">
                <Activity className="w-5 h-5 text-[#175CD3]" aria-hidden="true" />
                <span>Detected Musical &amp; Speech Pitch ({audioSourceLabel})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px]">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                  <div className="text-[#175CD3] font-semibold">Condition A Pitch</div>
                  <div className="text-[22px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {audioReliableA && audioFreqA ? `${audioFreqA.toFixed(1)} Hz` : 'No Pitch'}
                  </div>
                  <div className="text-[14px] font-mono text-[#52647A]">
                    {audioLagA ? `Peak lag k_p = ${audioLagA}` : 'Too noisy or non-repeating'}
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                  <div className="text-[#B45309] font-semibold">Condition B Pitch</div>
                  <div className="text-[22px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {audioReliableB && audioFreqB ? `${audioFreqB.toFixed(1)} Hz` : 'Hidden / None'}
                  </div>
                  <div className="text-[14px] font-mono text-[#52647A]">
                    {audioLagB ? `Peak lag k_p = ${audioLagB}` : 'Hidden by static or sweep'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 text-[17px] font-semibold text-[#172B4D]">
                <Activity className="w-5 h-5 text-[#175CD3]" aria-hidden="true" />
                <span>Detected Temporal Video Cycles ({videoSourceLabel})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[16px]">
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                  <div className="text-[#175CD3] font-semibold">Cond A (Clean ROI Reference)</div>
                  <div className="text-[20px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {videoReliableA && videoPeriodFramesA
                      ? `${videoPeriodFramesA} frames (${(videoFreqA ?? 0).toFixed(2)} Hz)`
                      : 'No Cycle'}
                  </div>
                  <div className="text-[14px] font-mono text-[#52647A]">
                    {videoPeriodFramesA
                      ? `Period = ${(videoPeriodFramesA / Math.max(1, videoFps)).toFixed(2)} s`
                      : 'Non-periodic sequence'}
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-3.5 space-y-1">
                  <div className="text-[#B45309] font-semibold">Cond B ({videoFeatureBLabel})</div>
                  <div className="text-[20px] font-mono font-bold tabular-nums text-[#172B4D]">
                    {videoReliableB && videoPeriodFramesB
                      ? `${videoPeriodFramesB} frames (${(videoFreqB ?? 0).toFixed(2)} Hz)`
                      : 'No Cycle / Drift'}
                  </div>
                  <div className="text-[14px] font-mono text-[#52647A]">
                    {videoPeriodFramesB
                      ? `Period = ${(videoPeriodFramesB / Math.max(1, videoFps)).toFixed(2)} s`
                      : 'Monotonic AR(1) or noise masked'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Interactive Lag-to-Period Probe + Biased vs Unbiased Check */}
        <div className="lg:col-span-6 bg-[#F5F7FA] border border-[#DCE3EB] rounded-md p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#172B4D]">
                <Compass className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
                Lag-to-Frequency Slider (
                <MathFormula tex={mode === 'video' ? 'f_0 = \\text{fps} / k_p' : 'f_0 = f_s / k_p'} />)
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#175CD3]">
                k = {clampedProbeLag} {mode === 'video' ? 'frames' : 'samples'}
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

            <div className="grid grid-cols-3 gap-2.5 text-[15px] font-mono tabular-nums">
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-2.5">
                <div className="text-[#52647A] text-[14px]">Delay Time τ</div>
                <div className="text-[#172B4D] font-bold mt-0.5">
                  {mode === 'video' ? `${(probeMs / 1000).toFixed(2)} s` : `${probeMs.toFixed(2)} ms`}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-2.5">
                <div className="text-[#52647A] text-[14px]">Repeat Freq</div>
                <div className="text-[#175CD3] font-bold mt-0.5">
                  {mode === 'video' ? `${probeHz.toFixed(2)} Hz` : `${probeHz.toFixed(1)} Hz`}
                </div>
              </div>
              <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded p-2.5">
                <div className="text-[#52647A] text-[14px]">Similarity ρ[k]</div>
                <div className="text-[#B45309] font-bold mt-0.5">{probeRhoBiased.toFixed(3)}</div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#DCE3EB] space-y-2 text-[16px]">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-semibold text-[#172B4D]">
                Estimator Check: Biased (<MathFormula tex="1/N" />) vs. Unbiased (<MathFormula tex="1/(N-k)" />)
              </span>
              <span className="font-mono tabular-nums text-[#52647A]">
                at k = {clampedProbeLag}: {probeRhoBiased.toFixed(3)} vs {probeRhoUnbiased.toFixed(3)}
              </span>
            </div>
            <p className="text-[#52647A] leading-[1.6]">
              Far-lag wobble (lags {Math.floor(acfComparison.tailLag * 0.65)}–{acfComparison.tailLag}):{' '}
              <span className="font-mono font-semibold text-[#15803D]">{acfComparison.biasedTailRms.toFixed(4)}</span> (Biased) vs{' '}
              <span className="font-mono font-semibold text-[#B45309]">{acfComparison.unbiasedTailRms.toFixed(4)}</span> (Unbiased —{' '}
              <span className="font-mono">{acfComparison.tailAmplificationFactor.toFixed(2)}×</span> noisier at long delays).
            </p>
          </div>
        </div>
      </div>

      {/* Part F: Engineering Challenge */}
      {onApplyChallengePatch && (
        <EngineeringChallengeCard
          testId="inv3-challenge-card"
          accentColor="teal"
          title={
            mode === 'vibration'
              ? 'Find a Hidden Repeating Bump Buried in Machine Static'
              : mode === 'audio'
                ? 'Recover a Masked Musical Note Buried in Noise'
                : 'Recover a Periodic Video Motion Buried in Camera Grain'
          }
          problemStory={
            mode === 'vibration'
              ? 'Loud random floor shake (σ = 1.35) is hiding a weak repeating shaft bump (0.45 mm/s) at 1,800 RPM so the raw time trace just looks messy.'
              : mode === 'audio'
                ? 'Heavy noise (σ = 0.55) hides the 220 Hz note so the pitch detector gives up.'
                : 'Strong frame-to-frame camera noise (σ = 24 levels) hides the cyclic motion period inside random spikes.'
          }
          goalText={
            mode === 'vibration'
              ? 'Reveal the repeating peak near 20 samples (30.0 Hz), then verify whether the repeat rate shifts with RPM.'
              : mode === 'audio'
                ? 'Lower noise or switch ACF scaling to bring back the 220 Hz pitch estimate cleanly.'
                : 'Reduce temporal pixel noise to spot the frame cycle period, or compare against smooth AR(1) lighting drift.'
          }
          onLoadProblem={() =>
            onApplyChallengePatch(
              mode === 'vibration'
                ? {
                    vibModeA: 'normal',
                    vibModeB: 'periodic',
                    rpm: 1800,
                    periodicAmp: 0.45,
                    bgNoiseStd: 1.35,
                  }
                : mode === 'audio'
                  ? {
                      compareMode: 'clean_vs_noisy',
                      noiseChoice: 'gaussian',
                      noiseStd: 0.55,
                    }
                  : {
                      featureModeB: 'roi_luma',
                      noiseStd: 24,
                      maxLag: 36,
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
