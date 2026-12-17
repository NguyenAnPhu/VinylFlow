"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EqPreset, RepeatMode, Track } from "@/types/music";
import { useSoundCloudWidget } from "./useSoundCloudWidget";
import { useYouTubePlayer } from "./useYouTubePlayer";

export type SleepTimerMode = "off" | "15" | "30" | "60" | "end";

interface UseAudioPlayerOptions {
  tracks: Track[];
  currentTrack: Track | null;
  volume: number;
  muted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  eqPreset: EqPreset;
  crossfade: boolean;
  onSelectTrack: (trackId: string) => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onTimePersist?: (trackId: string, time: number) => void;
  onError?: (message: string) => void;
}

const EQ_GAINS: Record<EqPreset, { bass: number; mid: number; treble: number }> = {
  flat: { bass: 0, mid: 0, treble: 0 },
  bass: { bass: 8, mid: -1, treble: 2 },
  vocal: { bass: -2, mid: 6, treble: 3 },
  lofi: { bass: 4, mid: 2, treble: -7 },
};

export function useAudioPlayer({
  currentTrack,
  volume,
  muted,
  repeatMode,
  eqPreset,
  crossfade,
  onNextTrack,
  onPrevTrack,
  onTimePersist,
  onError,
}: UseAudioPlayerOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const filtersRef = useRef<{
    bass: BiquadFilterNode;
    mid: BiquadFilterNode;
    treble: BiquadFilterNode;
  } | null>(null);
  const sourceAttachedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerMode>("off");
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  const isSoundCloud = currentTrack?.sourceType === "soundcloud";
  const isYouTube = currentTrack?.sourceType === "youtube";
  const isZingMp3 = currentTrack?.sourceType === "zingmp3";
  const isEmbedTrack = isSoundCloud || isYouTube || isZingMp3;
  const isUnplayableLink = false;

  // Keep latest callbacks in refs for audio event listeners
  const onNextRef = useRef(onNextTrack);
  const onPrevRef = useRef(onPrevTrack);
  const repeatRef = useRef(repeatMode);
  const sleepRef = useRef(sleepTimer);
  useEffect(() => {
    onNextRef.current = onNextTrack;
    onPrevRef.current = onPrevTrack;
    repeatRef.current = repeatMode;
    sleepRef.current = sleepTimer;
  }, [onNextTrack, onPrevTrack, repeatMode, sleepTimer]);

  const { scIframeRef, scPlay, scPause, scSeek } = useSoundCloudWidget({
    activeUrl: currentTrack?.sourceUrl,
    isActive: isSoundCloud,
    isPlaying,
    volume,
    muted,
    onDuration: setDuration,
    onProgress: setCurrentTime,
    onPlayStateChange: setIsPlaying,
    onFinish: () => {
      if (sleepRef.current === "end") {
        setSleepTimer("off");
        setSleepRemainingSec(null);
        setIsPlaying(false);
        return;
      }
      if (repeatRef.current === "one") {
        scSeek(0);
        scPlay();
        return;
      }
      onNextRef.current();
    },
  });

  const { ytContainerRef, ytPlay, ytPause, ytSeek } = useYouTubePlayer({
    activeUrl: currentTrack?.sourceUrl,
    isActive: isYouTube,
    isPlaying,
    volume,
    muted,
    onDuration: setDuration,
    onProgress: setCurrentTime,
    onPlayStateChange: setIsPlaying,
    onFinish: () => {
      if (sleepRef.current === "end") {
        setSleepTimer("off");
        setSleepRemainingSec(null);
        setIsPlaying(false);
        return;
      }
      if (repeatRef.current === "one") {
        ytSeek(0);
        ytPlay();
        return;
      }
      onNextRef.current();
    },
  });

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || sourceAttachedRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;

      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 180;

      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1200;
      mid.Q.value = 1;

      const treble = ctx.createBiquadFilter();
      treble.type = "highshelf";
      treble.frequency.value = 4500;

      source.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      filtersRef.current = { bass, mid, treble };
      sourceAttachedRef.current = true;
    } catch {
      // Fallback: plain <audio> playback without Web Audio graph
    }
  }, []);

  // Apply EQ preset changes
  useEffect(() => {
    const filters = filtersRef.current;
    if (!filters) return;
    const gains = EQ_GAINS[eqPreset];
    filters.bass.gain.value = gains.bass;
    filters.mid.gain.value = gains.mid;
    filters.treble.gain.value = gains.treble;
  }, [eqPreset]);

  // Apply volume & mute
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : Math.max(0, Math.min(1, volume));
  }, [volume, muted]);

  // Load new track source when currentTrack changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      return;
    }

    if (
      currentTrack.sourceType === "soundcloud" ||
      currentTrack.sourceType === "youtube" ||
      currentTrack.sourceType === "zingmp3"
    ) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      return;
    }

    const src =
      currentTrack.sourceType === "local"
        ? currentTrack.objectUrl
        : currentTrack.sourceUrl;

    if (!src) {
      return;
    }

    if (currentTrack.sourceType === "local") {
      ensureAudioGraph();
    }

    audio.src = src;
    audio.load();

    if (isPlaying) {
      if (audioCtxRef.current?.state === "suspended") {
        void audioCtxRef.current.resume();
      }
      if (crossfade) {
        audio.volume = 0;
      }
      audio
        .play()
        .then(() => {
          if (crossfade) {
            const targetVol = muted ? 0 : volume;
            let step = 0;
            const fade = setInterval(() => {
              step += 1;
              if (!audioRef.current || step >= 10) {
                if (audioRef.current) audioRef.current.volume = targetVol;
                clearInterval(fade);
                return;
              }
              audioRef.current.volume = (targetVol * step) / 10;
            }, 60);
          }
        })
        .catch(() => {
          setIsPlaying(false);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, currentTrack?.objectUrl, currentTrack?.sourceUrl]);

  // Attach HTMLAudioElement listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (currentTrack && onTimePersist && Math.floor(audio.currentTime) % 5 === 0) {
        onTimePersist(currentTrack.id, audio.currentTime);
      }
    };

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const handleEnded = () => {
      if (sleepRef.current === "end") {
        setSleepTimer("off");
        setSleepRemainingSec(null);
        setIsPlaying(false);
        return;
      }
      if (repeatRef.current === "one") {
        audio.currentTime = 0;
        void audio.play();
        return;
      }
      onNextRef.current();
    };

    const handleError = () => {
      if (audio.src) {
        setIsPlaying(false);
        onError?.(
          "Không thể phát nguồn âm thanh này. Hãy kiểm tra liên kết hoặc tải file trực tiếp."
        );
      }
    };

    const handleEmptied = () => {
      setCurrentTime(0);
      setDuration(currentTrack?.duration || 0);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    audio.addEventListener("emptied", handleEmptied);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("emptied", handleEmptied);
    };
  }, [currentTrack, onError, onTimePersist]);

  const updateSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepTimer(mode);
    if (mode === "off" || mode === "end") {
      setSleepRemainingSec(null);
    } else {
      setSleepRemainingSec(parseInt(mode, 10) * 60);
    }
  }, []);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepTimer === "off" || sleepTimer === "end") {
      return;
    }

    const interval = setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          audioRef.current?.pause();
          setIsPlaying(false);
          setSleepTimer("off");
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimer]);

  // Media Session API
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      artwork: currentTrack.coverUrl
        ? [{ src: currentTrack.coverUrl, sizes: "512x512", type: "image/png" }]
        : [],
    });
    navigator.mediaSession.setActionHandler("play", () => {
      void audioRef.current?.play();
      setIsPlaying(true);
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      onPrevRef.current();
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      onNextRef.current();
    });
  }, [currentTrack]);

  const togglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (isUnplayableLink) {
      onError?.(
        "Link Zing MP3 không cho phép phát luồng trực tiếp trên web. Hãy mở trang gốc hoặc đính kèm file MP3."
      );
      return;
    }
    if (isSoundCloud) {
      if (isPlaying) {
        scPause();
        setIsPlaying(false);
      } else {
        scPlay();
        setIsPlaying(true);
      }
      return;
    }
    if (isYouTube) {
      if (isPlaying) {
        ytPause();
        setIsPlaying(false);
      } else {
        ytPlay();
        setIsPlaying(true);
      }
      return;
    }
    if (isZingMp3) {
      setIsPlaying((p) => !p);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (currentTrack.sourceType === "local") {
        ensureAudioGraph();
      }
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        onError?.("Trình duyệt chặn tự động phát hoặc tệp âm thanh bị lỗi.");
      }
    }
  }, [
    currentTrack,
    ensureAudioGraph,
    isSoundCloud,
    isYouTube,
    isZingMp3,
    isPlaying,
    isUnplayableLink,
    onError,
    scPause,
    scPlay,
    ytPause,
    ytPlay,
  ]);

  const playImmediately = useCallback(async () => {
    if (isUnplayableLink) {
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    if (isSoundCloud) {
      scPlay();
      return;
    }
    if (isYouTube) {
      ytPlay();
      return;
    }
    if (isZingMp3) return;
    const audio = audioRef.current;
    if (!audio) return;
    if (audioCtxRef.current?.state === "suspended") {
      await audioCtxRef.current.resume();
    }
    try {
      await audio.play();
    } catch {
      // Handled in track change effect
    }
  }, [isSoundCloud, isYouTube, isZingMp3, isUnplayableLink, scPlay, ytPlay]);

  const seek = useCallback(
    (time: number) => {
      if (isSoundCloud) {
        const clamped = Math.max(0, Math.min(duration || 0, time));
        scSeek(clamped);
        setCurrentTime(clamped);
        return;
      }
      if (isYouTube) {
        const clamped = Math.max(0, Math.min(duration || 0, time));
        ytSeek(clamped);
        setCurrentTime(clamped);
        return;
      }
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(time)) return;
      const clamped = Math.max(0, Math.min(audio.duration || duration || 0, time));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration, isSoundCloud, isYouTube, scSeek, ytSeek]
  );

  return {
    audioRef,
    scIframeRef,
    ytContainerRef,
    isSoundCloud,
    analyserRef,
    isPlaying,
    setIsPlaying,
    currentTime,
    duration,
    sleepTimer,
    setSleepTimer: updateSleepTimer,
    sleepRemainingSec,
    isEmbedTrack,
    togglePlay,
    playImmediately,
    seek,
  };
}
