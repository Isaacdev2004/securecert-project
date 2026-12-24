import { NextRequest, NextResponse } from "next/server";
import {
  affiliateStats,
  getAffiliateByCode,
  getAffiliateByEmail,
  listReferrals,
} from "@/lib/ops/desk-store";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim();
  const code = String(body.code || "").trim().toUpperCase();
  if (!email || !code) {
    return NextResponse.json(
      { ok: false, error: "Email and affiliate code are required." },
      { status: 400 },
    );
  }

  const byCode = await getAffiliateByCode(code);
  const byEmail = await getAffiliateByEmail(email);
  if (!byCode || !byEmail || byCode.id !== byEmail.id) {
    return NextResponse.json(
      { ok: false, error: "No affiliate match for that email and code." },
      { status: 404 },
    );
  }

  const referrals = await listReferrals(byCode.id);
  const stats = affiliateStats(byCode.id, referrals);
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    ok: true,
    affiliate: byCode,
    link: `${origin}/?ref=${byCode.code}`,
    stats,
    referrals: referrals.filter((r) => r.kind !== "CLICK").slice(0, 50),
  });
}
