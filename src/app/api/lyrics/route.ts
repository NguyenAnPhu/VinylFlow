import { NextRequest, NextResponse } from "next/server";

interface LrclibItem {
  id: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

function cleanQueryPart(text: string): string {
  return text
    .replace(
      /\([^)]*(official|mv|video|audio|lyrics|full album|single|remastered)[^)]*\)/gi,
      ""
    )
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\bby\s+.+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function queryLrclib(
  title: string,
  artist: string,
  duration?: number
): Promise<{ lyrics: string; synced: boolean } | null> {
  // 1. Exact match when artist & duration are available
  if (artist && duration && duration > 10) {
    try {
      const params = new URLSearchParams({
        track_name: title,
        artist_name: artist,
        duration: String(Math.round(duration)),
      });
      const exactRes = await fetch(
        `https://lrclib.net/api/get?${params.toString()}`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (exactRes.ok) {
        const item = (await exactRes.json()) as LrclibItem;
        if (item.syncedLyrics?.trim()) {
          return { lyrics: item.syncedLyrics, synced: true };
        }
        if (item.plainLyrics?.trim()) {
          return { lyrics: item.plainLyrics, synced: false };
        }
      }
    } catch {
      // Fallback to search
    }
  }

  // 2. Search LRCLIB
  const q = [title, artist].filter(Boolean).join(" ");
  const searchRes = await fetch(
    `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!searchRes.ok) return null;

  const results = (await searchRes.json()) as LrclibItem[];
  if (!Array.isArray(results) || results.length === 0) return null;

  const withSynced = results.find((r) => Boolean(r.syncedLyrics?.trim()));
  if (withSynced?.syncedLyrics) {
    return { lyrics: withSynced.syncedLyrics, synced: true };
  }

  const withPlain = results.find((r) => Boolean(r.plainLyrics?.trim()));
  if (withPlain?.plainLyrics) {
    return { lyrics: withPlain.plainLyrics, synced: false };
  }

  return null;
}

async function normalizeWithGemini(
  apiKey: string,
  rawTitle: string,
  rawArtist: string
): Promise<{ title: string; artist: string } | null> {
  try {
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Extract the clean song title and primary artist name from this music metadata. Return JSON only: {"title":"...","artist":"..."}.\nRaw title: "${rawTitle}"\nRaw artist: "${rawArtist}"`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text) as { title?: string; artist?: string };
    if (parsed.title?.trim()) {
      return {
        title: parsed.title.trim(),
        artist: parsed.artist?.trim() || "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function callGeminiLyrics(
  apiKey: string,
  title: string,
  artist: string,
  useSearch: boolean
): Promise<string | null> {
  try {
    const queryDesc = artist ? `"${title}" by "${artist}"` : `"${title}"`;
    const payload: Record<string, unknown> = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Find the exact lyrics for the song ${queryDesc}. Output ONLY the lyrics text without any intro, explanation, or markdown headings. If you cannot find verified lyrics, reply with exactly: NOT_FOUND`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
      },
    };
    if (useSearch) {
      payload.tools = [{ google_search: {} }];
    }

    const res = await fetch(
      `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("\n")
      .trim();

    if (!text || text === "NOT_FOUND" || text.includes("NOT_FOUND")) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

async function fallbackLyricsWithGemini(
  apiKey: string,
  title: string,
  artist: string
): Promise<string | null> {
  const withSearch = await callGeminiLyrics(apiKey, title, artist, true);
  if (withSearch) return withSearch;
  return callGeminiLyrics(apiKey, title, artist, false);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      title?: string;
      artist?: string;
      duration?: number;
    };

    const rawTitle = body.title?.trim() || "";
    const rawArtist = body.artist?.trim() || "";
    if (!rawTitle) {
      return NextResponse.json(
        { error: "Thiếu tên bài hát để tìm lời." },
        { status: 400 }
      );
    }

    const title = cleanQueryPart(rawTitle) || rawTitle;
    const artist =
      rawArtist === "Nghệ sĩ chưa rõ" ||
      rawArtist === "SoundCloud" ||
      rawArtist === "YouTube"
        ? ""
        : cleanQueryPart(rawArtist);

    // Step 1: Query LRCLIB directly
    const directMatch = await queryLrclib(title, artist, body.duration);
    if (directMatch) {
      return NextResponse.json({
        lyrics: directMatch.lyrics,
        synced: directMatch.synced,
        source: "LRCLIB",
      });
    }

    // Step 2: If GEMINI_API_KEY is configured, normalize title/artist & retry LRCLIB, then fallback to Gemini Search
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const normalized = await normalizeWithGemini(
        geminiKey,
        rawTitle,
        rawArtist
      );
      if (
        normalized &&
        (normalized.title !== title || normalized.artist !== artist)
      ) {
        const aiMatch = await queryLrclib(
          normalized.title,
          normalized.artist,
          body.duration
        );
        if (aiMatch) {
          return NextResponse.json({
            lyrics: aiMatch.lyrics,
            synced: aiMatch.synced,
            source: "LRCLIB + Gemini",
          });
        }
      }

      const targetTitle = normalized?.title || title;
      const targetArtist = normalized?.artist || artist;
      const aiLyrics = await fallbackLyricsWithGemini(
        geminiKey,
        targetTitle,
        targetArtist
      );
      if (aiLyrics) {
        return NextResponse.json({
          lyrics: aiLyrics,
          synced: false,
          source: "Gemini AI",
        });
      }
    }

    return NextResponse.json({
      lyrics: null,
      error: "Chưa tìm thấy lời bài hát phù hợp.",
    });
  } catch {
    return NextResponse.json(
      { error: "Lỗi khi tìm kiếm lời bài hát." },
      { status: 500 }
    );
  }
}
