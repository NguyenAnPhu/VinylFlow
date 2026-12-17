"use client";

import React, { useMemo, useState } from "react";
import { Track } from "@/types/music";
import { CloseIcon, DiscIcon, LinkIcon, SearchIcon, UploadIcon } from "./Icons";

interface AddToAlbumModalProps {
  albumName: string;
  allTracks: Track[];
  existingTrackIds: string[];
  onAddExisting: (trackIds: string[]) => void;
  onUploadFiles: (files: FileList) => void;
  onAddLink: (url: string) => Promise<boolean>;
  onClose: () => void;
}

export function AddToAlbumModal({
  albumName,
  allTracks,
  existingTrackIds,
  onAddExisting,
  onUploadFiles,
  onAddLink,
  onClose,
}: AddToAlbumModalProps) {
  const [tab, setTab] = useState<"library" | "new">("library");
  const [query, setQuery] = useState("");
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [linkUrl, setLinkUrl] = useState("");
  const [isAddingLink, setIsAddingLink] = useState(false);

  const existingSet = useMemo(
    () => new Set(existingTrackIds),
    [existingTrackIds]
  );

  const filteredTracks = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return allTracks;
    return allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q)
    );
  }, [allTracks, query]);

  const togglePick = (id: string) => {
    if (existingSet.has(id)) return;
    setPickedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirmExisting = () => {
    if (pickedIds.length === 0) return;
    onAddExisting(pickedIds);
    onClose();
  };

  const handleModalLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!url || isAddingLink) return;
    setIsAddingLink(true);
    const ok = await onAddLink(url);
    setIsAddingLink(false);
    if (ok) {
      setLinkUrl("");
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-to-album-title"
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
      <div
        style={{
          width: "100%",
          maxWidth: "520px",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          background: "#18151f",
          border: "1px solid var(--border)",
          borderRadius: "20px",
          padding: "1.25rem",
          gap: "0.9rem",
          boxShadow: "0 24px 64px rgba(0,0,0,0.75)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 id="add-to-album-title" style={{ fontSize: "1.05rem", fontWeight: 600 }}>
            Thêm nhạc vào &ldquo;{albumName}&rdquo;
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

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0.35rem",
            padding: "0.25rem",
            borderRadius: "12px",
            background: "rgba(255,255,255,0.04)",
          }}
        >
          <button
            type="button"
            onClick={() => setTab("library")}
            style={{
              padding: "0.5rem",
              borderRadius: "9px",
              border: "none",
              background:
                tab === "library" ? "rgba(232, 156, 70, 0.2)" : "transparent",
              color: tab === "library" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: 600,
              fontSize: "0.84rem",
              cursor: "pointer",
            }}
          >
            Chọn từ danh sách ({allTracks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("new")}
            style={{
              padding: "0.5rem",
              borderRadius: "9px",
              border: "none",
              background:
                tab === "new" ? "rgba(232, 156, 70, 0.2)" : "transparent",
              color: tab === "new" ? "var(--accent)" : "var(--text-muted)",
              fontWeight: 600,
              fontSize: "0.84rem",
              cursor: "pointer",
            }}
          >
            Thêm bài mới
          </button>
        </div>

        {tab === "library" ? (
          <>
            <div style={{ position: "relative" }}>
              <span
                style={{
                  position: "absolute",
                  left: "0.75rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                  pointerEvents: "none",
                  display: "flex",
                }}
              >
                <SearchIcon size={15} />
              </span>
              <input
                type="search"
                placeholder="Tìm bài hát trong thư viện..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Tìm bài hát trong thư viện"
                style={{
                  width: "100%",
                  padding: "0.55rem 0.75rem 0.55rem 2.2rem",
                  borderRadius: "10px",
                  border: "1px solid var(--border)",
                  background: "rgba(255,255,255,0.04)",
                  color: "var(--text)",
                  fontSize: "0.85rem",
                  outline: "none",
                }}
              />
            </div>

            <div
              style={{
                flex: 1,
                minHeight: "180px",
                maxHeight: "300px",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "0.35rem",
              }}
            >
              {filteredTracks.length === 0 ? (
                <p
                  style={{
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: "0.85rem",
                    padding: "2rem 0",
                  }}
                >
                  Chưa có bài hát nào phù hợp trong thư viện.
                </p>
              ) : (
                filteredTracks.map((t) => {
                  const alreadyIn = existingSet.has(t.id);
                  const checked = alreadyIn || pickedIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.65rem",
                        padding: "0.5rem 0.65rem",
                        borderRadius: "10px",
                        background: checked
                          ? "rgba(232, 156, 70, 0.08)"
                          : "rgba(255,255,255,0.02)",
                        border: "1px solid var(--border)",
                        cursor: alreadyIn ? "default" : "pointer",
                        opacity: alreadyIn ? 0.6 : 1,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={alreadyIn}
                        onChange={() => togglePick(t.id)}
                        style={{ accentColor: "var(--accent)" }}
                      />
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 6,
                          overflow: "hidden",
                          background: "#221f29",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {t.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={t.coverUrl}
                            alt=""
                            width={34}
                            height={34}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : (
                          <DiscIcon size={16} />
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: "0.86rem",
                            fontWeight: 600,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {t.title}
                        </div>
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          {t.artist}
                        </div>
                      </div>
                      {alreadyIn && (
                        <span
                          style={{
                            fontSize: "0.72rem",
                            color: "var(--accent)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Đã có
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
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
                type="button"
                disabled={pickedIds.length === 0}
                onClick={handleConfirmExisting}
                style={{
                  padding: "0.55rem 1.15rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--accent)",
                  color: "#14110f",
                  fontWeight: 600,
                  cursor: pickedIds.length === 0 ? "not-allowed" : "pointer",
                  opacity: pickedIds.length === 0 ? 0.5 : 1,
                }}
              >
                Thêm {pickedIds.length > 0 ? `(${pickedIds.length})` : ""} vào album
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <form
              onSubmit={handleModalLinkSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}
            >
              <label style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Dán liên kết nhạc (SoundCloud, YouTube, Zing MP3 hoặc URL .mp3)
              </label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <div style={{ position: "relative", flex: 1 }}>
                  <span
                    style={{
                      position: "absolute",
                      left: "0.75rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted)",
                      pointerEvents: "none",
                      display: "flex",
                    }}
                  >
                    <LinkIcon size={15} />
                  </span>
                  <input
                    type="url"
                    required
                    placeholder="https://..."
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.55rem 0.75rem 0.55rem 2.2rem",
                      borderRadius: "10px",
                      border: "1px solid var(--border)",
                      background: "rgba(255,255,255,0.04)",
                      color: "var(--text)",
                      fontSize: "0.85rem",
                      outline: "none",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAddingLink || !linkUrl.trim()}
                  style={{
                    padding: "0.55rem 1rem",
                    borderRadius: "10px",
                    border: "none",
                    background: "var(--accent)",
                    color: "#14110f",
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {isAddingLink ? "Đang tải..." : "Thêm link"}
                </button>
              </div>
            </form>

            <div
              style={{
                borderTop: "1px solid var(--border)",
                paddingTop: "1rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Hoặc tải file nhạc trực tiếp từ máy tính
              </span>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  padding: "0.85rem",
                  borderRadius: "12px",
                  border: "1px dashed rgba(232, 156, 70, 0.45)",
                  background: "rgba(232, 156, 70, 0.06)",
                  color: "var(--accent)",
                  fontWeight: 600,
                  fontSize: "0.86rem",
                  cursor: "pointer",
                }}
              >
                <UploadIcon size={17} /> Chọn file nhạc (.mp3, .wav, .ogg, .m4a...)
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onUploadFiles(e.target.files);
                      onClose();
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
