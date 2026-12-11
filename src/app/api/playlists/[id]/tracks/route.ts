import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { Playlist } from "@/models/Playlist";
import type { Track } from "@/types/music";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await context.params;
    const body = (await request.json()) as Partial<Track>;

    if (!body.videoId || !body.title) {
      return NextResponse.json(
        { error: "Missing required fields: videoId and title" },
        { status: 400 }
      );
    }

    // Explicitly pick only metadata fields (never direct audio stream URLs)
    const track: Track = {
      videoId: String(body.videoId).trim(),
      title: String(body.title).trim(),
      author: String(body.author || "Unknown Artist").trim(),
      thumbnail: String(body.thumbnail || "").trim(),
      duration: Number.isFinite(Number(body.duration))
        ? Math.max(0, Number(body.duration))
        : 0,
    };

    const playlist = await Playlist.findById(id);
    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    const alreadyExists = playlist.tracks.some((t) => t.videoId === track.videoId);
    if (!alreadyExists) {
      playlist.tracks.push(track);
      await playlist.save();
    }

    return NextResponse.json({ playlist, added: !alreadyExists });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add track to playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const videoId = searchParams.get("videoId");

    if (!videoId) {
      return NextResponse.json({ error: "Missing videoId query param" }, { status: 400 });
    }

    const playlist = await Playlist.findByIdAndUpdate(
      id,
      { $pull: { tracks: { videoId } } },
      { new: true }
    ).lean();

    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    return NextResponse.json({ playlist });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to remove track from playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
