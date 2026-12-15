import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { ConstellationPoint, HistogramBin, PdfCurvePoint } from '../../dsp';
import {
  buildSeriesCsv,
  computeZoomDomain,
  downloadCsv,
  downloadSvgAsPng,
  panDomain,
  scaleDomainAroundCenter,
  slugifyFilename,
} from '../../utils/plotExport';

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
  emptyMessage?: string;
  testId?: string;
}

const PlotEmptyState: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="status"
    className="min-h-[160px] rounded-lg border border-dashed border-[#DCE3EB] bg-[#F5F7FA] px-5 py-6 flex flex-col items-center justify-center text-center gap-1.5"
  >
    <p className="text-[16px] font-semibold text-[#172B4D]">No Plottable Experimental Data</p>
    <p className="text-[15px] text-[#52647A] max-w-md">{message}</p>
  </div>
);

/**
 * Ensures any legacy pale/neon series hex colors render with WCAG-compliant contrast
 * on a #FFFFFF white plot surface without altering underlying data.
 */
function calibrateLightColor(color: string): string {
  const key = color.trim().toLowerCase();
  const map: Record<string, string> = {
    '#22d3ee': '#175CD3',
    '#06b6d4': '#175CD3',
    '#38bdf8': '#0284C7',
    '#67e8f9': '#175CD3',
    '#10b981': '#15803D',
    '#34d399': '#15803D',
    '#6ee7b7': '#15803D',
    '#f59e0b': '#B45309',
    '#fbbf24': '#B45309',
    '#fcd34d': '#B45309',
    '#f43f5e': '#B42318',
    '#fb7185': '#B42318',
    '#e2e8f0': '#172B4D',
    '#f8fafc': '#172B4D',
    '#94a3b8': '#52647A',
    '#a78bfa': '#6D28D9',
  };
  return map[key] ?? color;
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
  height = 270,
  yDomain,
  logY = false,
  referenceHorizontal,
  emptyMessage,
  testId,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [zoomXDomain, setZoomXDomain] = useState<[number, number] | null>(null);
  const [autoYVisible, setAutoYVisible] = useState(true);
  const [brushDrag, setBrushDrag] = useState<{ startFrac: number; curFrac: number } | null>(null);

  const width = 680;
  const pad = { top: 20, right: 20, bottom: 48, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const fullXBounds = useMemo<[number, number]>(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const s of series) {
      for (const p of s.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      }
    }
    if (!Number.isFinite(minX)) return [0, 1];
    if (minX === maxX) return [minX - 0.5, maxX + 0.5];
    return [minX, maxX];
  }, [series]);

  const activeXDomain = useMemo<[number, number]>(() => {
    if (!zoomXDomain) return fullXBounds;
    const lo = Math.max(fullXBounds[0], zoomXDomain[0]);
    const hi = Math.min(fullXBounds[1], zoomXDomain[1]);
    if (hi - lo <= (fullXBounds[1] - fullXBounds[0]) * 0.01) return fullXBounds;
    return [lo, hi];
  }, [fullXBounds, zoomXDomain]);

  const hasFiniteData = useMemo(
    () => series.some((s) => s.points.some((p) => Number.isFinite(p.x) && Number.isFinite(p.y))),
    [series],
  );

  const isZoomed =
    zoomXDomain !== null &&
    (activeXDomain[0] > fullXBounds[0] + 1e-9 || activeXDomain[1] < fullXBounds[1] - 1e-9);

  const { xMin, xMax, yMin, yMax, mappedSeries } = useMemo(() => {
    const minX = activeXDomain[0];
    const maxX = activeXDomain[1];
    let minY = Infinity;
    let maxY = -Infinity;

    const transformY = (v: number) => (logY ? Math.log10(Math.max(v, 1e-6)) : v);

    for (const s of series) {
      for (const p of s.points) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (autoYVisible && (p.x < minX || p.x > maxX)) continue;
        const ty = transformY(p.y);
        if (ty < minY) minY = ty;
        if (ty > maxY) maxY = ty;
      }
    }

    if (referenceHorizontal && !logY) {
      minY = Math.min(minY, referenceHorizontal.y);
      maxY = Math.max(maxY, referenceHorizontal.y);
    }

    if (!Number.isFinite(minY)) {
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
      const visible = s.points.filter((p) => p.x >= minX && p.x <= maxX && Number.isFinite(p.y));
      const pts = visible.length > 0 ? visible : s.points;
      const stride = pts.length > 2000 ? Math.ceil(pts.length / 2000) : 1;
      const coords: { sx: number; sy: number; rawX: number; rawY: number }[] = [];
      for (let i = 0; i < pts.length; i += stride) {
        const p = pts[i];
        if (p.x < minX || p.x > maxX) continue;
        const ty = transformY(p.y);
        const sx = pad.left + ((p.x - minX) / spanX) * plotW;
        const sy = pad.top + (1 - (ty - minY) / spanY) * plotH;
        coords.push({ sx, sy, rawX: p.x, rawY: p.y });
      }
      const d = coords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.sx.toFixed(1)},${c.sy.toFixed(1)}`)
        .join(' ');
      return { ...s, lightColor: calibrateLightColor(s.color), d, coords };
    });

    return { xMin: minX, xMax: maxX, yMin: minY, yMax: maxY, mappedSeries: mapped };
  }, [series, activeXDomain, autoYVisible, yDomain, logY, referenceHorizontal, plotW, plotH, pad.left, pad.top]);

  const xTicks = 5;
  const yTicks = 4;

  const hoverReadouts = useMemo(() => {
    if (hoverX === null || mappedSeries.length === 0) return null;
    const entries: {
      id: string;
      label: string;
      color: string;
      sx: number;
      sy: number;
      rawX: number;
      rawY: number;
    }[] = [];

    for (const s of mappedSeries) {
      if (s.coords.length === 0) continue;
      let closest = s.coords[0];
      let bestDist = Math.abs(closest.sx - hoverX);
      for (const c of s.coords) {
        const dist = Math.abs(c.sx - hoverX);
        if (dist < bestDist) {
          bestDist = dist;
          closest = c;
        }
      }
      entries.push({
        id: s.id,
        label: s.label,
        color: s.lightColor,
        ...closest,
      });
    }
    return entries.length > 0 ? entries : null;
  }, [hoverX, mappedSeries]);

  const toPlotFrac = (clientX: number, rect: DOMRect) => {
    const svgX = ((clientX - rect.left) / rect.width) * width;
    return Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
  };

  return (
    <div
      data-testid={testId}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[19px] font-semibold text-[#172B4D] leading-snug">{title}</h4>
        <div className="flex flex-wrap items-center gap-1.5">
          {!yDomain && (
            <button
              type="button"
              onClick={() => setAutoYVisible((v) => !v)}
              title="Toggle Y-axis scaling between visible range and full record"
              className={`px-2.5 py-1 text-[14px] font-mono font-medium rounded border transition-colors ${
                autoYVisible
                  ? 'border-[#175CD3]/40 text-[#175CD3] bg-[#EFF6FF]'
                  : 'border-[#DCE3EB] text-[#52647A] hover:text-[#172B4D]'
              }`}
            >
              {autoYVisible ? 'Y: Fit' : 'Y: Full'}
            </button>
          )}
          <button
            type="button"
            aria-label={`Zoom in ${title}`}
            onClick={() =>
              setZoomXDomain(
                scaleDomainAroundCenter(fullXBounds[0], fullXBounds[1], activeXDomain[0], activeXDomain[1], 0.5),
              )
            }
            className="p-1.5 text-[#52647A] hover:text-[#175CD3] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Zoom out ${title}`}
            disabled={!isZoomed}
            onClick={() =>
              setZoomXDomain(
                scaleDomainAroundCenter(fullXBounds[0], fullXBounds[1], activeXDomain[0], activeXDomain[1], 2.0),
              )
            }
            className="p-1.5 text-[#52647A] hover:text-[#175CD3] disabled:opacity-35 border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>
          {isZoomed && (
            <>
              <button
                type="button"
                aria-label={`Pan left ${title}`}
                onClick={() =>
                  setZoomXDomain(
                    panDomain(fullXBounds[0], fullXBounds[1], activeXDomain[0], activeXDomain[1], -0.35),
                  )
                }
                className="p-1.5 text-[#52647A] hover:text-[#175CD3] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Pan right ${title}`}
                onClick={() =>
                  setZoomXDomain(
                    panDomain(fullXBounds[0], fullXBounds[1], activeXDomain[0], activeXDomain[1], 0.35),
                  )
                }
                className="p-1.5 text-[#52647A] hover:text-[#175CD3] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Reset zoom ${title}`}
                onClick={() => setZoomXDomain(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#B45309]/35 rounded hover:border-[#B45309]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={`Download ${title} CSV`}
            onClick={() => downloadCsv(slugifyFilename(title, 'csv'), buildSeriesCsv(xLabel, series))}
            className="px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            CSV
          </button>
          <button
            type="button"
            aria-label={`Download ${title} PNG`}
            onClick={() => void downloadSvgAsPng(svgRef.current, slugifyFilename(title, 'png'))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] text-[#52647A]">
        <div className="flex flex-wrap items-center gap-4">
          {mappedSeries.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-[#172B4D]">
              <span
                className="inline-block w-4 h-0.5"
                style={{
                  backgroundColor: s.lightColor,
                  borderTop: s.dashed ? `2px dashed ${s.lightColor}` : undefined,
                }}
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
        <span className="text-[14px] text-[#52647A] hidden sm:inline">
          Drag region to zoom · double-click to reset
        </span>
      </div>

      <div className="relative w-full">
        {!hasFiniteData ? (
          <PlotEmptyState
            message={
              emptyMessage ??
              'Insufficient finite samples to plot this experimental trace. Adjust parameters or run the experiment.'
            }
          />
        ) : (
          <>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none bg-[#FFFFFF]"
          role="img"
          aria-label={title}
          onDoubleClick={() => setZoomXDomain(null)}
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const f = toPlotFrac(e.clientX, rect);
            setBrushDrag({ startFrac: f, curFrac: f });
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            if (relX >= pad.left && relX <= width - pad.right) {
              setHoverX(relX);
            } else {
              setHoverX(null);
            }
            if (brushDrag) {
              setBrushDrag({ ...brushDrag, curFrac: toPlotFrac(e.clientX, rect) });
            }
          }}
          onMouseUp={() => {
            if (brushDrag && Math.abs(brushDrag.curFrac - brushDrag.startFrac) > 0.025) {
              setZoomXDomain(
                computeZoomDomain(
                  activeXDomain[0],
                  activeXDomain[1],
                  brushDrag.startFrac,
                  brushDrag.curFrac,
                ),
              );
            }
            setBrushDrag(null);
          }}
          onMouseLeave={() => {
            setHoverX(null);
            setBrushDrag(null);
          }}
        >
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
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  className="fill-slate-600 text-[12px] font-mono tabular-nums"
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
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />
                <text
                  x={xPos}
                  y={pad.top + plotH + 17}
                  textAnchor="middle"
                  className="fill-slate-600 text-[12px] font-mono tabular-nums"
                >
                  {formatAxisTick(val)}
                </text>
              </g>
            );
          })}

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
                      stroke={calibrateLightColor(referenceHorizontal.color ?? '#B42318')}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <text
                      x={width - pad.right - 4}
                      y={ry - 5}
                      textAnchor="end"
                      className="fill-rose-700 text-[12px] font-mono font-semibold"
                    >
                      {referenceHorizontal.label}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {/* Brush selection overlay */}
          {brushDrag && Math.abs(brushDrag.curFrac - brushDrag.startFrac) > 0.005 && (
            <rect
              x={pad.left + Math.min(brushDrag.startFrac, brushDrag.curFrac) * plotW}
              y={pad.top}
              width={Math.abs(brushDrag.curFrac - brushDrag.startFrac) * plotW}
              height={plotH}
              fill="#175CD3"
              fillOpacity={0.14}
              stroke="#175CD3"
              strokeWidth={1.2}
            />
          )}

          {mappedSeries.map((s) => (
            <path
              key={s.id}
              d={s.d}
              fill="none"
              stroke={s.lightColor}
              strokeWidth={s.strokeWidth ?? 2}
              strokeDasharray={s.dashed ? '6 4' : undefined}
              strokeLinejoin="round"
            />
          ))}

          {hoverReadouts && (
            <g>
              <line
                x1={hoverReadouts[0].sx}
                y1={pad.top}
                x2={hoverReadouts[0].sx}
                y2={pad.top + plotH}
                stroke="#64748B"
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
              {hoverReadouts.map((hr) => (
                <circle
                  key={hr.id}
                  cx={hr.sx}
                  cy={hr.sy}
                  r={4}
                  fill={hr.color}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}

          <text
            x={pad.left + plotW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-800 text-[13px] font-medium"
          >
            {xLabel}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
            className="fill-slate-800 text-[13px] font-medium"
          >
            {yLabel}
          </text>
        </svg>

        {hoverReadouts && (
          <div className="mt-2 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-[15px] font-mono tabular-nums text-[#172B4D] bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-1.5">
            <span className="text-[#52647A]">
              {xLabel.split('(')[0].trim()}: <strong className="text-[#172B4D]">{hoverReadouts[0].rawX.toFixed(3)}</strong>
            </span>
            {hoverReadouts.map((hr) => (
              <span key={hr.id} className="font-semibold" style={{ color: hr.color }}>
                {hr.label.split('(')[0].trim()}: {Math.abs(hr.rawY) < 0.01 && hr.rawY !== 0 ? hr.rawY.toExponential(2) : hr.rawY.toFixed(4)}
              </span>
            ))}
          </div>
        )}
          </>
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
  emptyMessage?: string;
  testId?: string;
}

export const HistogramPdfPlot: React.FC<HistogramPdfPlotProps> = ({
  title,
  xLabel,
  bins,
  pdfCurve,
  sampleMean,
  theoreticalMean,
  height = 260,
  barColor = '#175CD3',
  curveColor = '#B45309',
  emptyMessage,
  testId,
}) => {
  const hasBins = bins.length > 0 && bins.some((b) => Number.isFinite(b.density));
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverBinIdx, setHoverBinIdx] = useState<number | null>(null);
  const width = 680;
  const pad = { top: 20, right: 20, bottom: 46, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const lightBarColor = calibrateLightColor(barColor);
  const lightCurveColor = calibrateLightColor(curveColor);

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

  const hoveredBin = hoverBinIdx !== null ? bins[hoverBinIdx] ?? null : null;
  const hoveredTheoryDensity = useMemo(() => {
    if (!hoveredBin || pdfCurve.length === 0) return null;
    const mid = (hoveredBin.x0 + hoveredBin.x1) / 2;
    let best = pdfCurve[0];
    let dist = Math.abs(best.x - mid);
    for (const p of pdfCurve) {
      const d = Math.abs(p.x - mid);
      if (d < dist) {
        dist = d;
        best = p;
      }
    }
    return best.density;
  }, [hoveredBin, pdfCurve]);

  return (
    <div
      data-testid={testId}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-[19px] font-semibold text-[#172B4D] min-w-0 leading-snug">{title}</h4>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label={`Download ${title} CSV`}
            onClick={() =>
              downloadCsv(
                slugifyFilename(title, 'csv'),
                buildSeriesCsv('Bin Center', [
                  {
                    label: 'Empirical Density',
                    points: bins.map((b) => ({ x: (b.x0 + b.x1) / 2, y: b.density })),
                  },
                  {
                    label: 'Bin Count',
                    points: bins.map((b) => ({ x: (b.x0 + b.x1) / 2, y: b.count })),
                  },
                ]),
              )
            }
            className="px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            CSV
          </button>
          <button
            type="button"
            aria-label={`Download ${title} PNG`}
            onClick={() => void downloadSvgAsPng(svgRef.current, slugifyFilename(title, 'png'))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[15px] font-medium text-[#172B4D]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-xs opacity-80" style={{ backgroundColor: lightBarColor }} />
          <span>Normalized Histogram</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-4 h-0.5" style={{ backgroundColor: lightCurveColor }} />
          <span>Analytical PDF</span>
        </span>
      </div>

      {!hasBins ? (
        <PlotEmptyState
          message={
            emptyMessage ??
            'Insufficient samples to compute a histogram and analytical density overlay.'
          }
        />
      ) : (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block cursor-crosshair bg-[#FFFFFF]"
        role="img"
        aria-label={title}
        onMouseLeave={() => setHoverBinIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const yPos = pad.top + frac * plotH;
          const val = yMax * (1 - frac);
          return (
            <g key={frac}>
              <line x1={pad.left} y1={yPos} x2={width - pad.right} y2={yPos} stroke="#E2E8F0" strokeWidth={1} />
              <text x={pad.left - 8} y={yPos + 4} textAnchor="end" className="fill-slate-600 text-[12px] font-mono tabular-nums">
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
          const isHovered = hoverBinIdx === i;
          return (
            <rect
              key={i}
              x={x0 + 0.5}
              y={y}
              width={Math.max(1, x1 - x0 - 1)}
              height={Math.max(0, barH)}
              fill={lightBarColor}
              fillOpacity={isHovered ? 0.65 : 0.28}
              stroke={isHovered ? '#172B4D' : lightBarColor}
              strokeOpacity={isHovered ? 1 : 0.75}
              strokeWidth={isHovered ? 1.5 : 0.9}
              onMouseEnter={() => setHoverBinIdx(i)}
            />
          );
        })}

        <path d={curvePath} fill="none" stroke={lightCurveColor} strokeWidth={2.5} pointerEvents="none" />

        {thMeanX >= pad.left && thMeanX <= width - pad.right && (
          <line x1={thMeanX} y1={pad.top} x2={thMeanX} y2={pad.top + plotH} stroke="#15803D" strokeDasharray="4 3" strokeWidth={1.6} pointerEvents="none" />
        )}
        {meanX >= pad.left && meanX <= width - pad.right && (
          <line x1={meanX} y1={pad.top} x2={meanX} y2={pad.top + plotH} stroke="#172B4D" strokeDasharray="2 2" strokeWidth={1.6} pointerEvents="none" />
        )}

        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const xPos = pad.left + frac * plotW;
          const val = xMin + frac * spanX;
          return (
            <text key={frac} x={xPos} y={pad.top + plotH + 17} textAnchor="middle" className="fill-slate-600 text-[12px] font-mono tabular-nums">
              {val.toFixed(2)}
            </text>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 8} textAnchor="middle" className="fill-slate-800 text-[13px] font-medium">
          {xLabel}
        </text>
        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          className="fill-slate-800 text-[13px] font-medium"
        >
          Probability Density f(x)
        </text>
      </svg>
      )}

      {hasBins && hoveredBin && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] font-mono tabular-nums text-[#175CD3] font-semibold bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-1.5">
          <span>Bin [{hoveredBin.x0.toFixed(2)}, {hoveredBin.x1.toFixed(2)})</span>
          <span>Count: {hoveredBin.count}</span>
          <span>f_hat={hoveredBin.density.toFixed(4)}</span>
          {hoveredTheoryDensity !== null && <span>PDF={hoveredTheoryDensity.toFixed(4)}</span>}
        </div>
      )}
    </div>
  );
};

interface AutocorrelationStemPlotProps {
  title: string;
  lags: number[];
  normalized: number[];
  theoreticalNormalized: number[];
  confidenceBound95: number;
  raw?: number[];
  valueMode?: 'normalized' | 'raw';
  onValueModeChange?: (mode: 'normalized' | 'raw') => void;
  rawUnitLabel?: string;
  sampleRate?: number;
  selectedLag?: number | null;
  highlightLags?: number[];
  onSelectLag?: (lag: number) => void;
  hideTheoryCurve?: boolean;
  theoryCurveLabel?: string;
  emptyMessage?: string;
  height?: number;
  testId?: string;
}

export const AutocorrelationStemPlot: React.FC<AutocorrelationStemPlotProps> = ({
  title,
  lags,
  normalized,
  theoreticalNormalized,
  confidenceBound95,
  raw,
  valueMode: controlledValueMode,
  onValueModeChange,
  rawUnitLabel = 'unit^2',
  sampleRate,
  selectedLag = null,
  highlightLags = [],
  onSelectLag,
  hideTheoryCurve = false,
  theoryCurveLabel = 'Theoretical a^|k|',
  emptyMessage,
  height = 260,
  testId,
}) => {
  const hasAcfData = lags.length > 0 && normalized.length === lags.length;
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [lagWindowMax, setLagWindowMax] = useState<number | null>(null);
  const [internalMode, setInternalMode] = useState<'normalized' | 'raw'>('normalized');

  const activeMode = controlledValueMode ?? (raw ? internalMode : 'normalized');
  const isRawMode = activeMode === 'raw' && Boolean(raw && raw.length === lags.length);
  const setMode = (next: 'normalized' | 'raw') => {
    if (onValueModeChange) onValueModeChange(next);
    else setInternalMode(next);
  };

  const width = 680;
  const pad = { top: 20, right: 20, bottom: 46, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const fullMinLag = lags[0] ?? 0;
  const fullMaxLag = lags[lags.length - 1] || 1;
  const isSymmetric = fullMinLag < 0;
  const activeMaxLag = lagWindowMax ? Math.min(fullMaxLag, Math.max(8, lagWindowMax)) : fullMaxLag;
  const activeMinLag = isSymmetric ? -activeMaxLag : fullMinLag;
  const lagSpan = Math.max(1, activeMaxLag - activeMinLag);

  const visibleIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = 0; i < lags.length; i++) {
      if (lags[i] >= activeMinLag && lags[i] <= activeMaxLag) indices.push(i);
    }
    return indices;
  }, [lags, activeMinLag, activeMaxLag]);

  const seriesValues = isRawMode && raw ? raw : normalized;
  const zeroLagIdx = lags.indexOf(0);
  const r0 = zeroLagIdx >= 0 && raw ? Math.max(1e-12, raw[zeroLagIdx]) : 1;

  let yMin = -1.05;
  let yMax = 1.08;
  if (isRawMode && raw) {
    let minV = 0;
    let maxV = 0;
    for (const idx of visibleIndices) {
      const v = raw[idx];
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const span = Math.max(1e-6, maxV - minV);
    yMin = minV - span * 0.1;
    yMax = maxV + span * 0.1;
  }

  const toX = (lag: number) => pad.left + ((lag - activeMinLag) / lagSpan) * plotW;
  const toY = (v: number) => pad.top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;
  const zeroY = toY(0);
  const boundScaled = isRawMode ? confidenceBound95 * r0 : confidenceBound95;
  const posBoundY = toY(boundScaled);
  const negBoundY = toY(-boundScaled);

  const theoryPath = hideTheoryCurve
    ? ''
    : visibleIndices
        .map((idx, pos) => {
          const sx = toX(lags[idx]);
          const val = isRawMode ? theoreticalNormalized[idx] * r0 : theoreticalNormalized[idx];
          const sy = toY(val);
          return `${pos === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ');

  const highlightSet = useMemo(() => new Set(highlightLags), [highlightLags]);
  const denseMode = visibleIndices.length > 150;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => yMin + frac * (yMax - yMin));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) =>
    Math.round(activeMinLag + frac * lagSpan),
  );

  const inspectedIdx =
    hoverIdx !== null
      ? hoverIdx
      : selectedLag !== null
        ? lags.indexOf(selectedLag)
        : -1;

  return (
    <div
      data-testid={testId}
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-[19px] font-semibold text-[#172B4D] min-w-0 leading-snug">
          {title}
        </h4>
        <div className="flex items-center gap-1.5 shrink-0">
          {raw && (
            <button
              type="button"
              onClick={() => setMode(isRawMode ? 'normalized' : 'raw')}
              aria-label={`Toggle ${title} normalization`}
              className={`px-2.5 py-1 text-[14px] font-mono font-medium rounded border transition-colors ${
                isRawMode
                  ? 'border-[#B45309]/40 text-[#B45309] bg-[#FFFBEB]'
                  : 'border-[#175CD3]/40 text-[#175CD3] bg-[#EFF6FF]'
              }`}
            >
              {isRawMode ? 'Raw R[k]' : 'Norm rho[k]'}
            </button>
          )}
          <button
            type="button"
            aria-label={`Zoom lag window ${title}`}
            onClick={() => setLagWindowMax(Math.max(10, Math.round(activeMaxLag * 0.6)))}
            className="p-1.5 text-[#52647A] hover:text-[#175CD3] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
          {lagWindowMax !== null && (
            <button
              type="button"
              aria-label={`Reset lag zoom ${title}`}
              onClick={() => setLagWindowMax(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#B45309]/35 rounded"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              All Lags
            </button>
          )}
          <button
            type="button"
            aria-label={`Download ${title} CSV`}
            onClick={() =>
              downloadCsv(
                slugifyFilename(title, 'csv'),
                buildSeriesCsv('Lag k', [
                  {
                    label: 'Estimated rho[k]',
                    points: lags.map((k, i) => ({ x: k, y: normalized[i] })),
                  },
                  ...(raw
                    ? [
                        {
                          label: `Raw R[k] (${rawUnitLabel})`,
                          points: lags.map((k, i) => ({ x: k, y: raw[i] })),
                        },
                      ]
                    : []),
                  ...(!hideTheoryCurve
                    ? [
                        {
                          label: 'Theoretical a^|k|',
                          points: lags.map((k, i) => ({ x: k, y: theoreticalNormalized[i] })),
                        },
                      ]
                    : []),
                ]),
              )
            }
            className="px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            CSV
          </button>
          <button
            type="button"
            aria-label={`Download ${title} PNG`}
            onClick={() => void downloadSvgAsPng(svgRef.current, slugifyFilename(title, 'png'))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[15px] text-[#172B4D]">
        <span className="inline-flex items-center gap-2 font-medium">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#175CD3]" />
          <span>{isRawMode ? `Raw R_xx[k] (${rawUnitLabel})` : 'Normalized rho[k]'}</span>
        </span>
        {!hideTheoryCurve && (
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="inline-block w-4 h-0.5 bg-[#B45309]" />
            <span>{theoryCurveLabel}</span>
          </span>
        )}
        <span className="inline-flex items-center gap-2 font-medium">
          <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-[#B42318]" />
          <span>95% White-Noise Bound</span>
        </span>
        {onSelectLag && (
          <span className="ml-auto text-[14px] text-[#52647A]">
            Click stem to inspect lag &amp; frequency
          </span>
        )}
      </div>

      {!hasAcfData ? (
        <PlotEmptyState
          message={
            emptyMessage ??
            'Insufficient signal samples to compute autocorrelation across the requested lag window.'
          }
        />
      ) : (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block cursor-crosshair bg-[#FFFFFF]"
        role="img"
        aria-label={title}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const svgX = ((e.clientX - rect.left) / rect.width) * width;
          if (svgX < pad.left || svgX > width - pad.right) {
            setHoverIdx(null);
            return;
          }
          const targetLag = activeMinLag + ((svgX - pad.left) / plotW) * lagSpan;
          let best = visibleIndices[0] ?? 0;
          let bestDist = Infinity;
          for (const idx of visibleIndices) {
            const d = Math.abs(lags[idx] - targetLag);
            if (d < bestDist) {
              bestDist = d;
              best = idx;
            }
          }
          setHoverIdx(best);
        }}
        onClick={() => {
          if (onSelectLag && hoverIdx !== null && lags[hoverIdx] !== undefined) {
            onSelectLag(lags[hoverIdx]);
          }
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {(isRawMode ? yTicks : [-1, -0.5, 0, 0.5, 1]).map((val, i) => {
          const y = toY(val);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke={Math.abs(val) < 1e-6 ? '#94A3B8' : '#E2E8F0'}
                strokeWidth={Math.abs(val) < 1e-6 ? 1.3 : 1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-600 text-[12px] font-mono tabular-nums"
              >
                {isRawMode
                  ? Math.abs(val) < 0.01 && val !== 0
                    ? val.toExponential(1)
                    : val.toFixed(3)
                  : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {isSymmetric && (
          <line
            x1={toX(0)}
            y1={pad.top}
            x2={toX(0)}
            y2={pad.top + plotH}
            stroke="#94A3B8"
            strokeDasharray="2 3"
            strokeWidth={1.2}
          />
        )}

        {posBoundY >= pad.top && posBoundY <= pad.top + plotH && (
          <line
            x1={pad.left}
            y1={posBoundY}
            x2={width - pad.right}
            y2={posBoundY}
            stroke="#B42318"
            strokeDasharray="4 4"
            strokeWidth={1.3}
          />
        )}
        {negBoundY >= pad.top && negBoundY <= pad.top + plotH && (
          <line
            x1={pad.left}
            y1={negBoundY}
            x2={width - pad.right}
            y2={negBoundY}
            stroke="#B42318"
            strokeDasharray="4 4"
            strokeWidth={1.3}
          />
        )}

        {theoryPath && (
          <path d={theoryPath} fill="none" stroke="#B45309" strokeWidth={2} strokeDasharray="5 3" />
        )}

        {visibleIndices.map((idx) => {
          const lag = lags[idx];
          const sx = toX(lag);
          const sy = toY(seriesValues[idx]);
          const isHov = hoverIdx === idx;
          const isSelected = selectedLag !== null && lag === selectedLag;
          const isPeak = highlightSet.has(lag);
          const stroke = isHov
            ? '#172B4D'
            : isSelected
              ? '#15803D'
              : isPeak
                ? '#B45309'
                : '#175CD3';
          return (
            <g key={lag}>
              <line
                x1={sx}
                y1={zeroY}
                x2={sx}
                y2={sy}
                stroke={stroke}
                strokeWidth={isHov || isSelected ? 2.4 : isPeak ? 2 : denseMode ? 1.1 : 1.6}
                strokeOpacity={isHov || isSelected || isPeak ? 1 : denseMode ? 0.72 : 0.9}
              />
              {(!denseMode || isHov || isSelected || isPeak) && (
                <circle
                  cx={sx}
                  cy={sy}
                  r={isHov || isSelected ? 4.5 : isPeak ? 3.8 : 2.6}
                  fill={stroke}
                />
              )}
            </g>
          );
        })}

        {xTicks.map((lagVal, idx) => {
          const xPos = pad.left + (idx / 4) * plotW;
          return (
            <text
              key={idx}
              x={xPos}
              y={pad.top + plotH + 17}
              textAnchor="middle"
              className="fill-slate-600 text-[12px] font-mono tabular-nums"
            >
              {lagVal}
            </text>
          );
        })}

        <text
          x={pad.left + plotW / 2}
          y={height - 8}
          textAnchor="middle"
          className="fill-slate-800 text-[13px] font-medium"
        >
          {sampleRate ? `Lag k (samples · fs = ${sampleRate} Hz)` : 'Lag k (samples)'}
        </text>
        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          className="fill-slate-800 text-[13px] font-medium"
        >
          {isRawMode ? `Raw ACF (${rawUnitLabel})` : 'Normalized ACF rho[k]'}
        </text>
      </svg>
      )}

      {hasAcfData && inspectedIdx >= 0 && lags[inspectedIdx] !== undefined && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] font-mono tabular-nums text-[#175CD3] font-semibold bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-1.5">
          <span>Lag k = {lags[inspectedIdx]}</span>
          {sampleRate && (
            <span>tau = {((lags[inspectedIdx] / sampleRate) * 1000).toFixed(2)} ms</span>
          )}
          {sampleRate && Math.abs(lags[inspectedIdx]) > 0 && (
            <span className="text-[#15803D]">
              f = {(sampleRate / Math.abs(lags[inspectedIdx])).toFixed(1)} Hz
            </span>
          )}
          <span>rho[k] = {normalized[inspectedIdx].toFixed(4)}</span>
          {raw && <span>R[k] = {raw[inspectedIdx].toFixed(5)}</span>}
          {!hideTheoryCurve && (
            <span className="text-[#B45309]">
              a^|k| = {theoreticalNormalized[inspectedIdx].toFixed(4)}
            </span>
          )}
          <span className="text-[#B42318]">95% = +/-{confidenceBound95.toFixed(4)}</span>
        </div>
      )}
    </div>
  );
};

interface ConstellationPlotProps {
  title: string;
  points: ConstellationPoint[];
  modulation: 'bpsk' | 'qpsk';
  height?: number;
  emptyMessage?: string;
  testId?: string;
}

export const ConstellationPlot: React.FC<ConstellationPlotProps> = ({
  title,
  points,
  modulation,
  height = 270,
  emptyMessage,
  testId,
}) => {
  const hasPoints = points.some((pt) => Number.isFinite(pt.i) && Number.isFinite(pt.q));
  const svgRef = useRef<SVGSVGElement>(null);
  const [rangeLimit, setRangeLimit] = useState<2.4 | 1.6>(2.4);
  const [hoverPt, setHoverPt] = useState<ConstellationPoint | null>(null);

  const width = 360;
  const pad = 38;
  const size = Math.min(width, height) - pad * 2;
  const cx = width / 2;
  const cy = height / 2;
  const scale = size / (rangeLimit * 2);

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
      className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-[19px] font-semibold text-[#172B4D] min-w-0 leading-snug">{title}</h4>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setRangeLimit((r) => (r === 2.4 ? 1.6 : 2.4))}
            aria-label={`Toggle range ${title}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            +/-{rangeLimit.toFixed(1)}
          </button>
          <button
            type="button"
            aria-label={`Download ${title} PNG`}
            onClick={() => void downloadSvgAsPng(svgRef.current, slugifyFilename(title, 'png'))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[14px] font-mono font-medium text-[#52647A] hover:text-[#172B4D] border border-[#DCE3EB] bg-[#F5F7FA] rounded hover:border-[#175CD3]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[15px] font-medium text-[#172B4D]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#175CD3]" />
          <span>Correct</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block text-[#B42318] font-bold text-[18px] leading-none">×</span>
          <span>Bit Error</span>
        </span>
      </div>

      {!hasPoints ? (
        <PlotEmptyState
          message={
            emptyMessage ??
            'No received constellation symbols available for the current run.'
          }
        />
      ) : (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block cursor-crosshair bg-[#FFFFFF]"
        role="img"
        aria-label={title}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const sx = ((e.clientX - rect.left) / rect.width) * width;
          const sy = ((e.clientY - rect.top) / rect.height) * height;
          const targetI = (sx - cx) / scale;
          const targetQ = -(sy - cy) / scale;
          let best: ConstellationPoint | null = null;
          let bestD2 = Infinity;
          for (const pt of points) {
            const d2 = (pt.i - targetI) ** 2 + (pt.q - targetQ) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              best = pt;
            }
          }
          setHoverPt(best && bestD2 < 0.25 ? best : null);
        }}
        onMouseLeave={() => setHoverPt(null)}
      >
        <line x1={cx} y1={pad - 8} x2={cx} y2={height - pad + 8} stroke="#94A3B8" strokeDasharray="4 4" strokeWidth={1.3} />
        {modulation === 'qpsk' && (
          <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="#94A3B8" strokeDasharray="4 4" strokeWidth={1.3} />
        )}
        {modulation === 'bpsk' && (
          <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="#CBD5E1" strokeWidth={1.1} />
        )}

        {points.map((pt, idx) => {
          const clamp = rangeLimit - 0.1;
          const sx = cx + Math.max(-clamp, Math.min(clamp, pt.i)) * scale;
          const sy = cy - Math.max(-clamp, Math.min(clamp, pt.q)) * scale;
          if (pt.hasError) {
            return (
              <text
                key={idx}
                x={sx}
                y={sy + 4}
                textAnchor="middle"
                className="fill-rose-700 text-[12px] font-bold"
              >
                ×
              </text>
            );
          }
          return <circle key={idx} cx={sx} cy={sy} r={2.4} fill="#175CD3" fillOpacity={0.78} />;
        })}

        {ideals.map((id) => {
          const sx = cx + id.i * scale;
          const sy = cy - id.q * scale;
          return (
            <g key={id.label}>
              <circle cx={sx} cy={sy} r={7} fill="none" stroke="#B45309" strokeWidth={2} />
              <text x={sx} y={sy - 11} textAnchor="middle" className="fill-amber-700 text-[12px] font-mono font-bold">
                {id.label}
              </text>
            </g>
          );
        })}

        <text x={cx} y={height - 8} textAnchor="middle" className="fill-slate-800 text-[13px] font-medium">
          In-Phase (I)
        </text>
        <text
          x={16}
          y={cy}
          textAnchor="middle"
          transform={`rotate(-90 16 ${cy})`}
          className="fill-slate-800 text-[13px] font-medium"
        >
          Quadrature (Q)
        </text>
      </svg>
      )}

      {hasPoints && hoverPt && (
        <div className="flex items-center justify-between text-[15px] font-mono tabular-nums bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3 py-1.5">
          <span className="text-[#172B4D]">
            I={hoverPt.i.toFixed(3)}, Q={hoverPt.q.toFixed(3)}
          </span>
          <span className={hoverPt.hasError ? 'text-[#B42318] font-semibold' : 'text-[#15803D] font-semibold'}>
            {hoverPt.hasError ? 'Decision Error' : 'Correct Symbol'}
          </span>
        </div>
      )}
    </div>
  );
};
