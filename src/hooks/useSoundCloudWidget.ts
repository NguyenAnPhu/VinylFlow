"use client";

import { useCallback, useEffect, useRef } from "react";

interface SCWidgetInstance {
  bind: (event: string, listener: (data?: { currentPosition?: number }) => void) => void;
  unbind: (event: string) => void;
  load: (url: string, options?: Record<string, unknown>) => void;
  play: () => void;
  pause: () => void;
  seekTo: (ms: number) => void;
  setVolume: (vol: number) => void;
  getDuration: (cb: (ms: number) => void) => void;
}

declare global {
  interface Window {
    SC?: {
      Widget: ((iframe: HTMLIFrameElement) => SCWidgetInstance) & {
        Events: {
          READY: string;
          PLAY: string;
          PAUSE: string;
          FINISH: string;
          PLAY_PROGRESS: string;
        };
      };
    };
  }
}

interface UseSoundCloudWidgetOptions {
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

let scriptPromise: Promise<void> | null = null;

function loadSoundCloudApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.SC?.Widget) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://w.soundcloud.com/player/api.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export function useSoundCloudWidget({
  activeUrl,
  isActive,
  isPlaying,
  volume,
  muted,
  onDuration,
  onProgress,
  onPlayStateChange,
  onFinish,
}: UseSoundCloudWidgetOptions) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const widgetRef = useRef<SCWidgetInstance | null>(null);
  const readyRef = useRef(false);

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

  // Initialize or load new SoundCloud track into hidden iframe
  useEffect(() => {
    if (!isActive || !activeUrl) {
      readyRef.current = false;
      if (widgetRef.current) {
        try {
          widgetRef.current.pause();
        } catch {
          // ignore
        }
      }
      return;
    }

    let cancelled = false;
    readyRef.current = false;

    void loadSoundCloudApi().then(() => {
      if (cancelled || !iframeRef.current || !window.SC?.Widget) return;
      const Events = window.SC.Widget.Events;

      if (!widgetRef.current) {
        const w = window.SC.Widget(iframeRef.current);
        widgetRef.current = w;

        w.bind(Events.READY, () => {
          readyRef.current = true;
          const cb = callbacksRef.current;
          w.setVolume(cb.muted ? 0 : Math.round(cb.volume * 100));
          w.getDuration((ms) => {
            if (ms > 0) cb.onDuration(ms / 1000);
          });
          if (cb.isPlaying) {
            w.play();
          }
        });

        w.bind(Events.PLAY, () => {
          callbacksRef.current.onPlayStateChange(true);
          w.getDuration((ms) => {
            if (ms > 0) callbacksRef.current.onDuration(ms / 1000);
          });
        });

        w.bind(Events.PAUSE, () => {
          callbacksRef.current.onPlayStateChange(false);
        });

        w.bind(Events.PLAY_PROGRESS, (data) => {
          if (data?.currentPosition !== undefined) {
            callbacksRef.current.onProgress(data.currentPosition / 1000);
          }
        });

        w.bind(Events.FINISH, () => {
          callbacksRef.current.onFinish();
        });
      } else {
        widgetRef.current.load(activeUrl, {
          auto_play: callbacksRef.current.isPlaying,
          callback: () => {
            readyRef.current = true;
            const cb = callbacksRef.current;
            widgetRef.current?.setVolume(
              cb.muted ? 0 : Math.round(cb.volume * 100)
            );
            widgetRef.current?.getDuration((ms) => {
              if (ms > 0) cb.onDuration(ms / 1000);
            });
          },
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isActive, activeUrl]);

  // Sync volume & mute
  useEffect(() => {
    if (!isActive || !widgetRef.current || !readyRef.current) return;
    widgetRef.current.setVolume(muted ? 0 : Math.round(volume * 100));
  }, [isActive, volume, muted]);

  const scPlay = useCallback(() => {
    if (widgetRef.current && readyRef.current) {
      widgetRef.current.play();
    }
  }, []);

  const scPause = useCallback(() => {
    if (widgetRef.current && readyRef.current) {
      widgetRef.current.pause();
    }
  }, []);

  const scSeek = useCallback((seconds: number) => {
    if (widgetRef.current && readyRef.current) {
      widgetRef.current.seekTo(Math.max(0, Math.round(seconds * 1000)));
    }
  }, []);

  return {
    scIframeRef: iframeRef,
    scPlay,
    scPause,
    scSeek,
  };
}
