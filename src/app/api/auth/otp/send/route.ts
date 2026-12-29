import { NextRequest, NextResponse } from "next/server";
import { sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { generateOtp, otpEmail, saveOtp, twoFactorCookieName } from "@/lib/auth/otp";
import { resolveVehicleActor } from "@/lib/vehicles/actor";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "otp:send"), 8, 10 * 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Too many codes. Wait a few minutes." }, { status: 429 });
  }
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in with your password first." }, { status: 401 });
  }
  const code = generateOtp();
  await saveOtp(actor.email, code);
  const mail = otpEmail(code);
  const sent = await sendEmail({ to: actor.email, ...mail });
  const res = NextResponse.json({
    ok: true,
    emailHint: actor.email.replace(/(.{2}).*(@.*)/, "$1•••$2"),
    skipped: Boolean(sent.skipped),
    demoCode: sent.skipped && isDemoAuthAllowedServer() ? code : undefined,
    error: sent.ok ? undefined : sent.error,
  });
  res.cookies.set(twoFactorCookieName(), "", { path: "/", maxAge: 0 });
  return res;
}
