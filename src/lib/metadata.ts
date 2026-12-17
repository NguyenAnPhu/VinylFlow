import { LyricLine } from "@/types/music";

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function parseFilenameMeta(filename: string): {
  title: string;
  artist: string;
} {
  const base = filename.replace(/\.[^/.]+$/, "").trim();
  const sepIndex = base.indexOf(" - ");
  if (sepIndex > 0) {
    return {
      artist: base.slice(0, sepIndex).trim(),
      title: base.slice(sepIndex + 3).trim(),
    };
  }
  return {
    title: base || "Bài hát chưa đặt tên",
    artist: "Nghệ sĩ chưa rõ",
  };
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const encoding = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (encoding === 0) {
      return new TextDecoder("latin1").decode(payload).replace(/\0/g, "").trim();
    }
    if (encoding === 1 || encoding === 2) {
      return new TextDecoder("utf-16").decode(payload).replace(/\0/g, "").trim();
    }
    return new TextDecoder("utf-8").decode(payload).replace(/\0/g, "").trim();
  } catch {
    return "";
  }
}

export async function extractAudioMetadata(file: File): Promise<{
  title: string;
  artist: string;
  coverUrl?: string;
  duration: number;
}> {
  const fallback = parseFilenameMeta(file.name);
  let title = fallback.title;
  let artist = fallback.artist;
  let coverUrl: string | undefined;

  // Read first 512KB to parse ID3v2 tags quickly
  try {
    const slice = file.slice(0, 512 * 1024);
    const buffer = await slice.arrayBuffer();
    const view = new Uint8Array(buffer);

    if (
      view.length > 10 &&
      view[0] === 0x49 &&
      view[1] === 0x44 &&
      view[2] === 0x33
    ) {
      const version = view[3];
      const tagSize =
        ((view[6] & 0x7f) << 21) |
        ((view[7] & 0x7f) << 14) |
        ((view[8] & 0x7f) << 7) |
        (view[9] & 0x7f);

      let offset = 10;
      const limit = Math.min(view.length, 10 + tagSize);

      while (offset + 10 < limit) {
        const frameId = String.fromCharCode(
          view[offset],
          view[offset + 1],
          view[offset + 2],
          view[offset + 3]
        );
        if (frameId === "\0\0\0\0" || !/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          version === 4
            ? ((view[offset + 4] & 0x7f) << 21) |
              ((view[offset + 5] & 0x7f) << 14) |
              ((view[offset + 6] & 0x7f) << 7) |
              (view[offset + 7] & 0x7f)
            : (view[offset + 4] << 24) |
              (view[offset + 5] << 16) |
              (view[offset + 6] << 8) |
              view[offset + 7];

        offset += 10;
        if (frameSize <= 0 || offset + frameSize > limit) break;

        const frameData = view.slice(offset, offset + frameSize);

        if (frameId === "TIT2") {
          const parsed = decodeTextFrame(frameData);
          if (parsed) title = parsed;
        } else if (frameId === "TPE1") {
          const parsed = decodeTextFrame(frameData);
          if (parsed) artist = parsed;
        } else if (frameId === "APIC" && !coverUrl) {
          const encoding = frameData[0];
          let pos = 1;
          while (pos < frameData.length && frameData[pos] !== 0) pos++;
          const mime =
            new TextDecoder("latin1").decode(frameData.slice(1, pos)) ||
            "image/jpeg";
          pos += 2; // skip null + picture type byte
          if (encoding === 1 || encoding === 2) {
            while (
              pos + 1 < frameData.length &&
              !(frameData[pos] === 0 && frameData[pos + 1] === 0)
            ) {
              pos += 2;
            }
            pos += 2;
          } else {
            while (pos < frameData.length && frameData[pos] !== 0) pos++;
            pos += 1;
          }
          if (pos < frameData.length) {
            const imgBytes = frameData.slice(pos);
            const blob = new Blob([imgBytes], { type: mime });
            coverUrl = await blobToDataUrl(blob);
          }
        }

        offset += frameSize;
      }
    }
  } catch {
    // Fallback to filename metadata
  }

  const duration = await getAudioDuration(file);
  return { title, artist, coverUrl, duration };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function getAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => URL.revokeObjectURL(url);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export async function extractDominantColor(
  imageUrl?: string
): Promise<string> {
  const defaultColor = "#e89c46";
  if (!imageUrl || typeof window === "undefined") return defaultColor;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(defaultColor);
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          if (lum > 30 && lum < 225) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
          }
        }
        if (count === 0) return resolve(defaultColor);
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        resolve(`rgb(${r}, ${g}, ${b})`);
      } catch {
        resolve(defaultColor);
      }
    };
    img.onerror = () => resolve(defaultColor);
    img.src = imageUrl;
  });
}

export function parseLyrics(raw?: string): LyricLine[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const lrcRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const parsed: LyricLine[] = [];
  let hasTimestamps = false;

  for (const line of lines) {
    const matches = [...line.matchAll(lrcRegex)];
    const text = line.replace(lrcRegex, "").trim();
    if (matches.length > 0) {
      hasTimestamps = true;
      for (const m of matches) {
        const mins = parseInt(m[1], 10);
        const secs = parseInt(m[2], 10);
        const ms = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) : 0;
        const time = mins * 60 + secs + ms / 1000;
        if (text) parsed.push({ time, text });
      }
    } else if (text && !/^\[[a-z]+:.*\]$/i.test(line.trim())) {
      parsed.push({ time: -1, text });
    }
  }

  if (hasTimestamps) {
    return parsed
      .filter((l) => l.time >= 0)
      .sort((a, b) => a.time - b.time);
  }
  return parsed;
}
