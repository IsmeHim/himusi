import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { PlayHistory } from "@/models/PlayHistory";
import type { Track } from "@/types/music";

export async function GET() {
  try {
    await connectToDatabase();
    const [recent, top] = await Promise.all([
      PlayHistory.find({}).sort({ lastPlayedAt: -1 }).limit(12).lean(),
      PlayHistory.find({}).sort({ playCount: -1, lastPlayedAt: -1 }).limit(8).lean(),
    ]);
    return NextResponse.json({ recent, top });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load history";
    return NextResponse.json({ error: message, recent: [], top: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as Partial<Track>;

    if (!body.videoId || !body.title) {
      return NextResponse.json(
        { error: "Missing required fields: videoId and title" },
        { status: 400 }
      );
    }

    const videoId = String(body.videoId).trim();
    const entry = await PlayHistory.findOneAndUpdate(
      { videoId },
      {
        $set: {
          title: String(body.title).trim(),
          author: String(body.author || "Unknown Artist").trim(),
          thumbnail: String(body.thumbnail || "").trim(),
          duration: Number.isFinite(Number(body.duration))
            ? Math.max(0, Number(body.duration))
            : 0,
          lastPlayedAt: new Date(),
        },
        $inc: { playCount: 1 },
      },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({ entry });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to record play";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
