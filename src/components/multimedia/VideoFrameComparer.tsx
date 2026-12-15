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
    <div data-testid={testId} className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-[19px] font-semibold text-[#172B4D]">{title}</h4>
          <p className="text-[15px] font-mono tabular-nums text-[#52647A]">
            {totalFrames} frames · {result.width}×{result.height} px · {result.fps} FPS (Canvas sequence, not re-encoded MP4)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause reconstructed video' : 'Play reconstructed video'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] transition-colors"
          >
            {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {playing ? 'Pause' : 'Play Frames'}
          </button>
          <button
            type="button"
            onClick={handleDownloadTelemetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-medium text-[#172B4D] bg-[#F5F7FA] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Metrics JSON
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${comparisonResult ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
          <div className="text-[16px] font-semibold text-[#15803D]">
            Transmitted Source Frame #{clampedIdx}
          </div>
          <canvas
            ref={txCanvasRef}
            aria-label={`Transmitted video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[240px] object-contain rounded-xs"
          />
        </div>
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
          <div className="text-[16px] font-semibold text-[#175CD3]">
            {primaryLabel} · #{clampedIdx}
          </div>
          <canvas
            ref={rxCanvasRef}
            aria-label={`Reconstructed video frame ${clampedIdx} Condition A`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[240px] object-contain rounded-xs"
          />
        </div>
        {comparisonResult && (
          <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
            <div className="text-[16px] font-semibold text-[#B45309]">
              {comparisonLabel} · #{clampedIdx}
            </div>
            <canvas
              ref={rxBCanvasRef}
              aria-label={`Reconstructed video frame ${clampedIdx} Condition B`}
              style={{ imageRendering: 'pixelated' }}
              className="w-full max-h-[240px] object-contain rounded-xs"
            />
          </div>
        )}
      </div>

      <div className="space-y-2 text-[16px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="video-frame-scrubber" className="text-[#172B4D] font-medium">
            Frame Scrubber (#{clampedIdx} of {totalFrames - 1})
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums text-[15px] font-semibold">
            {metric && (
              <span className="text-[#175CD3]">
                A ({metric.timestampSec.toFixed(2)}s): {metric.bitErrors} errs · BER {metric.empiricalBer.toExponential(2)} · PSNR {Number.isFinite(metric.psnrDb) ? `${metric.psnrDb.toFixed(2)} dB` : '+Inf'}
              </span>
            )}
            {metricB && (
              <span className="text-[#B45309]">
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
