import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

const ALLOWED = new Set(["PENDING", "ACTIVE", "SANDBOX", "SUSPENDED"]);

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(clientKey(req, "partner-schools:patch"), 30);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (
    auth.ctx.profile.role !== "PARTNER" &&
    auth.ctx.profile.role !== "SUPER_ADMIN"
  ) {
    return NextResponse.json({ ok: false, error: "Partner role required" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const status = String(body.status || "").toUpperCase();
  if (!ALLOWED.has(status)) {
    return NextResponse.json({ ok: false, error: "Invalid status" }, { status: 400 });
  }

  const { data: existing } = await auth.ctx.client
    .from("partner_schools")
    .select("id, partner_tenant_id")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    existing.partner_tenant_id !== auth.ctx.profile.tenantId
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const patch: Record<string, unknown> = { status };
  if (status === "ACTIVE") patch.activated_at = new Date().toISOString();

  const { data, error } = await auth.ctx.client
    .from("partner_schools")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: existing.partner_tenant_id,
      action: "partner_school.status",
      resourceType: "partner_school",
      resourceId: id,
      detail: { status },
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, school: data });
}
