"use client";

import { useCallback, useEffect, useRef } from "react";

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getDuration: () => number;
  getCurrentTime: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          width?: number | string;
          height?: number | string;
          videoId?: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: {
              data: number;
              target: YTPlayerInstance;
            }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function extractYoutubeId(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("youtu.be")) {
      return parsed.pathname.slice(1).split("/")[0] || null;
    }
    if (parsed.pathname.startsWith("/shorts/")) {
      return parsed.pathname.split("/")[2] || null;
    }
    if (parsed.pathname.startsWith("/live/")) {
      return parsed.pathname.split("/")[2] || null;
    }
    return parsed.searchParams.get("v");
  } catch {
    return null;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

interface UseYouTubePlayerOptions {
  activeUrl?: string;
  isActive: boolean;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  onDuration: (seconds: number) => void;
  onProgress: (seconds: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onFinish: () => void;
}

export function useYouTubePlayer({
  activeUrl,
  isActive,
  isPlaying,
  volume,
  muted,
  onDuration,
  onProgress,
  onPlayStateChange,
  onFinish,
}: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const callbacksRef = useRef({
    onDuration,
    onProgress,
    onPlayStateChange,
    onFinish,
    isPlaying,
    volume,
    muted,
  });

  useEffect(() => {
    callbacksRef.current = {
      onDuration,
      onProgress,
      onPlayStateChange,
      onFinish,
      isPlaying,
      volume,
      muted,
    };
  }, [onDuration, onProgress, onPlayStateChange, onFinish, isPlaying, volume, muted]);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPolling = useCallback(() => {
    stopPolling();
    pollRef.current = setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        const cur = p.getCurrentTime();
        const dur = p.getDuration();
        if (Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onDuration(dur);
        }
        if (Number.isFinite(cur) && cur >= 0) {
          callbacksRef.current.onProgress(cur);
        }
      } catch {
        // Ignore transient player state errors
      }
    }, 250);
  }, [stopPolling]);

  useEffect(() => {
    const videoId = isActive ? extractYoutubeId(activeUrl) : null;
    if (!isActive || !videoId) {
      stopPolling();
      if (playerRef.current && readyRef.current) {
        try {
          playerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      return;
    }

    let cancelled = false;

    void loadYouTubeApi().then(() => {
      if (cancelled || !containerRef.current || !window.YT?.Player) return;

      if (!playerRef.current) {
        readyRef.current = false;
        playerRef.current = new window.YT.Player(containerRef.current, {
          width: 240,
          height: 240,
          videoId,
          playerVars: {
            autoplay: callbacksRef.current.isPlaying ? 1 : 0,
            controls: 0,
            disablekb: 1,
            playsinline: 1,
          },
          events: {
            onReady: (e) => {
              readyRef.current = true;
              const cb = callbacksRef.current;
              if (cb.muted) {
                e.target.mute();
              } else {
                e.target.unMute();
                e.target.setVolume(Math.round(cb.volume * 100));
              }
              const dur = e.target.getDuration();
              if (Number.isFinite(dur) && dur > 0) cb.onDuration(dur);
              if (cb.isPlaying) {
                e.target.playVideo();
              }
            },
            onStateChange: (e) => {
              const states = window.YT?.PlayerState;
              if (!states) return;
              if (e.data === states.PLAYING) {
                callbacksRef.current.onPlayStateChange(true);
                const dur = e.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) {
                  callbacksRef.current.onDuration(dur);
                }
                startPolling();
              } else if (e.data === states.PAUSED) {
                callbacksRef.current.onPlayStateChange(false);
                stopPolling();
              } else if (e.data === states.ENDED) {
                stopPolling();
                callbacksRef.current.onFinish();
              }
            },
          },
        });
      } else if (readyRef.current) {
        if (callbacksRef.current.isPlaying) {
          playerRef.current.loadVideoById(videoId);
        } else {
          playerRef.current.cueVideoById(videoId);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isActive, activeUrl, startPolling, stopPolling]);

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  // Sync volume & mute
  useEffect(() => {
    if (!isActive || !playerRef.current || !readyRef.current) return;
    try {
      if (muted) {
        playerRef.current.mute();
      } else {
        playerRef.current.unMute();
        playerRef.current.setVolume(Math.round(volume * 100));
      }
    } catch {
      // ignore
    }
  }, [isActive, volume, muted]);

  const ytPlay = useCallback(() => {
    if (playerRef.current && readyRef.current) {
      playerRef.current.playVideo();
    }
  }, []);

  const ytPause = useCallback(() => {
    if (playerRef.current && readyRef.current) {
      playerRef.current.pauseVideo();
    }
  }, []);

  const ytSeek = useCallback((seconds: number) => {
    if (playerRef.current && readyRef.current) {
      playerRef.current.seekTo(Math.max(0, seconds), true);
    }
  }, []);

  return {
    ytContainerRef: containerRef,
    ytPlay,
    ytPause,
    ytSeek,
  };
}
