/**
 * Verify-page access codes (sold / issued private keys).
 *
 * Enable with LEGITSCAN_VERIFY_ACCESS_ENABLED=true
 * Codes: LEGITSCAN_VERIFY_ACCESS_CODES=code1,code2 (comma-separated)
 *
 * When disabled, public verify works without a code (masked PII still applies).
 */

export function isVerifyAccessGateEnabled(): boolean {
  const flag = process.env.LEGITSCAN_VERIFY_ACCESS_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1" || flag === "yes";
}

function configuredCodes(): string[] {
  const raw = process.env.LEGITSCAN_VERIFY_ACCESS_CODES || "";
  return raw
    .split(/[,;\n]/)
    .map((c) => c.trim())
    .filter(Boolean);
}

export function validateVerifyAccessCode(code: string | null | undefined): boolean {
  if (!isVerifyAccessGateEnabled()) return true;
  const normalized = String(code || "").trim();
  if (!normalized) return false;
  const allowed = configuredCodes();
  if (allowed.length === 0) {
    // Gate on but no codes configured — fail closed in production-like setups
    return false;
  }
  return allowed.some((c) => c === normalized);
}

export function verifyAccessPublicConfig() {
  return {
    enabled: isVerifyAccessGateEnabled(),
    /** Purchase / issuance UX comes later — flag for UI copy only */
    purchaseEnabled: Boolean(
      process.env.LEGITSCAN_VERIFY_ACCESS_PURCHASE_URL?.trim(),
    ),
    purchaseUrl: process.env.LEGITSCAN_VERIFY_ACCESS_PURCHASE_URL?.trim() || null,
  };
}
