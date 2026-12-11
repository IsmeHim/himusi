import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { FavoriteTrack } from "@/models/FavoriteTrack";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  try {
    await connectToDatabase();
    const { videoId } = await context.params;

    const deleted = await FavoriteTrack.findOneAndDelete({
      videoId: decodeURIComponent(videoId),
    });

    if (!deleted) {
      return NextResponse.json({ error: "Favorite track not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, videoId: deleted.videoId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete favorite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
