import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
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

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0.00s';
  return `${sec.toFixed(2)}s`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({ tracks }) => {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [activeTrackId, setActiveTrackId] = useState<string>(tracks[0]?.id ?? 'orig');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    const nextUrls: Record<string, string> = {};
    for (const track of tracks) {
      const wav = encodeWavBytes(track.samples, track.sampleRate);
      const blob = new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' });
      nextUrls[track.id] = URL.createObjectURL(blob);
    }
    setUrls(nextUrls);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    return () => {
      for (const u of Object.values(nextUrls)) {
        URL.revokeObjectURL(u);
      }
    };
  }, [tracks]);

  const activeTrack = tracks.find((t) => t.id === activeTrackId) ?? tracks[0];
  const activeUrl = activeTrack ? urls[activeTrack.id] : undefined;
  const fallbackDuration = activeTrack
    ? activeTrack.samples.length / Math.max(1, activeTrack.sampleRate)
    : 0;
  const displayDuration = duration > 0 ? duration : fallbackDuration;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !activeUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleStop = () => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleSelectTrack = async (id: string, autoPlay = false) => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveTrackId(id);
    if (autoPlay) {
      window.setTimeout(async () => {
        const node = audioRef.current;
        if (!node) return;
        try {
          await node.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }, 40);
    }
  };

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE3EB] rounded-xl p-4 sm:p-5 space-y-4 shadow-xs">
      {/* Unified Accessible Audio Transport Console */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7FA] border border-[#DCE3EB] rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            aria-label={isPlaying ? `Pause ${activeTrack?.label ?? 'audio'}` : `Play ${activeTrack?.label ?? 'audio'}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[16px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleStop}
            aria-label="Stop and rewind audio"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[16px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded-md hover:border-[#175CD3] whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            Stop
          </button>
          <span className="text-[16px] font-medium text-[#52647A] ml-1">
            {isPlaying ? 'Playing:' : 'Selected:'}{' '}
            <strong className="text-[#175CD3]">{activeTrack?.label}</strong>
          </span>
        </div>

        {/* Timeline Scrubber */}
        <div className="flex-1 min-w-[200px] flex items-center gap-2.5 text-[15px] font-mono tabular-nums text-[#52647A]">
          <label htmlFor="audio-playback-scrub" className="sr-only">
            Audio playback position
          </label>
          <span className="w-14 text-right">{formatSec(currentTime)}</span>
          <input
            id="audio-playback-scrub"
            type="range"
            min={0}
            max={Math.max(0.01, displayDuration)}
            step={0.01}
            value={Math.min(currentTime, displayDuration)}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrentTime(t);
              if (audioRef.current) audioRef.current.currentTime = t;
            }}
            className="w-full"
          />
          <span className="w-14">{formatSec(displayDuration)}</span>
        </div>

        {/* Volume Control */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute audio playback' : 'Mute audio playback'}
            className="p-1.5 text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded hover:border-[#175CD3]"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#175CD3]" aria-hidden="true" />
            )}
          </button>
          <label htmlFor="audio-playback-volume" className="sr-only">
            Playback volume
          </label>
          <input
            id="audio-playback-volume"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setMuted(false);
              setVolume(v);
            }}
            className="w-24"
          />
          <span className="text-[15px] font-mono tabular-nums text-[#52647A] w-11 text-right">
            {Math.round((muted ? 0 : volume) * 100)}%
          </span>
        </div>
      </div>

      {/* Hidden synchronized HTMLAudioElement driving real WAV playback */}
      {activeUrl && (
        <audio
          ref={audioRef}
          src={activeUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || fallbackDuration)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Track Selector Cards + Per-Condition Listen & WAV Export */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {tracks.map((track) => {
          const isActive = activeTrack?.id === track.id;
          const labelColor =
            track.accent === 'amber'
              ? 'text-[#B45309]'
              : track.accent === 'emerald'
                ? 'text-[#15803D]'
                : 'text-[#175CD3]';

          return (
            <div
              key={track.id}
              className={`bg-[#F5F7FA] border rounded-lg p-3.5 space-y-2.5 transition-colors ${
                isActive ? 'border-[#175CD3]' : 'border-[#DCE3EB]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[16px] font-semibold truncate ${labelColor}`}>{track.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    const wav = encodeWavBytes(track.samples, track.sampleRate);
                    downloadBlob(
                      track.filename,
                      new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' }),
                    );
                  }}
                  aria-label={`Download ${track.label} WAV`}
                  className="inline-flex items-center gap-1 text-[14px] font-medium text-[#172B4D] bg-[#FFFFFF] border border-[#DCE3EB] rounded px-2.5 py-1 hover:border-[#175CD3] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  WAV
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isActive ? void handleTogglePlay() : void handleSelectTrack(track.id, true)
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[15px] font-semibold transition-colors whitespace-nowrap ${
                    isActive && isPlaying
                      ? 'bg-[#175CD3] text-white'
                      : isActive
                        ? 'bg-[#EFF6FF] text-[#175CD3] border border-[#175CD3]/40'
                        : 'bg-[#FFFFFF] text-[#172B4D] border border-[#DCE3EB] hover:border-[#175CD3]'
                  }`}
                >
                  {isActive && isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      {isActive ? 'Play Selected' : 'Listen'}
                    </>
                  )}
                </button>
                <span className="text-[14px] font-mono tabular-nums text-[#52647A]">
                  {track.samples.length.toLocaleString()} @ {track.sampleRate} Hz
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
