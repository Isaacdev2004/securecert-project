import { NextRequest, NextResponse } from "next/server";
import { hashInviteToken } from "@/lib/ops/api-keys";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/server-auth";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "invites:accept"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "token required" }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Service role required to accept invites" },
      { status: 503 },
    );
  }

  const tokenHash = hashInviteToken(token);
  const { data: invite, error } = await admin
    .from("invites")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (error || !invite) {
    return NextResponse.json({ ok: false, error: "Invalid invite" }, { status: 404 });
  }
  if (invite.accepted_at) {
    return NextResponse.json({ ok: false, error: "Invite already used" }, { status: 409 });
  }
  if (new Date(invite.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ ok: false, error: "Invite expired" }, { status: 410 });
  }

  const userEmail = auth.ctx.profile.email.toLowerCase();
  if (userEmail !== String(invite.email).toLowerCase()) {
    return NextResponse.json(
      {
        ok: false,
        error: `Sign in as ${invite.email} to accept this invite.`,
      },
      { status: 403 },
    );
  }

  const { error: profileErr } = await admin
    .from("profiles")
    .update({
      role: invite.app_role,
      tenant_id: invite.tenant_id,
    })
    .eq("id", auth.ctx.profile.id);

  if (profileErr) {
    return NextResponse.json({ ok: false, error: profileErr.message }, { status: 500 });
  }

  if (invite.tenant_id && invite.org_role) {
    await admin.from("tenant_memberships").upsert(
      {
        tenant_id: invite.tenant_id,
        user_id: auth.ctx.profile.id,
        org_role: invite.org_role,
        status: "ACTIVE",
      },
      { onConflict: "tenant_id,user_id" },
    );
  }

  // Multi-admin: SUPER_ADMIN invites also get platform membership when tenant set
  if (invite.app_role === "SUPER_ADMIN" && invite.tenant_id) {
    await admin.from("tenant_memberships").upsert(
      {
        tenant_id: invite.tenant_id,
        user_id: auth.ctx.profile.id,
        org_role: "ADMIN",
        status: "ACTIVE",
      },
      { onConflict: "tenant_id,user_id" },
    );
  }

  await admin
    .from("invites")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id);

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: invite.tenant_id,
      action: "invite.accept",
      resourceType: "invite",
      resourceId: invite.id,
      detail: { appRole: invite.app_role, orgRole: invite.org_role },
    },
    admin,
  );

  return NextResponse.json({
    ok: true,
    role: invite.app_role,
    tenantId: invite.tenant_id,
  });
}
