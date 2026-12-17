"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { parseLyrics } from "@/lib/metadata";
import { EditIcon, SearchIcon } from "./Icons";

interface LyricsPanelProps {
  rawLyrics?: string;
  currentTime: number;
  hasTrack: boolean;
  isFetching?: boolean;
  onSeek: (time: number) => void;
  onEditLyrics: () => void;
  onAutoFetchLyrics: () => void;
}

export function LyricsPanel({
  rawLyrics,
  currentTime,
  hasTrack,
  isFetching = false,
  onSeek,
  onEditLyrics,
  onAutoFetchLyrics,
}: LyricsPanelProps) {
  const lines = useMemo(() => parseLyrics(rawLyrics), [rawLyrics]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  const isSynced = lines.length > 0 && lines[0].time >= 0;

  const activeIndex = useMemo(() => {
    if (!isSynced) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= currentTime + 0.25) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lines, isSynced, currentTime]);

  useEffect(() => {
    const container = containerRef.current;
    const el = activeRef.current;
    if (!container || !el) return;
    const targetTop =
      el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });
  }, [activeIndex]);

  if (lines.length === 0) {
    return (
      <div
        style={{
          textAlign: "center",
          padding: "1.1rem 0.75rem",
          color: "var(--text-muted)",
          fontSize: "0.85rem",
        }}
      >
        <p style={{ marginBottom: "0.75rem" }}>
          {hasTrack
            ? "Chưa có lời bài hát cho bản nhạc này."
            : "Chọn một bài hát để xem lời đồng bộ."}
        </p>
        {hasTrack && (
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              disabled={isFetching}
              onClick={onAutoFetchLyrics}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                padding: "0.45rem 0.85rem",
                borderRadius: "999px",
                border: "none",
                background: "var(--accent)",
                color: "#14110f",
                fontWeight: 600,
                cursor: isFetching ? "not-allowed" : "pointer",
                opacity: isFetching ? 0.65 : 1,
                fontSize: "0.8rem",
              }}
            >
              <SearchIcon size={14} />
              {isFetching ? "Đang tìm lời..." : "Tự động tìm lời (.lrc)"}
            </button>
            <button
              type="button"
              onClick={onEditLyrics}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                padding: "0.45rem 0.85rem",
                borderRadius: "999px",
                border: "1px solid var(--border)",
                background: "rgba(255,255,255,0.04)",
                color: "var(--text)",
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
            >
              <EditIcon size={14} /> Thêm thủ công
            </button>
          </div>
        )}
      </div>
    );
  }

  const progressPct = isSynced
    ? Math.round(((Math.max(0, activeIndex + 1)) / lines.length) * 100)
    : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.5rem",
          fontSize: "0.74rem",
          color: "var(--text-muted)",
        }}
      >
        <span>
          {isSynced
            ? `Tiến trình: câu ${Math.max(0, activeIndex + 1)} / ${lines.length}`
            : `${lines.length} dòng (chưa có mốc thời gian)`}
        </span>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          <button
            type="button"
            disabled={isFetching}
            onClick={onAutoFetchLyrics}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--accent)",
              cursor: isFetching ? "not-allowed" : "pointer",
              fontSize: "0.74rem",
            }}
          >
            {isFetching ? "Đang tìm..." : "Tìm lại"}
          </button>
          <button
            type="button"
            onClick={onEditLyrics}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              fontSize: "0.74rem",
            }}
          >
            Sửa
          </button>
        </div>
      </div>

      {isSynced && (
        <div
          aria-hidden="true"
          style={{
            height: 3,
            width: "100%",
            borderRadius: 999,
            background: "rgba(255,255,255,0.08)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${progressPct}%`,
              background: "var(--accent)",
              transition: "width 0.3s ease",
            }}
          />
        </div>
      )}

      <div
        ref={containerRef}
        style={{
          position: "relative",
          maxHeight: "200px",
          overflowY: "auto",
          padding: "0.45rem 0.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.35rem",
        }}
        aria-label="Lời bài hát"
      >
        {lines.map((line, idx) => {
          const isActive = idx === activeIndex;
          const lineSynced = line.time >= 0;
          return lineSynced ? (
            <button
              key={`${line.time}-${idx}`}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSeek(line.time)}
              style={{
                textAlign: "center",
                background: isActive
                  ? "rgba(232, 156, 70, 0.1)"
                  : "transparent",
                border: "none",
                padding: "0.32rem 0.5rem",
                borderRadius: "8px",
                cursor: "pointer",
                color: isActive ? "var(--accent)" : "var(--text-muted)",
                fontWeight: isActive ? 600 : 400,
                fontSize: isActive ? "0.94rem" : "0.84rem",
                transition: "color 0.2s, transform 0.2s, background 0.2s",
                transform: isActive ? "scale(1.02)" : "scale(1)",
              }}
            >
              {line.text}
            </button>
          ) : (
            <p
              key={idx}
              style={{
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: "0.84rem",
                padding: "0.2rem 0.5rem",
              }}
            >
              {line.text}
            </p>
          );
        })}
      </div>
    </div>
  );
}
