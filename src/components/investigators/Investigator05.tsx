import React, { useMemo, useState } from 'react';
import { simulateDigitalCommunication } from '../../applications/models';
import { InvestigatorSpec } from '../../data/investigators';
import { ModulationScheme, theoreticalBerAwgn } from '../../dsp';
import { InvestigatorLayout, NumericalRow } from '../InvestigatorLayout';
import { ConstellationPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface Props {
  spec: InvestigatorSpec;
  investigatorName: string;
  onUpdateName: (name: string) => void;
  onOpenPresentation: () => void;
}

export const Investigator05: React.FC<Props> = ({
  spec,
  investigatorName,
  onUpdateName,
  onOpenPresentation,
}) => {
  const [modulationA, setModulationA] = useState<ModulationScheme>('bpsk');
  const [modulationB, setModulationB] = useState<ModulationScheme>('bpsk');
  const [snrA, setSnrA] = useState(8.0);
  const [snrB, setSnrB] = useState(2.0);
  const [numBits, setNumBits] = useState(2000);
  const [customBitPrefix, setCustomBitPrefix] = useState('1011001011100101');
  const [seed, setSeed] = useState(505);

  const handleReset = () => {
    setModulationA('bpsk');
    setModulationB('bpsk');
    setSnrA(8.0);
    setSnrB(2.0);
    setNumBits(2000);
    setCustomBitPrefix('1011001011100101');
    setSeed(505);
  };

  const simData = useMemo(() => {
    const condA = simulateDigitalCommunication({
      modulation: modulationA,
      numBits,
      snrDb: snrA,
      seed,
      customBitPrefix,
    });
    const condB = simulateDigitalCommunication({
      modulation: modulationB,
      numBits,
      snrDb: snrB,
      seed,
      customBitPrefix,
    });
    return { condA, condB };
  }, [modulationA, modulationB, numBits, snrA, snrB, seed, customBitPrefix]);

  const numericalRows: NumericalRow[] = [
    {
      metric: 'Eb / N0 (SNR)',
      theoretical: 'User Configured',
      conditionA: snrA.toFixed(1),
      conditionB: snrB.toFixed(1),
      unit: 'dB',
    },
    {
      metric: 'Noise Variance per Dimension (N0 / 2)',
      theoretical: '1 / (2 * Eb/N0)',
      conditionA: simData.condA.noiseVariancePerDim.toFixed(5),
      conditionB: simData.condB.noiseVariancePerDim.toFixed(5),
      unit: 'linear',
    },
    {
      metric: 'Transmitted Bits',
      theoretical: String(simData.condA.numBits),
      conditionA: String(simData.condA.numBits),
      conditionB: String(simData.condB.numBits),
      unit: 'bits',
    },
    {
      metric: 'Observed Bit Errors',
      theoretical: `${Math.round(simData.condA.theoreticalBer * simData.condA.numBits)} / ${Math.round(simData.condB.theoreticalBer * simData.condB.numBits)}`,
      conditionA: String(simData.condA.bitErrors),
      conditionB: String(simData.condB.bitErrors),
      unit: 'errors',
    },
    {
      metric: 'Empirical Bit Error Rate (BER)',
      theoretical: `A: ${theoreticalBerAwgn(snrA).toExponential(2)} | B: ${theoreticalBerAwgn(snrB).toExponential(2)}`,
      conditionA: simData.condA.empiricalBer.toExponential(3),
      conditionB: simData.condB.empiricalBer.toExponential(3),
      unit: 'ratio',
    },
  ];

  const bitPreviewCount = 24;

  const theoreticalControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Condition A Modulation</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModulationA(m)}
              className={`py-1.5 rounded text-xs font-medium uppercase transition-colors ${
                modulationA === m ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-snra" className="text-slate-300">Condition A SNR (Eb/N0)</label>
          <span className="font-mono tabular-nums text-cyan-300">{snrA.toFixed(1)} dB</span>
        </div>
        <input
          id="inv5-snra"
          type="range"
          min={0}
          max={12}
          step={0.5}
          value={snrA}
          onChange={(e) => setSnrA(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-bits" className="text-slate-300">Transmitted Bit Count</label>
          <span className="font-mono tabular-nums text-cyan-300">{numBits}</span>
        </div>
        <input
          id="inv5-bits"
          type="range"
          min={500}
          max={10000}
          step={500}
          value={numBits}
          onChange={(e) => setNumBits(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="inv5-prefix" className="block text-slate-300">Custom Binary Prefix (0/1)</label>
        <input
          id="inv5-prefix"
          type="text"
          value={customBitPrefix}
          onChange={(e) => setCustomBitPrefix(e.target.value.replace(/[^01]/g, '').slice(0, 32))}
          placeholder="e.g. 10110010"
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        />
      </div>
    </div>
  );

  const theoreticalPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title="AWGN Channel BER Waterfall Curve: Empirical vs Theoretical Q(sqrt(2*Eb/N0))"
        xLabel="Eb / N0 (dB)"
        yLabel="Bit Error Rate (log10 scale)"
        logY
        yDomain={[1e-5, 0.25]}
        series={[
          {
            id: 'berTheory',
            label: 'Theoretical Q(sqrt(2*Eb/N0))',
            color: '#10B981',
            dashed: true,
            points: simData.condA.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.theoreticalBer, 1e-6) })),
          },
          {
            id: 'berEmp',
            label: `Empirical ${modulationA.toUpperCase()} Simulation`,
            color: '#06B6D4',
            points: simData.condA.snrSweep.map((p) => ({ x: p.snrDb, y: Math.max(p.empiricalBer, 1e-6) })),
          },
        ]}
        testId="inv5-ber-waterfall"
      />
    </div>
  );

  const applicationControls = (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <label className="block text-slate-300 font-medium">Condition B Modulation</label>
        <div className="grid grid-cols-2 gap-1.5 bg-[#080D18] p-1 rounded-md border border-slate-800">
          {(['bpsk', 'qpsk'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModulationB(m)}
              className={`py-1.5 rounded text-xs font-medium uppercase transition-colors ${
                modulationB === m ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor="inv5-snrb" className="text-slate-300">Condition B SNR (Eb/N0)</label>
          <span className="font-mono tabular-nums text-amber-300">{snrB.toFixed(1)} dB</span>
        </div>
        <input
          id="inv5-snrb"
          type="range"
          min={0}
          max={12}
          step={0.5}
          value={snrB}
          onChange={(e) => setSnrB(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="inv5-seed" className="block text-slate-300">Channel Noise Seed</label>
        <input
          id="inv5-seed"
          type="number"
          value={seed}
          onChange={(e) => setSeed(Number(e.target.value) || 1)}
          className="w-full bg-[#080D18] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        />
      </div>

      {/* Bit-by-Bit Verification Strip */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <div className="text-[11px] font-semibold text-slate-300">
          First {bitPreviewCount} Bits Verification (Cond B, {snrB.toFixed(1)} dB)
        </div>
        <div className="bg-[#080D18] border border-slate-800 rounded p-2.5 font-mono text-[11px] space-y-1 overflow-x-auto">
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-slate-400 w-7">TX:</span>
            {simData.condB.txBits.slice(0, bitPreviewCount).map((b, i) => (
              <span key={i} className="w-4 text-center text-slate-200">
                {b}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="text-slate-400 w-7">RX:</span>
            {simData.condB.rxBits.slice(0, bitPreviewCount).map((b, i) => {
              const err = b !== simData.condB.txBits[i];
              return (
                <span
                  key={i}
                  className={`w-4 text-center rounded ${
                    err ? 'bg-rose-500/30 text-rose-300 font-bold' : 'text-cyan-300'
                  }`}
                >
                  {b}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  const applicationPlots = (
    <div className="space-y-4">
      <LineSeriesPlot
        title={`Modulated Passband Carrier Snippet (Condition B: ${modulationB.toUpperCase()} at ${snrB.toFixed(1)} dB)`}
        xLabel="Bit Intervals"
        yLabel="Amplitude (V)"
        series={[
          {
            id: 'tx',
            label: 'Transmitted Signal',
            color: '#10B981',
            strokeWidth: 1.8,
            points: simData.condB.waveform.map((w) => ({ x: w.timeBit, y: w.txClean })),
          },
          {
            id: 'rx',
            label: 'Noisy Received Signal',
            color: '#F59E0B',
            points: simData.condB.waveform.map((w) => ({ x: w.timeBit, y: w.rxNoisy })),
          },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ConstellationPlot
          title={`Condition A: ${modulationA.toUpperCase()} @ ${snrA.toFixed(1)} dB (BER = ${(simData.condA.empiricalBer * 100).toFixed(2)}%)`}
          points={simData.condA.constellation}
          modulation={modulationA}
          testId="inv5-constellation-a"
        />
        <ConstellationPlot
          title={`Condition B: ${modulationB.toUpperCase()} @ ${snrB.toFixed(1)} dB (BER = ${(simData.condB.empiricalBer * 100).toFixed(2)}%)`}
          points={simData.condB.constellation}
          modulation={modulationB}
          testId="inv5-constellation-b"
        />
      </div>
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
      theoreticalPlots={theoreticalPlots}
      applicationControls={applicationControls}
      applicationPlots={applicationPlots}
      numericalRows={numericalRows}
      conditionALabel={`Cond A (${modulationA.toUpperCase()} ${snrA.toFixed(1)} dB)`}
      conditionBLabel={`Cond B (${modulationB.toUpperCase()} ${snrB.toFixed(1)} dB)`}
      comparisonAnalysis={{
        whatChanged: `Condition A operates ${modulationA.toUpperCase()} at Eb/N0 = ${snrA.toFixed(1)} dB (noise variance = ${simData.condA.noiseVariancePerDim.toFixed(5)}), while Condition B operates ${modulationB.toUpperCase()} at Eb/N0 = ${snrB.toFixed(1)} dB (noise variance = ${simData.condB.noiseVariancePerDim.toFixed(5)}).`,
        whyItChanged:
          'Lower Eb/N0 increases Gaussian channel noise variance N0/2 relative to symbol distance, scattering received constellation points across the zero-threshold decision boundaries and raising bit error counts.',
        mathProperty:
          'Coherent AWGN Bit Error Probability P_b = Q(sqrt(2*Eb/N0)) decays super-exponentially with SNR; Gray-coded QPSK matches BPSK BER per bit while carrying 2 bits per symbol.',
        engineeringConclusion:
          'Communication engineers size transmit power, modulation order, and forward error correction around the SNR-BER waterfall curve so operating Eb/N0 remains safely below target error budgets.',
      }}
      interpretationText={`Across ${simData.condA.numBits.toLocaleString()} transmitted bits, Condition A (${modulationA.toUpperCase()}, ${snrA.toFixed(1)} dB) recorded ${simData.condA.bitErrors} bit errors (empirical BER = ${simData.condA.empiricalBer.toExponential(3)}, theory = ${simData.condA.theoreticalBer.toExponential(3)}). Condition B (${modulationB.toUpperCase()}, ${snrB.toFixed(1)} dB) recorded ${simData.condB.bitErrors} bit errors (empirical BER = ${simData.condB.empiricalBer.toExponential(3)}, theory = ${simData.condB.theoreticalBer.toExponential(3)}).`}
      directAnswerText={`Random Gaussian channel noise degrades digital communication reliability exponentially as noise power rises relative to signal energy: dropping Eb/N0 from ${snrA.toFixed(1)} dB to ${snrB.toFixed(1)} dB increased noise variance from ${simData.condA.noiseVariancePerDim.toFixed(4)} to ${simData.condB.noiseVariancePerDim.toFixed(4)}, causing constellation boundary crossings and increasing observed BER from ${simData.condA.empiricalBer.toExponential(2)} to ${simData.condB.empiricalBer.toExponential(2)} in close agreement with P_b = Q(sqrt(2*Eb/N0)).`}
    />
  );
};
