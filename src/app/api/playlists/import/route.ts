import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { Playlist } from "@/models/Playlist";
import type { Track } from "@/types/music";

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as {
      name?: string;
      coverColor?: string;
      tracks?: Partial<Track>[];
    };

    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Playlist name is required" }, { status: 400 });
    }

    const rawTracks = Array.isArray(body.tracks) ? body.tracks : [];
    const seen = new Set<string>();
    const tracks: Track[] = [];

    // Explicitly sanitize every track (metadata only, never stream URLs)
    for (const item of rawTracks) {
      if (!item?.videoId || !item?.title) continue;
      const videoId = String(item.videoId).trim();
      if (!videoId || seen.has(videoId)) continue;
      seen.add(videoId);

      tracks.push({
        videoId,
        title: String(item.title).trim(),
        author: String(item.author || "Unknown Artist").trim(),
        thumbnail: String(item.thumbnail || "").trim(),
        duration: Number.isFinite(Number(item.duration))
          ? Math.max(0, Number(item.duration))
          : 0,
      });
    }

    const playlist = await Playlist.create({
      name: name.slice(0, 80),
      description: `นำเข้าจาก YouTube (${tracks.length} เพลง)`,
      coverColor: body.coverColor || "mint",
      tracks,
    });

    return NextResponse.json({ playlist }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to import playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
