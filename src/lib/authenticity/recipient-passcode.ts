import { createHash, createHmac, randomInt, timingSafeEqual } from "crypto";

const PEPPERED_PREFIX = "h2:";

/**
 * Server-side secret mixed into every passcode hash. Without it, a leaked
 * database would let an attacker brute-force all 100,000 five-digit PINs
 * instantly. Set LEGITSCAN_PASSCODE_PEPPER (32+ random chars) in production.
 */
function passcodePepper(): string | null {
  const pepper = process.env.LEGITSCAN_PASSCODE_PEPPER?.trim();
  return pepper && pepper.length >= 16 ? pepper : null;
}

function legacyHash(passcode: string): string {
  return createHash("sha256").update(passcode.trim(), "utf8").digest("hex");
}

function pepperedHash(passcode: string, pepper: string): string {
  return (
    PEPPERED_PREFIX +
    createHmac("sha256", pepper).update(passcode.trim(), "utf8").digest("hex")
  );
}

/**
 * Hash stored on the credential payload only (never the plain passcode).
 * Uses a peppered HMAC when LEGITSCAN_PASSCODE_PEPPER is configured,
 * otherwise the legacy SHA-256 so existing deployments keep working.
 */
export function hashRecipientPasscode(passcode: string): string {
  const pepper = passcodePepper();
  return pepper ? pepperedHash(passcode, pepper) : legacyHash(passcode);
}

/** 5-digit numeric PIN — easy to tell the recipient offline (not embedded in the QR). */
export function generateRecipientPasscode(): string {
  return String(randomInt(0, 100_000)).padStart(5, "0");
}

export function normalizeRecipientPasscode(raw: string | null | undefined): string {
  return String(raw || "").trim();
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function verifyRecipientPasscodeHash(
  plain: string | null | undefined,
  hash: string | null | undefined,
): boolean {
  const p = normalizeRecipientPasscode(plain);
  const h = String(hash || "").trim().toLowerCase();
  if (!p || !h) return false;

  if (h.startsWith(PEPPERED_PREFIX)) {
    const pepper = passcodePepper();
    if (!pepper) return false;
    return safeEqual(pepperedHash(p, pepper), h);
  }

  // Legacy unsalted SHA-256 hashes (issued before the pepper was configured).
  if (h.length !== 64) return false;
  return safeEqual(legacyHash(p), h);
}

/** Mask matric / reference for pre-unlock public verify. */
export function maskReference(ref: string | null | undefined): string {
  const s = String(ref || "").trim();
  if (!s) return "—";
  if (s.length <= 3) return "•••";
  return `${"•".repeat(Math.min(6, s.length - 3))}${s.slice(-3)}`;
}
