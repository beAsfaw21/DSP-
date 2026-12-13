import React, { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import { canvasRgbaToPngBlob, downloadBlob } from '../../utils/mediaBrowser';

interface SingleImageCanvasProps {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  title: string;
  pixelated?: boolean;
  downloadFilename?: string;
  accent?: 'emerald' | 'cyan' | 'amber';
}

const SingleImageCanvas: React.FC<SingleImageCanvasProps> = ({
  rgba,
  width,
  height,
  title,
  pixelated = false,
  downloadFilename,
  accent = 'cyan',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0 || rgba.length !== width * height * 4) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }, [rgba, width, height]);

  const titleColor =
    accent === 'amber'
      ? 'text-amber-300'
      : accent === 'emerald'
        ? 'text-emerald-300'
        : 'text-cyan-300';

  return (
    <div className="bg-[#0D1422] border border-slate-800 rounded-lg p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className={`text-xs font-semibold ${titleColor}`}>{title}</span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {width}×{height} px
          </span>
          {downloadFilename && (
            <button
              type="button"
              onClick={async () => {
                const blob = await canvasRgbaToPngBlob(rgba, width, height);
                if (blob) downloadBlob(downloadFilename, blob);
              }}
              aria-label={`Download ${title} PNG`}
              className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white border border-slate-700 rounded px-2 py-0.5 whitespace-nowrap"
            >
              <Download className="w-3 h-3" aria-hidden="true" />
              PNG
            </button>
          )}
        </div>
      </div>
      <div className="bg-[#070B14] border border-slate-800 rounded p-2 flex items-center justify-center min-h-[180px]">
        <canvas
          ref={canvasRef}
          aria-label={title}
          style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }}
          className="max-w-full max-h-[260px] w-auto h-auto object-contain rounded-xs"
        />
      </div>
    </div>
  );
};

interface ImageCanvasPairProps {
  originalTitle: string;
  originalRgba: Uint8ClampedArray;
  processedTitle: string;
  processedRgba: Uint8ClampedArray;
  width: number;
  height: number;
  pixelated?: boolean;
  processedDownloadName?: string;
  comparisonTitle?: string;
  comparisonRgba?: Uint8ClampedArray;
  comparisonDownloadName?: string;
  testId?: string;
}

export const ImageCanvasPair: React.FC<ImageCanvasPairProps> = ({
  originalTitle,
  originalRgba,
  processedTitle,
  processedRgba,
  width,
  height,
  pixelated = false,
  processedDownloadName = 'processed_image.png',
  comparisonTitle,
  comparisonRgba,
  comparisonDownloadName = 'comparison_image.png',
  testId,
}) => {
  return (
    <div
      data-testid={testId}
      className={`grid grid-cols-1 ${comparisonRgba ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}
    >
      <SingleImageCanvas
        rgba={originalRgba}
        width={width}
        height={height}
        title={originalTitle}
        pixelated={pixelated}
        accent="emerald"
      />
      <SingleImageCanvas
        rgba={processedRgba}
        width={width}
        height={height}
        title={processedTitle}
        pixelated={pixelated}
        downloadFilename={processedDownloadName}
        accent="cyan"
      />
      {comparisonRgba && comparisonTitle && (
        <SingleImageCanvas
          rgba={comparisonRgba}
          width={width}
          height={height}
          title={comparisonTitle}
          pixelated={pixelated}
          downloadFilename={comparisonDownloadName}
          accent="amber"
        />
      )}
    </div>
  );
};
