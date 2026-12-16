/**
 * Issuer-configurable public verify fields.
 * Always disclosed: did, status, result, message, crypto summary.
 */

export const VERIFY_PUBLIC_FIELD_KEYS = [
  "holder",
  "matric",
  "title",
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

/** Drop optional public keys the issuer turned off. */
export function applyVerifyPublicFieldPrefs<T extends Record<string, unknown>>(
  payload: T,
  prefs: VerifyPublicFieldPrefs | null | undefined,
): T {
  const flags = normalizeVerifyPublicFields(prefs);
  const next: Record<string, unknown> = { ...payload };
  for (const key of VERIFY_PUBLIC_FIELD_KEYS) {
    if (flags[key]) continue;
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
