import { NextRequest, NextResponse } from "next/server";
import {
  defaultVerifyPublicFields,
  normalizeVerifyPublicFields,
  VERIFY_PUBLIC_FIELD_META,
  VERIFY_PUBLIC_FIELD_KEYS,
} from "@/lib/authenticity/verify-public-fields";
import { VERIFY_STATUS_META } from "@/lib/authenticity/verify-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function GET() {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const tenantId = auth.ctx.profile.tenantId;
  let prefs = defaultVerifyPublicFields();
  let branding: Record<string, unknown> = {};

  if (tenantId) {
    const admin = createAdminClient();
    if (admin) {
      const { data } = await admin
        .from("tenants")
        .select("branding")
        .eq("id", tenantId)
        .maybeSingle();
      branding = (data?.branding as Record<string, unknown>) || {};
      prefs = normalizeVerifyPublicFields(branding.verifyPublicFields);
    }
  }

  return NextResponse.json({
    ok: true,
    fields: prefs,
    fieldMeta: VERIFY_PUBLIC_FIELD_META,
    fieldKeys: VERIFY_PUBLIC_FIELD_KEYS,
    statuses: Object.values(VERIFY_STATUS_META).filter(
      (s) => s.label !== "INVALID",
    ),
    statusesNote:
      "Statuses are system outcomes. Issue → VALID, revoke → REVOKED, share expiry → EXPIRED, unknown DID → NOT FOUND, draft/pending seal → PENDING.",
    tenantId,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const tenantId = auth.ctx.profile.tenantId;
  if (!tenantId) {
    return NextResponse.json(
      { error: "No tenant assigned — cannot save verify field prefs." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const prefs = normalizeVerifyPublicFields(body.fields ?? body.verifyPublicFields);

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: existing } = await admin
    .from("tenants")
    .select("branding")
    .eq("id", tenantId)
    .maybeSingle();

  const branding = {
    ...((existing?.branding as Record<string, unknown>) || {}),
    verifyPublicFields: prefs,
  };

  const { error } = await admin
    .from("tenants")
    .update({ branding })
    .eq("id", tenantId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, fields: prefs });
}
