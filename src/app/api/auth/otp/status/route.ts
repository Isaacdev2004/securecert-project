import { NextRequest, NextResponse } from "next/server";
import { twoFactorCookieMatches, twoFactorCookieName } from "@/lib/auth/otp";
import { resolveVehicleActor } from "@/lib/vehicles/actor";

export async function GET(req: NextRequest) {
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: true, signedIn: false, verified: false });
  }
  const raw = req.cookies.get(twoFactorCookieName())?.value;
  const verified = twoFactorCookieMatches(raw, actor.id, actor.email);
  return NextResponse.json({ ok: true, signedIn: true, verified });
}
