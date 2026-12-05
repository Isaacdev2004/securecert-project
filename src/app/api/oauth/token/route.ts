import { NextRequest, NextResponse } from "next/server";
import { hashSecret } from "@/lib/ops/api-keys";
import {
  fingerprintMatches,
  signAccessToken,
} from "@/lib/ops/oauth";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

function formOrJson(req: NextRequest, body: Record<string, string>) {
  return {
    grantType: body.grant_type || body.grantType || "",
    clientId: body.client_id || body.clientId || "",
    clientSecret: body.client_secret || body.clientSecret || "",
    scope: body.scope || "",
  };
}

/** OAuth2 client_credentials token endpoint. */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "oauth:token"), 30);
  if (!rl.ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const ctype = req.headers.get("content-type") || "";
  let raw: Record<string, string> = {};
  if (ctype.includes("application/x-www-form-urlencoded")) {
    const text = await req.text();
    raw = Object.fromEntries(new URLSearchParams(text).entries());
  } else {
    raw = (await req.json().catch(() => ({}))) as Record<string, string>;
  }

  const { grantType, clientId, clientSecret, scope } = formOrJson(req, raw);
  if (grantType !== "client_credentials") {
    return NextResponse.json(
      { error: "unsupported_grant_type" },
      { status: 400 },
    );
  }
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "invalid_client" }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "server_error" }, { status: 503 });
  }

  const { data: client } = await admin
    .from("oauth_clients")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();

  if (!client || client.revoked_at) {
    return NextResponse.json({ error: "invalid_client" }, { status: 401 });
  }
  if (client.client_secret_hash !== hashSecret(clientSecret)) {
    return NextResponse.json({ error: "invalid_client" }, { status: 401 });
  }

  const presented =
    req.headers.get("x-client-cert-sha256") ||
    req.headers.get("x-amzn-mtls-clientcert-fingerprint");
  if (!fingerprintMatches(client.mtls_fingerprint, presented)) {
    return NextResponse.json(
      { error: "invalid_client", error_description: "mTLS fingerprint mismatch" },
      { status: 401 },
    );
  }

  const allowed = (client.scopes || []) as string[];
  const requested = scope
    ? scope.split(/[\s,]+/).filter(Boolean)
    : allowed;
  const scopes = requested.filter((s) => allowed.includes(s) || allowed.includes("*"));
  if (!scopes.length) {
    return NextResponse.json({ error: "invalid_scope" }, { status: 400 });
  }

  const minted = signAccessToken({
    sub: client.id,
    tenantId: client.tenant_id,
    clientId: client.client_id,
    scopes,
  });

  await admin
    .from("oauth_clients")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", client.id);

  return NextResponse.json({
    access_token: minted.token,
    token_type: "Bearer",
    expires_in: minted.expiresIn,
    scope: scopes.join(" "),
  });
}
