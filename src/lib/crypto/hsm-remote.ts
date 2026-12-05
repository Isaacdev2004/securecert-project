/**
 * Remote HSM / KMS sign adapter.
 * When LEGITSCAN_HSM_SIGN_URL is set, sealing POSTs the canonical bytes
 * and expects { signature: base64url, keyId?: string }.
 */
import { createPublicKey, type KeyObject } from "crypto";

export function isRemoteHsmConfigured() {
  return Boolean(process.env.LEGITSCAN_HSM_SIGN_URL?.trim());
}

export async function remoteHsmSign(
  canonicalUtf8: Buffer,
): Promise<{ signature: string; keyId: string }> {
  const url = process.env.LEGITSCAN_HSM_SIGN_URL?.trim();
  if (!url) throw new Error("LEGITSCAN_HSM_SIGN_URL unset");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const apiKey = process.env.LEGITSCAN_HSM_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      alg: "Ed25519",
      payloadBase64Url: canonicalUtf8.toString("base64url"),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    signature?: string;
    keyId?: string;
    error?: string;
  };
  if (!res.ok || !data.signature) {
    throw new Error(data.error || `HSM sign HTTP ${res.status}`);
  }
  return {
    signature: data.signature,
    keyId: data.keyId || process.env.LEGITSCAN_HSM_KEY_ID || "hsm-remote",
  };
}

export function remoteHsmPublicKey(): {
  publicKey: KeyObject;
  publicPem: string;
  keyId: string;
} | null {
  const pem = process.env.LEGITSCAN_HSM_PUBLIC_KEY?.trim();
  if (!pem) return null;
  const publicPem = pem.includes("BEGIN")
    ? pem.replace(/\\n/g, "\n")
    : Buffer.from(pem, "base64").toString("utf8");
  const publicKey = createPublicKey(publicPem);
  return {
    publicKey,
    publicPem,
    keyId: process.env.LEGITSCAN_HSM_KEY_ID || "hsm-remote",
  };
}
