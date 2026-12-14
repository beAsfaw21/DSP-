import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play } from 'lucide-react';
import { VideoTransmissionResult } from '../../dsp/multimedia';
import { downloadBlob } from '../../utils/mediaBrowser';

interface VideoFrameComparerProps {
  result: VideoTransmissionResult;
  comparisonResult?: VideoTransmissionResult;
  primaryLabel?: string;
  comparisonLabel?: string;
  title?: string;
  testId?: string;
}

export const VideoFrameComparer: React.FC<VideoFrameComparerProps> = ({
  result,
  comparisonResult,
  primaryLabel = 'Reconstructed (Channel Output)',
  comparisonLabel = 'Cond B Reconstructed',
  title = 'Transmitted vs. Reconstructed Video Frames',
  testId,
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const txCanvasRef = useRef<HTMLCanvasElement>(null);
  const rxCanvasRef = useRef<HTMLCanvasElement>(null);
  const rxBCanvasRef = useRef<HTMLCanvasElement>(null);

  const totalFrames = result.txFrames.length;
  const clampedIdx = Math.min(frameIdx, Math.max(0, totalFrames - 1));

  useEffect(() => {
    setFrameIdx(0);
    setPlaying(false);
  }, [result, comparisonResult]);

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
    const rxBFrame = comparisonResult?.rxFrames[clampedIdx];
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
    if (rxBFrame) {
      draw(rxBCanvasRef.current, rxBFrame.rgba, rxBFrame.width, rxBFrame.height);
    }
  }, [result, comparisonResult, clampedIdx]);

  const metric = result.frameMetrics[clampedIdx];
  const metricB = comparisonResult?.frameMetrics[clampedIdx];

  const handleDownloadTelemetry = () => {
    const payload = {
      width: result.width,
      height: result.height,
      fps: result.fps,
      conditionA: {
        aggregateBer: result.aggregateBer,
        theoreticalBer: result.theoreticalBer,
        meanPsnrDb: result.meanPsnrDb,
        frameMetrics: result.frameMetrics,
      },
      ...(comparisonResult
        ? {
            conditionB: {
              aggregateBer: comparisonResult.aggregateBer,
              theoreticalBer: comparisonResult.theoreticalBer,
              meanPsnrDb: comparisonResult.meanPsnrDb,
              frameMetrics: comparisonResult.frameMetrics,
            },
          }
        : {}),
    };
    downloadBlob(
      'video_transmission_metrics.json',
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
  };

  return (
    <div data-testid={testId} className="bg-[#0D1422] border border-slate-800 rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-200">{title}</h4>
          <p className="text-[11px] font-mono tabular-nums text-slate-400">
            {totalFrames} frames · {result.width}×{result.height} px · {result.fps} FPS (Canvas sequence, not re-encoded MP4)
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

      <div className={`grid grid-cols-1 ${comparisonResult ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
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
            {primaryLabel} · #{clampedIdx}
          </div>
          <canvas
            ref={rxCanvasRef}
            aria-label={`Reconstructed video frame ${clampedIdx} Condition A`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[220px] object-contain rounded-xs"
          />
        </div>
        {comparisonResult && (
          <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-2">
            <div className="text-xs font-semibold text-amber-300">
              {comparisonLabel} · #{clampedIdx}
            </div>
            <canvas
              ref={rxBCanvasRef}
              aria-label={`Reconstructed video frame ${clampedIdx} Condition B`}
              style={{ imageRendering: 'pixelated' }}
              className="w-full max-h-[220px] object-contain rounded-xs"
            />
          </div>
        )}
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="video-frame-scrubber" className="text-slate-300">
            Frame Scrubber (#{clampedIdx} of {totalFrames - 1})
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
            {metric && (
              <span className="text-cyan-300">
                A ({metric.timestampSec.toFixed(2)}s): {metric.bitErrors} errs · BER {metric.empiricalBer.toExponential(2)} · PSNR {Number.isFinite(metric.psnrDb) ? `${metric.psnrDb.toFixed(2)} dB` : '+Inf'}
              </span>
            )}
            {metricB && (
              <span className="text-amber-300">
                B: {metricB.bitErrors} errs · BER {metricB.empiricalBer.toExponential(2)} · PSNR {Number.isFinite(metricB.psnrDb) ? `${metricB.psnrDb.toFixed(2)} dB` : '+Inf'}
              </span>
            )}
          </div>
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
