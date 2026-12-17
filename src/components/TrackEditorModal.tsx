"use client";

import React, { useState } from "react";
import { Track } from "@/types/music";
import { CloseIcon } from "./Icons";

interface TrackEditorModalProps {
  track: Track;
  onSave: (updated: Track, newAudioFile?: File) => void;
  onClose: () => void;
}

export function TrackEditorModal({
  track,
  onSave,
  onClose,
}: TrackEditorModalProps) {
  const [title, setTitle] = useState(track.title);
  const [artist, setArtist] = useState(track.artist);
  const [coverUrl, setCoverUrl] = useState(track.coverUrl || "");
  const [lyrics, setLyrics] = useState(track.lyrics || "");
  const [audioFile, setAudioFile] = useState<File | undefined>(undefined);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLrcUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLyrics(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      {
        ...track,
        title: title.trim() || track.title,
        artist: artist.trim() || "Nghệ sĩ chưa rõ",
        coverUrl: coverUrl.trim() || undefined,
        lyrics: lyrics.trim() || undefined,
      },
      audioFile
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-track-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(6, 5, 9, 0.78)",
        backdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          maxWidth: "480px",
          maxHeight: "90vh",
          overflowY: "auto",
          background: "#18151f",
          border: "1px solid var(--border)",
          borderRadius: "20px",
          padding: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.95rem",
          boxShadow: "0 24px 64px rgba(0,0,0,0.7)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 id="edit-track-title" style={{ fontSize: "1.05rem", fontWeight: 600 }}>
            Chỉnh sửa thông tin bài hát
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              padding: "0.25rem",
            }}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem" }}>
          <span style={{ color: "var(--text-muted)" }}>Tên bài hát</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            style={inputStyle}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem" }}>
          <span style={{ color: "var(--text-muted)" }}>Nghệ sĩ / Nguồn</span>
          <input
            type="text"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            style={inputStyle}
          />
        </label>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem" }}>
          <label htmlFor="cover-url-input" style={{ color: "var(--text-muted)" }}>
            Ảnh bìa đĩa (URL hoặc tải ảnh lên)
          </label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input
              id="cover-url-input"
              type="url"
              placeholder="https://..."
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              style={{ ...inputStyle, flex: 1 }}
            />
            <label
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "10px",
                border: "1px solid var(--border)",
                background: "rgba(255,255,255,0.05)",
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontSize: "0.8rem",
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              Chọn ảnh
              <input
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                style={{ display: "none" }}
              />
            </label>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem" }}>
          <span style={{ color: "var(--text-muted)" }}>
            Đính kèm / Thay thế file nhạc từ máy (tuỳ chọn)
          </span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => setAudioFile(e.target.files?.[0])}
            style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.82rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label htmlFor="lyrics-textarea" style={{ color: "var(--text-muted)" }}>
              Lời bài hát (hỗ trợ định dạng .lrc)
            </label>
            <label
              style={{
                color: "var(--accent)",
                cursor: "pointer",
                fontSize: "0.78rem",
              }}
            >
              Tải file .lrc
              <input
                type="file"
                accept=".lrc,.txt"
                onChange={handleLrcUpload}
                style={{ display: "none" }}
              />
            </label>
          </div>
          <textarea
            id="lyrics-textarea"
            rows={5}
            placeholder="[00:12.00] Dán lời bài hát hoặc định dạng .lrc..."
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            style={{
              ...inputStyle,
              resize: "vertical",
              fontFamily: "var(--font-geist-mono), monospace",
              fontSize: "0.78rem",
            }}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.25rem" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "0.55rem 1rem",
              borderRadius: "10px",
              border: "1px solid var(--border)",
              background: "transparent",
              color: "var(--text-muted)",
              cursor: "pointer",
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            style={{
              padding: "0.55rem 1.15rem",
              borderRadius: "10px",
              border: "none",
              background: "var(--accent)",
              color: "#14110f",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Lưu thay đổi
          </button>
        </div>
      </form>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.55rem 0.75rem",
  borderRadius: "10px",
  border: "1px solid var(--border)",
  background: "rgba(255,255,255,0.04)",
  color: "var(--text)",
  fontSize: "0.875rem",
  outline: "none",
};
