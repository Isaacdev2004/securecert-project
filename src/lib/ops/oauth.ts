import {
  createHmac,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "crypto";
import { hashSecret } from "@/lib/ops/api-keys";

export type OauthAccessClaims = {
  sub: string;
  tenantId: string;
  clientId: string;
  scopes: string[];
  typ: "m2m";
  iat: number;
  exp: number;
};

function jwtSecret() {
  return (
    process.env.LEGITSCAN_OAUTH_JWT_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "dev-only-oauth-secret"
  );
}

function b64url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64url");
}

export function mintClientCredentials(opts?: { prefix?: string }) {
  const clientId = `${opts?.prefix || "ls"}_${randomBytes(8).toString("hex")}`;
  const clientSecret = `lss_${randomBytes(24).toString("base64url")}`;
  return {
    clientId,
    clientSecret,
    clientSecretHash: hashSecret(clientSecret),
  };
}

export function signAccessToken(claims: Omit<OauthAccessClaims, "iat" | "exp" | "typ">, ttlSec = 3600) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body: OauthAccessClaims = {
    ...claims,
    typ: "m2m",
    iat: now,
    exp: now + ttlSec,
  };
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(body));
  const sig = createHmac("sha256", jwtSecret())
    .update(`${h}.${p}`)
    .digest("base64url");
  return { token: `${h}.${p}.${sig}`, expiresIn: ttlSec, claims: body };
}

export function verifyAccessToken(token: string): OauthAccessClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expected = createHmac("sha256", jwtSecret())
    .update(`${h}.${p}`)
    .digest("base64url");
  try {
    const a = Buffer.from(s);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const claims = JSON.parse(
      Buffer.from(p, "base64url").toString("utf8"),
    ) as OauthAccessClaims;
    if (claims.typ !== "m2m") return null;
    if (claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

export function normalizeCertFingerprint(raw: string | null | undefined) {
  if (!raw) return null;
  return raw.replace(/:/g, "").trim().toLowerCase();
}

export function fingerprintMatches(
  registered: string | null | undefined,
  presented: string | null | undefined,
) {
  const a = normalizeCertFingerprint(registered);
  const b = normalizeCertFingerprint(presented);
  if (!a) return true; // mTLS not required for this client
  if (!b) return false;
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function hashClientCertPem(pem: string) {
  return createHash("sha256").update(pem.replace(/\s+/g, ""), "utf8").digest("hex");
}
