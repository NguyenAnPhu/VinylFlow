"use client";

import React, { useEffect, useRef } from "react";

interface VisualizerProps {
  analyserRef: React.RefObject<AnalyserNode | null>;
  isPlaying: boolean;
  accentColor?: string;
}

export function Visualizer({
  analyserRef,
  isPlaying,
  accentColor = "rgb(232, 156, 70)",
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const barCount = 32;
    const dataArray = new Uint8Array(64);
    let phase = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = analyserRef.current;
      let hasLiveFreq = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < barCount; i++) {
          if (dataArray[i] > 2) {
            hasLiveFreq = true;
            break;
          }
        }
      }

      const gap = 3;
      const barWidth = (width - gap * (barCount - 1)) / barCount;
      phase += 0.08;

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.08;
        if (isPlaying) {
          if (hasLiveFreq) {
            ratio = Math.max(0.1, dataArray[i] / 255);
          } else {
            // Smooth ambient wave for embedded/CORS tracks
            const wave =
              Math.sin(phase + i * 0.42) * 0.35 +
              Math.cos(phase * 0.7 - i * 0.25) * 0.25 +
              0.45;
            ratio = Math.max(0.12, Math.min(0.95, wave));
          }
        }

        const barH = Math.max(3, ratio * height);
        const x = i * (barWidth + gap);
        const y = height - barH;

        ctx.fillStyle = isPlaying ? accentColor : "rgba(255,255,255,0.14)";
        ctx.globalAlpha = isPlaying ? 0.35 + ratio * 0.65 : 0.4;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [analyserRef, isPlaying, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={44}
      aria-hidden="true"
      style={{ width: "100%", maxWidth: 280, height: 44, display: "block" }}
    />
  );
}
