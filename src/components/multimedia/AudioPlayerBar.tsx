import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { encodeWavBytes } from '../../dsp/multimedia';
import { downloadBlob } from '../../utils/mediaBrowser';

export interface AudioTrackInput {
  id: string;
  label: string;
  samples: Float32Array;
  sampleRate: number;
  filename: string;
  accent?: 'emerald' | 'cyan' | 'amber';
}

interface AudioPlayerBarProps {
  tracks: AudioTrackInput[];
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({ tracks }) => {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const track of tracks) {
      const wav = encodeWavBytes(track.samples, track.sampleRate);
      const blob = new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' });
      nextUrls[track.id] = URL.createObjectURL(blob);
    }
    setUrls(nextUrls);

    return () => {
      for (const u of Object.values(nextUrls)) {
        URL.revokeObjectURL(u);
      }
    };
  }, [tracks]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {tracks.map((track) => {
        const labelColor =
          track.accent === 'amber'
            ? 'text-amber-300'
            : track.accent === 'emerald'
              ? 'text-emerald-300'
              : 'text-cyan-300';
        const url = urls[track.id];

        return (
          <div
            key={track.id}
            className="bg-[#080D18] border border-slate-800 rounded-lg p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold truncate ${labelColor}`}>{track.label}</span>
              <button
                type="button"
                onClick={() => {
                  const wav = encodeWavBytes(track.samples, track.sampleRate);
                  downloadBlob(track.filename, new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' }));
                }}
                aria-label={`Download ${track.label} WAV`}
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white border border-slate-700 rounded px-2 py-0.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                WAV
              </button>
            </div>
            {url ? (
              <audio
                controls
                src={url}
                preload="metadata"
                aria-label={`${track.label} audio player`}
                className="w-full h-8"
              />
            ) : (
              <div className="h-8 bg-slate-900 rounded animate-pulse" />
            )}
            <div className="text-[11px] font-mono tabular-nums text-slate-400">
              {track.samples.length.toLocaleString()} samples · {track.sampleRate} Hz
            </div>
          </div>
        );
      })}
    </div>
  );
};
