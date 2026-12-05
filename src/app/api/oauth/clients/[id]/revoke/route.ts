import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const { id } = await ctx.params;

  const { data: existing } = await auth.ctx.client
    .from("oauth_clients")
    .select("id, tenant_id")
    .eq("id", id)
    .maybeSingle();
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    existing.tenant_id !== auth.ctx.profile.tenantId
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { data, error } = await auth.ctx.client
    .from("oauth_clients")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, client_id, revoked_at")
    .single();
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: existing.tenant_id,
      action: "oauth_client.revoke",
      resourceType: "oauth_client",
      resourceId: id,
      detail: {},
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, client: data });
}
