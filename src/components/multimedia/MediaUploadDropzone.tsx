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
        className={`border-2 border-dashed rounded-lg px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#175CD3] ${
          dragging
            ? 'border-[#175CD3] bg-[#EFF6FF]'
            : 'border-[#DCE3EB] bg-[#FFFFFF] hover:border-[#175CD3]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Upload className="w-5 h-5 text-[#175CD3] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-[#172B4D] truncate">
              {loading ? 'Decoding media...' : label}
            </div>
            <div className="text-[15px] text-[#52647A] truncate">{hint}</div>
          </div>
        </div>
        <span className="px-3 py-1.5 text-[15px] font-semibold text-[#175CD3] bg-[#EFF6FF] border border-[#175CD3]/35 rounded-md whitespace-nowrap shrink-0">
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
          className="flex items-start gap-2 bg-[#FEF2F2] border border-[#B42318]/35 rounded-md px-3.5 py-2.5 text-[16px] text-[#B42318]"
        >
          <AlertCircle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && !error && (
        <div
          role="status"
          className="bg-[#F5F7FA] border border-[#DCE3EB] rounded-md px-3.5 py-2 text-[15px] text-[#52647A]"
        >
          {notice}
        </div>
      )}
    </div>
  );
};
