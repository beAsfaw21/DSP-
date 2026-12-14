import {
  AudioBufferData,
  ImageBufferData,
  MEDIA_LIMITS,
  VideoFrameData,
} from '../dsp/multimedia';

function hasExtension(filename: string, allowed: readonly string[]): boolean {
  const lower = filename.toLowerCase();
  return allowed.some((ext) => lower.endsWith(ext));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Decodes an uploaded audio file in the browser, downmixes to mono,
 * resamples down to <= 24 kHz if required, and trims to <= 8 seconds.
 * Never mutates the original File.
 */
export async function decodeUploadedAudioFile(file: File): Promise<{
  audio: AudioBufferData;
  notice?: string;
}> {
  if (file.size === 0) {
    throw new Error('Uploaded audio file is empty.');
  }
  if (file.size > MEDIA_LIMITS.audio.maxBytes) {
    throw new Error(
      `Audio file exceeds ${formatBytes(MEDIA_LIMITS.audio.maxBytes)} limit (got ${formatBytes(file.size)}).`,
    );
  }
  const validMime = file.type.startsWith('audio/') || file.type === 'video/webm';
  const validExt = hasExtension(file.name, MEDIA_LIMITS.audio.acceptedExtensions);
  if (!validMime && !validExt) {
    throw new Error('Unsupported audio format. Please upload WAV, MP3, OGG, M4A, or WebM audio.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    if (!decoded || decoded.length === 0 || decoded.sampleRate <= 0) {
      throw new Error('Decoded audio contains no playable samples.');
    }

    // Downmix to mono
    const numChannels = decoded.numberOfChannels;
    const rawLen = decoded.length;
    const mono = new Float32Array(rawLen);
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < rawLen; i++) {
        mono[i] += chData[i] / numChannels;
      }
    }

    // Resample if sample rate > 24 kHz
    const origFs = decoded.sampleRate;
    const targetFs = Math.min(MEDIA_LIMITS.audio.maxSampleRate, origFs);
    const maxRawSamples = Math.min(rawLen, Math.floor(MEDIA_LIMITS.audio.maxDurationSec * origFs));
    let outputSamples: Float32Array;

    if (targetFs < origFs) {
      const ratio = origFs / targetFs;
      const outLen = Math.min(MEDIA_LIMITS.audio.maxSamples, Math.floor(maxRawSamples / ratio));
      outputSamples = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const srcPos = i * ratio;
        const idx0 = Math.floor(srcPos);
        const idx1 = Math.min(maxRawSamples - 1, idx0 + 1);
        const frac = srcPos - idx0;
        outputSamples[i] = mono[idx0] * (1 - frac) + mono[idx1] * frac;
      }
    } else {
      const outLen = Math.min(MEDIA_LIMITS.audio.maxSamples, maxRawSamples);
      outputSamples = mono.slice(0, outLen);
    }

    const notices: string[] = [];
    if (decoded.duration > MEDIA_LIMITS.audio.maxDurationSec) {
      notices.push(`trimmed to first ${MEDIA_LIMITS.audio.maxDurationSec}s`);
    }
    if (origFs > MEDIA_LIMITS.audio.maxSampleRate) {
      notices.push(`resampled from ${origFs} Hz to ${targetFs} Hz`);
    }

    return {
      audio: {
        samples: outputSamples,
        sampleRate: targetFs,
        durationSec: outputSamples.length / targetFs,
        label: file.name,
      },
      notice: notices.length > 0 ? `Audio ${notices.join(' and ')} for interactive analysis.` : undefined,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Unsupported')) throw err;
    throw new Error(
      err instanceof Error
        ? `Could not decode audio "${file.name}": ${err.message}`
        : `Could not decode audio "${file.name}".`,
    );
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Decodes an uploaded image file onto an offscreen canvas, capping dimensions at
 * maxWidth x maxHeight (default 1024x1024) while preserving aspect ratio.
 */
export async function decodeUploadedImageFile(
  file: File,
  maxWidth: number = MEDIA_LIMITS.image.maxWidth,
  maxHeight: number = MEDIA_LIMITS.image.maxHeight,
): Promise<{
  image: ImageBufferData;
  originalWidth: number;
  originalHeight: number;
  resized: boolean;
  notice?: string;
}> {
  if (file.size === 0) {
    throw new Error('Uploaded image file is empty.');
  }
  if (file.size > MEDIA_LIMITS.image.maxBytes) {
    throw new Error(
      `Image file exceeds ${formatBytes(MEDIA_LIMITS.image.maxBytes)} limit (got ${formatBytes(file.size)}).`,
    );
  }
  const validMime = MEDIA_LIMITS.image.acceptedMimeTypes.includes(
    file.type as 'image/png' | 'image/jpeg' | 'image/webp',
  );
  const validExt = hasExtension(file.name, ['.png', '.jpg', '.jpeg', '.webp']);
  if (!validMime && !(file.type === '' && validExt)) {
    throw new Error('Unsupported image format. Please upload PNG, JPEG, or WebP.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode image "${file.name}".`));
      el.src = objectUrl;
    });

    const origW = img.naturalWidth;
    const origH = img.naturalHeight;
    if (origW <= 0 || origH <= 0) {
      throw new Error('Image has invalid zero dimensions.');
    }

    const scale = Math.min(1, maxWidth / origW, maxHeight / origH);
    const w = Math.max(1, Math.round(origW * scale));
    const h = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);

    return {
      image: {
        width: w,
        height: h,
        rgba: new Uint8ClampedArray(imgData.data),
        label: file.name,
      },
      originalWidth: origW,
      originalHeight: origH,
      resized: scale < 1,
      notice:
        scale < 1
          ? `Resized from ${origW}×${origH} to ${w}×${h} px within processing budget.`
          : undefined,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Resamples an immutable ImageBufferData to fit within targetMaxW x targetMaxH
 * (e.g., 64x64 for bit-level BPSK/QPSK channel simulation).
 */
export function resizeImageBuffer(
  source: ImageBufferData,
  targetMaxW: number,
  targetMaxH: number,
): ImageBufferData {
  const scale = Math.min(1, targetMaxW / source.width, targetMaxH / source.height);
  const w = Math.max(2, Math.round(source.width * scale));
  const h = Math.max(2, Math.round(source.height * scale));
  if (w === source.width && h === source.height) {
    return { ...source, rgba: source.rgba.slice() };
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = source.width;
  srcCanvas.height = source.height;
  const sCtx = srcCanvas.getContext('2d');
  if (!sCtx) return { ...source, rgba: source.rgba.slice() };
  sCtx.putImageData(new ImageData(new Uint8ClampedArray(source.rgba), source.width, source.height), 0, 0);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = w;
  dstCanvas.height = h;
  const dCtx = dstCanvas.getContext('2d');
  if (!dCtx) return { ...source, rgba: source.rgba.slice() };
  dCtx.imageSmoothingEnabled = true;
  dCtx.drawImage(srcCanvas, 0, 0, w, h);
  const out = dCtx.getImageData(0, 0, w, h);

  return {
    width: w,
    height: h,
    rgba: new Uint8ClampedArray(out.data),
    label: source.label,
  };
}

/**
 * Extracts frames from an uploaded MP4/WebM video file up to 10s, 15 FPS (max 150 frames),
 * and scales to fit targetMaxW x targetMaxH (bounded by 320x240).
 */
export async function extractVideoFramesFromFile(
  file: File,
  fps = 10,
  targetMaxW: number = MEDIA_LIMITS.video.transmissionWidth,
  targetMaxH: number = MEDIA_LIMITS.video.transmissionHeight,
  maxFramesCap = 45,
): Promise<{ frames: VideoFrameData[]; fps: number; notice?: string }> {
  if (file.size === 0) throw new Error('Uploaded video file is empty.');
  if (file.size > MEDIA_LIMITS.video.maxBytes) {
    throw new Error(
      `Video file exceeds ${formatBytes(MEDIA_LIMITS.video.maxBytes)} limit (got ${formatBytes(file.size)}).`,
    );
  }
  const validMime = MEDIA_LIMITS.video.acceptedMimeTypes.some(
    (mime) => file.type === mime || file.type.startsWith(`${mime};`),
  );
  const validExt = hasExtension(file.name, ['.mp4', '.webm']);
  if (!validMime && !(file.type === '' && validExt)) {
    throw new Error('Unsupported video format. Please upload MP4 or WebM.');
  }

  const clampedFps = Math.min(MEDIA_LIMITS.video.maxFps, Math.max(1, fps));
  const clampedMaxFrames = Math.min(MEDIA_LIMITS.video.maxFrames, Math.max(2, maxFramesCap));
  const clampedMaxW = Math.min(MEDIA_LIMITS.video.maxWidth, Math.max(16, targetMaxW));
  const clampedMaxH = Math.min(MEDIA_LIMITS.video.maxHeight, Math.max(16, targetMaxH));

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    video.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error(`Unable to decode video "${file.name}".`));
      };
      const cleanup = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
      };
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onError);
    });

    if (video.videoWidth <= 0 || video.videoHeight <= 0) {
      throw new Error('Video contains invalid zero dimensions.');
    }
    const duration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : clampedMaxFrames / clampedFps;

    const usedDuration = Math.min(MEDIA_LIMITS.video.maxDurationSec, duration);
    const numFrames = Math.min(clampedMaxFrames, Math.max(2, Math.floor(usedDuration * clampedFps)));

    const scale = Math.min(1, clampedMaxW / video.videoWidth, clampedMaxH / video.videoHeight);
    const w = Math.max(16, Math.round(video.videoWidth * scale));
    const h = Math.max(16, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const frames: VideoFrameData[] = [];
    for (let f = 0; f < numFrames; f++) {
      const targetTime = Math.min(usedDuration - 0.01, f / clampedFps);
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          cleanup();
          reject(new Error('Video frame seek timed out.'));
        }, 4000);
        const onSeeked = () => {
          cleanup();
          resolve();
        };
        const cleanup = () => {
          window.clearTimeout(timer);
          video.removeEventListener('seeked', onSeeked);
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = Math.max(0, targetTime);
      });

      ctx.drawImage(video, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      frames.push({
        frameIndex: f,
        timestampSec: targetTime,
        width: w,
        height: h,
        rgba: new Uint8ClampedArray(data.data),
      });
    }

    const notice =
      duration > MEDIA_LIMITS.video.maxDurationSec
        ? `Extracted ${frames.length} frames from first ${MEDIA_LIMITS.video.maxDurationSec}s at ${w}×${h} px.`
        : `Extracted ${frames.length} frames at ${clampedFps} FPS (${w}×${h} px).`;

    return { frames, fps: clampedFps, notice };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function canvasRgbaToPngBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
