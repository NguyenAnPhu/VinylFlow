"use client";

import React from "react";
import { Track } from "@/types/music";
import { ExternalLinkIcon } from "./Icons";

interface EmbedPlayerProps {
  track: Track;
  isPlaying: boolean;
}

function extractYoutubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) {
      return parsed.pathname.slice(1).split("/")[0] || null;
    }
    return parsed.searchParams.get("v");
  } catch {
    return null;
  }
}

export function EmbedPlayer({ track, isPlaying }: EmbedPlayerProps) {
  if (track.sourceType === "soundcloud") {
    return null;
  }

  if (track.sourceType === "youtube" && track.sourceUrl) {
    const videoId = extractYoutubeId(track.sourceUrl);
    if (!videoId) return null;
    const src = `https://www.youtube.com/embed/${videoId}?autoplay=${isPlaying ? 1 : 0}`;
    return (
      <div style={{ width: "100%", marginTop: "0.5rem" }}>
        <iframe
          title={`Trình phát YouTube: ${track.title}`}
          width="100%"
          height="160"
          allow="autoplay; encrypted-media"
          src={src}
          style={{
            border: "1px solid var(--border)",
            borderRadius: "12px",
            background: "#141219",
          }}
        />
      </div>
    );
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
