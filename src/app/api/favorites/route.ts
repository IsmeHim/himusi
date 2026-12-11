import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { FavoriteTrack } from "@/models/FavoriteTrack";
import type { Track } from "@/types/music";

function sanitizeTrack(body: Partial<Track>): Track | null {
  if (!body.videoId || !body.title) return null;
  return {
    videoId: String(body.videoId).trim(),
    title: String(body.title).trim(),
    author: String(body.author || "Unknown Artist").trim(),
    thumbnail: String(body.thumbnail || "").trim(),
    duration: Number.isFinite(Number(body.duration)) ? Math.max(0, Number(body.duration)) : 0,
  };
}

export async function GET() {
  try {
    await connectToDatabase();
    const favorites = await FavoriteTrack.find({})
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ favorites });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load favorites";
    return NextResponse.json({ error: message, favorites: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as Partial<Track>;
    const track = sanitizeTrack(body);

    if (!track) {
      return NextResponse.json(
        { error: "Missing required fields: videoId and title" },
        { status: 400 }
      );
    }

    const existing = await FavoriteTrack.findOne({ videoId: track.videoId });
    if (existing) {
      return NextResponse.json({ favorite: existing, existed: true }, { status: 200 });
    }

    const favorite = await FavoriteTrack.create(track);
    return NextResponse.json({ favorite, existed: false }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add favorite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
