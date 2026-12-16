import { createHash, randomInt, timingSafeEqual } from "crypto";

/** SHA-256 hex of the trimmed passcode (stored on credential payload only). */
export function hashRecipientPasscode(passcode: string): string {
  return createHash("sha256")
    .update(passcode.trim(), "utf8")
    .digest("hex");
}

/** 5-digit numeric PIN — easy to tell the recipient offline (not embedded in the QR). */
export function generateRecipientPasscode(): string {
  return String(randomInt(0, 100_000)).padStart(5, "0");
}

export function normalizeRecipientPasscode(raw: string | null | undefined): string {
  return String(raw || "").trim();
}

export function verifyRecipientPasscodeHash(
  plain: string | null | undefined,
  hash: string | null | undefined,
): boolean {
  const p = normalizeRecipientPasscode(plain);
  const h = String(hash || "").trim().toLowerCase();
  if (!p || !h || h.length !== 64) return false;
  const computed = hashRecipientPasscode(p);
  try {
    return timingSafeEqual(Buffer.from(computed, "hex"), Buffer.from(h, "hex"));
  } catch {
    return computed === h;
  }
}

/** Mask matric / reference for pre-unlock public verify. */
export function maskReference(ref: string | null | undefined): string {
  const s = String(ref || "").trim();
  if (!s) return "—";
  if (s.length <= 3) return "•••";
  return `${"•".repeat(Math.min(6, s.length - 3))}${s.slice(-3)}`;
}
