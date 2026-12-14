import { NextRequest, NextResponse } from "next/server";
import {
  listAccessCodesForTenant,
  mintManualAccessCode,
} from "@/lib/authenticity/access-code";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function GET() {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const codes = await listAccessCodesForTenant(auth.ctx.profile.tenantId);
  return NextResponse.json({ ok: true, codes });
}

export async function POST(req: NextRequest) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const quantity = Math.min(Math.max(1, Number(body.quantity) || 1), 50);
  const maxUses =
    body.maxUses === null || body.maxUses === ""
      ? null
      : Number(body.maxUses) || null;
  const expiresInDays =
    body.expiresInDays === null || body.expiresInDays === ""
      ? 180
      : Number(body.expiresInDays);

  const result = await mintManualAccessCode({
    label: String(body.label || "Issuer mint · certificate owner"),
    buyerEmail: body.buyerEmail ? String(body.buyerEmail) : null,
    tenantId: auth.ctx.profile.tenantId,
    maxUses,
    expiresInDays,
    quantity,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    codes: result.codes,
    note: "Copy plain codes now — they are shown only once.",
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  const status = String(body.status || "REVOKED").toUpperCase();
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }
  if (!["ACTIVE", "REVOKED", "EXPIRED"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { error } = await admin
    .from("verify_access_codes")
    .update({ status })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id, status });
}
