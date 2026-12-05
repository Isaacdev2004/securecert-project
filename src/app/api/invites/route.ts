import { NextRequest, NextResponse } from "next/server";
import { mintInviteToken } from "@/lib/ops/api-keys";
import { writeAuditEvent } from "@/lib/ops/audit";
import { inviteEmail, sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireUser } from "@/lib/supabase/server-auth";
import type { AppRole } from "@/lib/types";

const PORTAL_ROLES: AppRole[] = [
  "INSTITUTION",
  "PARTNER",
  "VERIFIER",
  "STUDENT",
  "SUPER_ADMIN",
];

function appUrl(req: NextRequest) {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin ||
    "http://localhost:3000"
  );
}

export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let q = auth.ctx.client
    .from("invites")
    .select(
      "id, email, app_role, org_role, tenant_id, expires_at, accepted_at, created_at, invited_by",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (auth.ctx.profile.role !== "SUPER_ADMIN") {
    if (!auth.ctx.profile.tenantId) {
      return NextResponse.json({ ok: true, invites: [] });
    }
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  } else {
    const tenantId = req.nextUrl.searchParams.get("tenantId");
    if (tenantId) q = q.eq("tenant_id", tenantId);
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, invites: data || [] });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "invites:post"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  const appRole = String(body.appRole || body.role || "STUDENT").toUpperCase() as AppRole;
  const orgRole = body.orgRole ? String(body.orgRole).toUpperCase() : null;
  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? (body.tenantId ? String(body.tenantId) : auth.ctx.profile.tenantId)
      : auth.ctx.profile.tenantId;

  if (!email) {
    return NextResponse.json({ ok: false, error: "email required" }, { status: 400 });
  }
  if (!PORTAL_ROLES.includes(appRole)) {
    return NextResponse.json({ ok: false, error: "Invalid app role" }, { status: 400 });
  }

  // Only SUPER_ADMIN may invite SUPER_ADMIN; tenants invite within their org
  if (appRole === "SUPER_ADMIN" && auth.ctx.profile.role !== "SUPER_ADMIN") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    !["INSTITUTION", "PARTNER"].includes(auth.ctx.profile.role)
  ) {
    return NextResponse.json({ ok: false, error: "Cannot invite" }, { status: 403 });
  }
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && !tenantId) {
    return NextResponse.json({ ok: false, error: "tenant required" }, { status: 400 });
  }

  const { token, tokenHash } = mintInviteToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await auth.ctx.client
    .from("invites")
    .insert({
      tenant_id: tenantId,
      email,
      app_role: appRole,
      org_role: orgRole,
      token_hash: tokenHash,
      invited_by: auth.ctx.profile.id,
      expires_at: expiresAt,
    })
    .select("id, email, app_role, org_role, tenant_id, expires_at, created_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const acceptUrl = `${appUrl(req).replace(/\/$/, "")}/invite/${token}`;
  const mail = inviteEmail({
    inviteeEmail: email,
    role: appRole,
    acceptUrl,
    inviterName: auth.ctx.profile.fullName,
  });
  const sent = await sendEmail({ to: email, ...mail });

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: tenantId || null,
      action: "invite.create",
      resourceType: "invite",
      resourceId: data.id,
      detail: { email, appRole, orgRole, emailed: !sent.skipped },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    invite: data,
    acceptUrl,
    emailSkipped: Boolean(sent.skipped),
  });
}
