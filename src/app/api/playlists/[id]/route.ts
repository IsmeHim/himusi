import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { Playlist } from "@/models/Playlist";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await context.params;
    const playlist = await Playlist.findById(id).lean();

    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    return NextResponse.json({ playlist });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      coverColor?: string;
    };

    const update: Record<string, string> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      update.name = body.name.trim();
    }
    if (typeof body.description === "string") {
      update.description = body.description.trim();
    }
    if (typeof body.coverColor === "string" && body.coverColor.trim()) {
      update.coverColor = body.coverColor.trim();
    }

    const playlist = await Playlist.findByIdAndUpdate(id, update, {
      new: true,
    }).lean();

    if (!playlist) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    return NextResponse.json({ playlist });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await context.params;
    const deleted = await Playlist.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete playlist";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
