import { NextRequest, NextResponse } from "next/server";
import { mintApiKeySecret } from "@/lib/ops/api-keys";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "keys:get"), 40);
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

  let q = auth.ctx.client
    .from("api_keys")
    .select("id, tenant_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    keys: (data || []).map((k) => ({
      ...k,
      status: k.revoked_at ? "REVOKED" : "ACTIVE",
    })),
  });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "keys:post"), 15);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || body.label || "").trim();
  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? String(body.tenantId || auth.ctx.profile.tenantId || "")
      : auth.ctx.profile.tenantId;

  if (!name) {
    return NextResponse.json({ ok: false, error: "name required" }, { status: 400 });
  }
  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const scopes = Array.isArray(body.scopes)
    ? body.scopes.map(String)
    : ["credential:issue", "credential:register", "credential:verify"];

  const minted = mintApiKeySecret("live");
  const { data, error } = await auth.ctx.client
    .from("api_keys")
    .insert({
      tenant_id: tenantId,
      name,
      key_prefix: minted.prefix,
      key_hash: minted.keyHash,
      scopes,
    })
    .select("id, tenant_id, name, key_prefix, scopes, created_at, revoked_at")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId,
      action: "api_key.create",
      resourceType: "api_key",
      resourceId: data.id,
      detail: { name, prefix: minted.prefix },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    key: { ...data, status: "ACTIVE" },
    secret: minted.secret,
    warning: "Copy the secret now — it is not stored in plaintext.",
  });
}
