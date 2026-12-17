"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_ALBUM_ID,
  DEFAULT_SETTINGS,
  FAVORITES_ALBUM_ID,
  RECENT_ALBUM_ID,
  deleteAlbumFromDB,
  deleteTrackFromDB,
  getTrackBlob,
  loadLibrary,
  loadSettings,
  saveAlbum,
  saveSettings,
  saveTrack,
} from "@/lib/db";
import { generateDemoTracks } from "@/lib/demoAudio";
import {
  extractAudioMetadata,
  extractDominantColor,
  formatTime,
} from "@/lib/metadata";
import { SleepTimerMode, useAudioPlayer } from "@/hooks/useAudioPlayer";
import {
  Album,
  EqPreset,
  PlayerSettings,
  RepeatMode,
  Track,
} from "@/types/music";
import { AddToAlbumModal } from "./AddToAlbumModal";
import { EmbedPlayer } from "./EmbedPlayer";
import { AlbumCover } from "./AlbumCover";
import {
  ChevronUpIcon,
  CloseIcon,
  DiscIcon,
  DownloadIcon,
  EditIcon,
  GripIcon,
  HeartIcon,
  LinkIcon,
  MaximizeIcon,
  MuteIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  QueueIcon,
  RepeatIcon,
  SearchIcon,
  ShuffleIcon,
  SlidersIcon,
  SparklesIcon,
  TimerIcon,
  TrashIcon,
  UndoIcon,
  UploadIcon,
  VolumeIcon,
} from "./Icons";
import { LyricsPanel } from "./LyricsPanel";
import { TrackEditorModal } from "./TrackEditorModal";
import { Turntable } from "./Turntable";
import { Visualizer } from "./Visualizer";
import styles from "./MusicWorkspace.module.css";

interface UndoSnapshot {
  label: string;
  albums: Album[];
  tracks: Track[];
}

