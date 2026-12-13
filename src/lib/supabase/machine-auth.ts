import { createHash } from "crypto";
import { NextRequest } from "next/server";
import { hashSecret } from "@/lib/ops/api-keys";
import {
  fingerprintMatches,
  normalizeCertFingerprint,
  verifyAccessToken,
  type OauthAccessClaims,
} from "@/lib/ops/oauth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getAuthedContext,
  type AuthedContext,
} from "@/lib/supabase/server-auth";
import type { AppRole } from "@/lib/types";

export type MachineContext = {
  mode: "session" | "oauth" | "api_key";
  tenantId: string | null;
  scopes: string[];
  clientId?: string;
  profile?: AuthedContext["profile"];
  claims?: OauthAccessClaims;
};

function presentedCertFingerprint(req: NextRequest) {
  return (
    normalizeCertFingerprint(req.headers.get("x-client-cert-sha256")) ||
    normalizeCertFingerprint(req.headers.get("x-amzn-mtls-clientcert-fingerprint")) ||
    normalizeCertFingerprint(req.headers.get("x-forwarded-client-cert-fingerprint"))
  );
}

/**
 * Accepts cookie session (issuer), OAuth M2M Bearer JWT, or hashed API key Bearer.
 */
export async function requireMachineIssuer(
  req: NextRequest,
  neededScope?: string,
): Promise<
  | { ok: true; ctx: MachineContext; db: NonNullable<ReturnType<typeof createAdminClient>> | AuthedContext["client"] }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();

  // 1) Session user
  const session = await getAuthedContext();
  if (session && ["INSTITUTION", "PARTNER", "SUPER_ADMIN"].includes(session.profile.role)) {
    if (session.profile.role !== "SUPER_ADMIN" && !session.profile.tenantId) {
      return { ok: false, status: 403, error: "No tenant assigned." };
    }
    return {
      ok: true,
      ctx: {
        mode: "session",
        tenantId: session.profile.tenantId,
        scopes: ["*"],
        profile: session.profile,
      },
      db: session.client,
    };
  }

  if (!bearer) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, status: 503, error: "Service role required for machine auth." };
  }

  // 2) OAuth JWT
  if (bearer.split(".").length === 3) {
    const claims = verifyAccessToken(bearer);
    if (!claims) {
      return { ok: false, status: 401, error: "Invalid or expired access token." };
    }
    if (neededScope && !claims.scopes.includes(neededScope) && !claims.scopes.includes("*")) {
      return { ok: false, status: 403, error: `Missing scope ${neededScope}` };
    }
    const { data: client } = await admin
      .from("oauth_clients")
      .select("id, client_id, mtls_fingerprint, revoked_at, tenant_id")
      .eq("client_id", claims.clientId)
      .maybeSingle();
    if (!client || client.revoked_at) {
      return { ok: false, status: 401, error: "OAuth client revoked or missing." };
    }
    if (!fingerprintMatches(client.mtls_fingerprint, presentedCertFingerprint(req))) {
      return { ok: false, status: 401, error: "mTLS client certificate fingerprint mismatch." };
    }
    await admin
      .from("oauth_clients")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", client.id);
    return {
      ok: true,
      ctx: {
        mode: "oauth",
        tenantId: claims.tenantId || client.tenant_id,
        scopes: claims.scopes,
        clientId: claims.clientId,
        claims,
      },
      db: admin,
    };
  }

  // 3) Legacy API key (ls_live_… hashed)
  const keyHash = hashSecret(bearer);
  const prefix = bearer.split("_").slice(0, 3).join("_");
  const { data: keyRow } = await admin
    .from("api_keys")
    .select("id, tenant_id, scopes, revoked_at, key_prefix")
    .eq("key_hash", keyHash)
    .maybeSingle();

  if (!keyRow || keyRow.revoked_at) {
    // fallback prefix search if hash miss (shouldn't)
    void prefix;
    return { ok: false, status: 401, error: "Invalid API key or session." };
  }

  const scopes = (keyRow.scopes || []) as string[];
  const scopeOk =
    !neededScope ||
    !scopes.length ||
    scopes.includes("*") ||
    scopes.includes(neededScope) ||
    // Legacy keys minted with credential:register may issue
    (neededScope === "credential:issue" &&
      scopes.includes("credential:register"));
  if (!scopeOk) {
    return { ok: false, status: 403, error: `Missing scope ${neededScope}` };
  }

  await admin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id);

  return {
    ok: true,
    ctx: {
      mode: "api_key",
      tenantId: keyRow.tenant_id,
      scopes: scopes.length ? scopes : ["*"],
      clientId: keyRow.id,
    },
    db: admin,
  };
}

export function machineActor(ctx: MachineContext): {
  actorId: string | null;
  actorEmail: string | null;
  role: AppRole | "M2M";
} {
  if (ctx.profile) {
    return {
      actorId: ctx.profile.id,
      actorEmail: ctx.profile.email,
      role: ctx.profile.role,
    };
  }
  return {
    actorId: null,
    actorEmail: ctx.clientId ? `m2m:${ctx.clientId}` : "m2m",
    role: "M2M",
  };
}

/** Digest helper exported for tests / mTLS registration UX */
export function sha256Hex(input: string) {
  return createHash("sha256").update(input).digest("hex");
}
