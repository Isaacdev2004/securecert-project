import { NextResponse } from "next/server";
import { twoFactorCookieNames } from "@/lib/auth/otp";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  for (const name of twoFactorCookieNames()) {
    res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  return res;
}