export function MusicWorkspace() {
  const [isLoading, setIsLoading] = useState(true);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [settings, setSettings] = useState<PlayerSettings>(DEFAULT_SETTINGS);

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>([]);

  // UI states
  const [linkInput, setLinkInput] = useState("");
  const [isResolvingLink, setIsResolvingLink] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);
  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [showAddToAlbum, setShowAddToAlbum] = useState(false);
  const [isFetchingLyrics, setIsFetchingLyrics] = useState(false);

  const [trackDropTarget, setTrackDropTarget] = useState<{
    id: string;
    pos: "before" | "after";
  } | null>(null);
  const [queueDragIdx, setQueueDragIdx] = useState<number | null>(null);
  const [queueDropTarget, setQueueDropTarget] = useState<{
    idx: number;
    pos: "before" | "after";
  } | null>(null);

  const [showNewAlbum, setShowNewAlbum] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState("");
  const [renamingAlbumId, setRenamingAlbumId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [dragOverAlbumId, setDragOverAlbumId] = useState<string | null>(null);
  const [isFileDropActive, setIsFileDropActive] = useState(false);
  const [draggingTrackIds, setDraggingTrackIds] = useState<string[]>([]);

  const [stageTab, setStageTab] = useState<"lyrics" | "queue" | "audio">("lyrics");
  const [zenMode, setZenMode] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Initial load from IndexedDB + localStorage
  useEffect(() => {
    let active = true;
    const savedSettings = loadSettings();

    loadLibrary()
      .then(({ tracks: loadedTracks, albums: loadedAlbums }) => {
        if (!active) return;
        setTracks(loadedTracks);
        setAlbums(loadedAlbums);

        const isSmart =
          savedSettings.activeAlbumId === FAVORITES_ALBUM_ID ||
          savedSettings.activeAlbumId === RECENT_ALBUM_ID;
        const validAlbum =
          isSmart ||
          loadedAlbums.some((a) => a.id === savedSettings.activeAlbumId);
        setSettings(
          !validAlbum && loadedAlbums[0]
            ? { ...savedSettings, activeAlbumId: loadedAlbums[0].id }
            : savedSettings
        );
        if (
          savedSettings.lastTrackId &&
          loadedTracks.some((t) => t.id === savedSettings.lastTrackId)
        ) {
          setCurrentTrackId(savedSettings.lastTrackId);
        } else if (loadedTracks[0]) {
          setCurrentTrackId(loadedTracks[0].id);
        }
      })
      .catch(() => {
        showToast("Không thể tải thư viện nhạc cục bộ.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  // Persist settings
  useEffect(() => {
    if (isLoading) return;
    saveSettings({
      ...settings,
      lastTrackId: currentTrackId || undefined,
    });
  }, [settings, currentTrackId, isLoading]);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const isFavoritesView = settings.activeAlbumId === FAVORITES_ALBUM_ID;
  const isRecentView = settings.activeAlbumId === RECENT_ALBUM_ID;
  const isSmartView = isFavoritesView || isRecentView;

  const favoriteTracks = useMemo(
    () => tracks.filter((t) => t.isFavorite),
    [tracks]
  );

  const recentTracks = useMemo(
    () =>
      (settings.recentTrackIds || [])
        .map((id) => trackMap.get(id))
        .filter((t): t is Track => Boolean(t)),
    [settings.recentTrackIds, trackMap]
  );

  const activeAlbum = useMemo(
    () =>
      isSmartView
        ? null
        : albums.find((a) => a.id === settings.activeAlbumId) ||
          albums[0] ||
          null,
    [albums, settings.activeAlbumId, isSmartView]
  );

  const albumTracks = useMemo(() => {
    const baseList = isFavoritesView
      ? favoriteTracks
      : isRecentView
        ? recentTracks
        : activeAlbum
          ? activeAlbum.trackIds
              .map((id) => trackMap.get(id))
              .filter((t): t is Track => Boolean(t))
          : [];

    if (!searchQuery.trim()) return baseList;
    const q = searchQuery.toLowerCase().trim();
    return baseList.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.sourceType.toLowerCase().includes(q)
    );
  }, [
    isFavoritesView,
    isRecentView,
    favoriteTracks,
    recentTracks,
    activeAlbum,
    trackMap,
    searchQuery,
  ]);

  const currentTrack = useMemo(
    () => (currentTrackId ? trackMap.get(currentTrackId) || null : null),
    [currentTrackId, trackMap]
  );

  const recordPlayHistory = useCallback((trackId: string) => {
    setSettings((prev) => {
      const existing = prev.recentTrackIds || [];
      if (existing[0] === trackId) return prev;
      const next = [trackId, ...existing.filter((id) => id !== trackId)].slice(
        0,
        30
      );
      return { ...prev, recentTrackIds: next };
    });
  }, []);

  const handleNextTrack = useCallback(() => {
    if (queueIds.length > 0) {
      const [nextId, ...rest] = queueIds;
      setQueueIds(rest);
      setCurrentTrackId(nextId);
      recordPlayHistory(nextId);
      return;
    }
    const pool = albumTracks.length > 0 ? albumTracks : tracks;
    if (pool.length === 0) return;

    if (settings.shuffle && pool.length > 1) {
      const candidates = pool.filter((t) => t.id !== currentTrackId);
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        setCurrentTrackId(pick.id);
        recordPlayHistory(pick.id);
      }
      return;
    }

    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx + 1;
    if (nextIdx < pool.length) {
      const nextId = pool[nextIdx].id;
      setCurrentTrackId(nextId);
      recordPlayHistory(nextId);
    } else if (settings.repeatMode === "all") {
      const firstId = pool[0].id;
      setCurrentTrackId(firstId);
      recordPlayHistory(firstId);
    }
  }, [
    queueIds,
    albumTracks,
    tracks,
    settings.shuffle,
    settings.repeatMode,
    currentTrackId,
    recordPlayHistory,
  ]);

  const handlePrevTrack = useCallback(() => {
    const pool = albumTracks.length > 0 ? albumTracks : tracks;
    if (pool.length === 0) return;
    const idx = pool.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? pool.length - 1 : idx - 1;
    const prevId = pool[prevIdx].id;
    setCurrentTrackId(prevId);
    recordPlayHistory(prevId);
  }, [albumTracks, tracks, currentTrackId, recordPlayHistory]);

  const handleTimePersist = useCallback((trackId: string, time: number) => {
    setSettings((prev) => ({
      ...prev,
      lastTrackId: trackId,
      lastTime: time,
    }));
  }, []);

  const toggleFavorite = useCallback(
    async (trackId: string) => {
      const target = trackMap.get(trackId);
      if (!target) return;
      const updated: Track = { ...target, isFavorite: !target.isFavorite };
      await saveTrack(updated);
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? updated : t))
      );
      showToast(
        updated.isFavorite
          ? `Đã thêm "${updated.title}" vào Yêu thích.`
          : `Đã bỏ "${updated.title}" khỏi Yêu thích.`
      );
    },
    [trackMap, showToast]
  );

  const {
    audioRef,
    scIframeRef,
    ytContainerRef,
    isSoundCloud,
    analyserRef,
    isPlaying,
    currentTime,
    duration,
    sleepTimer,
    setSleepTimer,
    sleepRemainingSec,
    togglePlay,
    playImmediately,
    seek,
  } = useAudioPlayer({
    tracks,
    currentTrack,
    volume: settings.volume,
    muted: settings.muted,
    repeatMode: settings.repeatMode,
    shuffle: settings.shuffle,
    eqPreset: settings.eqPreset,
    crossfade: settings.crossfade,
    onSelectTrack: setCurrentTrackId,
    onNextTrack: handleNextTrack,
    onPrevTrack: handlePrevTrack,
    onTimePersist: handleTimePersist,
    onError: showToast,
  });

  const handleTogglePlay = useCallback(async () => {
    if (!isPlaying && currentTrackId) {
      recordPlayHistory(currentTrackId);
    }
    await togglePlay();
  }, [isPlaying, currentTrackId, recordPlayHistory, togglePlay]);

  const handlePlayTrack = useCallback(
    (trackId: string) => {
      setCurrentTrackId(trackId);
      recordPlayHistory(trackId);
      void playImmediately();
    },
    [recordPlayHistory, playImmediately]
  );

  // Add tracks helper
  const addTrackToAlbum = useCallback(
    async (newTrack: Track, blob?: Blob, targetAlbumId?: string) => {
      const albumId = targetAlbumId || activeAlbum?.id || DEFAULT_ALBUM_ID;
      await saveTrack(newTrack, blob);
      setTracks((prev) => [newTrack, ...prev]);
      setAlbums((prev) =>
        prev.map((alb) => {
          if (alb.id !== albumId) return alb;
          const updated: Album = {
            ...alb,
            trackIds: [newTrack.id, ...alb.trackIds],
          };
          void saveAlbum(updated);
          return updated;
        })
      );
      if (!currentTrackId) {
        setCurrentTrackId(newTrack.id);
      }
    },
    [activeAlbum?.id, currentTrackId]
  );

  // Paste / Download link handler
  const resolveAndAddLink = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const url = rawUrl.trim();
      if (!url) return false;

      setIsResolvingLink(true);
      try {
        const res = await fetch("/api/resolve-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "Không thể thêm liên kết này.");
          return false;
        }

        // For direct audio URLs, download into local Blob in IndexedDB so playback, EQ, and seek work offline
        if (data.sourceType === "url") {
          try {
            const dlRes = await fetch("/api/download-audio", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url }),
            });
            if (dlRes.ok) {
              const blob = await dlRes.blob();
              const ext = blob.type.includes("wav")
                ? "wav"
                : blob.type.includes("ogg")
                  ? "ogg"
                  : "mp3";
              const file = new File([blob], `${data.title || "track"}.${ext}`, {
                type: blob.type || "audio/mpeg",
              });
              const meta = await extractAudioMetadata(file);
              const dominantColor = await extractDominantColor(meta.coverUrl);
              const objectUrl = URL.createObjectURL(blob);
              const localTrack: Track = {
                id: `trk-${crypto.randomUUID()}`,
                title: meta.title || data.title,
                artist: meta.artist !== "Nghệ sĩ chưa rõ" ? meta.artist : data.artist,
                sourceType: "local",
                hasLocalBlob: true,
                objectUrl,
                coverUrl: meta.coverUrl,
                duration: meta.duration,
                dominantColor,
                addedAt: Date.now(),
              };
              await addTrackToAlbum(localTrack, blob);
              setCurrentTrackId(localTrack.id);
              showToast(`Đã tải về và lưu "${localTrack.title}" vào album.`);
              return true;
            }
          } catch {
            // Fallback to direct URL stream below
          }
        }

        const dominantColor = await extractDominantColor(data.coverUrl);
        const track: Track = {
          id: `trk-${crypto.randomUUID()}`,
          title: data.title,
          artist: data.artist,
          sourceType: data.sourceType,
          sourceUrl: data.sourceUrl,
          coverUrl: data.coverUrl,
          duration: 0,
          dominantColor,
          addedAt: Date.now(),
        };

        await addTrackToAlbum(track);
        setCurrentTrackId(track.id);
        showToast(data.note || `Đã thêm "${track.title}" vào album hiện tại.`);
        return true;
      } catch {
        showToast("Lỗi kết nối khi phân tích liên kết.");
        return false;
      } finally {
        setIsResolvingLink(false);
      }
    },
    [addTrackToAlbum, showToast]
  );

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isResolvingLink) return;
    const ok = await resolveAndAddLink(linkInput);
    if (ok) setLinkInput("");
  };

  // Local file upload handler
  const handleFilesUpload = useCallback(
    async (files: FileList | File[]) => {
      const audioFiles = Array.from(files).filter((f) =>
        f.type.startsWith("audio/") ||
        /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name)
      );
      if (audioFiles.length === 0) {
        showToast("Vui lòng chọn tệp âm thanh (.mp3, .wav, .ogg, .m4a...).");
        return;
      }

      let addedCount = 0;
      let firstNewId: string | null = null;
      for (const file of audioFiles) {
        const meta = await extractAudioMetadata(file);
        const dominantColor = await extractDominantColor(meta.coverUrl);
        const objectUrl = URL.createObjectURL(file);
        const track: Track = {
          id: `trk-${crypto.randomUUID()}`,
          title: meta.title,
          artist: meta.artist,
          sourceType: "local",
          hasLocalBlob: true,
          objectUrl,
          coverUrl: meta.coverUrl,
          duration: meta.duration,
          dominantColor,
          addedAt: Date.now() + addedCount,
        };
        await addTrackToAlbum(track, file);
        if (!firstNewId) firstNewId = track.id;
        addedCount++;
      }

      if (firstNewId && !currentTrackId) {
        setCurrentTrackId(firstNewId);
      }
      showToast(`Đã tải lên ${addedCount} bài hát vào album.`);
    },
    [addTrackToAlbum, currentTrackId, showToast]
  );

  // Demo tracks generator
  const handleCreateDemoTracks = async () => {
    const demos = generateDemoTracks();
    let firstId: string | null = null;
    for (const demo of demos) {
      const objectUrl = URL.createObjectURL(demo.blob);
      const track: Track = {
        id: `trk-${crypto.randomUUID()}`,
        title: demo.title,
        artist: demo.artist,
        sourceType: "local",
        hasLocalBlob: true,
        objectUrl,
        coverUrl: demo.coverUrl,
        duration: demo.duration,
        lyrics: demo.lyrics,
        dominantColor: demo.dominantColor,
        addedAt: Date.now(),
      };
      await addTrackToAlbum(track, demo.blob);
      if (!firstId) firstId = track.id;
    }
    if (firstId) setCurrentTrackId(firstId);
    showToast("Đã tạo 2 bài nhạc mẫu kèm lời .lrc để bạn trải nghiệm!");
  };

  // Album CRUD
  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAlbumName.trim();
    if (!name) return;
    const newAlbum: Album = {
      id: `alb-${crypto.randomUUID()}`,
      name,
      trackIds: [],
      createdAt: Date.now(),
    };
    await saveAlbum(newAlbum);
    setAlbums((prev) => [...prev, newAlbum]);
    setSettings((prev) => ({ ...prev, activeAlbumId: newAlbum.id }));
    setNewAlbumName("");
    setShowNewAlbum(false);
    showToast(`Đã tạo album "${name}".`);
  };

  const handleRenameAlbum = async (albumId: string) => {
    const name = renameValue.trim();
    setRenamingAlbumId(null);
    if (!name) return;
    setAlbums((prev) =>
      prev.map((a) => {
        if (a.id !== albumId) return a;
        const updated = { ...a, name };
        void saveAlbum(updated);
        return updated;
      })
    );
  };

  const handleDeleteAlbum = async (album: Album) => {
    if (album.isDefault) {
      showToast("Không thể xóa album mặc định.");
      return;
    }
    setUndoSnapshot({
      label: `Đã xóa album "${album.name}"`,
      albums,
      tracks,
    });
    await deleteAlbumFromDB(album.id);
    setAlbums((prev) => prev.filter((a) => a.id !== album.id));
    if (settings.activeAlbumId === album.id) {
      setSettings((prev) => ({ ...prev, activeAlbumId: DEFAULT_ALBUM_ID }));
    }
    showToast(`Đã xóa album "${album.name}".`);
  };

  // Move or Copy tracks between albums
  const transferTracks = useCallback(
    async (
      trackIds: string[],
      sourceAlbumId: string,
      targetAlbumId: string,
      mode: "move" | "copy"
    ) => {
      if (trackIds.length === 0) return;
      if (sourceAlbumId === targetAlbumId && mode === "move") return;

      setUndoSnapshot({
        label:
          mode === "copy"
            ? `Sao chép ${trackIds.length} bài`
            : `Di chuyển ${trackIds.length} bài`,
        albums,
        tracks,
      });

      setAlbums((prev) =>
        prev.map((alb) => {
          let nextIds = alb.trackIds;
          if (mode === "move" && alb.id === sourceAlbumId) {
            nextIds = nextIds.filter((id) => !trackIds.includes(id));
          }
          if (alb.id === targetAlbumId) {
            const additions = trackIds.filter((id) => !nextIds.includes(id));
            nextIds = [...nextIds, ...additions];
          }
          if (nextIds !== alb.trackIds) {
            const updated = { ...alb, trackIds: nextIds };
            void saveAlbum(updated);
            return updated;
          }
          return alb;
        })
      );

      const targetName =
        albums.find((a) => a.id === targetAlbumId)?.name || "album";
      showToast(
        mode === "copy"
          ? `Đã sao chép ${trackIds.length} bài vào "${targetName}".`
          : `Đã chuyển ${trackIds.length} bài sang "${targetName}".`
      );
    },
    [albums, tracks, showToast]
  );

  const handleAddExistingToAlbum = useCallback(
    async (trackIdsToAdd: string[]) => {
      if (!activeAlbum || trackIdsToAdd.length === 0) return;
      setAlbums((prev) =>
        prev.map((alb) => {
          if (alb.id !== activeAlbum.id) return alb;
          const additions = trackIdsToAdd.filter(
            (id) => !alb.trackIds.includes(id)
          );
          if (additions.length === 0) return alb;
          const updated = {
            ...alb,
            trackIds: [...additions, ...alb.trackIds],
          };
          void saveAlbum(updated);
          return updated;
        })
      );
      showToast(
        `Đã thêm ${trackIdsToAdd.length} bài vào "${activeAlbum.name}".`
      );
    },
    [activeAlbum, showToast]
  );

  const handleDeleteSelected = useCallback(
    async (idsToRemove?: string[]) => {
      const targets = idsToRemove || selectedIds;
      if (targets.length === 0) return;

      if (isFavoritesView) {
        for (const tid of targets) {
          const t = trackMap.get(tid);
          if (t?.isFavorite) {
            const updated = { ...t, isFavorite: false };
            await saveTrack(updated);
          }
        }
        setTracks((prev) =>
          prev.map((t) =>
            targets.includes(t.id) ? { ...t, isFavorite: false } : t
          )
        );
        setSelectedIds([]);
        showToast(`Đã bỏ ${targets.length} bài khỏi Yêu thích.`);
        return;
      }

      if (isRecentView) {
        setSettings((prev) => ({
          ...prev,
          recentTrackIds: (prev.recentTrackIds || []).filter(
            (id) => !targets.includes(id)
          ),
        }));
        setSelectedIds([]);
        showToast(`Đã xóa ${targets.length} bài khỏi lịch sử nghe gần đây.`);
        return;
      }

      if (!activeAlbum) return;

      setUndoSnapshot({
        label: `Đã xóa ${targets.length} bài khỏi album`,
        albums,
        tracks,
      });

      const nextAlbums = albums.map((alb) => {
        if (alb.id !== activeAlbum.id) return alb;
        const updated = {
          ...alb,
          trackIds: alb.trackIds.filter((id) => !targets.includes(id)),
        };
        void saveAlbum(updated);
        return updated;
      });
      setAlbums(nextAlbums);

      // Remove from tracks store if not referenced by any remaining album
      for (const tid of targets) {
        const stillUsed = nextAlbums.some((a) => a.trackIds.includes(tid));
        if (!stillUsed) {
          void deleteTrackFromDB(tid);
          setTracks((prev) => prev.filter((t) => t.id !== tid));
          if (currentTrackId === tid) {
            setCurrentTrackId(null);
          }
        }
      }

      setSelectedIds([]);
      setIsDeleteMode(false);
      showToast(`Đã xóa ${targets.length} bài khỏi "${activeAlbum.name}".`);
    },
    [
      activeAlbum,
      isFavoritesView,
      isRecentView,
      selectedIds,
      albums,
      tracks,
      trackMap,
      currentTrackId,
      showToast,
    ]
  );

  const handleUndo = async () => {
    if (!undoSnapshot) return;
    for (const alb of undoSnapshot.albums) {
      await saveAlbum(alb);
    }
    for (const trk of undoSnapshot.tracks) {
      await saveTrack(trk);
    }
    setAlbums(undoSnapshot.albums);
    setTracks(undoSnapshot.tracks);
    setUndoSnapshot(null);
    showToast("Đã hoàn tác thao tác vừa rồi.");
  };

  // Multi-select click
  const handleTrackSelect = (
    e: React.MouseEvent,
    trackId: string
  ) => {
    if (e.shiftKey && lastSelectedId) {
      const ids = albumTracks.map((t) => t.id);
      const start = ids.indexOf(lastSelectedId);
      const end = ids.indexOf(trackId);
      if (start !== -1 && end !== -1) {
        const [min, max] = start < end ? [start, end] : [end, start];
        setSelectedIds(ids.slice(min, max + 1));
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      setSelectedIds((prev) =>
        prev.includes(trackId)
          ? prev.filter((id) => id !== trackId)
          : [...prev, trackId]
      );
      setLastSelectedId(trackId);
      return;
    }
    setSelectedIds((prev) =>
      prev.length === 1 && prev[0] === trackId ? [] : [trackId]
    );
    setLastSelectedId(trackId);
  };

  // Reorder tracks inside active album via drag & drop
  const handleReorderTrack = (
    targetTrackId: string,
    pos: "before" | "after"
  ) => {
    if (!activeAlbum || draggingTrackIds.length === 0) return;
    if (draggingTrackIds.includes(targetTrackId)) {
      setDraggingTrackIds([]);
      setTrackDropTarget(null);
      return;
    }

    setAlbums((prev) =>
      prev.map((alb) => {
        if (alb.id !== activeAlbum.id) return alb;
        const filtered = alb.trackIds.filter(
          (id) => !draggingTrackIds.includes(id)
        );
        const targetIdx = filtered.indexOf(targetTrackId);
        if (targetIdx === -1) return alb;
        const insertIdx = pos === "after" ? targetIdx + 1 : targetIdx;
        filtered.splice(insertIdx, 0, ...draggingTrackIds);
        const updated = { ...alb, trackIds: filtered };
        void saveAlbum(updated);
        return updated;
      })
    );
    setDraggingTrackIds([]);
    setTrackDropTarget(null);
  };

  const moveQueueItemUp = (idx: number) => {
    if (idx <= 0) return;
    setQueueIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(idx - 1, 0, item);
      return next;
    });
  };

  const reorderQueueItem = (
    fromIdx: number,
    toIdx: number,
    pos: "before" | "after"
  ) => {
    if (fromIdx === toIdx) return;
    setQueueIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      let insertIdx = toIdx;
      if (fromIdx < toIdx) insertIdx -= 1;
      if (pos === "after") insertIdx += 1;
      insertIdx = Math.max(0, Math.min(next.length, insertIdx));
      next.splice(insertIdx, 0, moved);
      return next;
    });
  };

  const handleAutoFetchLyrics = useCallback(
    async (targetTrack?: Track | null) => {
      const trk = targetTrack || currentTrack;
      if (!trk || isFetchingLyrics) return;
      setIsFetchingLyrics(true);
      try {
        const res = await fetch("/api/lyrics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trk.title,
            artist: trk.artist,
            duration: trk.duration || duration || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.lyrics) {
          showToast(data.error || "Chưa tìm thấy lời cho bài hát này.");
          return;
        }
        const updated: Track = { ...trk, lyrics: data.lyrics };
        await saveTrack(updated);
        setTracks((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        showToast(
          data.synced
            ? `Đã tải lời đồng bộ (.lrc) cho "${trk.title}".`
            : `Đã tải lời bài hát cho "${trk.title}".`
        );
      } catch {
        showToast("Không thể kết nối kho lời bài hát.");
      } finally {
        setIsFetchingLyrics(false);
      }
    },
    [currentTrack, duration, isFetchingLyrics, showToast]
  );

  const handleDownloadTrack = useCallback(
    async (track: Track) => {
      if (track.sourceType === "soundcloud" || track.sourceType === "youtube") {
        showToast(
          "Nhạc phát qua trình nhúng SoundCloud/YouTube không hỗ trợ tải file trực tiếp. Chỉ tải được file nhạc đã tải lên hoặc URL audio trực tiếp."
        );
        return;
      }

      try {
        let blob: Blob | undefined;
        if (track.sourceType === "local") {
          blob = await getTrackBlob(track.id);
          if (!blob && track.objectUrl) {
            const res = await fetch(track.objectUrl);
            if (res.ok) blob = await res.blob();
          }
        } else if (track.sourceUrl) {
          const res = await fetch("/api/download-audio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: track.sourceUrl }),
          });
          if (res.ok) blob = await res.blob();
        }

        if (!blob) {
          showToast("Không tìm thấy dữ liệu tệp âm thanh để tải xuống.");
          return;
        }

        const mime = blob.type.toLowerCase();
        const ext = mime.includes("wav")
          ? "wav"
          : mime.includes("ogg")
            ? "ogg"
            : mime.includes("flac")
              ? "flac"
              : mime.includes("mp4") || mime.includes("m4a")
                ? "m4a"
                : "mp3";
        const safeName = `${track.title}${
          track.artist && track.artist !== "Nghệ sĩ chưa rõ"
            ? ` - ${track.artist}`
            : ""
        }`
          .replace(/[\\/:*?"<>|]/g, "_")
          .trim();

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${safeName || "track"}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Đang tải xuống "${track.title}.${ext}"...`);
      } catch {
        showToast("Không thể tải tệp âm thanh xuống máy.");
      }
    },
    [showToast]
  );

  const handleSaveEditedTrack = async (updated: Track, newAudioFile?: File) => {
    let finalTrack = updated;
    let blob: Blob | undefined;

    if (newAudioFile) {
      const meta = await extractAudioMetadata(newAudioFile);
      blob = newAudioFile;
      finalTrack = {
        ...updated,
        sourceType: "local",
        hasLocalBlob: true,
        objectUrl: URL.createObjectURL(newAudioFile),
        duration: meta.duration || updated.duration,
      };
    }

    finalTrack.dominantColor = await extractDominantColor(finalTrack.coverUrl);
    await saveTrack(finalTrack, blob);
    setTracks((prev) =>
      prev.map((t) => (t.id === finalTrack.id ? finalTrack : t))
    );
    setEditingTrack(null);
    showToast(`Đã cập nhật "${finalTrack.title}".`);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || editingTrack) return;

      if (e.code === "Space") {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        seek(currentTime + 5);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        seek(currentTime - 5);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        setSettings((p) => ({ ...p, volume: Math.min(1, p.volume + 0.1) }));
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        setSettings((p) => ({ ...p, volume: Math.max(0, p.volume - 0.1) }));
      } else if (e.key.toLowerCase() === "m") {
        setSettings((p) => ({ ...p, muted: !p.muted }));
      } else if (e.key === "Escape" && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleTogglePlay,
    seek,
    currentTime,
    editingTrack,
    zenMode,
  ]);

  const cycleRepeat = () => {
    const order: RepeatMode[] = ["off", "all", "one"];
    const next = order[(order.indexOf(settings.repeatMode) + 1) % order.length];
    setSettings((p) => ({ ...p, repeatMode: next }));
  };

  const accentColor = currentTrack?.dominantColor || "rgb(232, 156, 70)";

  return (
    <div className={styles.appShell}>
      <audio ref={audioRef} preload="metadata" />
      <iframe
        ref={scIframeRef}
        title="SoundCloud Audio Engine"
        allow="autoplay; encrypted-media"
        src={
          isSoundCloud && currentTrack?.sourceUrl
            ? `https://w.soundcloud.com/player/?url=${encodeURIComponent(
                currentTrack.sourceUrl
              )}&auto_play=false`
            : "about:blank"
        }
        style={{
          position: "fixed",
          left: "-9999px",
          top: 0,
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
          border: "none",
        }}
        aria-hidden="true"
      />
      <div
        style={{
          position: "fixed",
          left: "-9999px",
          top: 0,
          width: 240,
          height: 240,
          opacity: 0,
          pointerEvents: "none",
        }}
        aria-hidden="true"
      >
        <div ref={ytContainerRef} />
      </div>
      <div
        className={styles.ambientBackdrop}
        style={{
          background: `radial-gradient(circle at 75% 25%, ${accentColor}, transparent 55%)`,
        }}
        aria-hidden="true"
      />

      {/* Top Header */}
      <header className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.brandIcon}>
            <DiscIcon size={20} />
          </div>
          <span>VinylFlow</span>
        </div>

        <form className={styles.linkForm} onSubmit={handleLinkSubmit}>
          <div className={styles.linkInputWrap}>
            <LinkIcon size={16} className={styles.linkIcon} />
            <input
              type="url"
              aria-label="Dán link SoundCloud, YouTube hoặc URL file nhạc"
              placeholder="Dán link SoundCloud, YouTube hoặc .mp3..."
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              className={styles.linkInput}
            />
          </div>
          <button
            type="submit"
            disabled={isResolvingLink || !linkInput.trim()}
            className={styles.primaryBtn}
          >
            <PlusIcon size={16} />
            {isResolvingLink ? "Đang lưu..." : "Thêm link"}
          </button>
        </form>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            onChange={(e) => {
              if (e.target.files) void handleFilesUpload(e.target.files);
              e.target.value = "";
            }}
            style={{ display: "none" }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={styles.secondaryBtn}
          >
            <UploadIcon size={16} /> Tải nhạc lên
          </button>
          <button
            type="button"
            onClick={() => setZenMode(true)}
            className={styles.secondaryBtn}
            aria-label="Mở chế độ tập trung Zen Mode"
            title="Zen Mode (Toàn màn hình)"
          >
            <MaximizeIcon size={16} />
          </button>
        </div>
      </header>

      {/* Main 3-column studio */}
      <main className={styles.workspace}>
        {/* Left: Albums Sidebar */}
        <aside className={styles.panel} aria-label="Danh sách album">
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Album nhạc</h2>
            <button
              type="button"
              onClick={() => setShowNewAlbum((s) => !s)}
              className={styles.iconBtn}
              aria-label="Tạo album mới"
              title="Tạo album mới"
            >
              <PlusIcon size={18} />
            </button>
          </div>

          {showNewAlbum && (
            <form onSubmit={handleCreateAlbum} className={styles.newAlbumForm}>
              <input
                type="text"
                placeholder="Tên album mới..."
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                autoFocus
                className={styles.smallInput}
                aria-label="Tên album mới"
              />
              <button type="submit" className={styles.primaryBtn}>
                Tạo
              </button>
            </form>
          )}

          <ul className={styles.albumList}>
            {albums.map((alb) => {
              const isActive = alb.id === activeAlbum?.id;
              const isDropOver = dragOverAlbumId === alb.id;
              const albTracks = alb.trackIds
                .map((id) => trackMap.get(id))
                .filter((t): t is Track => Boolean(t));
              return (
                <li
                  key={alb.id}
                  className={`${styles.albumItem} ${
                    isActive ? styles.albumItemActive : ""
                  } ${isDropOver ? styles.albumDropOver : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverAlbumId(alb.id);
                  }}
                  onDragLeave={() => setDragOverAlbumId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverAlbumId(null);
                    const ids = draggingTrackIds.length
                      ? draggingTrackIds
                      : selectedIds;
                    if (ids.length > 0 && activeAlbum) {
                      const mode = e.altKey ? "copy" : "move";
                      void transferTracks(ids, activeAlbum.id, alb.id, mode);
                      setDraggingTrackIds([]);
                    }
                  }}
                >
                  {renamingAlbumId === alb.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRenameAlbum(alb.id);
                      }}
                      style={{ display: "flex", gap: "0.3rem", flex: 1 }}
                    >
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => void handleRenameAlbum(alb.id)}
                        autoFocus
                        className={styles.smallInput}
                        aria-label="Đổi tên album"
                      />
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={styles.albumSelectBtn}
                        onClick={() => {
                          setSettings((p) => ({ ...p, activeAlbumId: alb.id }));
                          setSelectedIds([]);
                        }}
                      >
                        <AlbumCover tracks={albTracks} size={30} />
                        <span className={styles.albumName}>{alb.name}</span>
                        <span className={styles.albumCount}>
                          {alb.trackIds.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={`Đổi tên album ${alb.name}`}
                        onClick={() => {
                          setRenamingAlbumId(alb.id);
                          setRenameValue(alb.name);
                        }}
                      >
                        <EditIcon size={14} />
                      </button>
                      {!alb.isDefault && (
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Xóa album ${alb.name}`}
                          onClick={() => void handleDeleteAlbum(alb)}
                        >
                          <TrashIcon size={14} />
                        </button>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          <h3 className={styles.smartSectionTitle}>Danh sách thông minh</h3>
          <ul className={styles.albumList}>
            <li
              className={`${styles.albumItem} ${
                isFavoritesView ? styles.albumItemActive : ""
              } ${dragOverAlbumId === FAVORITES_ALBUM_ID ? styles.albumDropOver : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverAlbumId(FAVORITES_ALBUM_ID);
              }}
              onDragLeave={() => setDragOverAlbumId(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverAlbumId(null);
                const ids = draggingTrackIds.length
                  ? draggingTrackIds
                  : selectedIds;
                for (const id of ids) {
                  const t = trackMap.get(id);
                  if (t && !t.isFavorite) void toggleFavorite(id);
                }
                setDraggingTrackIds([]);
              }}
            >
              <button
                type="button"
                className={styles.albumSelectBtn}
                onClick={() => {
                  setSettings((p) => ({
                    ...p,
                    activeAlbumId: FAVORITES_ALBUM_ID,
                  }));
                  setSelectedIds([]);
                }}
              >
                <AlbumCover
                  tracks={favoriteTracks}
                  size={30}
                  variant="favorites"
                />
                <span className={styles.albumName}>Yêu thích</span>
                <span className={styles.albumCount}>
                  {favoriteTracks.length}
                </span>
              </button>
            </li>
            <li
              className={`${styles.albumItem} ${
                isRecentView ? styles.albumItemActive : ""
              }`}
            >
              <button
                type="button"
                className={styles.albumSelectBtn}
                onClick={() => {
                  setSettings((p) => ({
                    ...p,
                    activeAlbumId: RECENT_ALBUM_ID,
                  }));
                  setSelectedIds([]);
                }}
              >
                <AlbumCover
                  tracks={recentTracks}
                  size={30}
                  variant="recent"
                />
                <span className={styles.albumName}>Nghe gần đây</span>
                <span className={styles.albumCount}>{recentTracks.length}</span>
              </button>
            </li>
          </ul>
        </aside>

        {/* Center: Track List & Dropzone */}
        <section className={styles.panel} aria-label="Danh sách bài hát">
          <div className={styles.trackHeader}>
            <div className={styles.albumHeadingRow}>
              <AlbumCover
                tracks={albumTracks}
                size={52}
                variant={
                  isFavoritesView
                    ? "favorites"
                    : isRecentView
                      ? "recent"
                      : "default"
                }
              />
              <div>
                <h1 className={styles.albumHeading}>
                  {isFavoritesView
                    ? "Bài hát yêu thích"
                    : isRecentView
                      ? "Nghe gần đây"
                      : activeAlbum?.name || "Thư viện nhạc"}
                </h1>
                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  {albumTracks.length} bài hát
                </p>
              </div>
            </div>
            <div className={styles.searchWrap}>
              <SearchIcon size={15} className={styles.searchIcon} />
              <input
                type="search"
                aria-label="Tìm bài hát trong album"
                placeholder="Tìm bài hát, nghệ sĩ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.searchInput}
              />
            </div>
          </div>

          {/* Album Actions Toolbar */}
          <div className={styles.toolbar}>
            {!isSmartView && activeAlbum && (
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnAccent}`}
                onClick={() => setShowAddToAlbum(true)}
              >
                <PlusIcon size={14} /> Thêm nhạc
              </button>
            )}
            {!isDeleteMode ? (
              <button
                type="button"
                className={styles.toolBtn}
                disabled={albumTracks.length === 0}
                onClick={() => {
                  setIsDeleteMode(true);
                  setSelectedIds([]);
                }}
              >
                <TrashIcon size={14} /> Chọn xóa
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.toolBtn}
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.length === albumTracks.length
                        ? []
                        : albumTracks.map((t) => t.id)
                    )
                  }
                  disabled={albumTracks.length === 0}
                >
                  {selectedIds.length === albumTracks.length &&
                  albumTracks.length > 0
                    ? "Bỏ chọn"
                    : "Chọn tất cả"}
                </button>
                <button
                  type="button"
                  className={`${styles.toolBtn} ${styles.toolBtnAccent}`}
                  disabled={selectedIds.length === 0}
                  onClick={() => void handleDeleteSelected()}
                >
                  <TrashIcon size={14} /> Xóa ({selectedIds.length})
                </button>
                <button
                  type="button"
                  className={styles.toolBtn}
                  onClick={() => {
                    setIsDeleteMode(false);
                    setSelectedIds([]);
                  }}
                >
                  Hủy
                </button>
              </>
            )}
            {undoSnapshot && (
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnAccent}`}
                onClick={() => void handleUndo()}
                style={{ marginLeft: "auto" }}
              >
                <UndoIcon size={14} /> Hoàn tác
              </button>
            )}
          </div>

          <div
            className={`${styles.dropzone} ${
              isFileDropActive ? styles.dropzoneActive : ""
            }`}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) {
                e.preventDefault();
                setIsFileDropActive(true);
              }
            }}
            onDragLeave={() => setIsFileDropActive(false)}
            onDrop={(e) => {
              if (e.dataTransfer.files?.length > 0) {
                e.preventDefault();
                setIsFileDropActive(false);
                void handleFilesUpload(e.dataTransfer.files);
              }
            }}
          >
            {isLoading ? (
              <div className={styles.emptyState} role="status" aria-busy="true">
                <p>Đang tải thư viện nhạc của bạn...</p>
              </div>
            ) : albumTracks.length === 0 ? (
              <div className={styles.emptyState}>
                <DiscIcon size={40} />
                <p>
                  {searchQuery
                    ? `Không tìm thấy bài hát nào khớp "${searchQuery}".`
                    : "Album này chưa có bài hát. Dán link SoundCloud/Zing MP3, kéo thả file nhạc từ máy vào đây, hoặc tạo nhạc mẫu để thử ngay."}
                </p>
                {!searchQuery && (
                  <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", justifyContent: "center" }}>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => void handleCreateDemoTracks()}
                    >
                      <SparklesIcon size={16} /> Tạo 2 bài nhạc mẫu
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UploadIcon size={16} /> Chọn file từ máy
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <ul className={styles.trackList}>
                {albumTracks.map((track) => {
                  const isCurrent = track.id === currentTrackId;
                  const isSelected = isDeleteMode && selectedIds.includes(track.id);
                  const isDragging = draggingTrackIds.includes(track.id);
                  const dropPos =
                    trackDropTarget?.id === track.id ? trackDropTarget.pos : null;
                  const badgeClass =
                    track.sourceType === "soundcloud"
                      ? styles.badgeSoundcloud
                      : track.sourceType === "zingmp3"
                        ? styles.badgeZing
                        : track.sourceType === "local"
                          ? styles.badgeLocal
                          : "";

                  return (
                    <li
                      key={track.id}
                      draggable={!isDeleteMode}
                      onDragStart={(e) => {
                        if (isDeleteMode) return;
                        setDraggingTrackIds([track.id]);
                        e.dataTransfer.effectAllowed = "copyMove";
                      }}
                      onDragEnd={() => {
                        setDraggingTrackIds([]);
                        setTrackDropTarget(null);
                      }}
                      onDragOver={(e) => {
                        if (draggingTrackIds.length > 0) {
                          e.preventDefault();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pos =
                            e.clientY < rect.top + rect.height / 2
                              ? "before"
                              : "after";
                          setTrackDropTarget({ id: track.id, pos });
                        }
                      }}
                      onDragLeave={() => {
                        if (trackDropTarget?.id === track.id) {
                          setTrackDropTarget(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (draggingTrackIds.length > 0) {
                          e.preventDefault();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pos =
                            e.clientY < rect.top + rect.height / 2
                              ? "before"
                              : "after";
                          handleReorderTrack(track.id, pos);
                        }
                      }}
                      className={`${styles.trackRow} ${
                        isDeleteMode ? styles.trackRowDeleteMode : ""
                      } ${isCurrent ? styles.trackRowPlaying : ""} ${
                        isSelected ? styles.trackRowSelected : ""
                      } ${isDragging ? styles.trackRowDragging : ""} ${
                        dropPos === "before" ? styles.dropBefore : ""
                      } ${dropPos === "after" ? styles.dropAfter : ""}`}
                    >
                      <span
                        className={styles.dragHandle}
                        title="Kéo để sắp xếp hoặc thả sang album khác"
                        aria-hidden="true"
                      >
                        <GripIcon size={15} />
                      </span>

                      {isDeleteMode && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`Chọn ${track.title}`}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(track.id)
                                ? prev.filter((id) => id !== track.id)
                                : [...prev, track.id]
                            )
                          }
                          style={{ accentColor: "var(--accent)", cursor: "pointer" }}
                        />
                      )}

                      <button
                        type="button"
                        className={styles.trackThumbBtn}
                        onClick={() => {
                          if (isDeleteMode) {
                            setSelectedIds((prev) =>
                              prev.includes(track.id)
                                ? prev.filter((id) => id !== track.id)
                                : [...prev, track.id]
                            );
                            return;
                          }
                          if (isCurrent) {
                            void handleTogglePlay();
                          } else {
                            handlePlayTrack(track.id);
                          }
                        }}
                        aria-label={
                          isCurrent && isPlaying
                            ? `Tạm dừng ${track.title}`
                            : `Phát ${track.title}`
                        }
                      >
                        {track.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={track.coverUrl}
                            alt=""
                            className={styles.trackThumbImg}
                            width={42}
                            height={42}
                          />
                        ) : (
                          <DiscIcon size={20} />
                        )}
                      </button>

                      <div
                        className={styles.trackMeta}
                        onClick={(e) => {
                          if (isDeleteMode) {
                            handleTrackSelect(e, track.id);
                            return;
                          }
                          if (isCurrent) {
                            void handleTogglePlay();
                          } else {
                            handlePlayTrack(track.id);
                          }
                        }}
                      >
                        <span className={styles.trackTitle}>{track.title}</span>
                        <span className={styles.trackSub}>
                          <span className={`${styles.badge} ${badgeClass}`}>
                            {track.sourceType}
                          </span>
                          <span>{track.artist}</span>
                        </span>
                      </div>

                      <span className={styles.duration}>
                        {track.duration > 0 ? formatTime(track.duration) : "--:--"}
                      </span>

                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${
                            track.isFavorite ? styles.heartBtnActive : ""
                          }`}
                          aria-label={
                            track.isFavorite
                              ? `Bỏ thích ${track.title}`
                              : `Yêu thích ${track.title}`
                          }
                          aria-pressed={Boolean(track.isFavorite)}
                          title="Yêu thích"
                          onClick={() => void toggleFavorite(track.id)}
                        >
                          <HeartIcon
                            size={15}
                            filled={Boolean(track.isFavorite)}
                          />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Thêm ${track.title} vào hàng đợi`}
                          title="Thêm vào hàng đợi"
                          onClick={() => {
                            setQueueIds((q) => [...q, track.id]);
                            showToast(`Đã thêm "${track.title}" vào hàng đợi.`);
                          }}
                        >
                          <QueueIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Tải xuống ${track.title}`}
                          title="Tải nhạc về máy"
                          onClick={() => void handleDownloadTrack(track)}
                        >
                          <DownloadIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Sửa thông tin ${track.title}`}
                          title="Sửa thông tin & Lời bài hát"
                          onClick={() => setEditingTrack(track)}
                        >
                          <EditIcon size={15} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Xóa ${track.title} khỏi album`}
                          title="Xóa khỏi album"
                          onClick={() => void handleDeleteSelected([track.id])}
                        >
                          <TrashIcon size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right: Turntable Stage, Visualizer, Lyrics/Queue/EQ */}
        <aside
          className={`${styles.panel} ${styles.stagePanel}`}
          aria-label="Máy phát nhạc đĩa xoay"
        >
            <Turntable
              isPlaying={isPlaying}
              coverUrl={currentTrack?.coverUrl}
              title={currentTrack?.title}
              accentColor={accentColor}
              onTogglePlay={() => void handleTogglePlay()}
            />

          <Visualizer
            analyserRef={analyserRef}
            isPlaying={isPlaying}
            accentColor={accentColor}
          />

          <div className={styles.nowPlayingMeta}>
            <div className={styles.nowTitle}>
              {currentTrack ? currentTrack.title : "Chưa chọn bài hát"}
            </div>
            <div className={styles.nowArtist}>
              {currentTrack
                ? currentTrack.artist
                : "Chọn một bài hoặc dán link để bắt đầu"}
            </div>
          </div>

          {currentTrack && (
            <EmbedPlayer track={currentTrack} isPlaying={isPlaying} />
          )}

          <div className={styles.tabBar} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={stageTab === "lyrics"}
              className={`${styles.tabBtn} ${
                stageTab === "lyrics" ? styles.tabBtnActive : ""
              }`}
              onClick={() => setStageTab("lyrics")}
            >
              Lời bài hát
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageTab === "queue"}
              className={`${styles.tabBtn} ${
                stageTab === "queue" ? styles.tabBtnActive : ""
              }`}
              onClick={() => setStageTab("queue")}
            >
              Hàng đợi ({queueIds.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageTab === "audio"}
              className={`${styles.tabBtn} ${
                stageTab === "audio" ? styles.tabBtnActive : ""
              }`}
              onClick={() => setStageTab("audio")}
            >
              EQ & Hẹn giờ
            </button>
          </div>

          <div className={styles.tabContent}>
            {stageTab === "lyrics" && (
              <LyricsPanel
                rawLyrics={currentTrack?.lyrics}
                currentTime={currentTime}
                hasTrack={Boolean(currentTrack)}
                isFetching={isFetchingLyrics}
                onSeek={seek}
                onEditLyrics={() => {
                  if (currentTrack) setEditingTrack(currentTrack);
                }}
                onAutoFetchLyrics={() => void handleAutoFetchLyrics(currentTrack)}
              />
            )}

            {stageTab === "queue" && (
              <div
                style={{ maxHeight: 220, overflowY: "auto", overflowX: "hidden" }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setQueueDropTarget(null);
                  }
                }}
              >
                {queueIds.length === 0 ? (
                  <p
                    style={{
                      fontSize: "0.82rem",
                      color: "var(--text-muted)",
                      textAlign: "center",
                      padding: "1rem 0",
                    }}
                  >
                    Hàng đợi trống. Bấm biểu tượng hàng đợi ở mỗi bài để thêm.
                  </p>
                ) : (
                  <ul className={styles.albumList}>
                    {queueIds.map((qid, idx) => {
                      const qt = trackMap.get(qid);
                      if (!qt) return null;
                      const isQDragging = queueDragIdx === idx;
                      const qDropPos =
                        queueDropTarget?.idx === idx
                          ? queueDropTarget.pos
                          : null;
                      return (
                        <li
                          key={`${qid}-${idx}`}
                          draggable
                          onDragStart={(e) => {
                            setQueueDragIdx(idx);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setQueueDragIdx(null);
                            setQueueDropTarget(null);
                          }}
                          onDragOver={(e) => {
                            if (queueDragIdx !== null) {
                              e.preventDefault();
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              setQueueDropTarget({ idx, pos });
                            }
                          }}
                          onDrop={(e) => {
                            if (queueDragIdx !== null) {
                              e.preventDefault();
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              reorderQueueItem(queueDragIdx, idx, pos);
                              setQueueDragIdx(null);
                              setQueueDropTarget(null);
                            }
                          }}
                          className={`${styles.albumItem} ${
                            isQDragging ? styles.trackRowDragging : ""
                          } ${qDropPos === "before" ? styles.dropBefore : ""} ${
                            qDropPos === "after" ? styles.dropAfter : ""
                          }`}
                          style={{ justifyContent: "space-between", gap: "0.35rem" }}
                        >
                          <span
                            className={styles.dragHandle}
                            title="Kéo để đổi thứ tự trong hàng đợi"
                            aria-hidden="true"
                          >
                            <GripIcon size={14} />
                          </span>
                          <button
                            type="button"
                            className={styles.albumSelectBtn}
                            onClick={() => {
                              handlePlayTrack(qt.id);
                              setQueueIds((prev) =>
                                prev.filter((_, i) => i !== idx)
                              );
                            }}
                          >
                            <span className={styles.albumCount}>{idx + 1}.</span>
                            <span className={styles.albumName}>{qt.title}</span>
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            disabled={idx === 0}
                            aria-label={`Đưa ${qt.title} lên trên`}
                            title="Đưa lên trên"
                            onClick={() => moveQueueItemUp(idx)}
                          >
                            <ChevronUpIcon size={14} />
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label={`Xóa ${qt.title} khỏi hàng đợi`}
                            onClick={() =>
                              setQueueIds((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <CloseIcon size={14} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {stageTab === "audio" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", fontSize: "0.82rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--text-muted)", marginBottom: "0.4rem" }}>
                    <SlidersIcon size={14} /> Bộ lọc âm thanh (EQ)
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                    {(
                      [
                        ["flat", "Mặc định"],
                        ["bass", "Bass Boost"],
                        ["vocal", "Vocal"],
                        ["lofi", "Lo-Fi"],
                      ] as [EqPreset, string][]
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setSettings((p) => ({ ...p, eqPreset: key }))
                        }
                        className={`${styles.toolBtn} ${
                          settings.eqPreset === key ? styles.toolBtnAccent : ""
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--text-muted)", marginBottom: "0.4rem" }}>
                    <TimerIcon size={14} /> Hẹn giờ tắt nhạc
                    {sleepRemainingSec !== null && (
                      <span style={{ color: "var(--accent)", marginLeft: "auto" }}>
                        Còn {formatTime(sleepRemainingSec)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                    {(
                      [
                        ["off", "Tắt"],
                        ["15", "15 phút"],
                        ["30", "30 phút"],
                        ["60", "60 phút"],
                        ["end", "Hết bài"],
                      ] as [SleepTimerMode, string][]
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSleepTimer(mode)}
                        className={`${styles.toolBtn} ${
                          sleepTimer === mode ? styles.toolBtnAccent : ""
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={settings.crossfade}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, crossfade: e.target.checked }))
                    }
                    style={{ accentColor: "var(--accent)" }}
                  />
                  Chuyển bài mượt (Crossfade nhẹ)
                </label>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Bottom Persistent Player Bar */}
      <footer className={styles.playerBar} aria-label="Thanh điều khiển phát nhạc">
        <div className={styles.playerBarInfo}>
          <div className={styles.trackThumbBtn} style={{ cursor: "default" }}>
            {currentTrack?.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentTrack.coverUrl}
                alt=""
                className={styles.trackThumbImg}
                width={42}
                height={42}
              />
            ) : (
              <DiscIcon size={20} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className={styles.trackTitle}>
              {currentTrack ? currentTrack.title : "Chưa có bài hát"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {currentTrack ? currentTrack.artist : "VinylFlow Studio"}
            </div>
          </div>
          {currentTrack && (
            <>
              <button
                type="button"
                className={`${styles.iconBtn} ${
                  currentTrack.isFavorite ? styles.heartBtnActive : ""
                }`}
                aria-label={
                  currentTrack.isFavorite
                    ? `Bỏ thích ${currentTrack.title}`
                    : `Yêu thích ${currentTrack.title}`
                }
                onClick={() => void toggleFavorite(currentTrack.id)}
              >
                <HeartIcon size={16} filled={Boolean(currentTrack.isFavorite)} />
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Tải xuống ${currentTrack.title}`}
                title="Tải nhạc về máy"
                onClick={() => void handleDownloadTrack(currentTrack)}
              >
                <DownloadIcon size={16} />
              </button>
            </>
          )}
        </div>

        <div className={styles.playerControlsCol}>
          <div className={styles.transportBtns}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() =>
                setSettings((p) => ({ ...p, shuffle: !p.shuffle }))
              }
              aria-label="Phát ngẫu nhiên"
              aria-pressed={settings.shuffle}
              style={{
                color: settings.shuffle ? "var(--accent)" : undefined,
              }}
            >
              <ShuffleIcon size={17} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handlePrevTrack}
              aria-label="Bài trước"
            >
              <PrevIcon size={20} />
            </button>
            <button
              type="button"
              className={styles.playCircleBtn}
              onClick={() => void handleTogglePlay()}
              aria-label={isPlaying ? "Tạm dừng" : "Phát nhạc"}
            >
              {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleNextTrack}
              aria-label="Bài tiếp theo"
            >
              <NextIcon size={20} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={cycleRepeat}
              aria-label={`Chế độ lặp: ${settings.repeatMode}`}
              title={`Lặp: ${settings.repeatMode}`}
              style={{
                color:
                  settings.repeatMode !== "off" ? "var(--accent)" : undefined,
                position: "relative",
              }}
            >
              <RepeatIcon size={17} />
              {settings.repeatMode === "one" && (
                <span
                  style={{
                    position: "absolute",
                    fontSize: "0.55rem",
                    fontWeight: 800,
                    top: 1,
                    right: 0,
                  }}
                >
                  1
                </span>
              )}
            </button>
          </div>

          <div className={styles.seekRow}>
            <span className={styles.duration}>{formatTime(currentTime)}</span>
            <input
              type="range"
              aria-label="Thanh tua thời gian phát"
              min={0}
              max={duration || 100}
              step={0.1}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => seek(parseFloat(e.target.value))}
              className={styles.rangeInput}
            />
            <span className={styles.duration}>{formatTime(duration)}</span>
          </div>
        </div>

        <div className={styles.volumeCol}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setSettings((p) => ({ ...p, muted: !p.muted }))}
            aria-label={settings.muted ? "Bật âm thanh" : "Tắt tiếng"}
          >
            {settings.muted || settings.volume === 0 ? (
              <MuteIcon size={18} />
            ) : (
              <VolumeIcon size={18} />
            )}
          </button>
          <input
            type="range"
            aria-label="Điều chỉnh âm lượng"
            min={0}
            max={1}
            step={0.01}
            value={settings.muted ? 0 : settings.volume}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                muted: false,
                volume: parseFloat(e.target.value),
              }))
            }
            className={styles.rangeInput}
            style={{ maxWidth: 110 }}
          />
        </div>
      </footer>

      {/* Zen Mode Fullscreen Overlay */}
      {zenMode && (
        <div className={styles.zenOverlay} role="dialog" aria-label="Chế độ Zen Mode">
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className={styles.secondaryBtn}
            style={{ position: "fixed", top: "1.25rem", right: "1.25rem", zIndex: 55 }}
          >
            <CloseIcon size={16} /> Thoát Zen Mode
          </button>

          <div className={styles.zenInner}>
            <Turntable
              isPlaying={isPlaying}
              coverUrl={currentTrack?.coverUrl}
              title={currentTrack?.title}
              accentColor={accentColor}
              size="large"
              onTogglePlay={() => void handleTogglePlay()}
            />

            <Visualizer
              analyserRef={analyserRef}
              isPlaying={isPlaying}
              accentColor={accentColor}
            />

            <div style={{ textAlign: "center", maxWidth: 520 }}>
              <h2 style={{ fontSize: "1.5rem", fontWeight: 700 }}>
                {currentTrack?.title || "VinylFlow Zen"}
              </h2>
              <p style={{ color: "var(--text-muted)", marginTop: "0.25rem" }}>
                {currentTrack?.artist || "Chế độ thư giãn"}
              </p>
            </div>

            <div style={{ width: "100%", maxWidth: 520 }}>
              <LyricsPanel
                rawLyrics={currentTrack?.lyrics}
                currentTime={currentTime}
                hasTrack={Boolean(currentTrack)}
                isFetching={isFetchingLyrics}
                onSeek={seek}
                onEditLyrics={() => {
                  if (currentTrack) setEditingTrack(currentTrack);
                }}
                onAutoFetchLyrics={() => void handleAutoFetchLyrics(currentTrack)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Track Metadata & Lyrics Editor Modal */}
      {editingTrack && (
        <TrackEditorModal
          track={editingTrack}
          onSave={(updated, file) => void handleSaveEditedTrack(updated, file)}
          onClose={() => setEditingTrack(null)}
        />
      )}

      {/* Add Tracks to Album Modal */}
      {showAddToAlbum && activeAlbum && (
        <AddToAlbumModal
          albumName={activeAlbum.name}
          allTracks={tracks}
          existingTrackIds={activeAlbum.trackIds}
          onAddExisting={(ids) => void handleAddExistingToAlbum(ids)}
          onUploadFiles={(files) => void handleFilesUpload(files)}
          onAddLink={resolveAndAddLink}
          onClose={() => setShowAddToAlbum(false)}
        />
      )}

      {/* Toast Live Region */}
      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          <span>{toast}</span>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label="Đóng thông báo"
            onClick={() => setToast(null)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
