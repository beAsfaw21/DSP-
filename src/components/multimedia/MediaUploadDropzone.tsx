import React, { useId, useRef, useState } from 'react';
import { AlertCircle, Upload } from 'lucide-react';

interface MediaUploadDropzoneProps {
  label: string;
  accept: string;
  hint: string;
  onFileSelected: (file: File) => void | Promise<void>;
  loading?: boolean;
  error?: string | null;
  notice?: string | null;
}

export const MediaUploadDropzone: React.FC<MediaUploadDropzoneProps> = ({
  label,
  accept,
  hint,
  onFileSelected,
  loading = false,
  error = null,
  notice = null,
}) => {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    void onFileSelected(files[0]);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`border border-dashed rounded-lg px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          dragging
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-slate-700 bg-[#080D18] hover:border-slate-500'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Upload className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-200 truncate">
              {loading ? 'Decoding media...' : label}
            </div>
            <div className="text-[11px] text-slate-400 truncate">{hint}</div>
          </div>
        </div>
        <span className="px-2.5 py-1 text-[11px] font-medium text-cyan-300 border border-cyan-500/30 rounded whitespace-nowrap shrink-0">
          Choose File
        </span>
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.currentTarget.value = '';
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 bg-rose-950/40 border border-rose-500/40 rounded px-3 py-2 text-xs text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && !error && (
        <div
          role="status"
          className="bg-slate-900/80 border border-slate-700 rounded px-3 py-1.5 text-[11px] text-slate-300"
        >
          {notice}
        </div>
      )}
    </div>
  );
};
