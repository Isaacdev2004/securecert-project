/** Education certificate levels — each gets a unique verification-mark colour. */
export type EducationLevel =
  | "PRIMARY"
  | "SECONDARY"
  | "UNIVERSITY"
  | "PROFESSIONAL";

/** Document family that drives the verification symbol design language. */
export type DocumentFamily = "EDUCATION" | "GOVERNMENT";

/** Map ledger / public credential families onto the two symbol artworks. */
export function symbolFamilyFor(
  family: string | null | undefined,
): DocumentFamily {
  if (
    family === "GOVERNMENT" ||
    family === "ID_CARD" ||
    family === "MEDICAL" ||
    family === "WEDDING"
  ) {
    return "GOVERNMENT";
  }
  return "EDUCATION";
}

/**
 * ID-card seal follows the issuer's certificate seal:
 * education issuers → their education level mark, manufacturing → professional mark,
 * government / medical / business → government seal (returns null).
 */
export function idCardSealLevel(
  sector: string | null | undefined,
  level: string | null | undefined,
): EducationLevel | null {
  const fromLevel = educationLevelFromUnknown(level);
  if (fromLevel) return fromLevel;
  if (String(sector || "").toUpperCase() === "EDUCATION") return "UNIVERSITY";
  return null;
}

export type EducationLevelMeta = {
  id: EducationLevel;
  label: string;
  shortLabel: string;
  /** Colour of the LegitScan trademark check (open-circle) on the education shield QR. */
  markColor: string;
  markColorDark: string;
  description: string;
  credentialType: string;
  exampleTitle: string;
};

export const EDUCATION_LEVELS: Record<EducationLevel, EducationLevelMeta> = {
  PRIMARY: {
    id: "PRIMARY",
    label: "Primary school",
    shortLabel: "Primary",
    markColor: "#f97316",
    markColorDark: "#ea580c",
    description: "Primary leaving certificates and basic education awards.",
    credentialType: "PrimarySchoolCertificate",
    exampleTitle: "Primary School Leaving Certificate",
  },
  SECONDARY: {
    id: "SECONDARY",
    label: "Secondary school",
    shortLabel: "Secondary",
    markColor: "#2563eb",
    markColorDark: "#1d4ed8",
    description: "WAEC, NECO, SSCE, and secondary completion certificates.",
    credentialType: "SecondarySchoolCertificate",
    exampleTitle: "Senior School Certificate Examination",
  },
  UNIVERSITY: {
    id: "UNIVERSITY",
    label: "University",
    shortLabel: "University",
    /** Matches school trademark attachment green. */
    markColor: "#167636",
    markColorDark: "#145f2e",
    description: "Degrees, diplomas, and transcripts from higher education.",
    credentialType: "UniversityDegreeCredential",
    exampleTitle: "Bachelor of Science",
  },
  PROFESSIONAL: {
    id: "PROFESSIONAL",
    label: "Professional",
    shortLabel: "Professional",
    markColor: "#7c3aed",
    markColorDark: "#6d28d9",
    description: "Licences, chartered memberships, and professional awards.",
    credentialType: "ProfessionalQualificationCredential",
    exampleTitle: "Professional Practising Licence",
  },
};

export const EDUCATION_LEVEL_LIST = Object.values(EDUCATION_LEVELS);

/** Distinct check marks for the four public service lines (homepage + seals). */
export const SERVICE_LINE_MARK_SRC = {
  EDUCATION: "/brand/marks/education-mark-university.png",
  BUSINESS: "/brand/marks/service-mark-business.png",
  MEDICAL: "/brand/marks/service-mark-medical.png",
  MANUFACTURING: "/brand/marks/service-mark-manufacturing.png",
} as const;

export const GOVERNMENT_SEAL = {
  brand: "LEGITSCAN",
  ringTop: "LEGITSCAN",
  ringBottom: "GOVERNMENT APPROVED",
  certified: "CERTIFIED · VERIFIED",
  confirmed: "AUTHENTICITY CONFIRMED",
  navy: "#0b1c3a",
  gold: "#c9a227",
  goldLight: "#e8c547",
} as const;

export function educationLevelFromUnknown(
  value: string | null | undefined,
): EducationLevel | null {
  if (!value) return null;
  const key = value.toUpperCase().replace(/\s+/g, "_");
  if (key in EDUCATION_LEVELS) return key as EducationLevel;
  const lower = value.toLowerCase();
  if (lower.includes("primary")) return "PRIMARY";
  if (lower.includes("secondary") || lower.includes("waec") || lower.includes("neco"))
    return "SECONDARY";
  if (lower.includes("professional") || lower.includes("licence") || lower.includes("license"))
    return "PROFESSIONAL";
  if (
    lower.includes("university") ||
    lower.includes("degree") ||
    lower.includes("bachelor") ||
    lower.includes("master")
  )
    return "UNIVERSITY";
  return null;
}

/** Public site origin for scannable QR payloads (phones need an absolute URL). */
export function getAppOrigin() {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (env) return env;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

/** Absolute public verify URL for a credential DID / reference. */
export function verifyCredentialUrl(didOrRef: string) {
  const q = didOrRef.trim();
  return `${getAppOrigin()}/verify?q=${encodeURIComponent(q)}`;
}

/** Absolute public verify URL for a holder share token (optionally with DID fallback). */
export function verifyShareUrl(token: string, didOrRef?: string) {
  const params = new URLSearchParams({ token: token.trim() });
  if (didOrRef?.trim()) params.set("q", didOrRef.trim());
  return `${getAppOrigin()}/verify?${params.toString()}`;
}

/**
 * Normalise whatever callers pass into a scannable absolute verify URL.
 * Bare DIDs / refs → /verify?q=… · share tokens → /verify?token=… · already-absolute URLs kept.
 */
export function qrPayloadForVerify(
  value: string,
  kind: "credential" | "share" = "credential",
) {
  const raw = value.trim();
  if (!raw) return verifyCredentialUrl("unknown");
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/verify?")) return `${getAppOrigin()}${raw}`;
  if (raw.includes("/verify?")) {
    try {
      const u = new URL(raw, getAppOrigin());
      return u.toString();
    } catch {
      /* fall through */
    }
  }
  if (kind === "share" || raw.startsWith("shr_")) return verifyShareUrl(raw);
  return verifyCredentialUrl(raw);
}

/**
 * Shorter scannable URL for trademark artwork (`/v/{code}` → /verify).
 * Keeps QR module density closer to the approved sample look.
 */
export function qrPayloadCompact(
  value: string,
  kind: "credential" | "share" = "credential",
) {
  const full = qrPayloadForVerify(value, kind);
  try {
    const u = new URL(full);
    const code = u.searchParams.get("token") || u.searchParams.get("q");
    if (code) return `${u.origin}/v/${encodeURIComponent(code)}`;
  } catch {
    /* fall through */
  }
  return full;
}

/** @deprecated Prefer verifyCredentialUrl / qrPayloadForVerify */
export function verifyPayloadUrl(didOrToken: string) {
  return qrPayloadForVerify(didOrToken);
}
