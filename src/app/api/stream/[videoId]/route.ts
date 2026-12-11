import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const IOS_USER_AGENT =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

interface CachedStream {
  url: string;
  contentType: string;
  expiresAt: number;
}

const streamUrlCache = new Map<string, CachedStream>();

interface AdaptiveFormat {
  url?: string;
  mimeType?: string;
  bitrate?: number;
}

async function resolveIosAudioUrl(videoId: string): Promise<CachedStream | null> {
  const cached = streamUrlCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const res = await fetch(
    "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": IOS_USER_AGENT,
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: "IOS",
            clientVersion: "20.10.4",
            hl: "en",
            gl: "TH",
            deviceMake: "Apple",
            deviceModel: "iPhone16,2",
            osName: "iPhone",
            osVersion: "18.3.2.22D82",
          },
        },
        contentCheckOk: true,
        racyCheckOk: true,
      }),
      cache: "no-store",
    }
  );

  if (!res.ok) return null;

  const data = (await res.json()) as {
    playabilityStatus?: { status?: string };
    streamingData?: { adaptiveFormats?: AdaptiveFormat[] };
  };

  if (data.playabilityStatus?.status !== "OK") return null;

  const formats = data.streamingData?.adaptiveFormats || [];
  const mp4Audios = formats
    .filter((f) => Boolean(f.url) && (f.mimeType || "").includes("audio/mp4"))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

  const best = mp4Audios[0];
  if (!best?.url) return null;

  const entry: CachedStream = {
    url: best.url,
    contentType: "audio/mp4",
    // Cache for 15 minutes (YouTube URLs typically last ~6 hours)
    expiresAt: Date.now() + 15 * 60 * 1000,
  };
  streamUrlCache.set(videoId, entry);
  return entry;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanId) {
    return NextResponse.json({ error: "Invalid videoId" }, { status: 400 });
  }

  try {
    let resolved = await resolveIosAudioUrl(cleanId);
    if (!resolved) {
      return NextResponse.json({ error: "Stream unavailable" }, { status: 502 });
    }

    const rangeHeader = request.headers.get("range");
    const fetchHeaders: Record<string, string> = {
      "User-Agent": IOS_USER_AGENT,
    };
    if (rangeHeader) {
      fetchHeaders["Range"] = rangeHeader;
    }

    let upstream = await fetch(resolved.url, {
      headers: fetchHeaders,
      cache: "no-store",
    });

    // If cached URL expired (403/410), invalidate and retry once
    if (upstream.status === 403 || upstream.status === 410) {
      streamUrlCache.delete(cleanId);
      resolved = await resolveIosAudioUrl(cleanId);
      if (!resolved) {
        return NextResponse.json({ error: "Stream expired" }, { status: 502 });
      }
      upstream = await fetch(resolved.url, {
        headers: fetchHeaders,
        cache: "no-store",
      });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: 502 }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set(
      "Content-Type",
      upstream.headers.get("content-type") || "audio/mp4"
    );
    responseHeaders.set("Accept-Ranges", "bytes");
    responseHeaders.set("Cache-Control", "private, max-age=300");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) responseHeaders.set("Content-Length", contentLength);

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) responseHeaders.set("Content-Range", contentRange);

    return new Response(upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers: responseHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stream error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
