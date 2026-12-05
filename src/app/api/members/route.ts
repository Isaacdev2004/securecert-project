import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireUser } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? req.nextUrl.searchParams.get("tenantId") || auth.ctx.profile.tenantId
      : auth.ctx.profile.tenantId;

  // Platform admins list
  if (req.nextUrl.searchParams.get("scope") === "admins") {
    if (auth.ctx.profile.role !== "SUPER_ADMIN") {
      return NextResponse.json({ ok: false, error: "SUPER_ADMIN required" }, { status: 403 });
    }
    const { data, error } = await auth.ctx.client
      .from("profiles")
      .select("id, email, full_name, role, tenant_id")
      .eq("role", "SUPER_ADMIN")
      .order("email", { ascending: true });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, admins: data || [] });
  }

  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const { data: memberships, error } = await auth.ctx.client
    .from("tenant_memberships")
    .select("id, tenant_id, user_id, org_role, status, created_at")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });

  if (error) {
    // Table may not exist yet — fall back to profiles on tenant
    const { data: profiles } = await auth.ctx.client
      .from("profiles")
      .select("id, email, full_name, role, tenant_id")
      .eq("tenant_id", tenantId);
    return NextResponse.json({
      ok: true,
      source: "profiles",
      members: (profiles || []).map((p) => ({
        id: p.id,
        user_id: p.id,
        email: p.email,
        full_name: p.full_name,
        org_role: p.role === "INSTITUTION" ? "OWNER" : "OPERATOR",
        status: "ACTIVE",
        app_role: p.role,
      })),
    });
  }

  const userIds = (memberships || []).map((m) => m.user_id);
  const { data: profiles } = userIds.length
    ? await auth.ctx.client
        .from("profiles")
        .select("id, email, full_name, role")
        .in("id", userIds)
    : { data: [] as { id: string; email: string; full_name: string; role: string }[] };

  const byId = new Map((profiles || []).map((p) => [p.id, p]));
  return NextResponse.json({
    ok: true,
    source: "memberships",
    members: (memberships || []).map((m) => {
      const p = byId.get(m.user_id);
      return {
        ...m,
        email: p?.email,
        full_name: p?.full_name,
        app_role: p?.role,
      };
    }),
  });
}

export async function PATCH(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "members:patch"), 30);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const membershipId = String(body.id || "").trim();
  const orgRole = String(body.orgRole || "").toUpperCase();
  const status = body.status ? String(body.status).toUpperCase() : null;

  if (!membershipId) {
    return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
  }

  const patch: Record<string, string> = {};
  if (orgRole) patch.org_role = orgRole;
  if (status) patch.status = status;

  const { data, error } = await auth.ctx.client
    .from("tenant_memberships")
    .update(patch)
    .eq("id", membershipId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: data.tenant_id,
      action: "membership.update",
      resourceType: "tenant_membership",
      resourceId: membershipId,
      detail: patch,
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, member: data });
}
