import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const IOS_USER_AGENT =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

const MAX_CHUNK_BYTES = 1024 * 1024; // 1MB chunks keep iOS Safari & Vercel fast and under payload limits

interface CachedStream {
  url: string;
  contentType: string;
  totalLength: number | null;
  expiresAt: number;
}

const streamUrlCache = new Map<string, CachedStream>();

interface AdaptiveFormat {
  url?: string;
  mimeType?: string;
  bitrate?: number;
  contentLength?: string;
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

  const parsedLen = best.contentLength ? parseInt(best.contentLength, 10) : NaN;
  const entry: CachedStream = {
    url: best.url,
    contentType: "audio/mp4",
    totalLength: Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : null,
    expiresAt: Date.now() + 15 * 60 * 1000,
  };
  streamUrlCache.set(videoId, entry);
  return entry;
}

function buildCappedRangeHeader(
  rawRange: string | null,
  totalLength: number | null
): string | null {
  if (!rawRange) {
    // Always serve ranged chunks when totalLength is known so iOS Safari seeks & plays in background cleanly
    if (totalLength) {
      const end = Math.min(MAX_CHUNK_BYTES - 1, totalLength - 1);
      return `bytes=0-${end}`;
    }
    return null;
  }

  const match = rawRange.match(/bytes=(\d+)-(\d*)/);
  if (!match) return rawRange;

  const start = parseInt(match[1], 10);
  const requestedEnd = match[2] ? parseInt(match[2], 10) : null;

  // Respect tiny probe ranges like iOS Safari's bytes=0-1
  if (requestedEnd !== null && requestedEnd - start < MAX_CHUNK_BYTES) {
    return `bytes=${start}-${requestedEnd}`;
  }

  const maxEnd = start + MAX_CHUNK_BYTES - 1;
  const cappedEnd =
    totalLength !== null
      ? Math.min(requestedEnd ?? maxEnd, maxEnd, totalLength - 1)
      : Math.min(requestedEnd ?? maxEnd, maxEnd);

  return `bytes=${start}-${Math.max(start, cappedEnd)}`;
}

export async function HEAD(
  _request: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanId) return new Response(null, { status: 400 });

  const resolved = await resolveIosAudioUrl(cleanId);
  if (!resolved) return new Response(null, { status: 502 });

  const headers = new Headers();
  headers.set("Content-Type", "audio/mp4");
  headers.set("Accept-Ranges", "bytes");
  if (resolved.totalLength) {
    headers.set("Content-Length", String(resolved.totalLength));
  }
  return new Response(null, { status: 200, headers });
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

    const cappedRange = buildCappedRangeHeader(
      request.headers.get("range"),
      resolved.totalLength
    );

    const fetchHeaders: Record<string, string> = {
      "User-Agent": IOS_USER_AGENT,
    };
    if (cappedRange) {
      fetchHeaders["Range"] = cappedRange;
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
