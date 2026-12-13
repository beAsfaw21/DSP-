import React, { useMemo } from 'react';
import { InterferenceMode, simulateWirelessInterference } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import {
  computeAmplitudeSpectrum,
  computeStatistics,
  computeWelchPsd,
  generateAR1Signal,
} from '../../dsp';
import { useExperimentState } from '../../hooks/useExperimentState';
import { downloadBlob } from '../../utils/mediaBrowser';
import { ExperimentControlBar, PendingResultsBanner } from '../ExperimentControlBar';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

interface Inv4TheoryParams {
  corrA: number;
  thFs: number;
  nperseg: number;
  showAmplitudeView: boolean;
}

interface Inv4RxParams {
  noiseModeB: 'white' | 'correlated';
  rxCorrA: number;
  intModeB: InterferenceMode;
  freq1Hz: number;
  amp1: number;
  freq2Hz: number;
  amp2: number;
  rxFs: number;
}

const DEFAULT_INV4_THEORY: Inv4TheoryParams = {
  corrA: 0.8,
  thFs: 1000,
  nperseg: 256,
  showAmplitudeView: false,
};

const DEFAULT_INV4_RX: Inv4RxParams = {
  noiseModeB: 'correlated',
  rxCorrA: 0.75,
  intModeB: 'multi',
  freq1Hz: 220,
  amp1: 1.6,
  freq2Hz: 580,
  amp2: 1.1,
  rxFs: 2000,
};

