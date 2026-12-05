import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { inviteEmail, sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { mintInviteToken } from "@/lib/ops/api-keys";
import { requireIssuer } from "@/lib/supabase/server-auth";

function appUrl() {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_URL?.replace(/^/, "https://") ||
    "http://localhost:3000"
  );
}

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "partner-schools:get"), 40);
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

  const partnerTenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? req.nextUrl.searchParams.get("tenantId") || auth.ctx.profile.tenantId
      : auth.ctx.profile.tenantId;

  if (!partnerTenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const { data, error } = await auth.ctx.client
    .from("partner_schools")
    .select("*")
    .eq("partner_tenant_id", partnerTenantId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, schools: data || [] });
}

/** Invite / register a school under this partner channel. */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "partner-schools:post"), 15);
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

  const body = await req.json().catch(() => ({}));
  const displayName = String(body.name || body.displayName || "").trim();
  const region = String(body.region || "").trim() || null;
  const sisProduct = String(body.sisProduct || "").trim() || null;
  const invitedEmail = String(body.email || body.invitedEmail || "")
    .trim()
    .toLowerCase() || null;
  const partnerTenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? String(body.tenantId || auth.ctx.profile.tenantId || "")
      : auth.ctx.profile.tenantId;

  if (!displayName) {
    return NextResponse.json({ ok: false, error: "name required" }, { status: 400 });
  }
  if (!partnerTenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const { data, error } = await auth.ctx.client
    .from("partner_schools")
    .insert({
      partner_tenant_id: partnerTenantId,
      display_name: displayName,
      region,
      sis_product: sisProduct,
      status: "PENDING",
      invited_email: invitedEmail,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  let inviteUrl: string | undefined;
  if (invitedEmail) {
    const { token, tokenHash } = mintInviteToken();
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await auth.ctx.client.from("invites").insert({
      tenant_id: partnerTenantId,
      email: invitedEmail,
      app_role: "INSTITUTION",
      org_role: "OWNER",
      token_hash: tokenHash,
      invited_by: auth.ctx.profile.id,
      expires_at: expires,
    });
    inviteUrl = `${appUrl().replace(/\/$/, "")}/invite/${token}`;
    const mail = inviteEmail({
      inviteeEmail: invitedEmail,
      role: "INSTITUTION",
      orgName: displayName,
      acceptUrl: inviteUrl,
      inviterName: auth.ctx.profile.fullName,
    });
    void sendEmail({ to: invitedEmail, ...mail });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: partnerTenantId,
      action: "partner_school.invite",
      resourceType: "partner_school",
      resourceId: data.id,
      detail: { displayName, invitedEmail },
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, school: data, inviteUrl });
}
