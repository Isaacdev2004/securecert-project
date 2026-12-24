import { NextRequest, NextResponse } from "next/server";
import { requireDeskStaff } from "@/lib/ops/desk-auth";
import {
  affiliateStats,
  listAffiliates,
  listReferrals,
  patchAffiliate,
  patchReferral,
} from "@/lib/ops/desk-store";

export async function GET() {
  const staff = await requireDeskStaff();
  if (!staff.ok) {
    return NextResponse.json({ ok: false, error: staff.error }, { status: staff.status });
  }
  const [affiliates, referrals] = await Promise.all([
    listAffiliates(),
    listReferrals(),
  ]);
  return NextResponse.json({
    ok: true,
    affiliates: affiliates.map((a) => ({
      ...a,
      stats: affiliateStats(a.id, referrals),
    })),
    referrals: referrals.slice(0, 200),
  });
}

export async function PATCH(req: NextRequest) {
  const staff = await requireDeskStaff();
  if (!staff.ok) {
    return NextResponse.json({ ok: false, error: staff.error }, { status: staff.status });
  }
  const body = await req.json().catch(() => ({}));
  if (body.referralId) {
    const referral = await patchReferral(String(body.referralId), {
      commissionStatus: body.commissionStatus,
      kind: body.kind,
    });
    if (!referral) {
      return NextResponse.json({ ok: false, error: "Referral not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, referral });
  }
  if (body.affiliateId) {
    const affiliate = await patchAffiliate(String(body.affiliateId), {
      status: body.status,
      commissionNgn:
        body.commissionNgn != null ? Number(body.commissionNgn) : undefined,
    });
    if (!affiliate) {
      return NextResponse.json({ ok: false, error: "Affiliate not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, affiliate });
  }
  return NextResponse.json({ ok: false, error: "Nothing to update." }, { status: 400 });
}
