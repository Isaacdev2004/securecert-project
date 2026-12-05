import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "webhooks:get"), 60);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? req.nextUrl.searchParams.get("tenantId") || auth.ctx.profile.tenantId
      : auth.ctx.profile.tenantId;

  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const { data, error } = await auth.ctx.client
    .from("webhooks")
    .select("id, url, events, secret, active, created_at")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    webhooks: (data || []).map((w) => ({
      id: w.id,
      url: w.url,
      events: w.events,
      secretMasked: `••••${String(w.secret || "").slice(-4)}`,
      active: w.active,
      createdAt: w.created_at,
    })),
  });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "webhooks:post"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? String(body.tenantId || auth.ctx.profile.tenantId || "")
      : auth.ctx.profile.tenantId;

  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "No tenant assigned" }, { status: 403 });
  }

  const url = String(body.url || "").trim();
  const events = Array.isArray(body.events)
    ? body.events.map(String)
    : ["credential.issued", "credential.revoked"];

  if (!url.startsWith("https://") && !url.startsWith("http://localhost")) {
    return NextResponse.json(
      { ok: false, error: "url must be https (or localhost for dev)" },
      { status: 400 },
    );
  }

  const secret = randomBytes(16).toString("hex");
  const { data, error } = await auth.ctx.client
    .from("webhooks")
    .insert({
      tenant_id: tenantId,
      url,
      events,
      secret,
      active: true,
    })
    .select("id, url, events, secret, active, created_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId,
      action: "webhook.create",
      resourceType: "webhook",
      resourceId: data.id,
      detail: { url, events },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    webhook: {
      id: data.id,
      url: data.url,
      events: data.events,
      secret: data.secret,
      active: data.active,
      createdAt: data.created_at,
    },
  });
}
