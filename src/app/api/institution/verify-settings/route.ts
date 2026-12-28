import { NextRequest, NextResponse } from "next/server";
import {
  VERIFY_PUBLIC_FIELD_KEYS,
  VERIFY_TEMPLATE_BRANDING_KEY,
  VERIFY_TEMPLATE_FIELDS,
  VERIFY_TEMPLATE_KINDS,
  normalizeVerifyPublicFields,
  verifyFieldMeta,
  verifyPrefsFromBranding,
  type VerifyTemplateKind,
} from "@/lib/authenticity/verify-public-fields";
import { VERIFY_STATUS_META } from "@/lib/authenticity/verify-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrgPrivilege } from "@/lib/institution/privileges";
import {
  logoUrlFromBranding,
  mergeFileBranding,
  readFileBranding,
} from "@/lib/ops/tenant-branding";
import { requireIssuer } from "@/lib/supabase/server-auth";

function templateMeta() {
  return VERIFY_TEMPLATE_KINDS.map((t) => ({
    ...t,
    fields: VERIFY_TEMPLATE_FIELDS[t.kind].map((key) => ({
      key,
      ...verifyFieldMeta(key, t.kind),
    })),
  }));
}

export async function GET() {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const tenantId = auth.ctx.profile.tenantId;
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
    }
    if (!logoUrlFromBranding(branding)) {
      branding = { ...branding, ...(await readFileBranding(tenantId)) };
    }
  }

  return NextResponse.json({
    ok: true,
    // Certificate / document page (kept for older clients)
    fields: verifyPrefsFromBranding(branding, "certificate"),
    idCardFields: verifyPrefsFromBranding(branding, "id_card"),
    logoUrl: logoUrlFromBranding(branding),
    templates: templateMeta(),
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
  const privilege = await requireOrgPrivilege(auth.ctx, "manage_settings");
  if (!privilege.ok) {
    return NextResponse.json(
      { error: privilege.error },
      { status: privilege.status },
    );
  }

  const tenantId = auth.ctx.profile.tenantId;
  if (!tenantId) {
    return NextResponse.json(
      { error: "No tenant assigned — cannot save verify field prefs." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const kind: VerifyTemplateKind =
    body.kind === "id_card" ? "id_card" : "certificate";
  const prefs = normalizeVerifyPublicFields(
    body.fields ?? body.verifyPublicFields,
  );
  const logoUrl =
    typeof body.logoUrl === "string" ? body.logoUrl.trim() : undefined;

  const admin = createAdminClient();
  const patch: Record<string, unknown> = {
    [VERIFY_TEMPLATE_BRANDING_KEY[kind]]: prefs,
  };
  if (logoUrl !== undefined) patch.logoUrl = logoUrl || null;

  if (admin) {
    const { data: existing } = await admin
      .from("tenants")
      .select("branding")
      .eq("id", tenantId)
      .maybeSingle();

    const branding = {
      ...((existing?.branding as Record<string, unknown>) || {}),
      ...patch,
    };

    const { error } = await admin
      .from("tenants")
      .update({ branding })
      .eq("id", tenantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      kind,
      fields: prefs,
      logoUrl: logoUrlFromBranding(branding),
    });
  }

  const branding = await mergeFileBranding(tenantId, patch);
  return NextResponse.json({
    ok: true,
    kind,
    fields: prefs,
    logoUrl: logoUrlFromBranding(branding),
    demo: true,
  });
}
