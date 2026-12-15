import { qFunction, SeededRNG } from './prng';

export type ModulationScheme = 'bpsk' | 'qpsk';

export interface CommSimParams {
  modulation: ModulationScheme;
  numBits: number;
  snrDb: number; // Eb/N0 in dB
  seed: number;
  customBitPrefix?: string; // Optional user-supplied binary string e.g. "1011001"
}

export interface ConstellationPoint {
  i: number;
  q: number;
  txI: number;
  txQ: number;
  hasError: boolean;
}

export interface CommWaveformSample {
  sampleIndex: number;
  timeBit: number;
  txClean: number;
  rxNoisy: number;
}

export interface ConstellationStats {
  rmsEvmPct: number;
  meanErrorDistance: number;
  inPhaseMean: number;
  quadMean: number;
  measuredNoiseVarI: number;
  measuredNoiseVarQ: number;
}

export interface CommSimResult {
  modulation: ModulationScheme;
  numBits: number;
  numSymbols: number;
  snrDb: number;
  ebN0Linear: number;
  noiseVariancePerDim: number; // sigma^2 = N0 / 2 (with Eb = 1)
  signalPower: number; // Average symbol energy Es (1.0 for BPSK, 2.0 for QPSK with Eb = 1)
  noisePower: number; // Measured average noise power per symbol across active decision axes
  measuredNoiseVarPerDim: number;
  txBits: number[];
  rxBits: number[];
  bitErrors: number;
  symbolErrors: number;
  empiricalBer: number;
  theoreticalBer: number;
  empiricalSer: number;
  theoreticalSer: number;
  constellationStats: ConstellationStats;
  constellation: ConstellationPoint[];
  waveform: CommWaveformSample[];
  snrSweep: { snrDb: number; theoreticalBer: number; empiricalBer: number }[];
}

export function theoreticalBerAwgn(snrDb: number): number {
  const ebN0 = Math.pow(10, snrDb / 10);
  // Both BPSK and Gray-coded QPSK share Pe = Q(sqrt(2 * Eb / N0))
  return qFunction(Math.sqrt(2 * ebN0));
}

export function theoreticalSerAwgn(modulation: ModulationScheme, snrDb: number): number {
  const pb = theoreticalBerAwgn(snrDb);
  if (modulation === 'bpsk') return pb;
  // Exact coherent Gray-QPSK symbol error rate: 1 - (1 - Pb)^2 = 2*Pb - Pb^2
  return 2 * pb - pb * pb;
}

export function formatObservedBer(bitErrors: number, numBits: number, theoreticalBer?: number): string {
  if (numBits <= 0) return 'N/A';
  if (bitErrors === 0) {
    const upperBound = (1 / numBits).toExponential(2);
    const theoryNote =
      theoreticalBer !== undefined ? `, theory ${theoreticalBer.toExponential(2)}` : '';
    return `0 / ${numBits.toLocaleString()} (< ${upperBound} bound${theoryNote})`;
  }
  return `${(bitErrors / numBits).toExponential(3)} (${bitErrors.toLocaleString()} / ${numBits.toLocaleString()})`;
}

/**
 * Simulates baseband digital transmission over an AWGN channel:
 * - Eb = 1 normalized bit energy
 * - BPSK: bit 0 -> -1, bit 1 -> +1 (Es = Eb = 1)
 * - Gray QPSK: (b0, b1) -> (I, Q) in {(-1,-1), (-1,+1), (+1,+1), (+1,-1)}
 *   where each quadrature axis has Eb = 1 and symbol energy Es = 2 * Eb = 2,
 *   and noise per real/imag dimension has variance N0/2 = 1 / (2 * Eb/N0).
 */
