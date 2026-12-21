/**
 * Issuer-configurable public verify fields.
 * Always disclosed: did, status, result, message, crypto summary, document family.
 *
 * Issuers keep one field set for certificates / documents and a separate one
 * for ID cards, so each public verification page can show different details.
 */

export const VERIFY_PUBLIC_FIELD_KEYS = [
  "holder",
  "matric",
  "title",
  "program",
  "issuer",
  "issuedAt",
  "expiresAt",
  "classification",
  "educationLevel",
  "credentialType",
  "family",
  "photoUrl",
  "batchCode",
  "idCardSector",
] as const;

export type VerifyPublicFieldKey = (typeof VERIFY_PUBLIC_FIELD_KEYS)[number];

export type VerifyPublicFieldPrefs = Partial<
  Record<VerifyPublicFieldKey, boolean>
>;

/** Which public verification page a field set belongs to. */
export type VerifyTemplateKind = "certificate" | "id_card";

export const VERIFY_TEMPLATE_KINDS: Array<{
  kind: VerifyTemplateKind;
  label: string;
  hint: string;
}> = [
  {
    kind: "certificate",
    label: "Certificate / document",
    hint: "Shown when someone scans a certificate, licence, report or batch QR.",
  },
  {
    kind: "id_card",
    label: "ID card",
    hint: "Shown when someone scans a staff or student ID card QR.",
  },
];

/** Branding keys where each field set is stored on the tenant. */
export const VERIFY_TEMPLATE_BRANDING_KEY: Record<VerifyTemplateKind, string> = {
  certificate: "verifyPublicFields",
  id_card: "verifyPublicFieldsIdCard",
};

/** Fields an issuer can switch on / off for each page. */
export const VERIFY_TEMPLATE_FIELDS: Record<
  VerifyTemplateKind,
  VerifyPublicFieldKey[]
> = {
  certificate: [
    "holder",
    "photoUrl",
    "matric",
    "title",
    "program",
    "issuer",
    "issuedAt",
    "expiresAt",
    "classification",
    "educationLevel",
    "credentialType",
    "batchCode",
  ],
  id_card: [
    "holder",
    "photoUrl",
    "matric",
    "title",
    "program",
    "issuer",
    "issuedAt",
    "expiresAt",
    "classification",
    "idCardSector",
  ],
};

/** Never hidden: needed to pick the right layout and seal. */
const ALWAYS_PUBLIC: Record<VerifyTemplateKind, VerifyPublicFieldKey[]> = {
  certificate: ["family"],
  id_card: ["family", "educationLevel"],
};

export function verifyKindForFamily(
  family: string | null | undefined,
): VerifyTemplateKind {
  return String(family || "").toUpperCase() === "ID_CARD"
    ? "id_card"
    : "certificate";
}

export const VERIFY_PUBLIC_FIELD_META: Record<
  VerifyPublicFieldKey,
  { label: string; hint: string }
> = {
  holder: {
    label: "Recipient name",
    hint: "Masked by default until access code unlock",
  },
  matric: { label: "Matric / reference", hint: "Student or file number" },
  title: { label: "Credential title", hint: "e.g. B.Sc. Computer Science" },
  program: {
    label: "Programme",
    hint: "Programme, department or award name — shown after unlock",
  },
  issuer: { label: "Issuer name", hint: "School or agency" },
  issuedAt: { label: "Issue date", hint: "When the seal was created" },
  expiresAt: {
    label: "Valid until",
    hint: "Shown when the issuer set a renewal / validity period",
  },
  classification: {
    label: "Classification",
    hint: "Class of degree / grade band",
  },
  educationLevel: {
    label: "Education level",
    hint: "Primary / secondary / university / professional",
  },
  credentialType: {
    label: "Credential type",
    hint: "Technical credential type string",
  },
  family: { label: "Document family", hint: "EDUCATION, GOVERNMENT, …" },
  photoUrl: {
    label: "Portrait / photo",
    hint: "Only after access code unlock",
  },
  batchCode: { label: "Batch code", hint: "Manufacturing / cohort batch" },
  idCardSector: { label: "ID card sector", hint: "Education or business ID" },
};

/** ID-card wording for the same keys. */
const ID_CARD_META_OVERRIDES: Partial<
  Record<VerifyPublicFieldKey, { label: string; hint: string }>
> = {
  holder: {
    label: "Full name",
    hint: "Abbreviated until the holder passcode is entered",
  },
  matric: {
    label: "ID / staff number",
    hint: "Masked until the holder passcode is entered",
  },
  title: { label: "Card title", hint: "e.g. Staff identity card" },
  program: {
    label: "Department / role",
    hint: "Department, faculty or job role — shown after unlock",
  },
  classification: {
    label: "Card status note",
    hint: "e.g. Active · Full-time staff",
  },
  photoUrl: {
    label: "Portrait photo",
    hint: "Only after the holder passcode is entered",
  },
  idCardSector: {
    label: "Card sector",
    hint: "Education or business / staff card",
  },
  expiresAt: {
    label: "Valid until",
    hint: "Shown when the card has an expiry date",
  },
};

export function verifyFieldMeta(
  key: VerifyPublicFieldKey,
  kind: VerifyTemplateKind,
): { label: string; hint: string } {
  if (kind === "id_card" && ID_CARD_META_OVERRIDES[key]) {
    return ID_CARD_META_OVERRIDES[key]!;
  }
  return VERIFY_PUBLIC_FIELD_META[key];
}

/** Defaults: show the safe public set (all on). */
export function defaultVerifyPublicFields(): Record<
  VerifyPublicFieldKey,
  boolean
> {
  return Object.fromEntries(
    VERIFY_PUBLIC_FIELD_KEYS.map((k) => [k, true]),
  ) as Record<VerifyPublicFieldKey, boolean>;
}

export function normalizeVerifyPublicFields(
  raw: unknown,
): Record<VerifyPublicFieldKey, boolean> {
  const base = defaultVerifyPublicFields();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  for (const key of VERIFY_PUBLIC_FIELD_KEYS) {
    if (typeof obj[key] === "boolean") base[key] = obj[key];
  }
  return base;
}

/** Read the right field set out of a tenant `branding` object. */
export function verifyPrefsFromBranding(
  branding: Record<string, unknown> | null | undefined,
  kind: VerifyTemplateKind,
): Record<VerifyPublicFieldKey, boolean> {
  return normalizeVerifyPublicFields(
    branding?.[VERIFY_TEMPLATE_BRANDING_KEY[kind]],
  );
}

/** Drop optional public keys the issuer turned off. */
export function applyVerifyPublicFieldPrefs<T extends Record<string, unknown>>(
  payload: T,
  prefs: VerifyPublicFieldPrefs | null | undefined,
  kind: VerifyTemplateKind = "certificate",
): T {
  const flags = normalizeVerifyPublicFields(prefs);
  const keep = new Set<VerifyPublicFieldKey>(ALWAYS_PUBLIC[kind]);
  const next: Record<string, unknown> = { ...payload };
  for (const key of VERIFY_PUBLIC_FIELD_KEYS) {
    if (flags[key] || keep.has(key)) continue;
    delete next[key];
    if (key === "holder") {
      delete next.holderMasked;
    }
    if (key === "photoUrl") {
      delete next.imageUrl;
    }
  }
  return next as T;
}
