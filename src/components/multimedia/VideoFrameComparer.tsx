import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play } from 'lucide-react';
import { VideoTransmissionResult } from '../../dsp/multimedia';
import { downloadBlob } from '../../utils/mediaBrowser';

interface VideoFrameComparerProps {
  result: VideoTransmissionResult;
  title?: string;
}

export const VideoFrameComparer: React.FC<VideoFrameComparerProps> = ({
  result,
  title = 'Transmitted vs. Reconstructed Video Frames',
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const txCanvasRef = useRef<HTMLCanvasElement>(null);
  const rxCanvasRef = useRef<HTMLCanvasElement>(null);

  const totalFrames = result.txFrames.length;
  const clampedIdx = Math.min(frameIdx, Math.max(0, totalFrames - 1));

  useEffect(() => {
    setFrameIdx(0);
    setPlaying(false);
  }, [result]);

  useEffect(() => {
    if (!playing || totalFrames <= 1) return;
    const intervalMs = Math.max(60, Math.round(1000 / Math.max(1, result.fps)));
    const timer = window.setInterval(() => {
      setFrameIdx((idx) => (idx + 1) % totalFrames);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, totalFrames, result.fps]);

  useEffect(() => {
    const txFrame = result.txFrames[clampedIdx];
    const rxFrame = result.rxFrames[clampedIdx];
    if (!txFrame || !rxFrame) return;

    const draw = (canvas: HTMLCanvasElement | null, rgba: Uint8ClampedArray, w: number, h: number) => {
      if (!canvas) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
    };

    draw(txCanvasRef.current, txFrame.rgba, txFrame.width, txFrame.height);
    draw(rxCanvasRef.current, rxFrame.rgba, rxFrame.width, rxFrame.height);
  }, [result, clampedIdx]);

  const metric = result.frameMetrics[clampedIdx];

  const handleDownloadTelemetry = () => {
    const payload = {
      width: result.width,
      height: result.height,
      fps: result.fps,
      aggregateBer: result.aggregateBer,
      theoreticalBer: result.theoreticalBer,
      meanPsnrDb: result.meanPsnrDb,
      frameMetrics: result.frameMetrics,
    };
    downloadBlob(
      'video_transmission_metrics.json',
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
  };

  return (
    <div className="bg-[#0D1422] border border-slate-800 rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-200">{title}</h4>
          <p className="text-[11px] font-mono tabular-nums text-slate-400">
            {totalFrames} frames · {result.width}×{result.height} px · {result.fps} FPS
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause reconstructed video' : 'Play reconstructed video'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-400 text-slate-950 rounded hover:bg-cyan-300 transition-colors"
          >
            {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {playing ? 'Pause' : 'Play Frames'}
          </button>
          <button
            type="button"
            onClick={handleDownloadTelemetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 border border-slate-700 rounded hover:border-slate-500 transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Metrics JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-2">
          <div className="text-xs font-semibold text-emerald-300">
            Transmitted Source Frame #{clampedIdx}
          </div>
          <canvas
            ref={txCanvasRef}
            aria-label={`Transmitted video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[220px] object-contain rounded-xs"
          />
        </div>
        <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-2">
          <div className="text-xs font-semibold text-cyan-300">
            Reconstructed Frame #{clampedIdx} (Channel Output)
          </div>
          <canvas
            ref={rxCanvasRef}
            aria-label={`Reconstructed video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[220px] object-contain rounded-xs"
          />
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="video-frame-scrubber" className="text-slate-300">
            Frame Scrubber
          </label>
          {metric && (
            <span className="font-mono tabular-nums text-cyan-300">
              Frame {metric.frameIndex} ({metric.timestampSec.toFixed(2)}s) · Errors: {metric.bitErrors} · BER: {metric.empiricalBer.toExponential(2)} · PSNR: {Number.isFinite(metric.psnrDb) ? `${metric.psnrDb.toFixed(2)} dB` : 'Inf'}
            </span>
          )}
        </div>
        <input
          id="video-frame-scrubber"
          type="range"
          min={0}
          max={Math.max(0, totalFrames - 1)}
          value={clampedIdx}
          onChange={(e) => {
            setPlaying(false);
            setFrameIdx(Number(e.target.value));
          }}
          className="w-full"
        />
      </div>
    </div>
  );
};
