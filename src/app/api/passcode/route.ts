import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { connectToDatabase } from "@/lib/mongodb";
import { AppSetting } from "@/models/AppSetting";

const PASSCODE_KEY = "app_passcode_hash";

function hashPin(pin: string): string {
  return crypto
    .createHash("sha256")
    .update(`musi-cozy-salt::${pin}`)
    .digest("hex");
}

function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function GET() {
  try {
    await connectToDatabase();
    const doc = await AppSetting.findOne({ key: PASSCODE_KEY }).lean();
    return NextResponse.json({ enabled: Boolean(doc?.value) });
  } catch {
    return NextResponse.json({ enabled: false });
  }
}

export async function POST(request: Request) {
  try {
    await connectToDatabase();
    const body = (await request.json()) as {
      action?: "verify" | "set" | "disable";
      pin?: string;
      currentPin?: string;
    };

    const existing = await AppSetting.findOne({ key: PASSCODE_KEY });

    if (body.action === "verify") {
      if (!existing) {
        return NextResponse.json({ ok: true });
      }
      const pin = String(body.pin || "");
      const ok = isValidPin(pin) && hashPin(pin) === existing.value;
      return NextResponse.json({ ok }, { status: ok ? 200 : 401 });
    }

    if (body.action === "set") {
      const pin = String(body.pin || "");
      if (!isValidPin(pin)) {
        return NextResponse.json(
          { error: "กรุณากรอกรหัส PIN ตัวเลข 4 หลัก" },
          { status: 400 }
        );
      }

      if (existing) {
        const currentPin = String(body.currentPin || "");
        if (hashPin(currentPin) !== existing.value) {
          return NextResponse.json(
            { error: "รหัส PIN เดิมไม่ถูกต้อง" },
            { status: 401 }
          );
        }
        existing.value = hashPin(pin);
        await existing.save();
      } else {
        await AppSetting.create({
          key: PASSCODE_KEY,
          value: hashPin(pin),
        });
      }

      return NextResponse.json({ ok: true, enabled: true });
    }

    if (body.action === "disable") {
      if (existing) {
        const currentPin = String(body.currentPin || "");
        if (hashPin(currentPin) !== existing.value) {
          return NextResponse.json(
            { error: "รหัส PIN เดิมไม่ถูกต้อง" },
            { status: 401 }
          );
        }
        await AppSetting.deleteOne({ key: PASSCODE_KEY });
      }
      return NextResponse.json({ ok: true, enabled: false });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Passcode error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
