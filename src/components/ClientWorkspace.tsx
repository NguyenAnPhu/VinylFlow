"use client";

import dynamic from "next/dynamic";

const MusicWorkspace = dynamic(
  () => import("./MusicWorkspace").then((m) => m.MusicWorkspace),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0d0c0f",
          color: "#9e98a8",
          fontSize: "0.9rem",
        }}
        role="status"
        aria-busy="true"
      >
        Đang khởi động VinylFlow Studio...
      </div>
    ),
  }
);

export function ClientWorkspace() {
  return <MusicWorkspace />;
}