export function runDigitalCommSimulation(params: CommSimParams): CommSimResult {
  const { modulation, snrDb, seed, customBitPrefix } = params;
  // Ensure even bit count for QPSK
  const numBits =
    modulation === 'qpsk'
      ? Math.max(2, Math.floor(params.numBits / 2) * 2)
      : Math.max(1, params.numBits);
  const numSymbols = modulation === 'qpsk' ? numBits / 2 : numBits;

  const rng = new SeededRNG(seed);
  const txBits = new Array<number>(numBits);

  const cleanedPrefix = (customBitPrefix ?? '').replace(/[^01]/g, '');
  for (let i = 0; i < numBits; i++) {
    if (i < cleanedPrefix.length) {
      txBits[i] = cleanedPrefix[i] === '1' ? 1 : 0;
    } else {
      txBits[i] = rng.next() >= 0.5 ? 1 : 0;
    }
  }

  const ebN0Linear = Math.pow(10, snrDb / 10);
  const noiseVariancePerDim = 1 / (2 * ebN0Linear);
  const noiseStd = Math.sqrt(noiseVariancePerDim);

  const rxBits = new Array<number>(numBits);
  const constellation: ConstellationPoint[] = [];

  let symbolErrors = 0;
  let signalPowerSum = 0;
  let noisePowerSum = 0;
  let errDistSum = 0;
  let iNoiseSum = 0;
  let qNoiseSum = 0;
  let iNoiseSqSum = 0;
  let qNoiseSqSum = 0;

  if (modulation === 'bpsk') {
    for (let i = 0; i < numBits; i++) {
      const txI = txBits[i] === 1 ? 1 : -1;
      const nI = rng.gaussian(0, noiseStd);
      const rxI = txI + nI;
      const rxQ = rng.gaussian(0, noiseStd * 0.15); // Orthogonal quadrature noise component for 2D visual clarity
      const decoded = rxI >= 0 ? 1 : 0;
      rxBits[i] = decoded;
      const err = decoded !== txBits[i];
      if (err) symbolErrors++;

      signalPowerSum += txI * txI;
      noisePowerSum += nI * nI;
      errDistSum += Math.abs(nI);
      iNoiseSum += nI;
      qNoiseSum += rxQ;
      iNoiseSqSum += nI * nI;
      qNoiseSqSum += rxQ * rxQ;

      if (constellation.length < 400) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ: 0,
          hasError: err,
        });
      }
    }
  } else {
    for (let i = 0; i < numBits; i += 2) {
      const b0 = txBits[i];
      const b1 = txBits[i + 1];
      const txI = b0 === 1 ? 1 : -1;
      const txQ = b1 === 1 ? 1 : -1;
      const nI = rng.gaussian(0, noiseStd);
      const nQ = rng.gaussian(0, noiseStd);
      const rxI = txI + nI;
      const rxQ = txQ + nQ;
      const dec0 = rxI >= 0 ? 1 : 0;
      const dec1 = rxQ >= 0 ? 1 : 0;
      rxBits[i] = dec0;
      rxBits[i + 1] = dec1;
      const symErr = dec0 !== b0 || dec1 !== b1;
      if (symErr) symbolErrors++;

      signalPowerSum += txI * txI + txQ * txQ;
      const symNoiseSq = nI * nI + nQ * nQ;
      noisePowerSum += symNoiseSq;
      errDistSum += Math.sqrt(symNoiseSq);
      iNoiseSum += nI;
      qNoiseSum += nQ;
      iNoiseSqSum += nI * nI;
      qNoiseSqSum += nQ * nQ;

      if (constellation.length < 400) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ,
          hasError: symErr,
        });
      }
    }
  }

  let bitErrors = 0;
  for (let i = 0; i < numBits; i++) {
    if (txBits[i] !== rxBits[i]) bitErrors++;
  }

  const signalPower = signalPowerSum / Math.max(1, numSymbols);
  const noisePower = noisePowerSum / Math.max(1, numSymbols);
  const measuredNoiseVarI = iNoiseSqSum / Math.max(1, numSymbols);
  const measuredNoiseVarQ = qNoiseSqSum / Math.max(1, numSymbols);
  const measuredNoiseVarPerDim =
    modulation === 'qpsk' ? 0.5 * (measuredNoiseVarI + measuredNoiseVarQ) : measuredNoiseVarI;
  const rmsEvmPct = Math.sqrt(noisePower / Math.max(1e-12, signalPower)) * 100;

  const constellationStats: ConstellationStats = {
    rmsEvmPct,
    meanErrorDistance: errDistSum / Math.max(1, numSymbols),
    inPhaseMean: iNoiseSum / Math.max(1, numSymbols),
    quadMean: qNoiseSum / Math.max(1, numSymbols),
    measuredNoiseVarI,
    measuredNoiseVarQ,
  };

  // Passband carrier waveform snippet for the first 12 bits (16 samples per bit)
  const previewBits = Math.min(12, numBits);
  const samplesPerBit = 16;
  const wfRng = new SeededRNG(seed + 777);
  const waveform: CommWaveformSample[] = [];
  for (let b = 0; b < previewBits; b++) {
    const sym = txBits[b] === 1 ? 1 : -1;
    const phaseShift = modulation === 'qpsk' && b % 2 === 1 ? Math.PI / 2 : 0;
    for (let s = 0; s < samplesPerBit; s++) {
      const idx = b * samplesPerBit + s;
      const carrier = Math.cos((2 * Math.PI * 2 * s) / samplesPerBit + phaseShift);
      const txClean = sym * carrier;
      const rxNoisy = txClean + wfRng.gaussian(0, noiseStd);
      waveform.push({
        sampleIndex: idx,
        timeBit: b + s / samplesPerBit,
        txClean,
        rxNoisy,
      });
    }
  }

  // BER vs SNR waterfall sweep across 0..12 dB (up to 4,000 bits per point for fast live empirical curve)
  const snrSweep: { snrDb: number; theoreticalBer: number; empiricalBer: number }[] = [];
  const sweepBits = Math.min(4000, Math.max(1000, numBits));
  for (let sDb = 0; sDb <= 12; sDb += 2) {
    const sLin = Math.pow(10, sDb / 10);
    const sStd = Math.sqrt(1 / (2 * sLin));
    const sRng = new SeededRNG(seed + sDb * 31 + (modulation === 'qpsk' ? 97 : 19));
    let errs = 0;
    let testedBits = 0;
    if (modulation === 'bpsk') {
      testedBits = sweepBits;
      for (let k = 0; k < sweepBits; k++) {
        const bit = sRng.next() >= 0.5 ? 1 : 0;
        const tx = bit === 1 ? 1 : -1;
        const rx = tx + sRng.gaussian(0, sStd);
        if ((rx >= 0 ? 1 : 0) !== bit) errs++;
      }
    } else {
      const sweepSyms = Math.max(500, Math.floor(sweepBits / 2));
      testedBits = sweepSyms * 2;
      for (let s = 0; s < sweepSyms; s++) {
        const b0 = sRng.next() >= 0.5 ? 1 : 0;
        const b1 = sRng.next() >= 0.5 ? 1 : 0;
        const rxI = (b0 === 1 ? 1 : -1) + sRng.gaussian(0, sStd);
        const rxQ = (b1 === 1 ? 1 : -1) + sRng.gaussian(0, sStd);
        if ((rxI >= 0 ? 1 : 0) !== b0) errs++;
        if ((rxQ >= 0 ? 1 : 0) !== b1) errs++;
      }
    }
    snrSweep.push({
      snrDb: sDb,
      theoreticalBer: theoreticalBerAwgn(sDb),
      empiricalBer: errs / Math.max(1, testedBits),
    });
  }

  return {
    modulation,
    numBits,
    numSymbols,
    snrDb,
    ebN0Linear,
    noiseVariancePerDim,
    signalPower,
    noisePower,
    measuredNoiseVarPerDim,
    txBits,
    rxBits,
    bitErrors,
    symbolErrors,
    empiricalBer: bitErrors / numBits,
    theoreticalBer: theoreticalBerAwgn(snrDb),
    empiricalSer: symbolErrors / Math.max(1, numSymbols),
    theoreticalSer: theoreticalSerAwgn(modulation, snrDb),
    constellationStats,
    constellation,
    waveform,
    snrSweep,
  };
}
