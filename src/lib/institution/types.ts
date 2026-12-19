export type CredentialStatus =
  | "DRAFT"
  | "PENDING_SIGNATURE"
  | "ISSUED"
  | "REVOKED"
  | "SUSPENDED";

/** Document family / authenticity rails (service lines). */
export type AssetRail =
  | "EDUCATION"
  | "GOVERNMENT"
  | "ID_CARD"
  | "MEDICAL"
  | "PRODUCT"
  /** @deprecated use MEDICAL */
  | "WEDDING";

export type IdCardSector = "EDUCATION" | "BUSINESS";

export type { EducationLevel } from "@/lib/authenticity/symbols";

export type DemoRecipient = {
  id: string;
  fullName: string;
  email: string;
  /** Reference ID: matric, candidate ID, file no., etc. */
  matricNumber: string;
  program: string;
  graduationYear: number;
};

export type DemoCredential = {
  id: string;
  recipientId: string;
  did: string;
  status: CredentialStatus;
  rail: AssetRail;
  /** Education segmentation for unique QR verification mark colour. */
  educationLevel?: import("@/lib/authenticity/symbols").EducationLevel | null;
  credentialType: string;
  title: string;
  classification?: string;
  photoUrl?: string | null;
  imageUrl?: string | null;
  idCardSector?: IdCardSector | null;
  batchCode?: string | null;
  issuedAt: string | null;
  expiresAt?: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  merkleRoot: string;
  signature?: string | null;
  signingKeyId?: string | null;
  signingAlg?: "Ed25519" | null;
  createdAt: string;
};

export type StreamEvent = {
  id: string;
  at: string;
  kind: "VERIFY" | "ISSUE" | "WEBHOOK" | "REVOKE" | "SYNC";
  message: string;
};

export type TeamRole = "OWNER" | "REGISTRAR" | "OPERATOR" | "AUDITOR";

export type TeamMember = {
  id: string;
  fullName: string;
  email: string;
  role: TeamRole;
  status: "ACTIVE" | "INVITED";
};

export type BulkJobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";

export type BulkJob = {
  id: string;
  name: string;
  rowCount: number;
  successCount: number;
  failCount: number;
  status: BulkJobStatus;
  createdAt: string;
  completedAt: string | null;
  /** When set, runBulkJob issues these rows instead of synthetic data. */
  csvRows?: IssueInput[];
};

export type TemplateField = {
  id: string;
  label: string;
  source: string;
};

/** Visual layout for designer preview + print. */
export type CertificateLayoutVariant = "parchment" | "verify_card";

export type CertificateTemplate = {
  id: string;
  name: string;
  accent: string;
  sealLabel: string;
  /** EDUCATION shield (level mark) or GOVERNMENT seal. */
  symbolFamily?: "EDUCATION" | "GOVERNMENT";
  educationLevel?: import("@/lib/authenticity/symbols").EducationLevel | null;
  /** Document family this template issues. */
  rail?: AssetRail;
  /** Design variation shown in designer / print. */
  layoutVariant?: CertificateLayoutVariant;
  fields: TemplateField[];
  updatedAt: string;
};

export type ApiKeyRecord = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  status: "ACTIVE" | "REVOKED";
};

export type WebhookRecord = {
  id: string;
  url: string;
  events: string[];
  status: "ACTIVE" | "PAUSED";
  lastDelivery: string | null;
};

export type FieldMapping = {
  id: string;
  sisField: string;
  legitscanField: string;
};

export type InstitutionDemoState = {
  tenantName: string;
  chainId: string;
  recipients: DemoRecipient[];
  credentials: DemoCredential[];
  stream: StreamEvent[];
  kpis: {
    authenticatedRecords: number;
    publicQueries: number;
    connectedPortals: number;
    integrityRate: number;
  };
  /** Where the last hydrate came from */
  ledgerPersistence?: "supabase" | "file" | "hybrid" | "none";
  ledgerSyncedAt?: string | null;
  team: TeamMember[];
  bulkJobs: BulkJob[];
  templates: CertificateTemplate[];
  activeTemplateId: string;
  apiKeys: ApiKeyRecord[];
  webhooks: WebhookRecord[];
  fieldMappings: FieldMapping[];
};

export type IssueInput = {
  fullName: string;
  email: string;
  matricNumber: string;
  program: string;
  graduationYear: number;
  title: string;
  classification: string;
  rail?: AssetRail;
  educationLevel?: import("@/lib/authenticity/symbols").EducationLevel | null;
  photoUrl?: string | null;
  imageUrl?: string | null;
  idCardSector?: IdCardSector | null;
  batchCode?: string | null;
  /** When false, credential has no renewal term (never expires). */
  validityEnabled?: boolean;
  /** ISO date (YYYY-MM-DD) when validityEnabled. */
  expiresAt?: string | null;
  renewalReminderEnabled?: boolean;
  /** Optional custom recipient verify PIN; auto-generated if omitted. */
  recipientPasscode?: string | null;
};

export type RecipientInput = {
  fullName: string;
  email: string;
  matricNumber: string;
  program: string;
  graduationYear: number;
};
