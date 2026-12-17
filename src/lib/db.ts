import { Album, PlayerSettings, Track } from "@/types/music";

const DB_NAME = "vinylflow-music-db";
const DB_VERSION = 1;
const TRACKS_STORE = "tracks";
const BLOBS_STORE = "blobs";
const ALBUMS_STORE = "albums";
const SETTINGS_KEY = "vinylflow-settings-v1";

export const DEFAULT_ALBUM_ID = "album-library";
export const FAVORITES_ALBUM_ID = "smart-favorites";
export const RECENT_ALBUM_ID = "smart-recent";

export const DEFAULT_SETTINGS: PlayerSettings = {
  volume: 0.8,
  muted: false,
  repeatMode: "all",
  shuffle: false,
  eqPreset: "flat",
  crossfade: false,
  activeAlbumId: DEFAULT_ALBUM_ID,
  recentTrackIds: [],
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(BLOBS_STORE)) {
        db.createObjectStore(BLOBS_STORE);
      }
      if (!db.objectStoreNames.contains(ALBUMS_STORE)) {
        db.createObjectStore(ALBUMS_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise<T>(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = fn(tx);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLibrary(): Promise<{
  tracks: Track[];
  albums: Album[];
}> {
  const db = await openDB();
  const [tracks, albums] = await Promise.all([
    txPromise<Track[]>(db, [TRACKS_STORE], "readonly", (tx) =>
      tx.objectStore(TRACKS_STORE).getAll()
    ),
    txPromise<Album[]>(db, [ALBUMS_STORE], "readonly", (tx) =>
      tx.objectStore(ALBUMS_STORE).getAll()
    ),
  ]);

  // Load blobs and create object URLs for local tracks
  const hydratedTracks = await Promise.all(
    tracks.map(async (track) => {
      if (track.hasLocalBlob) {
        try {
          const blob = await txPromise<Blob | undefined>(
            db,
            [BLOBS_STORE],
            "readonly",
            (tx) => tx.objectStore(BLOBS_STORE).get(track.id)
          );
          if (blob) {
            return { ...track, objectUrl: URL.createObjectURL(blob) };
          }
        } catch {
          // Ignore missing blob
        }
      }
      return track;
    })
  );

  let finalAlbums = albums.sort((a, b) => a.createdAt - b.createdAt);
  if (finalAlbums.length === 0) {
    const defaultAlbum: Album = {
      id: DEFAULT_ALBUM_ID,
      name: "Bộ sưu tập của tôi",
      description: "Tất cả bài hát bạn đã thêm hoặc tải lên",
      trackIds: hydratedTracks.map((t) => t.id),
      createdAt: Date.now(),
      isDefault: true,
    };
    await saveAlbum(defaultAlbum);
    finalAlbums = [defaultAlbum];
  }

  return {
    tracks: hydratedTracks.sort((a, b) => b.addedAt - a.addedAt),
    albums: finalAlbums,
  };
}

export async function saveTrack(track: Track, blob?: Blob): Promise<void> {
  const db = await openDB();
  const { objectUrl: _omit, ...storable } = track;
  void _omit;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([TRACKS_STORE, BLOBS_STORE], "readwrite");
    tx.objectStore(TRACKS_STORE).put(storable);
    if (blob) {
      tx.objectStore(BLOBS_STORE).put(blob, track.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getTrackBlob(trackId: string): Promise<Blob | undefined> {
  const db = await openDB();
  return txPromise<Blob | undefined>(db, [BLOBS_STORE], "readonly", (tx) =>
    tx.objectStore(BLOBS_STORE).get(trackId)
  );
}

export async function deleteTrackFromDB(trackId: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([TRACKS_STORE, BLOBS_STORE], "readwrite");
    tx.objectStore(TRACKS_STORE).delete(trackId);
    tx.objectStore(BLOBS_STORE).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAlbum(album: Album): Promise<void> {
  const db = await openDB();
  await txPromise(db, [ALBUMS_STORE], "readwrite", (tx) =>
    tx.objectStore(ALBUMS_STORE).put(album)
  );
}

export async function deleteAlbumFromDB(albumId: string): Promise<void> {
  const db = await openDB();
  await txPromise(db, [ALBUMS_STORE], "readwrite", (tx) =>
    tx.objectStore(ALBUMS_STORE).delete(albumId)
  );
}

export function loadSettings(): PlayerSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PlayerSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
