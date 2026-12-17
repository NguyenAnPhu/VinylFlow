"use client";

import React from "react";
import { Track } from "@/types/music";
import { DiscIcon, FolderIcon, HeartIcon, HistoryIcon } from "./Icons";

interface AlbumCoverProps {
  tracks: Track[];
  size?: number;
  variant?: "default" | "favorites" | "recent";
}

export function AlbumCover({
  tracks,
  size = 34,
  variant = "default",
}: AlbumCoverProps) {
  const covers: string[] = [];
  for (const t of tracks) {
    if (t.coverUrl && !covers.includes(t.coverUrl)) {
      covers.push(t.coverUrl);
      if (covers.length === 4) break;
    }
  }

  const radius = size >= 48 ? 12 : 8;

  if (covers.length === 0) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background:
            variant === "favorites"
              ? "linear-gradient(135deg, rgba(244, 63, 94, 0.25), rgba(190, 18, 60, 0.2))"
              : variant === "recent"
                ? "linear-gradient(135deg, rgba(94, 194, 183, 0.25), rgba(15, 118, 110, 0.2))"
                : "rgba(255, 255, 255, 0.06)",
          border: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color:
            variant === "favorites"
              ? "#fb7185"
              : variant === "recent"
                ? "#5ec2b7"
                : "var(--text-muted)",
          flexShrink: 0,
        }}
        aria-hidden="true"
      >
        {variant === "favorites" ? (
          <HeartIcon size={Math.round(size * 0.48)} filled />
        ) : variant === "recent" ? (
          <HistoryIcon size={Math.round(size * 0.48)} />
        ) : (
          <FolderIcon size={Math.round(size * 0.48)} />
        )}
      </div>
    );
  }

  if (covers.length < 4) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          overflow: "hidden",
          border: "1px solid var(--border)",
          flexShrink: 0,
          background: "#1c1924",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-hidden="true"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={covers[0]}
          alt=""
          width={size}
          height={size}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>
    );
  }

  // 2x2 Collage when >= 4 covers
  const cell = Math.floor(size / 2);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        border: "1px solid var(--border)",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gridTemplateRows: "1fr 1fr",
        flexShrink: 0,
        background: "#1c1924",
      }}
      aria-hidden="true"
    >
      {covers.map((src, idx) =>
        src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={idx}
            src={src}
            alt=""
            width={cell}
            height={cell}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <DiscIcon key={idx} size={cell} />
        )
      )}
    </div>
  );
}
