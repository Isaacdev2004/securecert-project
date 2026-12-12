import { NextRequest, NextResponse } from "next/server";
import {
  isVerifyAccessGateEnabled,
  redeemVerifyAccessCode,
  verifyAccessPublicConfig,
} from "@/lib/authenticity/access-code";

/** GET — whether the public verify access gate is on. */
export async function GET() {
  return NextResponse.json({ ok: true, ...verifyAccessPublicConfig() });
}

/** POST — validate an access code (private key) for unlocked verify. */
export async function POST(req: NextRequest) {
  if (!isVerifyAccessGateEnabled()) {
    return NextResponse.json({
      ok: true,
      unlocked: true,
      message: "Access gate is disabled.",
    });
  }

  const body = await req.json().catch(() => ({}));
  const code = String(body.accessCode || body.code || body.password || "").trim();

  if (!code) {
    return NextResponse.json(
      { ok: false, unlocked: false, error: "Enter your verification access code." },
      { status: 400 },
    );
  }

  const ok = await redeemVerifyAccessCode(code);
  if (!ok) {
    return NextResponse.json(
      { ok: false, unlocked: false, error: "Invalid access code." },
      { status: 401 },
    );
  }

  return NextResponse.json({
    ok: true,
    unlocked: true,
    message: "Access granted for this browser session.",
  });
}
