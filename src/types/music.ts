export type SourceType = "local" | "url" | "soundcloud" | "zingmp3" | "youtube";

export type RepeatMode = "off" | "all" | "one";

export type EqPreset = "flat" | "bass" | "vocal" | "lofi";

export interface LyricLine {
  time: number; // seconds, -1 for unsynced plain lines
  text: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  sourceType: SourceType;
  sourceUrl?: string;
  /** Stored only in memory/runtime as an ObjectURL when loaded from IndexedDB blob */
  objectUrl?: string;
  /** Stored in IndexedDB for local uploaded audio files */
  hasLocalBlob?: boolean;
  coverUrl?: string;
  duration: number; // seconds
  lyrics?: string; // raw LRC or plain text
  dominantColor?: string;
  isFavorite?: boolean;
  addedAt: number;
}

export interface Album {
  id: string;
  name: string;
  description?: string;
  coverUrl?: string;
  trackIds: string[];
  createdAt: number;
  isDefault?: boolean;
}

export interface PlayerSettings {
  volume: number;
  muted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  eqPreset: EqPreset;
  crossfade: boolean;
  activeAlbumId: string;
  lastTrackId?: string;
  lastTime?: number;
  recentTrackIds?: string[];
}

export interface ClipboardData {
  mode: "copy" | "cut";
  sourceAlbumId: string;
  trackIds: string[];
}
