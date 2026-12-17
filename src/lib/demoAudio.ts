function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function createSynthBlob(
  chords: number[][],
  durationSec: number,
  tempoHz: number
): Blob {
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(totalSamples);
  const chordLen = totalSamples / chords.length;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(chords.length - 1, Math.floor(i / chordLen));
    const localT = (i % chordLen) / chordLen;
    const env = Math.sin(Math.PI * localT) * 0.85 + 0.15;

    let val = 0;
    for (const freq of chords[chordIdx]) {
      val += Math.sin(2 * Math.PI * freq * t) * 0.18;
      val += Math.sin(2 * Math.PI * freq * 2 * t) * 0.04;
    }

    // Subtle rhythmic pulse
    const pulse = 0.78 + 0.22 * Math.sin(2 * Math.PI * tempoHz * t);
    // Fade in / out
    const edgeFade = Math.min(1, t / 0.5, (durationSec - t) / 0.5);
    samples[i] = val * env * pulse * edgeFade * 0.75;
  }

  return encodeWav(samples, sampleRate);
}

function makeCoverSvg(bg1: string, bg2: string, accent: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="400" height="400" fill="url(#g)"/>
    <circle cx="200" cy="200" r="130" fill="none" stroke="${accent}" stroke-width="2" opacity="0.5"/>
    <circle cx="200" cy="200" r="90" fill="${accent}" opacity="0.18"/>
    <circle cx="200" cy="200" r="24" fill="${accent}"/>
    <text x="200" y="340" text-anchor="middle" fill="#f4f1ea" font-family="sans-serif" font-size="22" font-weight="600" letter-spacing="2">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface DemoTrackSeed {
  title: string;
  artist: string;
  duration: number;
  blob: Blob;
  coverUrl: string;
  dominantColor: string;
  lyrics: string;
}

export function generateDemoTracks(): DemoTrackSeed[] {
  const track1Blob = createSynthBlob(
    [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    16,
    1.5
  );

  const track2Blob = createSynthBlob(
    [
      [146.83, 220.0, 261.63, 349.23], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
      [164.81, 246.94, 293.66, 392.0], // Em7
      [220.0, 261.63, 329.63, 440.0], // Am
    ],
    16,
    2.0
  );

  return [
    {
      title: "Midnight Vinyl Drift",
      artist: "Analog Studio (Demo)",
      duration: 16,
      blob: track1Blob,
      coverUrl: makeCoverSvg("#2c1810", "#0f0d14", "#e89c46", "MIDNIGHT VINYL"),
      dominantColor: "rgb(232, 156, 70)",
      lyrics: `[00:00.50] Đặt kim lên rãnh đĩa than ấm áp
[00:04.00] Âm thanh mộc mạc lan tỏa trong đêm
[00:08.00] Kéo thả bài hát vào album yêu thích
[00:12.00] Thưởng thức nhịp điệu chậm rãi của riêng bạn`,
    },
    {
      title: "Rainy Café Lo-Fi",
      artist: "VinylFlow Synth (Demo)",
      duration: 16,
      blob: track2Blob,
      coverUrl: makeCoverSvg("#12263a", "#0d111a", "#5ec2b7", "RAINY CAFÉ"),
      dominantColor: "rgb(94, 194, 183)",
      lyrics: `[00:00.50] Ngoài hiên mưa rơi nhẹ trên phố
[00:04.00] Tách cà phê ấm bên máy phát nhạc
[00:08.00] Thử chuyển EQ sang chế độ Lo-Fi
[00:12.00] Hoặc bật Zen Mode để thư giãn`,
    },
  ];
}
