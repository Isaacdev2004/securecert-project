/** Official public verification statuses (LegitScan / SecureCert). */

export type PublicVerifyStatus =
  | "VALID"
  | "REVOKED"
  | "EXPIRED"
  | "NOT_FOUND"
  | "PENDING"
  | "INVALID";

export const VERIFY_STATUS_META: Record<
  PublicVerifyStatus,
  {
    label: string;
    short: string;
    description: string;
    tone: "ok" | "bad" | "warn" | "neutral";
    badgeClass: string;
  }
> = {
  VALID: {
    label: "VALID",
    short: "Valid",
    description: "The credential is confirmed as valid.",
    tone: "ok",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  REVOKED: {
    label: "REVOKED",
    short: "Revoked",
    description: "The issuer has withdrawn the credential.",
    tone: "bad",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
  },
  EXPIRED: {
    label: "EXPIRED",
    short: "Expired",
    description: "The credential or share link is no longer valid.",
    tone: "warn",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
  },
  NOT_FOUND: {
    label: "NOT FOUND",
    short: "Not found",
    description: "No matching record exists.",
    tone: "neutral",
    badgeClass: "bg-gray-100 text-gray-700 border-gray-200",
  },
  PENDING: {
    label: "PENDING",
    short: "Pending",
    description: "Verification is awaiting completion.",
    tone: "warn",
    badgeClass: "bg-sky-50 text-sky-900 border-sky-200",
  },
  INVALID: {
    label: "INVALID",
    short: "Invalid",
    description: "The credential could not be cryptographically confirmed.",
    tone: "bad",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
  },
};

export function normalizeVerifyStatus(raw: string | null | undefined): PublicVerifyStatus {
  const key = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
  if (key === "NOTFOUND") return "NOT_FOUND";
  if (key in VERIFY_STATUS_META) return key as PublicVerifyStatus;
  if (key === "EXHAUSTED") return "EXPIRED";
  return "NOT_FOUND";
}

/** Mask recipient for public pages — first initials only. */
export function maskRecipientName(fullName: string | null | undefined): string {
  if (!fullName?.trim()) return "—";
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return `${parts[0]![0]!.toUpperCase()}.`;
  return parts.map((p) => `${p[0]!.toUpperCase()}.`).join(" ");
}
