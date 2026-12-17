"use client";

import React from "react";
import { Track } from "@/types/music";
import { ExternalLinkIcon } from "./Icons";

interface EmbedPlayerProps {
  track: Track;
  isPlaying: boolean;
}

export function EmbedPlayer({ track }: EmbedPlayerProps) {
  if (track.sourceType === "soundcloud" || track.sourceType === "youtube") {
    return null;
  }

  if (track.sourceType === "zingmp3" && track.sourceUrl) {
    return (
      <div
        style={{
          marginTop: "0.5rem",
          padding: "0.75rem 0.9rem",
          borderRadius: "12px",
          background: "rgba(232, 156, 70, 0.08)",
          border: "1px solid rgba(232, 156, 70, 0.25)",
          fontSize: "0.8rem",
          color: "var(--text-muted)",
          display: "flex",
          flexDirection: "column",
          gap: "0.5rem",
        }}
      >
        <span>
          Liên kết Zing MP3 này không hỗ trợ phát trực tiếp (DRM/CORS).
        </span>
        <a
          href={track.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.35rem",
            color: "var(--accent)",
            fontWeight: 600,
            width: "fit-content",
          }}
        >
          Mở trên Zing MP3 <ExternalLinkIcon size={14} />
        </a>
      </div>
    );
  }

  return null;
}
