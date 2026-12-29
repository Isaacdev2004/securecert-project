import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import {
  twoFactorCookieName,
  twoFactorCookiePayload,
  verifyOtp,
} from "@/lib/auth/otp";
import { resolveVehicleActor } from "@/lib/vehicles/actor";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "otp:verify"), 20, 10 * 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Too many tries." }, { status: 429 });
  }
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in with your password first." }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = String(body.code || "").replace(/\D/g, "");
  if (code.length !== 6) {
    return NextResponse.json({ ok: false, error: "Enter the 6-digit code." }, { status: 400 });
  }
  const result = await verifyOtp(actor.email, code);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(twoFactorCookieName(), twoFactorCookiePayload(actor.id, actor.email), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
