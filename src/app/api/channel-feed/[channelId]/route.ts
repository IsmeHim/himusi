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

/**
 * Fetches the official YouTube public Atom RSS feed for an exact channelId.
 * - Guaranteed 100% exact channel match (never mixes similarly named channels)
 * - Preserves original Thai titles (no auto-translation)
 * - Exact ISO publish timestamp & view counts
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ channelId: string }> }
) {
  const { channelId } = await context.params;
  const cleanId = decodeURIComponent(channelId).replace(/[^a-zA-Z0-9_-]/g, "");

  if (!cleanId) {
    return NextResponse.json({ error: "Invalid channelId", videos: [] }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cleanId)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "application/atom+xml, application/xml, text/xml",
        },
        next: { revalidate: 300 },
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: `YouTube RSS returned ${res.status}`, videos: [] },
        { status: 502 }
      );
    }

    const xml = await res.text();
    const channelName = extractTag(xml.split("<entry>")[0] || "", "title");
    const entryMatches = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];

    const videos: Track[] = [];
    for (const entry of entryMatches) {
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
        uploaderUrl: `/channel/${cleanId}`,
      });
    }

    return NextResponse.json({ channelId: cleanId, channelName, videos });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load channel feed";
    return NextResponse.json({ error: message, videos: [] }, { status: 500 });
  }
}
