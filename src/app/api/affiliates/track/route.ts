import { NextRequest, NextResponse } from "next/server";
import { AFFILIATE_COOKIE, recordReferral } from "@/lib/ops/desk-store";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(
    body.code || req.cookies.get(AFFILIATE_COOKIE)?.value || "",
  )
    .trim()
    .toUpperCase();
  if (!code) {
    return NextResponse.json({ ok: true, skipped: true });
  }
  const referral = await recordReferral({ code, kind: "CLICK" });
  return NextResponse.json({ ok: true, recorded: Boolean(referral) });
}
