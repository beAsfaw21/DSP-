import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Download, LayoutGrid } from 'lucide-react';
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
      ? 'text-[#B45309]'
      : accent === 'emerald'
        ? 'text-[#15803D]'
        : 'text-[#175CD3]';

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-2.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className={`text-[17px] font-semibold ${titleColor}`}>{title}</span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[14px] font-mono tabular-nums text-[#52647A]">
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
              className="inline-flex items-center gap-1 text-[14px] font-medium text-[#172B4D] bg-[#F5F7FA] border border-[#DCE3EB] rounded px-2.5 py-1 hover:border-[#175CD3] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              PNG
            </button>
          )}
        </div>
      </div>
      <div className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5 flex items-center justify-center min-h-[190px]">
        <canvas
          ref={canvasRef}
          aria-label={title}
          style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }}
          className="max-w-full max-h-[280px] w-auto h-auto object-contain rounded-xs"
        />
      </div>
    </div>
  );
};

interface SplitImageCompareProps {
  leftTitle: string;
  leftRgba: Uint8ClampedArray;
  rightTitle: string;
  rightRgba: Uint8ClampedArray;
  width: number;
  height: number;
  pixelated?: boolean;
}

const SplitImageCompare: React.FC<SplitImageCompareProps> = ({
  leftTitle,
  leftRgba,
  rightTitle,
  rightRgba,
  width,
  height,
  pixelated = false,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      width <= 0 ||
      height <= 0 ||
      leftRgba.length !== width * height * 4 ||
      rightRgba.length !== width * height * 4
    ) {
      return;
    }
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const splitX = Math.round((splitPct / 100) * width);
    const merged = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const off = (y * width + x) * 4;
        const src = x < splitX ? leftRgba : rightRgba;
        merged[off] = src[off];
        merged[off + 1] = src[off + 1];
        merged[off + 2] = src[off + 2];
        merged[off + 3] = src[off + 3];
      }
    }
    ctx.putImageData(new ImageData(merged, width, height), 0, 0);
    ctx.fillStyle = '#175CD3';
    ctx.fillRect(Math.max(0, splitX - 1), 0, 2, height);
  }, [leftRgba, rightRgba, width, height, splitPct]);

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
        <span className="font-semibold text-[#15803D]">Left: {leftTitle}</span>
        <span className="font-mono tabular-nums text-[#52647A]">
          Split: {splitPct}% · {width}×{height} px
        </span>
        <span className="font-semibold text-[#175CD3]">Right: {rightTitle}</span>
      </div>

      <div
        className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg p-2.5 flex items-center justify-center relative select-none"
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
          setSplitPct(pct);
        }}
      >
        <canvas
          ref={canvasRef}
          aria-label={`Split comparison between ${leftTitle} and ${rightTitle}`}
          style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }}
          className="max-w-full max-h-[360px] w-auto h-auto object-contain rounded-xs cursor-ew-resize"
        />
      </div>

      <div className="flex items-center gap-3 text-[16px]">
        <label htmlFor="image-split-slider" className="text-[#172B4D] font-medium whitespace-nowrap">
          Comparison Slider
        </label>
        <input
          id="image-split-slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          className="w-full"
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

type ViewMode = 'grid' | 'splitA' | 'splitB' | 'splitAB';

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
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  return (
    <div data-testid={testId} className="space-y-3">
      {/* View Mode Switcher: Grid vs Interactive Comparison Slider */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-2.5 text-[16px]">
        <span className="text-[#172B4D] font-semibold inline-flex items-center gap-2">
          {viewMode === 'grid' ? (
            <LayoutGrid className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
          ) : (
            <Columns2 className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
          )}
          Image Inspection Mode
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`px-3 py-1.5 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'grid'
                ? 'bg-[#175CD3] text-white'
                : 'text-[#52647A] bg-[#FFFFFF] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Side-by-Side
          </button>
          <button
            type="button"
            onClick={() => setViewMode('splitA')}
            className={`px-3 py-1.5 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'splitA'
                ? 'bg-[#175CD3] text-white'
                : 'text-[#52647A] bg-[#FFFFFF] border border-[#DCE3EB] hover:text-[#172B4D]'
            }`}
          >
            Slider: Orig vs A
          </button>
          {comparisonRgba && comparisonTitle && (
            <>
              <button
                type="button"
                onClick={() => setViewMode('splitB')}
                className={`px-3 py-1.5 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'splitB'
                    ? 'bg-[#175CD3] text-white'
                    : 'text-[#52647A] bg-[#FFFFFF] border border-[#DCE3EB] hover:text-[#172B4D]'
                }`}
              >
                Slider: Orig vs B
              </button>
              <button
                type="button"
                onClick={() => setViewMode('splitAB')}
                className={`px-3 py-1.5 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'splitAB'
                    ? 'bg-[#175CD3] text-white'
                    : 'text-[#52647A] bg-[#FFFFFF] border border-[#DCE3EB] hover:text-[#172B4D]'
                }`}
              >
                Slider: A vs B
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div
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
      ) : viewMode === 'splitA' ? (
        <SplitImageCompare
          leftTitle={originalTitle}
          leftRgba={originalRgba}
          rightTitle={processedTitle}
          rightRgba={processedRgba}
          width={width}
          height={height}
          pixelated={pixelated}
        />
      ) : viewMode === 'splitB' && comparisonRgba && comparisonTitle ? (
        <SplitImageCompare
          leftTitle={originalTitle}
          leftRgba={originalRgba}
          rightTitle={comparisonTitle}
          rightRgba={comparisonRgba}
          width={width}
          height={height}
          pixelated={pixelated}
        />
      ) : comparisonRgba && comparisonTitle ? (
        <SplitImageCompare
          leftTitle={processedTitle}
          leftRgba={processedRgba}
          rightTitle={comparisonTitle}
          rightRgba={comparisonRgba}
          width={width}
          height={height}
          pixelated={pixelated}
        />
      ) : null}
    </div>
  );
};
