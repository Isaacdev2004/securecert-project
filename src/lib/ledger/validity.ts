/** Credential / QR validity helpers (operational — not part of Ed25519 seal). */

export function isCredentialExpired(
  expiresAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  if (!Number.isFinite(t)) return false;
  return t < now;
}

/** Days until expiry; negative if already expired; null if no expiry. */
export function daysUntilExpiry(
  expiresAt: string | null | undefined,
  now = Date.now(),
): number | null {
  if (!expiresAt) return null;
  const t = new Date(expiresAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.ceil((t - now) / (24 * 60 * 60 * 1000));
}

/**
 * Normalize issuer input: empty / disabled → null.
 * Accepts YYYY-MM-DD (end of that UTC day) or full ISO.
 */
export function normalizeExpiresAt(
  raw: string | null | undefined,
  enabled: boolean,
): string | null {
  if (!enabled) return null;
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(`${s}T23:59:59.000Z`).toISOString();
  }
  const d = new Date(s);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString();
}
