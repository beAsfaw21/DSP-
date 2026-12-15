import { downloadBlob } from './mediaBrowser';

/**
 * Computes zoomed x-axis bounds from normalized [0..1] brush selection fractions.
 * Enforces a minimum span of 2% of the full range so plots never collapse to zero width.
 */
export function computeZoomDomain(
  fullMin: number,
  fullMax: number,
  fracStart: number,
  fracEnd: number,
): [number, number] {
  const span = fullMax - fullMin;
  if (!Number.isFinite(span) || span <= 0) return [fullMin, fullMax];
  const a = Math.max(0, Math.min(1, Math.min(fracStart, fracEnd)));
  const b = Math.max(0, Math.min(1, Math.max(fracStart, fracEnd)));
  const minFracSpan = 0.02;
  if (b - a < minFracSpan) {
    const mid = (a + b) / 2;
    const half = minFracSpan / 2;
    const lo = Math.max(0, Math.min(1 - minFracSpan, mid - half));
    return [fullMin + lo * span, fullMin + (lo + minFracSpan) * span];
  }
  return [fullMin + a * span, fullMin + b * span];
}

/**
 * Zooms in or out around the current domain center while clamping strictly to [fullMin, fullMax].
 */
export function scaleDomainAroundCenter(
  fullMin: number,
  fullMax: number,
  currentMin: number,
  currentMax: number,
  factor: number,
): [number, number] {
  const fullSpan = fullMax - fullMin;
  if (!Number.isFinite(fullSpan) || fullSpan <= 0) return [fullMin, fullMax];
  const curSpan = Math.max(fullSpan * 0.02, Math.min(fullSpan, currentMax - currentMin));
  const nextSpan = Math.max(fullSpan * 0.02, Math.min(fullSpan, curSpan * factor));
  const center = (currentMin + currentMax) / 2;
  let nextMin = center - nextSpan / 2;
  let nextMax = center + nextSpan / 2;
  if (nextMin < fullMin) {
    nextMin = fullMin;
    nextMax = fullMin + nextSpan;
  }
  if (nextMax > fullMax) {
    nextMax = fullMax;
    nextMin = Math.max(fullMin, fullMax - nextSpan);
  }
  return [nextMin, nextMax];
}

/**
 * Pans the current zoomed domain by deltaFraction of the current visible width,
 * clamped to [fullMin, fullMax].
 */
export function panDomain(
  fullMin: number,
  fullMax: number,
  currentMin: number,
  currentMax: number,
  deltaFraction: number,
): [number, number] {
  const curSpan = currentMax - currentMin;
  if (curSpan >= fullMax - fullMin) return [fullMin, fullMax];
  const shift = curSpan * deltaFraction;
  let nextMin = currentMin + shift;
  let nextMax = currentMax + shift;
  if (nextMin < fullMin) {
    nextMin = fullMin;
    nextMax = fullMin + curSpan;
  }
  if (nextMax > fullMax) {
    nextMax = fullMax;
    nextMin = fullMax - curSpan;
  }
  return [nextMin, nextMax];
}

/**
 * Serializes multi-series plot data to RFC-4180 CSV text.
 */
export function buildSeriesCsv(
  xLabel: string,
  series: { label: string; points: { x: number; y: number }[] }[],
): string {
  if (series.length === 0) return '';
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const headers = [xLabel, ...series.map((s) => s.label)].map(escape).join(',');
  const maxLen = Math.max(...series.map((s) => s.points.length));
  const rows: string[] = [headers];
  for (let i = 0; i < maxLen; i++) {
    const xVal = series[0]?.points[i]?.x ?? series.find((s) => s.points[i])?.points[i]?.x ?? i;
    const cols = [
      String(xVal),
      ...series.map((s) => {
        const pt = s.points[i];
        return pt && Number.isFinite(pt.y) ? String(pt.y) : '';
      }),
    ];
    rows.push(cols.join(','));
  }
  return rows.join('\n');
}

export function slugifyFilename(title: string, ext: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${base || 'scientific_plot'}.${ext}`;
}

export function downloadCsv(filename: string, csvText: string): void {
  downloadBlob(filename, new Blob([csvText], { type: 'text/csv;charset=utf-8' }));
}

/**
 * Rasterizes an inline SVG element at 2x scale onto a white canvas and downloads PNG.
 */
export async function downloadSvgAsPng(
  svgEl: SVGSVGElement | null,
  filename: string,
  bgColor = '#FFFFFF',
): Promise<void> {
  if (!svgEl) return;
  const vb = svgEl.viewBox.baseVal;
  const w = vb && vb.width > 0 ? vb.width : svgEl.clientWidth || 680;
  const h = vb && vb.height > 0 ? vb.height : svgEl.clientHeight || 260;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));

  // Ensure SVG text keeps readable dark-on-white styling when detached
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; fill: #52647A; }
    .fill-slate-600 { fill: #52647A; }
    .fill-slate-800 { fill: #172B4D; }
    .fill-rose-700 { fill: #B42318; }
    .fill-amber-700 { fill: #B45309; }
    .fill-blue-700 { fill: #175CD3; }
  `;
  clone.insertBefore(styleEl, clone.firstChild);

  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize plot SVG.'));
      el.src = url;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (pngBlob) {
      downloadBlob(filename, pngBlob);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
