import React, { useMemo, useState } from 'react';
import { ConstellationPoint, HistogramBin, PdfCurvePoint } from '../../dsp';

export interface SeriesConfig {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  strokeWidth?: number;
  points: { x: number; y: number }[];
}

interface LineSeriesPlotProps {
  title: string;
  xLabel: string;
  yLabel: string;
  series: SeriesConfig[];
  height?: number;
  yDomain?: [number, number];
  logY?: boolean;
  referenceHorizontal?: { y: number; label: string; color?: string };
  testId?: string;
}

function formatAxisTick(val: number, isLog = false): string {
  if (isLog) {
    const exp = Math.round(val);
    return `1e${exp}`;
  }
  const abs = Math.abs(val);
  if (abs === 0) return '0';
  if (abs >= 1000 || abs < 0.01) return val.toExponential(1);
  if (abs >= 10) return val.toFixed(1);
  return val.toFixed(2);
}

export const LineSeriesPlot: React.FC<LineSeriesPlotProps> = ({
  title,
  xLabel,
  yLabel,
  series,
  height = 260,
  yDomain,
  logY = false,
  referenceHorizontal,
  testId,
}) => {
  const [hoverX, setHoverX] = useState<number | null>(null);
  const width = 680;
  const pad = { top: 18, right: 20, bottom: 42, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { xMin, xMax, yMin, yMax, mappedSeries } = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const transformY = (v: number) => (logY ? Math.log10(Math.max(v, 1e-6)) : v);

    for (const s of series) {
      for (const p of s.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const ty = transformY(p.y);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (ty < minY) minY = ty;
        if (ty > maxY) maxY = ty;
      }
    }

    if (referenceHorizontal && !logY) {
      minY = Math.min(minY, referenceHorizontal.y);
      maxY = Math.max(maxY, referenceHorizontal.y);
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      maxX = 1;
      minY = -1;
      maxY = 1;
    }

    if (yDomain) {
      minY = logY ? Math.log10(Math.max(yDomain[0], 1e-6)) : yDomain[0];
      maxY = logY ? Math.log10(Math.max(yDomain[1], 1e-5)) : yDomain[1];
    } else {
      const spanY = maxY - minY || 1;
      minY -= spanY * 0.08;
      maxY += spanY * 0.08;
    }

    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;

    const mapped = series.map((s) => {
      // Downsample evenly only if > 2000 points to match waveform plotting limit
      const pts = s.points;
      const stride = pts.length > 2000 ? Math.ceil(pts.length / 2000) : 1;
      const coords: { sx: number; sy: number; rawX: number; rawY: number }[] = [];
      for (let i = 0; i < pts.length; i += stride) {
        const p = pts[i];
        const ty = transformY(p.y);
        const sx = pad.left + ((p.x - minX) / spanX) * plotW;
        const sy = pad.top + (1 - (ty - minY) / spanY) * plotH;
        coords.push({ sx, sy, rawX: p.x, rawY: p.y });
      }
      const d = coords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.sx.toFixed(1)},${c.sy.toFixed(1)}`)
        .join(' ');
      return { ...s, d, coords };
    });

    return { xMin: minX, xMax: maxX, yMin: minY, yMax: maxY, mappedSeries: mapped };
  }, [series, yDomain, logY, referenceHorizontal, plotW, plotH, pad.left, pad.top]);

  const xTicks = 5;
  const yTicks = 4;

  const hoverReadout = useMemo(() => {
    if (hoverX === null || mappedSeries.length === 0) return null;
    const primary = mappedSeries[0];
    if (!primary || primary.coords.length === 0) return null;
    let closest = primary.coords[0];
    let bestDist = Math.abs(closest.sx - hoverX);
    for (const c of primary.coords) {
      const dist = Math.abs(c.sx - hoverX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = c;
      }
    }
    return closest;
  }, [hoverX, mappedSeries]);

  return (
    <div
      data-testid={testId}
      className="bg-[#0D1422] border border-slate-800 rounded-lg p-3.5 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-200 tracking-wide">{title}</h4>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          {series.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                className="inline-block w-3 h-0.5"
                style={{
                  backgroundColor: s.color,
                  borderTop: s.dashed ? `2px dashed ${s.color}` : undefined,
                }}
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none"
          role="img"
          aria-label={title}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            if (relX >= pad.left && relX <= width - pad.right) {
              setHoverX(relX);
            } else {
              setHoverX(null);
            }
          }}
          onMouseLeave={() => setHoverX(null)}
        >
          {/* Grid lines */}
          {Array.from({ length: yTicks + 1 }).map((_, idx) => {
            const frac = idx / yTicks;
            const yPos = pad.top + frac * plotH;
            const val = yMax - frac * (yMax - yMin);
            return (
              <g key={`y-${idx}`}>
                <line
                  x1={pad.left}
                  y1={yPos}
                  x2={width - pad.right}
                  y2={yPos}
                  stroke="#1E293B"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={yPos + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {formatAxisTick(val, logY)}
                </text>
              </g>
            );
          })}

          {Array.from({ length: xTicks + 1 }).map((_, idx) => {
            const frac = idx / xTicks;
            const xPos = pad.left + frac * plotW;
            const val = xMin + frac * (xMax - xMin);
            return (
              <g key={`x-${idx}`}>
                <line
                  x1={xPos}
                  y1={pad.top}
                  x2={xPos}
                  y2={pad.top + plotH}
                  stroke="#1E293B"
                  strokeWidth={1}
                />
                <text
                  x={xPos}
                  y={pad.top + plotH + 15}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {formatAxisTick(val)}
                </text>
              </g>
            );
          })}

          {/* Reference horizontal line */}
          {referenceHorizontal && !logY && (
            <g>
              {(() => {
                const ry =
                  pad.top + (1 - (referenceHorizontal.y - yMin) / (yMax - yMin || 1)) * plotH;
                if (ry < pad.top || ry > pad.top + plotH) return null;
                return (
                  <>
                    <line
                      x1={pad.left}
                      y1={ry}
                      x2={width - pad.right}
                      y2={ry}
                      stroke={referenceHorizontal.color ?? '#F43F5E'}
                      strokeDasharray="4 4"
                      strokeWidth={1.2}
                    />
                    <text
                      x={width - pad.right - 4}
                      y={ry - 4}
                      textAnchor="end"
                      className="fill-rose-400 text-[10px] font-mono"
                    >
                      {referenceHorizontal.label}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {/* Plot curves */}
          {mappedSeries.map((s) => (
            <path
              key={s.id}
              d={s.d}
              fill="none"
              stroke={s.color}
              strokeWidth={s.strokeWidth ?? 1.75}
              strokeDasharray={s.dashed ? '5 4' : undefined}
              strokeLinejoin="round"
            />
          ))}

          {/* Hover crosshair */}
          {hoverReadout && (
            <g>
              <line
                x1={hoverReadout.sx}
                y1={pad.top}
                x2={hoverReadout.sx}
                y2={pad.top + plotH}
                stroke="#475569"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <circle cx={hoverReadout.sx} cy={hoverReadout.sy} r={3.5} fill="#06B6D4" />
            </g>
          )}

          {/* Axis labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-400 text-[11px]"
          >
            {xLabel}
          </text>
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
            className="fill-slate-400 text-[11px]"
          >
            {yLabel}
          </text>
        </svg>

        {hoverReadout && (
          <div className="mt-1 flex items-center justify-end gap-3 text-[11px] font-mono tabular-nums text-cyan-300">
            <span>x = {hoverReadout.rawX.toFixed(3)}</span>
            <span>y = {hoverReadout.rawY.toExponential(3)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

interface HistogramPdfPlotProps {
  title: string;
  xLabel: string;
  bins: HistogramBin[];
  pdfCurve: PdfCurvePoint[];
  sampleMean: number;
  theoreticalMean: number;
  height?: number;
  barColor?: string;
  curveColor?: string;
  testId?: string;
}

export const HistogramPdfPlot: React.FC<HistogramPdfPlotProps> = ({
  title,
  xLabel,
  bins,
  pdfCurve,
  sampleMean,
  theoreticalMean,
  height = 250,
  barColor = '#06B6D4',
  curveColor = '#F59E0B',
  testId,
}) => {
  const width = 680;
  const pad = { top: 18, right: 20, bottom: 40, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { xMin, xMax, yMax } = useMemo(() => {
    if (bins.length === 0) return { xMin: -1, xMax: 1, yMax: 1 };
    const minX = bins[0].x0;
    const maxX = bins[bins.length - 1].x1;
    let maxY = 0.01;
    for (const b of bins) maxY = Math.max(maxY, b.density);
    for (const c of pdfCurve) maxY = Math.max(maxY, c.density);
    return { xMin: minX, xMax: maxX, yMax: maxY * 1.12 };
  }, [bins, pdfCurve]);

  const spanX = xMax - xMin || 1;
  const curvePath = useMemo(() => {
    return pdfCurve
      .map((pt, idx) => {
        const sx = pad.left + ((pt.x - xMin) / spanX) * plotW;
        const sy = pad.top + (1 - pt.density / yMax) * plotH;
        return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');
  }, [pdfCurve, xMin, spanX, yMax, plotW, plotH, pad.left, pad.top]);

  const meanX = pad.left + ((sampleMean - xMin) / spanX) * plotW;
  const thMeanX = pad.left + ((theoreticalMean - xMin) / spanX) * plotW;

  return (
    <div
      data-testid={testId}
      className="bg-[#0D1422] border border-slate-800 rounded-lg p-3.5 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-200 tracking-wide">{title}</h4>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-xs opacity-70" style={{ backgroundColor: barColor }} />
            <span>Normalized Histogram</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5" style={{ backgroundColor: curveColor }} />
            <span>Analytical PDF</span>
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={title}>
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const yPos = pad.top + frac * plotH;
          const val = yMax * (1 - frac);
          return (
            <g key={frac}>
              <line x1={pad.left} y1={yPos} x2={width - pad.right} y2={yPos} stroke="#1E293B" strokeWidth={1} />
              <text x={pad.left - 8} y={yPos + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono tabular-nums">
                {yMax < 0.1 ? val.toFixed(3) : val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {bins.map((b, i) => {
          const x0 = pad.left + ((b.x0 - xMin) / spanX) * plotW;
          const x1 = pad.left + ((b.x1 - xMin) / spanX) * plotW;
          const barH = (b.density / yMax) * plotH;
          const y = pad.top + plotH - barH;
          return (
            <rect
              key={i}
              x={x0 + 0.5}
              y={y}
              width={Math.max(1, x1 - x0 - 1)}
              height={Math.max(0, barH)}
              fill={barColor}
              fillOpacity={0.38}
              stroke={barColor}
              strokeOpacity={0.65}
              strokeWidth={0.75}
            />
          );
        })}

        <path d={curvePath} fill="none" stroke={curveColor} strokeWidth={2.2} />

        {/* Sample vs theoretical mean markers */}
        {thMeanX >= pad.left && thMeanX <= width - pad.right && (
          <line x1={thMeanX} y1={pad.top} x2={thMeanX} y2={pad.top + plotH} stroke="#10B981" strokeDasharray="4 3" strokeWidth={1.3} />
        )}
        {meanX >= pad.left && meanX <= width - pad.right && (
          <line x1={meanX} y1={pad.top} x2={meanX} y2={pad.top + plotH} stroke="#E2E8F0" strokeDasharray="2 2" strokeWidth={1.3} />
        )}

        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const xPos = pad.left + frac * plotW;
          const val = xMin + frac * spanX;
          return (
            <text key={frac} x={xPos} y={pad.top + plotH + 15} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono tabular-nums">
              {val.toFixed(2)}
            </text>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[11px]">
          {xLabel}
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          className="fill-slate-400 text-[11px]"
        >
          Probability Density f(x)
        </text>
      </svg>
    </div>
  );
};

interface AutocorrelationStemPlotProps {
  title: string;
  lags: number[];
  normalized: number[];
  theoreticalNormalized: number[];
  confidenceBound95: number;
  height?: number;
  testId?: string;
}

export const AutocorrelationStemPlot: React.FC<AutocorrelationStemPlotProps> = ({
  title,
  lags,
  normalized,
  theoreticalNormalized,
  confidenceBound95,
  height = 250,
  testId,
}) => {
  const width = 680;
  const pad = { top: 18, right: 20, bottom: 40, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yMin = -1.05;
  const yMax = 1.08;
  const maxLag = lags[lags.length - 1] || 1;
  const toY = (v: number) => pad.top + (1 - (v - yMin) / (yMax - yMin)) * plotH;
  const zeroY = toY(0);
  const posBoundY = toY(confidenceBound95);
  const negBoundY = toY(-confidenceBound95);

  const theoryPath = theoreticalNormalized
    .map((val, idx) => {
      const sx = pad.left + (lags[idx] / maxLag) * plotW;
      const sy = toY(val);
      return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      data-testid={testId}
      className="bg-[#0D1422] border border-slate-800 rounded-lg p-3.5 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-200 tracking-wide">{title}</h4>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-cyan-400" />
            <span>Estimated rho[k]</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-amber-400" />
            <span>Theoretical a^k</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 border-t border-dashed border-rose-400" />
            <span>95% White-Noise Bound</span>
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={title}>
        {[-1, -0.5, 0, 0.5, 1].map((val) => {
          const y = toY(val);
          return (
            <g key={val}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke={val === 0 ? '#334155' : '#1E293B'}
                strokeWidth={1}
              />
              <text x={pad.left - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono tabular-nums">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* 95% Bartlett white-noise bounds */}
        <line x1={pad.left} y1={posBoundY} x2={width - pad.right} y2={posBoundY} stroke="#F43F5E" strokeDasharray="4 4" strokeWidth={1.1} />
        <line x1={pad.left} y1={negBoundY} x2={width - pad.right} y2={negBoundY} stroke="#F43F5E" strokeDasharray="4 4" strokeWidth={1.1} />

        {/* Theoretical envelope */}
        <path d={theoryPath} fill="none" stroke="#F59E0B" strokeWidth={1.7} strokeDasharray="5 3" />

        {/* Discrete lag stems */}
        {lags.map((lag, idx) => {
          const sx = pad.left + (lag / maxLag) * plotW;
          const sy = toY(normalized[idx]);
          return (
            <g key={lag}>
              <line x1={sx} y1={zeroY} x2={sx} y2={sy} stroke="#06B6D4" strokeWidth={1.4} strokeOpacity={0.85} />
              <circle cx={sx} cy={sy} r={2.5} fill="#06B6D4" />
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const lagVal = Math.round(frac * maxLag);
          const xPos = pad.left + frac * plotW;
          return (
            <text key={frac} x={xPos} y={pad.top + plotH + 15} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono tabular-nums">
              {lagVal}
            </text>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[11px]">
          Lag k (samples)
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          className="fill-slate-400 text-[11px]"
        >
          Normalized ACF rho[k]
        </text>
      </svg>
    </div>
  );
};

interface ConstellationPlotProps {
  title: string;
  points: ConstellationPoint[];
  modulation: 'bpsk' | 'qpsk';
  height?: number;
  testId?: string;
}

export const ConstellationPlot: React.FC<ConstellationPlotProps> = ({
  title,
  points,
  modulation,
  height = 260,
  testId,
}) => {
  const width = 360;
  const pad = 34;
  const size = Math.min(width, height) - pad * 2;
  const cx = width / 2;
  const cy = height / 2;
  const scale = size / 4.8; // range [-2.4, +2.4]

  const ideals =
    modulation === 'bpsk'
      ? [
          { i: -1, q: 0, label: '0' },
          { i: 1, q: 0, label: '1' },
        ]
      : [
          { i: -1, q: -1, label: '00' },
          { i: -1, q: 1, label: '01' },
          { i: 1, q: 1, label: '11' },
          { i: 1, q: -1, label: '10' },
        ];

  return (
    <div
      data-testid={testId}
      className="bg-[#0D1422] border border-slate-800 rounded-lg p-3.5 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-200 tracking-wide">{title}</h4>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-cyan-400" />
            <span>Correct</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block text-rose-400 font-bold leading-none">×</span>
            <span>Bit Error</span>
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={title}>
        {/* Decision boundaries */}
        <line x1={cx} y1={pad - 8} x2={cx} y2={height - pad + 8} stroke="#334155" strokeDasharray="4 4" strokeWidth={1.2} />
        {modulation === 'qpsk' && (
          <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="#334155" strokeDasharray="4 4" strokeWidth={1.2} />
        )}
        {modulation === 'bpsk' && (
          <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="#1E293B" strokeWidth={1} />
        )}

        {/* Received symbols */}
        {points.map((pt, idx) => {
          const sx = cx + Math.max(-2.3, Math.min(2.3, pt.i)) * scale;
          const sy = cy - Math.max(-2.3, Math.min(2.3, pt.q)) * scale;
          if (pt.hasError) {
            return (
              <text
                key={idx}
                x={sx}
                y={sy + 3}
                textAnchor="middle"
                className="fill-rose-400 text-[10px] font-bold"
              >
                ×
              </text>
            );
          }
          return <circle key={idx} cx={sx} cy={sy} r={2.2} fill="#06B6D4" fillOpacity={0.72} />;
        })}

        {/* Ideal constellation anchors */}
        {ideals.map((id) => {
          const sx = cx + id.i * scale;
          const sy = cy - id.q * scale;
          return (
            <g key={id.label}>
              <circle cx={sx} cy={sy} r={6} fill="none" stroke="#F59E0B" strokeWidth={1.6} />
              <text x={sx} y={sy - 9} textAnchor="middle" className="fill-amber-300 text-[10px] font-mono font-semibold">
                {id.label}
              </text>
            </g>
          );
        })}

        <text x={cx} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[11px]">
          In-Phase (I)
        </text>
        <text
          x={14}
          y={cy}
          textAnchor="middle"
          transform={`rotate(-90 14 ${cy})`}
          className="fill-slate-400 text-[11px]"
        >
          Quadrature (Q)
        </text>
      </svg>
    </div>
  );
};
