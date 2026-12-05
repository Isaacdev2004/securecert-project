import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(clientKey(req, "keys:revoke"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const { data: existing, error: loadErr } = await auth.ctx.client
    .from("api_keys")
    .select("id, tenant_id, revoked_at")
    .eq("id", id)
    .maybeSingle();

  if (loadErr || !existing) {
    return NextResponse.json({ ok: false, error: "API key not found" }, { status: 404 });
  }

  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    existing.tenant_id !== auth.ctx.profile.tenantId
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { data, error } = await auth.ctx.client
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, name, key_prefix, revoked_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: existing.tenant_id,
      action: "api_key.revoke",
      resourceType: "api_key",
      resourceId: id,
      detail: {},
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, key: { ...data, status: "REVOKED" } });
}
