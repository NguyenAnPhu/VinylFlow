import { NextRequest, NextResponse } from "next/server";
import { SourceType } from "@/types/music";

interface ResolveResponse {
  title: string;
  artist: string;
  sourceType: SourceType;
  sourceUrl: string;
  coverUrl?: string;
}

const BLOCKED_PLATFORMS: { domains: string[]; name: string; reason: string }[] = [
  {
    domains: ["zingmp3.vn", "mp3.zing.vn"],
    name: "Zing MP3",
    reason:
      "Zing MP3 chặn phát luồng trực tiếp (DRM/CORS) và không hỗ trợ trình phát nhúng công khai cho liên kết này.",
  },
  {
    domains: ["nhaccuatui.com"],
    name: "NhacCuaTui",
    reason: "NhacCuaTui chặn phát luồng âm thanh trực tiếp (DRM/CORS).",
  },
  {
    domains: ["open.spotify.com", "spotify.com"],
    name: "Spotify",
    reason:
      "Spotify yêu cầu tài khoản Premium SDK và không hỗ trợ phát trực tiếp ngoài ứng dụng.",
  },
  {
    domains: ["music.apple.com"],
    name: "Apple Music",
    reason: "Apple Music được bảo vệ bản quyền DRM, không thể phát trực tiếp.",
  },
  {
    domains: ["tiktok.com", "facebook.com", "fb.watch", "instagram.com"],
    name: "Mạng xã hội",
    reason:
      "Nền tảng này chặn trích xuất âm thanh trực tiếp. Vui lòng tải file âm thanh về máy rồi tải lên.",
  },
];

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.startsWith("192.168.") ||
    h.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

function slugToTitle(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const candidate = parts[parts.length - 1] || "Bài hát từ liên kết";
  return (
    decodeURIComponent(candidate)
      .replace(/\.html?$/i, "")
      .replace(/[-_]+/g, " ")
      .trim() || "Bài hát từ liên kết"
  );
}

function extractYoutubeId(url: URL): string | null {
  if (url.hostname.toLowerCase().includes("youtu.be")) {
    return url.pathname.slice(1).split("/")[0] || null;
  }
  return url.searchParams.get("v");
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string };
    const rawUrl = body.url?.trim();
    if (!rawUrl) {
      return NextResponse.json(
        { error: "Vui lòng nhập đường dẫn hợp lệ." },
        { status: 400 }
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        { error: "Đường dẫn không đúng định dạng URL." },
        { status: 400 }
      );
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ đường dẫn http:// hoặc https://." },
        { status: 400 }
      );
    }

    if (isPrivateHost(parsed.hostname)) {
      return NextResponse.json(
        { error: "Không hỗ trợ địa chỉ mạng nội bộ." },
        { status: 400 }
      );
    }

    const host = parsed.hostname.toLowerCase();

    // 1. Check blocked / DRM platforms immediately
    for (const blocked of BLOCKED_PLATFORMS) {
      if (blocked.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
        return NextResponse.json(
          {
            error: `Không thể thêm link ${blocked.name}: ${blocked.reason} Bạn có thể tải file MP3 về máy rồi tải lên.`,
          },
          { status: 422 }
        );
      }
    }

    // 2. SoundCloud validation via oEmbed
    if (host.includes("soundcloud.com") || host.includes("snd.sc")) {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (host.includes("soundcloud.com") && segments.length < 2) {
        return NextResponse.json(
          {
            error:
              "Link SoundCloud này là trang cá nhân, không phải bài hát hoặc playlist.",
          },
          { status: 422 }
        );
      }

      try {
        const oembedUrl = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(
          rawUrl
        )}`;
        const res = await fetch(oembedUrl, {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          return NextResponse.json(
            {
              error:
                "Không thể phát link SoundCloud này (bài hát không tồn tại, đang ở chế độ riêng tư hoặc bị chủ sở hữu tắt nhúng).",
            },
            { status: 422 }
          );
        }
        const data = (await res.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        return NextResponse.json({
          title: data.title || slugToTitle(parsed.pathname),
          artist: data.author_name || "SoundCloud",
          sourceType: "soundcloud",
          sourceUrl: rawUrl,
          coverUrl: data.thumbnail_url,
        } satisfies ResolveResponse);
      } catch {
        return NextResponse.json(
          { error: "Không thể kết nối tới SoundCloud để kiểm tra bài hát này." },
          { status: 502 }
        );
      }
    }

    // 3. YouTube validation via video ID + oEmbed
    if (host.includes("youtube.com") || host.includes("youtu.be")) {
      const videoId = extractYoutubeId(parsed);
      if (!videoId) {
        return NextResponse.json(
          {
            error:
              "Link YouTube không chứa ID video hợp lệ (cần link dạng youtube.com/watch?v=... hoặc youtu.be/...).",
          },
          { status: 422 }
        );
      }

      try {
        const oembedUrl = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
          rawUrl
        )}`;
        const res = await fetch(oembedUrl, {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          return NextResponse.json(
            {
              error:
                "Video YouTube này không tồn tại, ở chế độ riêng tư hoặc bị tắt cho phép nhúng.",
            },
            { status: 422 }
          );
        }
        const data = (await res.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        return NextResponse.json({
          title: data.title || "Video YouTube",
          artist: data.author_name || "YouTube",
          sourceType: "youtube",
          sourceUrl: rawUrl,
          coverUrl: data.thumbnail_url,
        } satisfies ResolveResponse);
      } catch {
        return NextResponse.json(
          { error: "Không thể kết nối tới YouTube để kiểm tra video này." },
          { status: 502 }
        );
      }
    }

    // 4. Direct audio URL check (HEAD / Range GET)
    try {
      let checkRes = await fetch(rawUrl, {
        method: "HEAD",
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      if (checkRes.status === 405 || checkRes.status === 403) {
        checkRes = await fetch(rawUrl, {
          method: "GET",
          headers: { Range: "bytes=0-0" },
          redirect: "follow",
          signal: AbortSignal.timeout(8000),
        });
      }

      if (!checkRes.ok) {
        return NextResponse.json(
          {
            error: `Không thể truy cập liên kết (HTTP ${checkRes.status}). Hãy kiểm tra lại đường dẫn.`,
          },
          { status: 422 }
        );
      }

      const contentType =
        checkRes.headers.get("content-type")?.toLowerCase() || "";
      const hasAudioExt = /\.(mp3|wav|ogg|m4a|flac|aac|webm)(\?|$)/i.test(
        parsed.pathname
      );

      if (
        !contentType.startsWith("audio/") &&
        !(contentType.includes("octet-stream") && hasAudioExt) &&
        !hasAudioExt
      ) {
        return NextResponse.json(
          {
            error:
              "Liên kết này là trang web hoặc không phải tệp âm thanh trực tiếp (chỉ hỗ trợ SoundCloud, YouTube hoặc link trực tiếp .mp3, .wav, .ogg, .m4a...).",
          },
          { status: 422 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Không thể kết nối hoặc xác minh tệp âm thanh từ liên kết này." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      title: slugToTitle(parsed.pathname),
      artist: host.replace(/^www\./, ""),
      sourceType: "url",
      sourceUrl: rawUrl,
    } satisfies ResolveResponse);
  } catch {
    return NextResponse.json(
      { error: "Không thể phân tích đường dẫn này." },
      { status: 500 }
    );
  }
}
