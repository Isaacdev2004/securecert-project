import type { EducationLevel } from "@/lib/authenticity/symbols";

export type LedgerFamily = "EDUCATION" | "GOVERNMENT" | "PRODUCT";

export type LedgerStatus = "ISSUED" | "REVOKED" | "PENDING_SIGNATURE" | "DRAFT" | "SUSPENDED";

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
  merkleRoot: string;
  issuedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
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
};
