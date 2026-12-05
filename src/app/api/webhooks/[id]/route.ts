import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { deliverWebhook } from "@/lib/ops/webhooks";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";
import { randomUUID } from "crypto";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (body.url != null) patch.url = String(body.url).trim();
  if (body.events != null) patch.events = body.events;
  if (body.active != null) patch.active = Boolean(body.active);

  let q = auth.ctx.client.from("webhooks").update(patch).eq("id", id);
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }
  const { data, error } = await q.select("id, url, events, active").maybeSingle();
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, webhook: data });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const { id } = await ctx.params;
  let q = auth.ctx.client.from("webhooks").delete().eq("id", id);
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }
  const { error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: auth.ctx.profile.tenantId,
      action: "webhook.delete",
      resourceType: "webhook",
      resourceId: id,
    },
    auth.ctx.client,
  );
  return NextResponse.json({ ok: true });
}

/** POST /api/webhooks/:id — send a test ping delivery */
export async function POST(req: NextRequest, ctx: Ctx) {
  const rl = rateLimit(clientKey(req, "webhooks:ping"), 10);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  let q = auth.ctx.client
    .from("webhooks")
    .select("id, url, secret, tenant_id, active")
    .eq("id", id);
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }
  const { data: hook, error } = await q.maybeSingle();
  if (error || !hook) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  const result = await deliverWebhook({
    url: hook.url,
    secret: hook.secret || "legitscan",
    payload: {
      id: randomUUID(),
      type: "webhook.test",
      createdAt: new Date().toISOString(),
      data: { webhookId: hook.id },
    },
  });

  await auth.ctx.client.from("webhook_deliveries").insert({
    webhook_id: hook.id,
    event_type: "webhook.test",
    payload: { type: "webhook.test" },
    status_code: result.status,
    latency_ms: result.latencyMs,
    ok: result.ok,
    error: result.error || null,
  });

  return NextResponse.json({ ok: result.ok, delivery: result });
}
