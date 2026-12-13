import React, { useEffect, useRef, useState } from 'react';
import { SpectrogramResult } from '../../dsp/multimedia';

interface SpectrogramCanvasProps {
  title: string;
  spectrogram: SpectrogramResult;
  height?: number;
  testId?: string;
}

/** Viridis-inspired dark laboratory scientific colormap from -90 dB to 0 dB */
function dbToRgb(norm: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.25) {
    const u = t / 0.25;
    return [Math.round(12 + 28 * u), Math.round(16 + 38 * u), Math.round(40 + 80 * u)];
  }
  if (t < 0.55) {
    const u = (t - 0.25) / 0.3;
    return [Math.round(40 - 25 * u), Math.round(54 + 115 * u), Math.round(120 + 60 * u)];
  }
  if (t < 0.82) {
    const u = (t - 0.55) / 0.27;
    return [Math.round(15 + 165 * u), Math.round(169 + 40 * u), Math.round(180 - 95 * u)];
  }
  const u = (t - 0.82) / 0.18;
  return [Math.round(180 + 70 * u), Math.round(209 + 25 * u), Math.round(85 - 45 * u)];
}

export const SpectrogramCanvas: React.FC<SpectrogramCanvasProps> = ({
  title,
  spectrogram,
  height = 230,
  testId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<{ time: number; freq: number; db: number } | null>(null);

  const floorDb = Math.max(-100, spectrogram.maxDb - 75);
  const ceilDb = spectrogram.maxDb;
  const spanDb = Math.max(12, ceilDb - floorDb);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { numFrames, numBins, magnitudesDb } = spectrogram;
    if (numFrames === 0 || numBins === 0) return;

    canvas.width = numFrames;
    canvas.height = numBins;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(numFrames, numBins);
    const data = imgData.data;

    for (let f = 0; f < numFrames; f++) {
      for (let b = 0; b < numBins; b++) {
        const db = magnitudesDb[f * numBins + b];
        const norm = (db - floorDb) / spanDb;
        const [r, g, bl] = dbToRgb(norm);
        const y = numBins - 1 - b; // Low freq at bottom
        const o = (y * numFrames + f) * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = bl;
        data[o + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }, [spectrogram, floorDb, spanDb]);

  const nyquist = spectrogram.sampleRate / 2;
  const maxTime = spectrogram.timesSec[spectrogram.timesSec.length - 1] ?? 0;

  return (
    <div
      data-testid={testId}
      className="bg-[#0D1422] border border-slate-800 rounded-lg p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-200 tracking-wide">{title}</h4>
        <div className="text-[11px] font-mono tabular-nums text-slate-400">
          FFT={spectrogram.fftSize} · fs={spectrogram.sampleRate} Hz · [{floorDb.toFixed(0)}, {ceilDb.toFixed(0)}] dB
        </div>
      </div>

      <div className="flex gap-2 items-stretch">
        {/* Y-axis labels */}
        <div className="flex flex-col justify-between text-[10px] font-mono tabular-nums text-slate-400 py-0.5 w-12 text-right shrink-0">
          <span>{(nyquist / 1000).toFixed(1)}kHz</span>
          <span>{(nyquist / 2000).toFixed(1)}kHz</span>
          <span>0 Hz</span>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <canvas
            ref={canvasRef}
            style={{ height: `${height}px` }}
            aria-label={`${title} STFT spectrogram`}
            className="w-full block rounded border border-slate-800 cursor-crosshair bg-[#070B14]"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const fx = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
              const fy = Math.max(0, Math.min(0.999, 1 - (e.clientY - rect.top) / rect.height));
              const fIdx = Math.floor(fx * spectrogram.numFrames);
              const bIdx = Math.floor(fy * spectrogram.numBins);
              const db = spectrogram.magnitudesDb[fIdx * spectrogram.numBins + bIdx];
              setHoverInfo({
                time: spectrogram.timesSec[fIdx] ?? 0,
                freq: spectrogram.freqsHz[bIdx] ?? 0,
                db: Number.isFinite(db) ? db : floorDb,
              });
            }}
            onMouseLeave={() => setHoverInfo(null)}
          />
          <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
            <span>0.00 s</span>
            <span>Time (s)</span>
            <span>{maxTime.toFixed(2)} s</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-0.5">
        <div className="flex items-center gap-2">
          <span>Low ({floorDb.toFixed(0)} dB)</span>
          <span
            className="inline-block w-24 h-2 rounded-xs border border-slate-700"
            style={{
              background:
                'linear-gradient(90deg, rgb(12,16,40), rgb(40,54,120), rgb(15,169,180), rgb(180,209,85), rgb(250,234,40))',
            }}
          />
          <span>Peak ({ceilDb.toFixed(0)} dB)</span>
        </div>
        {hoverInfo && (
          <span className="text-cyan-300">
            t={hoverInfo.time.toFixed(2)}s · f={hoverInfo.freq.toFixed(0)}Hz · {hoverInfo.db.toFixed(1)} dB
          </span>
        )}
      </div>
    </div>
  );
};
