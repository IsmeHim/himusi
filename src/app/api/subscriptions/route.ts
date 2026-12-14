import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { Subscription } from "@/models/Subscription";

export async function GET() {
  try {
    await connectToDatabase();
    const subscriptions = await Subscription.find({})
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ subscriptions });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load subscriptions";
    return NextResponse.json(
      { error: message, subscriptions: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as {
      channelId?: string;
      name?: string;
      avatar?: string;
      bulk?: { channelId: string; name: string; avatar?: string }[];
    };

    // Bulk import (e.g. from Google Takeout subscriptions.csv)
    if (Array.isArray(body.bulk) && body.bulk.length > 0) {
      const ops = body.bulk
        .filter((c) => c?.channelId && c?.name)
        .slice(0, 200)
        .map((c) => ({
          updateOne: {
            filter: { channelId: String(c.channelId).trim() },
            update: {
              $setOnInsert: {
                channelId: String(c.channelId).trim(),
                name: String(c.name).trim(),
                avatar: String(c.avatar || "").trim(),
              },
            },
            upsert: true,
          },
        }));

      if (ops.length > 0) {
        await Subscription.bulkWrite(ops, { ordered: false });
      }
      const subscriptions = await Subscription.find({})
        .sort({ createdAt: -1 })
        .lean();
      return NextResponse.json({ subscriptions, imported: ops.length }, { status: 201 });
    }

    const channelId = String(body.channelId || "").trim();
    const name = String(body.name || "").trim();
    if (!channelId || !name) {
      return NextResponse.json(
        { error: "Missing required fields: channelId and name" },
        { status: 400 }
      );
    }

    const subscription = await Subscription.findOneAndUpdate(
      { channelId },
      {
        $set: {
          name,
          avatar: String(body.avatar || "").trim(),
        },
      },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({ subscription }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to subscribe";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const channelId = searchParams.get("channelId");

    if (!channelId) {
      return NextResponse.json(
        { error: "Missing channelId query param" },
        { status: 400 }
      );
    }

    await Subscription.findOneAndDelete({ channelId: channelId.trim() });
    return NextResponse.json({ deleted: true, channelId });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to unsubscribe";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
