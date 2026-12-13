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

export interface CommSimResult {
  modulation: ModulationScheme;
  numBits: number;
  snrDb: number;
  ebN0Linear: number;
  noiseVariancePerDim: number; // sigma^2 = N0 / 2 (with Eb = 1)
  txBits: number[];
  rxBits: number[];
  bitErrors: number;
  empiricalBer: number;
  theoreticalBer: number;
  constellation: ConstellationPoint[];
  waveform: CommWaveformSample[];
  snrSweep: { snrDb: number; theoreticalBer: number; empiricalBer: number }[];
}

export function theoreticalBerAwgn(snrDb: number): number {
  const ebN0 = Math.pow(10, snrDb / 10);
  // Both BPSK and Gray-coded QPSK share Pe = Q(sqrt(2 * Eb / N0))
  return qFunction(Math.sqrt(2 * ebN0));
}

/**
 * Simulates baseband digital transmission over an AWGN channel:
 * - Eb = 1 normalized bit energy
 * - BPSK: bit 0 -> -1, bit 1 -> +1 (Es = Eb = 1)
 * - Gray QPSK: (b0, b1) -> (I, Q) in {(-1,-1), (-1,+1), (+1,+1), (+1,-1)} * 1/sqrt(2)?
 *   Wait: with unit energy per bit Eb = 1, symbol energy Es = 2 * Eb = 2,
 *   so I, Q in {-1, +1} gives I^2 + Q^2 = 2 = Es, hence each quadrature axis has Eb = 1!
 *   And noise per real/imag dimension has variance N0/2 = 1 / (2 * Eb/N0).
 */
export function runDigitalCommSimulation(params: CommSimParams): CommSimResult {
  const { modulation, snrDb, seed, customBitPrefix } = params;
  // Ensure even bit count for QPSK
  const numBits = modulation === 'qpsk' ? Math.max(2, Math.floor(params.numBits / 2) * 2) : Math.max(1, params.numBits);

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

  if (modulation === 'bpsk') {
    for (let i = 0; i < numBits; i++) {
      const txI = txBits[i] === 1 ? 1 : -1;
      const rxI = txI + rng.gaussian(0, noiseStd);
      const rxQ = rng.gaussian(0, noiseStd * 0.15); // Orthogonal quadrature noise component for 2D visual clarity
      const decoded = rxI >= 0 ? 1 : 0;
      rxBits[i] = decoded;
      if (constellation.length < 400) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ: 0,
          hasError: decoded !== txBits[i],
        });
      }
    }
  } else {
    for (let i = 0; i < numBits; i += 2) {
      const b0 = txBits[i];
      const b1 = txBits[i + 1];
      const txI = b0 === 1 ? 1 : -1;
      const txQ = b1 === 1 ? 1 : -1;
      const rxI = txI + rng.gaussian(0, noiseStd);
      const rxQ = txQ + rng.gaussian(0, noiseStd);
      const dec0 = rxI >= 0 ? 1 : 0;
      const dec1 = rxQ >= 0 ? 1 : 0;
      rxBits[i] = dec0;
      rxBits[i + 1] = dec1;
      if (constellation.length < 400) {
        constellation.push({
          i: rxI,
          q: rxQ,
          txI,
          txQ,
          hasError: dec0 !== b0 || dec1 !== b1,
        });
      }
    }
  }

  let bitErrors = 0;
  for (let i = 0; i < numBits; i++) {
    if (txBits[i] !== rxBits[i]) bitErrors++;
  }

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

  // BER vs SNR waterfall sweep across 0..12 dB (2,000 bits per point for fast live empirical curve)
  const snrSweep: { snrDb: number; theoreticalBer: number; empiricalBer: number }[] = [];
  const sweepBits = Math.min(4000, Math.max(1000, numBits));
  for (let sDb = 0; sDb <= 12; sDb += 2) {
    const sLin = Math.pow(10, sDb / 10);
    const sStd = Math.sqrt(1 / (2 * sLin));
    const sRng = new SeededRNG(seed + sDb * 31 + 19);
    let errs = 0;
    for (let k = 0; k < sweepBits; k++) {
      const bit = sRng.next() >= 0.5 ? 1 : 0;
      const tx = bit === 1 ? 1 : -1;
      const rx = tx + sRng.gaussian(0, sStd);
      if ((rx >= 0 ? 1 : 0) !== bit) errs++;
    }
    snrSweep.push({
      snrDb: sDb,
      theoreticalBer: theoreticalBerAwgn(sDb),
      empiricalBer: errs / sweepBits,
    });
  }

  return {
    modulation,
    numBits,
    snrDb,
    ebN0Linear,
    noiseVariancePerDim,
    txBits,
    rxBits,
    bitErrors,
    empiricalBer: bitErrors / numBits,
    theoreticalBer: theoreticalBerAwgn(snrDb),
    constellation,
    waveform,
    snrSweep,
  };
}
