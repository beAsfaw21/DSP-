import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  formatImageSnrDb,
  formatPsnrDb,
  VideoNoiseComparisonResult,
  VideoTemporalNoiseModel,
} from '../../dsp/multimedia';
import { HistogramPdfPlot, LineSeriesPlot } from '../plots/ScientificPlot';

interface VideoNoiseComparerProps {
  result: VideoNoiseComparisonResult;
  sourceLabel: string;
  testId?: string;
}

const TEMPORAL_MODEL_LABELS: Record<VideoTemporalNoiseModel, string> = {
  independent: 'Independent Per-Frame (White i.i.d., ρ_time[1] ≈ 0)',
  ar1_temporal: 'AR(1) Temporally Correlated Flicker',
  static_pattern: 'Static Fixed-Pattern Noise (ρ_time[1] = 1.0)',
};

export const VideoNoiseComparer: React.FC<VideoNoiseComparerProps> = ({
  result,
  sourceLabel,
  testId,
}) => {
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const origCanvasRef = useRef<HTMLCanvasElement>(null);
  const gaussCanvasRef = useRef<HTMLCanvasElement>(null);
  const unifCanvasRef = useRef<HTMLCanvasElement>(null);

  const totalFrames = result.originalFrames.length;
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
    const orig = result.originalFrames[clampedIdx];
    const gauss = result.gaussian.frames[clampedIdx];
    const unif = result.uniform.frames[clampedIdx];
    if (!orig || !gauss || !unif) return;

    const draw = (canvas: HTMLCanvasElement | null, rgba: Uint8ClampedArray, w: number, h: number) => {
      if (!canvas) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
    };

    draw(origCanvasRef.current, orig.rgba, orig.width, orig.height);
    draw(gaussCanvasRef.current, gauss.rgba, gauss.width, gauss.height);
    draw(unifCanvasRef.current, unif.rgba, unif.width, unif.height);
  }, [result, clampedIdx]);

  const gaussFrameMetric = result.gaussian.frameMetrics[clampedIdx];
  const unifFrameMetric = result.uniform.frameMetrics[clampedIdx];

  const psnrSeries = useMemo(
    () => [
      {
        id: 'gauss-psnr',
        label: `Gaussian PSNR (Mean ${formatPsnrDb(result.gaussian.aggregatePsnrDb)} dB)`,
        color: '#175CD3',
        points: result.gaussian.frameMetrics
          .filter((m) => Number.isFinite(m.psnrDb))
          .map((m) => ({ x: m.frameIndex, y: m.psnrDb })),
      },
      {
        id: 'unif-psnr',
        label: `Uniform PSNR (Mean ${formatPsnrDb(result.uniform.aggregatePsnrDb)} dB)`,
        color: '#B45309',
        dashed: true,
        points: result.uniform.frameMetrics
          .filter((m) => Number.isFinite(m.psnrDb))
          .map((m) => ({ x: m.frameIndex, y: m.psnrDb })),
      },
    ],
    [result],
  );

  const gClipPct =
    (100 * result.gaussian.totalClippedChannels) / Math.max(1, result.gaussian.totalChannels);
  const uClipPct =
    (100 * result.uniform.totalClippedChannels) / Math.max(1, result.uniform.totalChannels);

  const cltUniformKurtosis =
    result.temporalModel === 'ar1_temporal'
      ? -1.2 * ((1 - result.correlationA ** 2) / Math.max(1e-6, 1 + result.correlationA ** 2))
      : -1.2;

  return (
    <section
      data-testid={testId ?? 'inv3-video-noise-comparer'}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3EB] pb-3">
        <div>
          <h4 className="text-[18px] font-semibold text-[#172B4D]">
            2D+Time Video Noise Comparison: Original vs. Gaussian vs. Uniform
          </h4>
          <p className="text-[14px] text-[#52647A] mt-0.5">
            Source: <span className="font-medium text-[#172B4D]">{sourceLabel}</span> ·{' '}
            {totalFrames} frames ({result.width}×{result.height} px @ {result.fps} FPS) ·{' '}
            Temporal Model:{' '}
            <span className="font-medium text-[#172B4D]">
              {TEMPORAL_MODEL_LABELS[result.temporalModel]}
              {result.temporalModel === 'ar1_temporal' ? ` (a=${result.correlationA.toFixed(2)})` : ''}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono tabular-nums text-[13px] px-2.5 py-1 rounded bg-[#F5F7FA] border border-[#DCE3EB] text-[#172B4D]">
            Target σ={result.targetNoiseStd.toFixed(1)} lv (σ²={result.targetNoiseVariance.toFixed(1)})
          </span>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause 3-panel video comparison' : 'Play 3-panel video comparison'}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[15px] font-semibold bg-[#175CD3] text-[#FFFFFF] rounded-md hover:bg-[#144EB8] transition-colors"
          >
            {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {playing ? 'Pause' : 'Play All 3'}
          </button>
        </div>
      </div>

      {/* Synchronized 3-panel side-by-side frame viewer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold text-[#15803D]">
              Original Frame #{clampedIdx}
            </span>
            <span className="font-mono tabular-nums text-[12px] text-[#52647A]">
              t = {result.originalFrames[clampedIdx]?.timestampSec.toFixed(2) ?? '0.00'} s
            </span>
          </div>
          <canvas
            ref={origCanvasRef}
            aria-label={`Original video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[210px] aspect-[4/3] object-contain rounded-xs bg-[#0F172A]"
          />
          <div className="font-mono tabular-nums text-[12px] text-[#52647A]">
            Luma μ={result.originalLumaStats.sampleMean.toFixed(1)} · σ={result.originalLumaStats.sampleStd.toFixed(1)} lv
          </div>
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold text-[#175CD3]">
              Gaussian Noise · #{clampedIdx}
            </span>
            <span className="font-mono tabular-nums text-[12px] text-[#52647A]">
              Seed {result.gaussian.seedUsed}
            </span>
          </div>
          <canvas
            ref={gaussCanvasRef}
            aria-label={`Gaussian noisy video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[210px] aspect-[4/3] object-contain rounded-xs bg-[#0F172A]"
          />
          {gaussFrameMetric && (
            <div className="font-mono tabular-nums text-[12px] text-[#172B4D]">
              MSE={gaussFrameMetric.mse.toFixed(1)} · RMSE={gaussFrameMetric.rmse.toFixed(2)} · PSNR=
              {formatPsnrDb(gaussFrameMetric.psnrDb)} dB · SNR={formatImageSnrDb(gaussFrameMetric.snrDb)} dB
            </div>
          )}
        </div>

        <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold text-[#B45309]">
              Uniform Noise · #{clampedIdx}
            </span>
            <span className="font-mono tabular-nums text-[12px] text-[#52647A]">
              Seed {result.uniform.seedUsed}
            </span>
          </div>
          <canvas
            ref={unifCanvasRef}
            aria-label={`Uniform noisy video frame ${clampedIdx}`}
            style={{ imageRendering: 'pixelated' }}
            className="w-full max-h-[210px] aspect-[4/3] object-contain rounded-xs bg-[#0F172A]"
          />
          {unifFrameMetric && (
            <div className="font-mono tabular-nums text-[12px] text-[#172B4D]">
              MSE={unifFrameMetric.mse.toFixed(1)} · RMSE={unifFrameMetric.rmse.toFixed(2)} · PSNR=
              {formatPsnrDb(unifFrameMetric.psnrDb)} dB · SNR={formatImageSnrDb(unifFrameMetric.snrDb)} dB
            </div>
          )}
        </div>
      </div>

      {/* Synchronized Frame Scrubber */}
      <div className="space-y-1.5 text-[15px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="inv3-video-noise-scrubber" className="text-[#172B4D] font-medium">
            Synchronized Frame Scrubber (#{clampedIdx} of {Math.max(0, totalFrames - 1)})
          </label>
          <span className="font-mono tabular-nums text-[13px] text-[#52647A]">
            Inter-Stream Noise Correlation r(n_G, n_U) ={' '}
            <strong className="text-[#172B4D]">{result.crossNoiseCorrelation.toFixed(4)}</strong>
          </span>
        </div>
        <input
          id="inv3-video-noise-scrubber"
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

      {/* Aggregate Statistical & Quality Metrics Side by Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[14px]">
        <div className="bg-[#F8FAFC] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[15px] text-[#175CD3]">
              Gaussian Video Branch (All {totalFrames} Frames)
            </span>
            <span className="font-mono text-[12px] text-[#52647A]">{result.gaussian.generatorLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[13px] text-[#172B4D]">
            <span>Noise Mean μ̂: {result.gaussian.measuredNoiseStats.sampleMean.toFixed(3)} lv</span>
            <span>Noise Var σ̂²: {result.gaussian.measuredNoiseStats.unbiasedVariance.toFixed(2)} lv²</span>
            <span>
              Kurtosis: {(result.gaussian.intendedNoiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
              {result.gaussian.intendedNoiseStats.excessKurtosis.toFixed(3)})
            </span>
            <span>Temporal ρ[1]: {result.gaussian.realizedTemporalLag1Corr.toFixed(4)}</span>
            <span>Agg MSE: {result.gaussian.aggregateMse.toFixed(2)} lv²</span>
            <span>Agg RMSE: {result.gaussian.aggregateRmse.toFixed(2)} lv</span>
            <span>Agg PSNR: {formatPsnrDb(result.gaussian.aggregatePsnrDb)} dB</span>
            <span>Agg SNR: {formatImageSnrDb(result.gaussian.aggregateSnrDb)} dB</span>
            <span>
              Clipped: {result.gaussian.totalClippedChannels.toLocaleString()} ch ({gClipPct.toFixed(1)}%)
            </span>
            <span>Noisy Luma μ̂: {result.gaussian.noisyLumaStats.sampleMean.toFixed(1)} lv</span>
          </div>
        </div>

        <div className="bg-[#F8FAFC] border border-[#DCE3EB] rounded-lg p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[15px] text-[#B45309]">
              Uniform Video Branch (All {totalFrames} Frames)
            </span>
            <span className="font-mono text-[12px] text-[#52647A]">{result.uniform.generatorLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums text-[13px] text-[#172B4D]">
            <span>Noise Mean μ̂: {result.uniform.measuredNoiseStats.sampleMean.toFixed(3)} lv</span>
            <span>Noise Var σ̂²: {result.uniform.measuredNoiseStats.unbiasedVariance.toFixed(2)} lv²</span>
            <span>
              Kurtosis: {(result.uniform.intendedNoiseStats.excessKurtosis + 3).toFixed(2)} (ex{' '}
              {result.uniform.intendedNoiseStats.excessKurtosis.toFixed(3)})
            </span>
            <span>Temporal ρ[1]: {result.uniform.realizedTemporalLag1Corr.toFixed(4)}</span>
            <span>Agg MSE: {result.uniform.aggregateMse.toFixed(2)} lv²</span>
            <span>Agg RMSE: {result.uniform.aggregateRmse.toFixed(2)} lv</span>
            <span>Agg PSNR: {formatPsnrDb(result.uniform.aggregatePsnrDb)} dB</span>
            <span>Agg SNR: {formatImageSnrDb(result.uniform.aggregateSnrDb)} dB</span>
            <span>
              Clipped: {result.uniform.totalClippedChannels.toLocaleString()} ch ({uClipPct.toFixed(1)}%)
            </span>
            <span>Noisy Luma μ̂: {result.uniform.noisyLumaStats.sampleMean.toFixed(1)} lv</span>
          </div>
        </div>
      </div>

      {/* Histograms & Per-Frame PSNR Trace */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HistogramPdfPlot
          title="Video Gaussian Noise Histogram (All Frames)"
          xLabel="Realized Pixel Noise (levels)"
          bins={result.gaussian.noiseHistogram.bins}
          pdfCurve={result.gaussian.noiseHistogram.pdfCurve}
          sampleMean={result.gaussian.measuredNoiseStats.sampleMean}
          theoreticalMean={result.meanOffset}
          barColor="#175CD3"
          curveColor="#172B4D"
          height={210}
          testId="inv3-video-noise-hist-gauss"
        />
        <HistogramPdfPlot
          title="Video Uniform Noise Histogram (All Frames)"
          xLabel="Realized Pixel Noise (levels)"
          bins={result.uniform.noiseHistogram.bins}
          pdfCurve={result.uniform.noiseHistogram.pdfCurve}
          sampleMean={result.uniform.measuredNoiseStats.sampleMean}
          theoreticalMean={result.meanOffset}
          barColor="#B45309"
          curveColor="#175CD3"
          height={210}
          testId="inv3-video-noise-hist-unif"
        />
      </div>

      {result.targetNoiseStd > 0 && (
        <LineSeriesPlot
          title="Per-Frame Video PSNR Stability: Gaussian vs. Uniform (Equal Target Variance)"
          xLabel="Frame Index t"
          yLabel="PSNR (dB)"
          height={200}
          series={psnrSeries}
          testId="inv3-video-psnr-trace"
        />
      )}

      {/* Scientific Explanation: Distribution Shape vs. Temporal Correlation */}
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-4 text-[14px] text-[#334155] leading-relaxed space-y-2">
        <div className="font-semibold text-[16px] text-[#172B4D]">
          Why Equal-Variance Video Noise Looks Nearly Identical—and Why Temporal Correlation Matters Far More
        </div>
        <p>
          <strong className="text-[#172B4D]">Equal Power &amp; Spatiotemporal Pooling: </strong>
          Because both video streams share the same noise variance (σ² = {result.targetNoiseVariance.toFixed(1)} lv²) and the same clean frames, aggregate MSE ({result.gaussian.aggregateMse.toFixed(1)} vs {result.uniform.aggregateMse.toFixed(1)}) and PSNR ({formatPsnrDb(result.gaussian.aggregatePsnrDb)} vs {formatPsnrDb(result.uniform.aggregatePsnrDb)} dB) match closely. Human vision integrates spatially across neighboring pixels and temporally over ~50–100 ms, smoothing pixel noise via the Central Limit Theorem so marginal kurtosis differences are perceptually subtle—yet clearly separated in the histograms and kurtosis numbers above.
        </p>
        <p>
          <strong className="text-[#172B4D]">Distribution Shape vs. Temporal Model (Distinct Properties): </strong>
          Distribution shape governs <em>single-pixel amplitude tails</em> (Gaussian kurtosis = 3.00 vs Uniform = 1.80), whereas the temporal model governs <em>frame-to-frame memory ρ_time[1]</em>: independent noise sparkles freshly each frame (ρ₁ ≈ 0), static pattern noise freezes onto the sensor (ρ₁ = 1.000), and AR(1) temporal filtering (a = {result.correlationA.toFixed(2)}) creates lingering waves while attenuating Uniform excess kurtosis via temporal averaging toward κ_ex ≈ {cltUniformKurtosis.toFixed(2)}.
        </p>
      </div>
    </section>
  );
};
