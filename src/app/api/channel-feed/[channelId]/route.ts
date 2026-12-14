import { NextResponse } from "next/server";
import type { Track } from "@/types/music";

export const dynamic = "force-dynamic";

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(regex);
  return m ? decodeXmlEntities(m[1].trim()) : "";
}

function parseAtomFeed(
  xml: string,
  channelId: string,
  skipShorts = false
): { channelName: string; videos: Track[] } {
  const channelName = extractTag(xml.split("<entry>")[0] || "", "title");
  const entryMatches = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];

  const videos: Track[] = [];
  for (const entry of entryMatches) {
    // Detect YouTube Shorts link (<link rel="alternate" href="https://www.youtube.com/shorts/..."/>)
    const isShort = /youtube\.com\/shorts\//i.test(entry);
    if (skipShorts && isShort) continue;

    const videoId = extractTag(entry, "yt:videoId");
    const title = extractTag(entry, "title");
    const author = extractTag(entry, "name") || channelName || "YouTube";
    const published = extractTag(entry, "published");
    const viewsMatch = entry.match(/<media:statistics[^>]*views="(\d+)"/i);
    const views = viewsMatch ? parseInt(viewsMatch[1], 10) : undefined;
    const uploaded = published ? Date.parse(published) : undefined;

    if (!videoId || !title) continue;

    videos.push({
      videoId,
      title,
      author,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
      uploaded: Number.isFinite(uploaded) ? uploaded : undefined,
      views: Number.isFinite(views) ? views : undefined,
      uploaderUrl: `/channel/${channelId}`,
    });
  }

  return { channelName, videos };
}

async function fetchRssXml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "application/atom+xml, application/xml, text/xml",
      },
      next: { revalidate: 180 },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Fetches official YouTube RSS feeds for an exact channelId:
 * - UULF{suffix}: Long-form Videos ONLY (prevents YouTube Shorts from pushing out full videos like Monomax highlights!)
 * - UULV{suffix}: Livestreams ONLY
 * - channel_id=UC{suffix}: All uploads fallback
 * Works even for Thailand geo-restricted videos (e.g. Premier League highlights on Monomax Sports)!
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ channelId: string }> }
) {
  const { channelId } = await context.params;
  const cleanId = decodeURIComponent(channelId).replace(/[^a-zA-Z0-9_-]/g, "");

  if (!cleanId) {
    return NextResponse.json(
      { error: "Invalid channelId", videos: [] },
      { status: 400 }
    );
  }

  try {
    const suffix = cleanId.startsWith("UC") ? cleanId.slice(2) : "";
    const urls: { url: string; skipShorts: boolean }[] = [];

    if (suffix) {
      // Long-form videos only (matches YouTube "Videos" tab!)
      urls.push({
        url: `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${encodeURIComponent(suffix)}`,
        skipShorts: true,
      });
      // Livestreams only (matches YouTube "Live" tab!)
      urls.push({
        url: `https://www.youtube.com/feeds/videos.xml?playlist_id=UULV${encodeURIComponent(suffix)}`,
        skipShorts: true,
      });
    }

    // Standard channel feed fallback
    urls.push({
      url: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cleanId)}`,
      skipShorts: false,
    });

    const xmlResults = await Promise.all(urls.map((u) => fetchRssXml(u.url)));

    let channelName = "";
    const merged: Track[] = [];
    const seen = new Set<string>();

    xmlResults.forEach((xml, idx) => {
      if (!xml) return;
      const parsed = parseAtomFeed(xml, cleanId, urls[idx].skipShorts);
      if (!channelName && parsed.channelName) {
        channelName = parsed.channelName;
      }
      for (const v of parsed.videos) {
        if (seen.has(v.videoId)) continue;
        seen.add(v.videoId);
        merged.push(v);
      }
    });

    // Sort newest first so latest long-form videos & livestreams appear at the very top
    merged.sort((a, b) => (b.uploaded ?? 0) - (a.uploaded ?? 0));

    return NextResponse.json({
      channelId: cleanId,
      channelName,
      videos: merged,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load channel feed";
    return NextResponse.json({ error: message, videos: [] }, { status: 500 });
  }
}