export const Investigator04: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const thCtrl = useExperimentState<Inv4TheoryParams>(DEFAULT_INV4_THEORY, false);
  const rxCtrl = useExperimentState<Inv4RxParams>(DEFAULT_INV4_RX, false);

  const thDraft = thCtrl.draft;
  const thExec = thCtrl.executed;
  const rxDraft = rxCtrl.draft;
  const rxExec = rxCtrl.executed;

  const handleReset = () => {
    thCtrl.restoreDefaults();
    rxCtrl.restoreDefaults();
  };

  const theoretical = useMemo(() => {
    const n = 4096;
    const white = generateAR1Signal({
      length: n,
      a: 0,
      innovationVariance: 1.0,
      seed: 801,
      steadyStateInit: true,
    });
    const innovVar = 1.0 * (1 - thExec.corrA * thExec.corrA);
    const corr = generateAR1Signal({
      length: n,
      a: thExec.corrA,
      innovationVariance: innovVar,
      seed: 801,
      steadyStateInit: true,
    });

    const whitePsd = computeWelchPsd(white, thExec.thFs, thExec.nperseg, 0.5, {
      a: 0,
      innovationVariance: 1.0,
    });
    const corrPsd = computeWelchPsd(corr, thExec.thFs, thExec.nperseg, 0.5, {
      a: thExec.corrA,
      innovationVariance: innovVar,
    });
    const corrAmp = computeAmplitudeSpectrum(corr, thExec.thFs, 512);
    const whiteStats = computeStatistics(white);
    const corrStats = computeStatistics(corr);

    return { whitePsd, corrPsd, corrAmp, whiteStats, corrStats };
  }, [thExec]);

  const wirelessData = useMemo(() => {
    const condA = simulateWirelessInterference({
      noiseType: 'white',
      correlationA: 0,
      noiseVariance: 0.35,
      interferenceMode: 'none',
      freq1Hz: rxExec.freq1Hz,
      amp1: rxExec.amp1,
      freq2Hz: rxExec.freq2Hz,
      amp2: rxExec.amp2,
      fs: rxExec.rxFs,
      nperseg: thExec.nperseg,
      numSamples: 4096,
      seed: 901,
    });

    const condB = simulateWirelessInterference({
      noiseType: rxExec.noiseModeB,
      correlationA: rxExec.rxCorrA,
      noiseVariance: 0.35,
      interferenceMode: rxExec.intModeB,
      freq1Hz: Math.min(rxExec.freq1Hz, rxExec.rxFs * 0.45),
      amp1: rxExec.amp1,
      freq2Hz: Math.min(rxExec.freq2Hz, rxExec.rxFs * 0.45),
      amp2: rxExec.amp2,
      fs: rxExec.rxFs,
      nperseg: thExec.nperseg,
      numSamples: 4096,
      seed: 902,
    });

    return { condA, condB };
  }, [rxExec, thExec.nperseg]);

  const handleExportTheoryJson = () => {
    downloadBlob(
      'inv04_welch_psd_theory.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Theoretical Welch PSD & Wiener-Khinchin',
              runNumber: thCtrl.runNumber,
              parameters: thExec,
              results: {
                numSegments: theoretical.corrPsd.numSegments,
                dfHz: theoretical.corrPsd.df,
                correlatedSampleVariance: theoretical.corrStats.unbiasedVariance,
                correlatedIntegratedPsd: theoretical.corrPsd.totalIntegratedPower,
                whiteIntegratedPsd: theoretical.whitePsd.totalIntegratedPower,
              },
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    );
  };

  const handleExportRxJson = () => {
    downloadBlob(
      'inv04_wireless_interference_results.json',
      new Blob(
        [
          JSON.stringify(
            {
              investigation: 'Investigator 04 — Wireless Interference Analyzer',
              runNumber: rxCtrl.runNumber,
              parameters: { ...rxExec, nperseg: thExec.nperseg },
              results: {
                condA: {
                  integratedPower: wirelessData.condA.welchPsd.totalIntegratedPower,
                  peakFreqHz: wirelessData.condA.welchPsd.peakFreq,
                  peakPsdDb: wirelessData.condA.welchPsd.peakPsdDb,
                },
                condB: {
                  integratedPower: wirelessData.condB.welchPsd.totalIntegratedPower,
                  peakFreqHz: wirelessData.condB.welchPsd.peakFreq,
                  peakPsdDb: wirelessData.condB.welchPsd.peakPsdDb,
                  interferenceToNoiseRatioDb: wirelessData.condB.interferenceToNoiseRatioDb,
                },
              },
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    );
  };

  const numericalRows: NumericalRow[] = [
    {
      metric: 'Welch Resolution (df = fs / nperseg)',
      theoretical: `${(rxExec.rxFs / wirelessData.condA.welchPsd.nperseg).toFixed(2)}`,
      conditionA: `${wirelessData.condA.welchPsd.df.toFixed(2)}`,
      conditionB: `${wirelessData.condB.welchPsd.df.toFixed(2)}`,
      unit: 'Hz',
    },
    {
      metric: 'Integrated PSD Power (Parseval Check)',
      theoretical: wirelessData.condA.stats.unbiasedVariance.toFixed(4),
      conditionA: wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4),
      conditionB: wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4),
      unit: 'V^2',
    },
    {
      metric: 'Dominant Spectral Peak Frequency',
      theoretical:
        rxExec.intModeB === 'none'
          ? 'Flat Floor'
          : `${Math.min(rxExec.freq1Hz, rxExec.rxFs * 0.45).toFixed(0)} Hz`,
      conditionA: wirelessData.condA.welchPsd.peakFreq.toFixed(1),
      conditionB: wirelessData.condB.welchPsd.peakFreq.toFixed(1),
      unit: 'Hz',
    },
    {
      metric: 'Peak PSD Magnitude',
      theoretical: `${wirelessData.condA.theoreticalNoiseFloorDbHz.toFixed(2)} (floor)`,
      conditionA: wirelessData.condA.welchPsd.peakPsdDb.toFixed(2),
      conditionB: wirelessData.condB.welchPsd.peakPsdDb.toFixed(2),
      unit: 'dB/Hz',
    },
    {
      metric: 'Interference-to-Noise Ratio (INR)',
      theoretical: '—',
      conditionA: '-Inf (Clean)',
      conditionB: Number.isFinite(wirelessData.condB.interferenceToNoiseRatioDb)
        ? wirelessData.condB.interferenceToNoiseRatioDb.toFixed(2)
        : '-Inf',
      unit: 'dB',
    },
  ];

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv4-a" className="text-slate-300">
            AR(1) Correlation (a)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.corrA.toFixed(2)}</span>
        </div>
        <input
          id="inv4-a"
          type="range"
          min={-0.9}
          max={0.9}
          step={0.05}
          value={thDraft.corrA}
          onChange={(e) => thCtrl.updateDraft({ corrA: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="inv4-nperseg" className="block text-slate-300">
          Welch Segment Length (nperseg, Hann 50% overlap)
        </label>
        <select
          id="inv4-nperseg"
          value={thDraft.nperseg}
          onChange={(e) => thCtrl.updateDraft({ nperseg: Number(e.target.value) })}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        >
          <option value={128}>128 samples (low variance, coarse df)</option>
          <option value={256}>256 samples (balanced)</option>
          <option value={512}>512 samples (fine df, higher ripple)</option>
        </select>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv4-fs" className="text-slate-300">
            Sampling Frequency (fs)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{thDraft.thFs} Hz</span>
        </div>
        <input
          id="inv4-fs"
          type="range"
          min={500}
          max={4000}
          step={250}
          value={thDraft.thFs}
          onChange={(e) => thCtrl.updateDraft({ thFs: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={thDraft.showAmplitudeView}
          onChange={(e) => thCtrl.updateDraft({ showAmplitudeView: e.target.checked })}
          className="rounded border-slate-600 bg-slate-900"
        />
        <span>Contrast with Amplitude Spectrum |X(f)|</span>
      </label>

      <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-400">
        <div className="flex justify-between">
          <span>Welch Segments Averaged (K):</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoretical.corrPsd.numSegments}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Bin Spacing (df):</span>
          <span className="font-mono tabular-nums text-slate-200">
            {theoretical.corrPsd.df.toFixed(2)} Hz
          </span>
        </div>
        <div className="flex justify-between">
          <span>Correlated Var / Int PSD:</span>
          <span className="font-mono tabular-nums text-emerald-300">
            {theoretical.corrStats.unbiasedVariance.toFixed(3)} /{' '}
            {theoretical.corrPsd.totalIntegratedPower.toFixed(3)}
          </span>
        </div>
      </div>

      <ExperimentControlBar
        status={thCtrl.status}
        runNumber={thCtrl.runNumber}
        isDirty={thCtrl.isDirty}
        autoRun={thCtrl.autoRun}
        onToggleAutoRun={thCtrl.setAutoRun}
        onRun={thCtrl.runExperiment}
        onCancel={thCtrl.cancelOrRevert}
        onRestoreDefaults={thCtrl.restoreDefaults}
        onExportJson={handleExportTheoryJson}
      />
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`Welch PSD: White Noise vs AR(1) (a = ${thExec.corrA.toFixed(2)}) with Wiener-Khinchin Theory`}
        xLabel="Frequency f (Hz)"
        yLabel="Power Spectral Density (dB/Hz)"
        series={[
          {
            id: 'corrWelch',
            label: `AR(1) Welch PSD (K=${theoretical.corrPsd.numSegments})`,
            color: '#06B6D4',
            points: theoretical.corrPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'corrTheory',
            label: 'Wiener-Khinchin Theory',
            color: '#10B981',
            dashed: true,
            points: theoretical.corrPsd.points.map((p) => ({
              x: p.freq,
              y: p.theoreticalPsdDb ?? p.psdDb,
            })),
          },
          {
            id: 'whiteWelch',
            label: 'White Noise Welch PSD',
            color: '#F59E0B',
            points: theoretical.whitePsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-theoretical-psd"
      />

      {thExec.showAmplitudeView && (
        <LineSeriesPlot
          title="Single-Block Amplitude Spectrum |X(f)| (V) vs Frequency — Contrast with PSD (V^2/Hz)"
          xLabel="Frequency f (Hz)"
          yLabel="Amplitude |X(f)| (V)"
          series={[
            {
              id: 'amp',
              label: 'Single-Sided Amplitude Spectrum',
              color: '#F59E0B',
              points: theoretical.corrAmp.map((p) => ({ x: p.freq, y: p.amplitude })),
            },
          ]}
        />
      )}
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1">
        <label htmlFor="rx-noise" className="block text-slate-300">
          Condition B Noise Floor
        </label>
        <select
          id="rx-noise"
          value={rxDraft.noiseModeB}
          onChange={(e) =>
            rxCtrl.updateDraft({ noiseModeB: e.target.value as 'white' | 'correlated' })
          }
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="white">White Background Noise</option>
          <option value="correlated">Correlated Colored Noise (AR(1))</option>
        </select>
      </div>

      {rxDraft.noiseModeB === 'correlated' && (
        <div className="space-y-1">
          <div className="flex justify-between">
            <label htmlFor="rx-corra" className="text-slate-300">
              Noise Correlation (a)
            </label>
            <span className="font-mono tabular-nums text-cyan-300">
              {rxDraft.rxCorrA.toFixed(2)}
            </span>
          </div>
          <input
            id="rx-corra"
            type="range"
            min={-0.85}
            max={0.9}
            step={0.05}
            value={rxDraft.rxCorrA}
            onChange={(e) => rxCtrl.updateDraft({ rxCorrA: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="rx-int" className="block text-slate-300">
          Interference Condition (Condition B)
        </label>
        <select
          id="rx-int"
          value={rxDraft.intModeB}
          onChange={(e) => rxCtrl.updateDraft({ intModeB: e.target.value as InterferenceMode })}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        >
          <option value="none">No Tone Interference</option>
          <option value="single">Single-Frequency Interferer</option>
          <option value="multi">Multi-Frequency Interferers</option>
        </select>
      </div>

      {rxDraft.intModeB !== 'none' && (
        <>
          <div className="space-y-1">
            <div className="flex justify-between">
              <label htmlFor="rx-f1" className="text-slate-300">
                Interferer 1 Frequency
              </label>
              <span className="font-mono tabular-nums text-cyan-300">
                {Math.min(rxDraft.freq1Hz, rxDraft.rxFs * 0.45)} Hz
              </span>
            </div>
            <input
              id="rx-f1"
              type="range"
              min={60}
              max={Math.floor(rxDraft.rxFs * 0.45)}
              step={20}
              value={Math.min(rxDraft.freq1Hz, rxDraft.rxFs * 0.45)}
              onChange={(e) => rxCtrl.updateDraft({ freq1Hz: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <label htmlFor="rx-a1" className="text-slate-300">
                Interferer 1 Amplitude
              </label>
              <span className="font-mono tabular-nums text-cyan-300">{rxDraft.amp1.toFixed(2)} V</span>
            </div>
            <input
              id="rx-a1"
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={rxDraft.amp1}
              onChange={(e) => rxCtrl.updateDraft({ amp1: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </>
      )}

      {rxDraft.intModeB === 'multi' && (
        <>
          <div className="space-y-1">
            <div className="flex justify-between">
              <label htmlFor="rx-f2" className="text-slate-300">
                Interferer 2 Frequency
              </label>
              <span className="font-mono tabular-nums text-amber-300">
                {Math.min(rxDraft.freq2Hz, rxDraft.rxFs * 0.45)} Hz
              </span>
            </div>
            <input
              id="rx-f2"
              type="range"
              min={80}
              max={Math.floor(rxDraft.rxFs * 0.45)}
              step={20}
              value={Math.min(rxDraft.freq2Hz, rxDraft.rxFs * 0.45)}
              onChange={(e) => rxCtrl.updateDraft({ freq2Hz: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between">
              <label htmlFor="rx-a2" className="text-slate-300">
                Interferer 2 Amplitude
              </label>
              <span className="font-mono tabular-nums text-amber-300">
                {rxDraft.amp2.toFixed(2)} V
              </span>
            </div>
            <input
              id="rx-a2"
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={rxDraft.amp2}
              onChange={(e) => rxCtrl.updateDraft({ amp2: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="rx-fs" className="text-slate-300">
            Receiver Sampling Rate (fs)
          </label>
          <span className="font-mono tabular-nums text-cyan-300">{rxDraft.rxFs} Hz</span>
        </div>
        <input
          id="rx-fs"
          type="range"
          min={1000}
          max={4000}
          step={500}
          value={rxDraft.rxFs}
          onChange={(e) => rxCtrl.updateDraft({ rxFs: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <ExperimentControlBar
        status={rxCtrl.status}
        runNumber={rxCtrl.runNumber}
        isDirty={rxCtrl.isDirty}
        autoRun={rxCtrl.autoRun}
        onToggleAutoRun={rxCtrl.setAutoRun}
        onRun={rxCtrl.runExperiment}
        onCancel={rxCtrl.cancelOrRevert}
        onRestoreDefaults={rxCtrl.restoreDefaults}
        onExportJson={handleExportRxJson}
      />
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="Time-Domain Received Signal Snippet (Clean White vs Interfered Channel)"
        xLabel="Time (s)"
        yLabel="Amplitude (V)"
        series={[
          {
            id: 'rxA',
            label: 'Cond A: Clean White Channel',
            color: '#06B6D4',
            points: wirelessData.condA.time.slice(0, 200).map((x, i) => ({
              x,
              y: wirelessData.condA.signal[i],
            })),
          },
          {
            id: 'rxB',
            label: `Cond B: ${rxExec.noiseModeB} + ${rxExec.intModeB} interference`,
            color: '#F59E0B',
            points: wirelessData.condB.time.slice(0, 200).map((x, i) => ({
              x,
              y: wirelessData.condB.signal[i],
            })),
          },
        ]}
      />
      <LineSeriesPlot
        title={`Wireless Receiver Welch PSD Comparison (fs = ${rxExec.rxFs} Hz, nperseg = ${wirelessData.condB.welchPsd.nperseg}, Hann 50% overlap)`}
        xLabel="Frequency (Hz)"
        yLabel="PSD (dB/Hz)"
        series={[
          {
            id: 'psdA',
            label: 'Cond A: Clean White Baseline',
            color: '#06B6D4',
            points: wirelessData.condA.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
          {
            id: 'psdB',
            label: `Cond B: ${rxExec.noiseModeB} + ${rxExec.intModeB}`,
            color: '#F59E0B',
            points: wirelessData.condB.welchPsd.points.map((p) => ({ x: p.freq, y: p.psdDb })),
          },
        ]}
        testId="inv4-wireless-psd"
      />
    </div>
  );

  return (
    <InvestigatorLayout
      spec={spec}
      investigatorName={investigatorName}
      onUpdateName={onUpdateName}
      onOpenPresentation={onOpenPresentation}
      onReset={handleReset}
      theoreticalControls={theoreticalControls}
      theoreticalBanner={
        thCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={thCtrl.runNumber}
            onRun={thCtrl.runExperiment}
            onRevert={thCtrl.cancelOrRevert}
          />
        ) : undefined
      }
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationBanner={
        rxCtrl.isDirty ? (
          <PendingResultsBanner
            runNumber={rxCtrl.runNumber}
            onRun={rxCtrl.runExperiment}
            onRevert={rxCtrl.cancelOrRevert}
          />
        ) : undefined
      }
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel="Cond A (Clean White)"
      conditionBLabel={`Cond B (${rxExec.noiseModeB} / ${rxExec.intModeB})`}
      comparisonAnalysis={{
        whatChanged: `Condition A carries only white receiver noise (integrated power = ${wirelessData.condA.welchPsd.totalIntegratedPower.toFixed(4)} V^2), while Condition B introduces ${rxExec.noiseModeB} noise${rxExec.noiseModeB === 'correlated' ? ` (a=${rxExec.rxCorrA.toFixed(2)})` : ''} and ${rxExec.intModeB} narrowband interference (total power = ${wirelessData.condB.welchPsd.totalIntegratedPower.toFixed(4)} V^2).`,
        whyItChanged:
          'Temporal correlation reshapes the continuous noise floor (tilting power toward DC for positive a), while sinusoidal interferers concentrate energy into narrow FFT bins producing sharp peaks above the noise floor.',
        mathProperty:
          'Wiener-Khinchin Theorem: PSD S_xx(f) = F{R_xx[k]} maps time-domain autocorrelation directly into spectral power density per Hz, while Parseval conservation equates integrated PSD area to total signal variance.',
        engineeringConclusion:
          'Time-domain waveforms alone obscure narrowband jamming; Welch PSD cleanly isolates interference frequencies for notch filtering and reveals colored-noise regions where receiver SNR degrades.',
      }}
      interpretationText={`With fs = ${rxExec.rxFs} Hz and Welch segment length nperseg = ${wirelessData.condB.welchPsd.nperseg} (K = ${wirelessData.condB.welchPsd.numSegments} Hann-windowed 50%-overlapped segments, df = ${wirelessData.condB.welchPsd.df.toFixed(2)} Hz), Condition A stays flat around ${wirelessData.condA.theoreticalNoiseFloorDbHz.toFixed(2)} dB/Hz, whereas Condition B peaks at ${wirelessData.condB.welchPsd.peakFreq.toFixed(1)} Hz (${wirelessData.condB.welchPsd.peakPsdDb.toFixed(2)} dB/Hz).`}
      directAnswerText={`Temporal correlation redistributes random signal power across frequency without necessarily altering total variance: white noise (a = 0) spreads power uniformly across [0, fs/2], whereas positive correlation (a = ${thExec.corrA.toFixed(2)}) concentrates power at low frequencies (and negative a shifts power toward Nyquist fs/2) in exact agreement with the Wiener-Khinchin theorem S_xx(f) = F{R_xx[k]}.`}
    />
  );
};
