import { NextRequest, NextResponse } from "next/server";
import { sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { issueOtp, otpEmail, twoFactorCookieNames } from "@/lib/auth/otp";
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
  const body = (await req.json().catch(() => ({}))) as { rotate?: boolean };
  const issued = await issueOtp(actor.email, Boolean(body.rotate));
  let sent: { ok: boolean; skipped?: boolean; error?: string } = { ok: true };
  if (issued.code) {
    sent = await sendEmail({ to: actor.email, ...otpEmail(issued.code) });
  }
  const res = NextResponse.json({
    ok: true,
    reused: issued.reused,
    emailed: Boolean(issued.code),
    emailHint: actor.email.replace(/(.{2}).*(@.*)/, "$1•••$2"),
    skipped: Boolean(sent.skipped),
    demoCode:
      sent.skipped && isDemoAuthAllowedServer() ? issued.code || undefined : undefined,
    error: sent.ok ? undefined : sent.error,
  });
  if (!issued.reused) {
    for (const name of twoFactorCookieNames()) {
      res.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
  }
  return res;
}
