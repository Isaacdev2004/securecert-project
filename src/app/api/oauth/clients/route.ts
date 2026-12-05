import { NextRequest, NextResponse } from "next/server";
import { mintClientCredentials, normalizeCertFingerprint } from "@/lib/ops/oauth";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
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
    .from("oauth_clients")
    .select(
      "id, tenant_id, name, client_id, scopes, mtls_fingerprint, revoked_at, last_used_at, created_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, clients: data || [] });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "oauth:clients"), 15);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? String(body.tenantId || auth.ctx.profile.tenantId || "")
      : auth.ctx.profile.tenantId;
  const scopes = Array.isArray(body.scopes)
    ? body.scopes.map(String)
    : ["credential:issue", "credential:verify"];
  const mtls = normalizeCertFingerprint(body.mtlsFingerprint || body.mtls_fingerprint);

  if (!name || !tenantId) {
    return NextResponse.json(
      { ok: false, error: "name and tenantId required" },
      { status: 400 },
    );
  }

  const minted = mintClientCredentials({ prefix: "lsapp" });
  const { data, error } = await auth.ctx.client
    .from("oauth_clients")
    .insert({
      tenant_id: tenantId,
      name,
      client_id: minted.clientId,
      client_secret_hash: minted.clientSecretHash,
      scopes,
      mtls_fingerprint: mtls,
    })
    .select(
      "id, tenant_id, name, client_id, scopes, mtls_fingerprint, created_at",
    )
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId,
      action: "oauth_client.create",
      resourceType: "oauth_client",
      resourceId: data.id,
      detail: { name, mtls: Boolean(mtls) },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    client: data,
    clientSecret: minted.clientSecret,
    tokenUrl: "/api/oauth/token",
    warning: "Copy client_secret now. mTLS fingerprint optional but recommended.",
  });
}
