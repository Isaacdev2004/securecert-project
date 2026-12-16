import type { EducationLevel } from "@/lib/authenticity/symbols";

export type LedgerFamily =
  | "EDUCATION"
  | "GOVERNMENT"
  | "ID_CARD"
  | "MEDICAL"
  | "WEDDING"
  | "PRODUCT";

export type IdCardSector = "EDUCATION" | "BUSINESS";

export type LedgerStatus =
  | "ISSUED"
  | "REVOKED"
  | "PENDING_SIGNATURE"
  | "DRAFT"
  | "SUSPENDED";

export type LedgerRecord = {
  id: string;
  tenantId: string;
  tenantName: string;
  recipientId: string;
  holder: string;
  email: string;
  matric: string;
  program: string;
  graduationYear: number;
  did: string;
  status: LedgerStatus;
  family: LedgerFamily;
  educationLevel: EducationLevel | null;
  credentialType: string;
  title: string;
  classification: string;
  /** Portrait / ID photo URL (not part of Ed25519 canonical seal). */
  photoUrl: string | null;
  /** Medical report / supporting image URL (optional). */
  imageUrl: string | null;
  /** ID card sector when family = ID_CARD. */
  idCardSector: IdCardSector | null;
  /** Manufacturing batch code when family = PRODUCT. */
  batchCode: string | null;
  /** Content digest `sha256:…` of the canonical signed payload (not a Merkle proof). */
  merkleRoot: string;
  /** Ed25519 signature (base64url) over the canonical credential payload. */
  signature: string | null;
  signingKeyId: string | null;
  signingAlg: "Ed25519" | null;
  issuedAt: string | null;
  /**
   * Optional validity end for renewable documents.
   * null = no renewal term (QR does not expire).
   * Not part of Ed25519 canonical seal — operational metadata.
   */
  expiresAt: string | null;
  /** Send automated renewal reminder emails before expiresAt. */
  renewalReminderEnabled: boolean;
  lastReminderAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
  /**
   * SHA-256 hex of the recipient verify passcode.
   * Never returned on public verify; unlocks private fields when matched.
   */
  recipientPasscodeHash: string | null;
};

export type IssueLedgerInput = {
  fullName: string;
  email: string;
  matricNumber: string;
  program: string;
  graduationYear: number;
  title: string;
  classification: string;
  family?: LedgerFamily;
  educationLevel?: EducationLevel | null;
  tenantId?: string;
  tenantName?: string;
  photoUrl?: string | null;
  imageUrl?: string | null;
  idCardSector?: IdCardSector | null;
  batchCode?: string | null;
  /** ISO date/datetime or null/omit for no expiry. */
  expiresAt?: string | null;
  /** Default true when expiresAt is set. */
  renewalReminderEnabled?: boolean;
  /**
   * Plain recipient passcode (hashed before storage).
   * If omitted, a 5-digit PIN is generated at issue time.
   */
  recipientPasscode?: string | null;
};
