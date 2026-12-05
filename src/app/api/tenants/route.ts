import { NextRequest, NextResponse } from "next/server";
import { randomBytes, randomUUID } from "crypto";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireUser } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "tenants:get"), 60);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let q = auth.ctx.client
    .from("tenants")
    .select("id, name, slug, kind, status, branding, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("id", auth.ctx.profile.tenantId);
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, tenants: data || [] });
}

/** Provision a tenant (SUPER_ADMIN only). */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "tenants:post"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.ctx.profile.role !== "SUPER_ADMIN") {
    return NextResponse.json({ ok: false, error: "SUPER_ADMIN required" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const kind = String(body.kind || "INSTITUTION").toUpperCase();
  const domain = String(body.domain || "").trim().toLowerCase();
  if (!name) {
    return NextResponse.json({ ok: false, error: "name required" }, { status: 400 });
  }

  const slug =
    String(body.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || `tenant-${randomBytes(3).toString("hex")}`;

  const id = randomUUID();
  const { data, error } = await auth.ctx.client
    .from("tenants")
    .insert({
      id,
      name,
      slug,
      kind: ["INSTITUTION", "PARTNER", "PLATFORM"].includes(kind)
        ? kind
        : "INSTITUTION",
      status: "ACTIVE",
      branding: domain ? { domain } : {},
    })
    .select("id, name, slug, kind, status, branding, created_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const token = randomBytes(16).toString("hex");
  if (domain) {
    await auth.ctx.client.from("dns_challenges").insert({
      tenant_id: id,
      domain,
      token,
    });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: id,
      action: "tenant.provision",
      resourceType: "tenant",
      resourceId: id,
      detail: { name, slug, domain },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    tenant: data,
    dnsChallenge: domain
      ? {
          domain,
          recordName: `_legitscan.${domain}`,
          recordType: "TXT",
          recordValue: `legitscan-verify=${token}`,
        }
      : null,
  });
}
