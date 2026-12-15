import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { SpectrogramResult } from '../../dsp/multimedia';
import { downloadBlob } from '../../utils/mediaBrowser';
import { slugifyFilename } from '../../utils/plotExport';

interface SpectrogramCanvasProps {
  title: string;
  spectrogram: SpectrogramResult;
  height?: number;
  bandHighlightHz?: [number, number];
  testId?: string;
}

/** Viridis-inspired scientific colormap from floorDb to ceilDb */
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
  height = 240,
  bandHighlightHz,
  testId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<{ time: number; freq: number; db: number } | null>(null);

  const isFlatSilence = spectrogram.maxDb <= -118 && spectrogram.maxDb - spectrogram.minDb < 2;
  const floorDb = isFlatSilence ? -120 : Math.max(-110, spectrogram.maxDb - 75);
  const ceilDb = isFlatSilence ? -45 : spectrogram.maxDb;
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
        const norm = isFlatSilence ? 0 : (db - floorDb) / spanDb;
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
  }, [spectrogram, floorDb, spanDb, isFlatSilence]);

  const nyquist = spectrogram.sampleRate / 2;
  const maxTime = spectrogram.timesSec[spectrogram.timesSec.length - 1] ?? 0;

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = Math.max(640, canvas.width * 2);
    exportCanvas.height = Math.max(320, canvas.height * 2);
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
    exportCanvas.toBlob((blob) => {
      if (blob) downloadBlob(slugifyFilename(title, 'png'), blob);
    }, 'image/png');
  };

  const bandTopPct =
    bandHighlightHz && nyquist > 0
      ? Math.max(0, Math.min(100, (1 - bandHighlightHz[1] / nyquist) * 100))
      : null;
  const bandBottomPct =
    bandHighlightHz && nyquist > 0
      ? Math.max(0, Math.min(100, (1 - bandHighlightHz[0] / nyquist) * 100))
      : null;

  return (
    <div
      data-testid={testId}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 space-y-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[19px] font-semibold text-[#172B4D]">{title}</h4>
        <div className="flex flex-wrap items-center gap-2">
          <div className="text-[14px] font-mono tabular-nums text-[#52647A]">
            FFT={spectrogram.fftSize} · hop={spectrogram.hopSize} · {spectrogram.windowType} · df=
            {spectrogram.df.toFixed(1)} Hz
          </div>
          <button
            type="button"
            aria-label={`Download ${title} PNG`}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      <div className="flex gap-2.5 items-stretch">
        {/* Y-axis labels */}
        <div className="flex flex-col justify-between text-[13px] font-mono tabular-nums text-[#52647A] py-0.5 w-16 text-right shrink-0">
          <span>{(nyquist / 1000).toFixed(1)} kHz</span>
          <span>{(nyquist / 2000).toFixed(1)} kHz</span>
          <span>0 Hz</span>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="relative">
            <canvas
              ref={canvasRef}
              style={{ height: `${height}px` }}
              aria-label={`${title} STFT spectrogram (${spectrogram.windowType} window, FFT ${spectrogram.fftSize}, df ${spectrogram.df.toFixed(1)} Hz)`}
              className="w-full block rounded-md border border-[#DCE3EB] cursor-crosshair bg-[#0C1028]"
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
            {bandHighlightHz &&
              bandTopPct !== null &&
              bandBottomPct !== null &&
              bandBottomPct - bandTopPct > 1 &&
              (bandHighlightHz[0] > 0 || bandHighlightHz[1] < nyquist - 1) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-y-2 border-dashed border-white/85 bg-white/10"
                  style={{
                    top: `${bandTopPct}%`,
                    height: `${Math.max(1, bandBottomPct - bandTopPct)}%`,
                  }}
                />
              )}
          </div>
          <div className="flex justify-between text-[13px] font-mono tabular-nums text-[#52647A]">
            <span>0.00 s</span>
            <span>Time (s) · fs={spectrogram.sampleRate} Hz</span>
            <span>{maxTime.toFixed(2)} s</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-mono tabular-nums text-[#52647A] pt-1">
        <div className="flex items-center gap-2">
          <span>Low ({floorDb.toFixed(0)} dB)</span>
          <span
            className="inline-block w-28 h-2.5 rounded-xs border border-[#DCE3EB]"
            style={{
              background:
                'linear-gradient(90deg, rgb(12,16,40), rgb(40,54,120), rgb(15,169,180), rgb(180,209,85), rgb(250,234,40))',
            }}
          />
          <span>Peak ({ceilDb.toFixed(0)} dB)</span>
        </div>
        {hoverInfo && (
          <span className="text-[#175CD3] font-semibold">
            t={hoverInfo.time.toFixed(2)}s · f={hoverInfo.freq.toFixed(0)}Hz · {hoverInfo.db.toFixed(1)} dB
          </span>
        )}
      </div>
    </div>
  );
};
