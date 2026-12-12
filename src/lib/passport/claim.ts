import type { PassportCredential } from "./types";

/** Map a ledger credential row (from GET /api/credentials) into a passport vault item. */
export function ledgerRowToPassportCredential(
  row: Record<string, unknown>,
): PassportCredential {
  const status =
    row.status === "REVOKED"
      ? ("REVOKED" as const)
      : ("ACTIVE" as const);
  return {
    id: String(row.id),
    title: String(row.title || "Credential"),
    issuer: String(row.tenantName || "Issuer"),
    classification: String(row.classification || ""),
    rail: (() => {
      const r = String(row.rail || "EDUCATION").toUpperCase();
      if (
        r === "GOVERNMENT" ||
        r === "ID_CARD" ||
        r === "WEDDING" ||
        r === "PRODUCT"
      ) {
        return r as PassportCredential["rail"];
      }
      return "EDUCATION" as const;
    })(),
    educationLevel:
      (row.educationLevel as PassportCredential["educationLevel"]) ?? null,
    matricNumber: String(row.matricNumber || ""),
    did: String(row.did || ""),
    status,
    issuedAt: String(row.issuedAt || row.createdAt || new Date().toISOString()),
    merkleRoot: String(row.merkleRoot || ""),
  };
}

/**
 * Pick vault credentials for a holder.
 * Prefer email match; also match common demo matric/DID; otherwise show issued EDU+GOV
 * records that look like the demo student (matric 180407044) or all issued if email empty.
 */
export function filterClaimedCredentials(
  rows: Record<string, unknown>[],
  holderEmail: string,
  holderName: string,
): PassportCredential[] {
  const email = holderEmail.trim().toLowerCase();
  const name = holderName.trim().toLowerCase();

  const mapped = rows
    .filter((r) => r.status === "ISSUED" || r.status === "REVOKED")
    .map(ledgerRowToPassportCredential);

  const byEmail = mapped.filter((c) => {
    const row = rows.find((r) => String(r.id) === c.id);
    const rowEmail = String(row?.email || "").toLowerCase();
    return email && rowEmail === email;
  });
  if (byEmail.length) return byEmail;

  const byName = mapped.filter((c) => {
    const row = rows.find((r) => String(r.id) === c.id);
    const holder = String(row?.holder || "").toLowerCase();
    return name && holder && holder.includes(name.split(/\s+/)[0] || name);
  });
  if (byName.length) return byName;

  // Demo student fallback: known seed DIDs / matric on the shared ledger
  const demoKeys = [
    "180407044",
    "did:legitscan:unilag:180407044",
    "did:legitscan:nysc:la2412345",
    "4123456789",
  ];
  const demo = mapped.filter(
    (c) =>
      demoKeys.some(
        (k) =>
          c.did.toLowerCase().includes(k.toLowerCase()) ||
          c.matricNumber.toLowerCase() === k.toLowerCase(),
      ),
  );
  if (demo.length) return demo;

  return mapped.filter((c) => c.status === "ACTIVE").slice(0, 12);
}
