"use client";

import React from "react";
import styles from "./Turntable.module.css";

interface TurntableProps {
  isPlaying: boolean;
  coverUrl?: string;
  title?: string;
  accentColor?: string;
  size?: "default" | "large";
  onTogglePlay: () => void;
}

export function Turntable({
  isPlaying,
  coverUrl,
  title,
  accentColor = "rgb(232, 156, 70)",
  size = "default",
  onTogglePlay,
}: TurntableProps) {
  return (
    <div className={styles.stage}>
      <div
        className={`${styles.ambientGlow} ${isPlaying ? styles.ambientGlowActive : ""}`}
        style={{
          background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)`,
        }}
        aria-hidden="true"
      />
      <div
        className={`${styles.plinth} ${size === "large" ? styles.plinthLarge : ""}`}
      >
        <button
          type="button"
          className={styles.platter}
          onClick={onTogglePlay}
          aria-label={
            isPlaying
              ? `Tạm dừng ${title || "bài hát"}`
              : `Phát ${title || "bài hát"}`
          }
        >
          <div
            className={`${styles.vinyl} ${isPlaying ? styles.vinylSpinning : ""}`}
          >
            <div className={styles.sheen} aria-hidden="true" />
            <div className={styles.label}>
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverUrl}
                  alt={title ? `Ảnh bìa ${title}` : "Ảnh bìa đĩa nhạc"}
                  className={styles.labelImg}
                  width={120}
                  height={120}
                />
              ) : (
                <span className={styles.labelFallback}>
                  {title ? title.slice(0, 18) : "VINYL FLOW"}
                </span>
              )}
            </div>
            <div className={styles.spindle} aria-hidden="true" />
          </div>
        </button>

        <div className={styles.tonearmBase} aria-hidden="true">
          <div
            className={`${styles.tonearm} ${isPlaying ? styles.tonearmActive : ""}`}
          >
            <div className={styles.armRod} />
            <div className={styles.headshell} />
          </div>
        </div>
      </div>
    </div>
  );
}
