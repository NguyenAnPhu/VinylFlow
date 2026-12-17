import { NextRequest, NextResponse } from "next/server";

const MAX_BYTES = 50 * 1024 * 1024; // 50 MB safety limit

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string };
    const rawUrl = body.url?.trim();
    if (!rawUrl) {
      return NextResponse.json(
        { error: "Thiếu đường dẫn tải nhạc." },
        { status: 400 }
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        { error: "Đường dẫn không hợp lệ." },
        { status: 400 }
      );
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ http:// hoặc https://." },
        { status: 400 }
      );
    }

    const upstream = await fetch(rawUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Không thể tải tệp từ liên kết (HTTP ${upstream.status}).` },
        { status: 502 }
      );
    }

    const contentType =
      upstream.headers.get("content-type")?.toLowerCase() || "";
    const looksLikeAudioExt = /\.(mp3|wav|ogg|m4a|flac|aac|webm)(\?|$)/i.test(
      parsed.pathname
    );

    if (
      !contentType.startsWith("audio/") &&
      !contentType.includes("octet-stream") &&
      !looksLikeAudioExt
    ) {
      return NextResponse.json(
        { error: "Liên kết này không trả về tệp âm thanh trực tiếp." },
        { status: 415 }
      );
    }

    const contentLength = Number(upstream.headers.get("content-length") || "0");
    if (contentLength > MAX_BYTES) {
      return NextResponse.json(
        { error: "Tệp âm thanh vượt quá giới hạn 50MB." },
        { status: 413 }
      );
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > MAX_BYTES) {
      return NextResponse.json(
        { error: "Tệp âm thanh vượt quá giới hạn 50MB." },
        { status: 413 }
      );
    }

    const finalMime = contentType.startsWith("audio/")
      ? contentType.split(";")[0]
      : "audio/mpeg";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": finalMime,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể tải tệp âm thanh từ liên kết này." },
      { status: 500 }
    );
  }
}
