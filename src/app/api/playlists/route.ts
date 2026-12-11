import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { Playlist } from "@/models/Playlist";

const ALLOWED_COLORS = ["peach", "mint", "pink", "lavender", "butter"];

export async function GET() {
  try {
    await connectToDatabase();
    const playlists = await Playlist.find({}).sort({ updatedAt: -1 }).lean();
    return NextResponse.json({ playlists });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load playlists";
    return NextResponse.json({ error: message, playlists: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      coverColor?: string;
    };

    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Playlist name is required" }, { status: 400 });
    }

    const coverColor = ALLOWED_COLORS.includes(String(body.coverColor))
      ? String(body.coverColor)
      : ALLOWED_COLORS[Math.floor(Math.random() * ALLOWED_COLORS.length)];

    const playlist = await Playlist.create({
      name,
      description: String(body.description || "").trim(),
      coverColor,
      tracks: [],
    });

    return NextResponse.json({ playlist }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
