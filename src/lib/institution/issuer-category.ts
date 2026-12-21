import type { EducationLevel } from "@/lib/authenticity/symbols";
import type { AssetRail, CertificateTemplate } from "@/lib/institution/types";

/**
 * Service line the issuer signed up for, plus education tiers that stay
 * distinct so issue UI can lock Primary / Secondary / University / Professional.
 * HUB = LegitScan platform / multi-service tenants only.
 */
export type IssuerCategory =
  | "EDUCATIONAL"
  | "PRIMARY"
  | "SECONDARY"
  | "UNIVERSITY"
  | "PROFESSIONAL"
  | "GOVERNMENT"
  | "MEDICAL"
  | "BUSINESS"
  | "MANUFACTURING"
  | "HUB"
  /** @deprecated mapped → BUSINESS / MEDICAL / MANUFACTURING */
  | "ID_CARD"
  | "WEDDING"
  | "PRODUCT";

export const SERVICE_LINES = [
  "EDUCATIONAL",
  "GOVERNMENT",
  "MEDICAL",
  "BUSINESS",
  "MANUFACTURING",
] as const;

export type ServiceLine = (typeof SERVICE_LINES)[number];

export type EducationTier =
  | "PRIMARY"
  | "SECONDARY"
  | "UNIVERSITY"
  | "PROFESSIONAL";

const EDUCATION_TIERS: EducationTier[] = [
  "PRIMARY",
  "SECONDARY",
  "UNIVERSITY",
  "PROFESSIONAL",
];

export const ISSUER_CATEGORY_LABEL: Record<string, string> = {
  EDUCATIONAL: "Educational",
  PRIMARY: "Educational · Primary",
  SECONDARY: "Educational · Secondary",
  UNIVERSITY: "Educational · University",
  PROFESSIONAL: "Educational · Professional",
  GOVERNMENT: "Government",
  MEDICAL: "Medical",
  BUSINESS: "Businesses",
  MANUFACTURING: "Manufacturing",
  HUB: "Platform hub (all services)",
  ID_CARD: "Businesses",
  WEDDING: "Medical",
  PRODUCT: "Manufacturing",
};

export const SERVICE_LINE_HINT: Record<ServiceLine, string> = {
  EDUCATIONAL:
    "Primary, secondary, university, and professional certificate verification",
  GOVERNMENT: "Agencies and registry certificate authentication",
  MEDICAL: "Medical reports authentication / verification",
  BUSINESS: "Business & identity card verification",
  MANUFACTURING: "Product / batch authentication",
};

export function isEducationTier(
  category: string | null | undefined,
): category is EducationTier {
  return EDUCATION_TIERS.includes(
    String(category || "").toUpperCase() as EducationTier,
  );
}

/** Map any category id → the five client service lines (+ hub). */
export function serviceLineForCategory(
  category: IssuerCategory | string | null | undefined,
): ServiceLine | "HUB" {
  const c = String(category || "HUB").toUpperCase();
  if (
    c === "EDUCATIONAL" ||
    c === "PRIMARY" ||
    c === "SECONDARY" ||
    c === "UNIVERSITY" ||
    c === "PROFESSIONAL"
  ) {
    return "EDUCATIONAL";
  }
  if (c === "GOVERNMENT") return "GOVERNMENT";
  if (c === "MEDICAL" || c === "WEDDING") return "MEDICAL";
  if (c === "BUSINESS" || c === "ID_CARD") return "BUSINESS";
  if (c === "MANUFACTURING" || c === "PRODUCT") return "MANUFACTURING";
  return "HUB";
}

/**
 * Preserve education tiers; collapse only legacy aliases into service lines.
 * Prefer this over serviceLineForCategory when locking issue options.
 */
export function normalizeIssuerCategory(
  category: IssuerCategory | string | null | undefined,
): IssuerCategory {
  const c = String(category || "HUB").toUpperCase();
  if (isEducationTier(c)) return c;
  if (c === "EDUCATIONAL") return "EDUCATIONAL";
  if (c === "GOVERNMENT") return "GOVERNMENT";
  if (c === "MEDICAL" || c === "WEDDING") return "MEDICAL";
  if (c === "BUSINESS" || c === "ID_CARD") return "BUSINESS";
  if (c === "MANUFACTURING" || c === "PRODUCT") return "MANUFACTURING";
  if (c === "HUB") return "HUB";
  return "HUB";
}

/** Normalize ledger / form rails (WEDDING → MEDICAL). */
export function normalizeRail(rail: string | null | undefined): AssetRail {
  const r = String(rail || "EDUCATION").toUpperCase();
  if (r === "WEDDING") return "MEDICAL";
  if (
    r === "EDUCATION" ||
    r === "GOVERNMENT" ||
    r === "MEDICAL" ||
    r === "ID_CARD" ||
    r === "PRODUCT"
  ) {
    return r as AssetRail;
  }
  return "EDUCATION";
}

export const RAIL_LABEL: Record<AssetRail, string> = {
  EDUCATION: "Educational",
  GOVERNMENT: "Government",
  MEDICAL: "Medical reports",
  ID_CARD: "ID card",
  PRODUCT: "Manufacturing",
  WEDDING: "Medical reports",
};

export type IssuerCapabilities = {
  /** Service line for module visibility (Educational groups all school tiers). */
  category: ServiceLine | "HUB";
  /** Specific issuer category including education tier when known. */
  tier: IssuerCategory;
  label: string;
  hint: string;
  educationLevels: EducationLevel[] | "ALL";
  rails: AssetRail[] | "ALL";
  /** When set, ID card sector picker is locked to this value. */
  idCardSectors: Array<"EDUCATION" | "BUSINESS"> | "ALL";
};

function refineEducationTier(opts: {
  email?: string | null;
  tenantName?: string | null;
}): EducationTier | null {
  const email = (opts.email || "").toLowerCase();
  const name = (opts.tenantName || "").toLowerCase();
  const blob = `${email} ${name}`;

  if (
    blob.includes("waec") ||
    blob.includes("neco") ||
    blob.includes("secondary") ||
    blob.includes("ssce") ||
    blob.includes("high school")
  ) {
    return "SECONDARY";
  }
  if (
    blob.includes("primary") ||
    blob.includes("subeb") ||
    blob.includes("basic education") ||
    blob.includes("nursery")
  ) {
    return "PRIMARY";
  }
  if (
    blob.includes("ican") ||
    blob.includes("professional") ||
    blob.includes("chartered") ||
    blob.includes("licence board") ||
    blob.includes("license board")
  ) {
    return "PROFESSIONAL";
  }
  if (
    blob.includes("unilag") ||
    blob.includes("university") ||
    blob.includes("polytechnic") ||
    blob.includes("college of education") ||
    blob.includes(".edu")
  ) {
    return "UNIVERSITY";
  }
  return null;
}

export function capabilitiesForCategory(
  category: IssuerCategory | null | undefined,
): IssuerCapabilities {
  const tier = normalizeIssuerCategory(category);
  const serviceLine = serviceLineForCategory(tier);
  const label = ISSUER_CATEGORY_LABEL[tier] || String(tier);
  const hint =
    serviceLine === "HUB"
      ? "All service lines (platform / multi-tenant hub)"
      : SERVICE_LINE_HINT[serviceLine];

  if (isEducationTier(tier)) {
    return {
      category: "EDUCATIONAL",
      tier,
      label,
      hint: `${label} issuers may only seal this education level.`,
      educationLevels: [tier],
      rails: ["EDUCATION", "ID_CARD"],
      idCardSectors: ["EDUCATION"],
    };
  }

  switch (serviceLine) {
    case "EDUCATIONAL":
      return {
        category: "EDUCATIONAL",
        tier: "EDUCATIONAL",
        label,
        hint,
        educationLevels: "ALL",
        rails: ["EDUCATION", "ID_CARD"],
        idCardSectors: ["EDUCATION"],
      };
    case "GOVERNMENT":
      return {
        category: "GOVERNMENT",
        tier: "GOVERNMENT",
        label,
        hint,
        educationLevels: [],
        rails: ["GOVERNMENT", "ID_CARD"],
        idCardSectors: ["BUSINESS"],
      };
    case "MEDICAL":
      return {
        category: "MEDICAL",
        tier: "MEDICAL",
        label,
        hint,
        educationLevels: [],
        rails: ["MEDICAL", "ID_CARD"],
        idCardSectors: ["BUSINESS"],
      };
    case "BUSINESS":
      return {
        category: "BUSINESS",
        tier: "BUSINESS",
        label,
        hint,
        educationLevels: [],
        rails: ["ID_CARD"],
        idCardSectors: ["BUSINESS"],
      };
    case "MANUFACTURING":
      return {
        category: "MANUFACTURING",
        tier: "MANUFACTURING",
        label,
        hint,
        educationLevels: [],
        rails: ["PRODUCT", "ID_CARD"],
        idCardSectors: ["BUSINESS"],
      };
    case "HUB":
    default:
      return {
        category: "HUB",
        tier: "HUB",
        label: ISSUER_CATEGORY_LABEL.HUB,
        hint,
        educationLevels: "ALL",
        rails: "ALL",
        idCardSectors: "ALL",
      };
  }
}

/**
 * Seal level an ID card uses so it matches the certificate / document seal of
 * the same service line. `null` → the government seal (Government, Medical,
 * Business). Education tiers keep their own colour; manufacturing matches the
 * batch (professional) mark.
 */
export function idCardSealLevelForCategory(
  category: IssuerCategory | null | undefined,
  pickedLevel?: EducationLevel | null,
): EducationLevel | null {
  const tier = normalizeIssuerCategory(category);
  if (isEducationTier(tier)) return tier;
  if (tier === "EDUCATIONAL") return pickedLevel ?? "UNIVERSITY";
  if (tier === "MANUFACTURING") return "PROFESSIONAL";
  if (tier === "HUB") return pickedLevel ?? null;
  return null;
}

export function templateAllowedForCategory(
  template: Pick<
    CertificateTemplate,
    "rail" | "educationLevel" | "symbolFamily"
  >,
  category: IssuerCategory | null | undefined,
): boolean {
  const caps = capabilitiesForCategory(category);
  const rail = normalizeRail(
    template.rail ||
      (template.symbolFamily === "GOVERNMENT" ? "GOVERNMENT" : "EDUCATION"),
  );

  if (caps.rails !== "ALL" && !caps.rails.includes(rail)) return false;

  if (rail === "EDUCATION") {
    if (caps.educationLevels === "ALL") return true;
    if (!template.educationLevel) return true;
    return caps.educationLevels.includes(template.educationLevel);
  }
  return true;
}

export function railAllowedForCategory(
  rail: AssetRail,
  category: IssuerCategory | null | undefined,
): boolean {
  const caps = capabilitiesForCategory(category);
  if (caps.rails === "ALL") return true;
  return caps.rails.includes(normalizeRail(rail));
}

export function educationLevelAllowedForCategory(
  level: EducationLevel,
  category: IssuerCategory | null | undefined,
): boolean {
  const caps = capabilitiesForCategory(category);
  if (caps.educationLevels === "ALL") return true;
  if (caps.educationLevels.length === 0) return false;
  return caps.educationLevels.includes(level);
}

export function idCardSectorAllowedForCategory(
  sector: "EDUCATION" | "BUSINESS",
  category: IssuerCategory | null | undefined,
): boolean {
  const caps = capabilitiesForCategory(category);
  if (caps.idCardSectors === "ALL") return true;
  if (caps.idCardSectors.length === 0) return false;
  return caps.idCardSectors.includes(sector);
}

/** Map demo emails / tenant branding → category (keeps education tier). */
export function inferIssuerCategory(opts: {
  email?: string | null;
  tenantName?: string | null;
  explicit?: IssuerCategory | null;
  brandingCategory?: string | null;
}): IssuerCategory {
  const fromExplicit = opts.explicit
    ? normalizeIssuerCategory(opts.explicit)
    : null;
  const fromBranding = opts.brandingCategory
    ? normalizeIssuerCategory(opts.brandingCategory)
    : null;

  // Generic EDUCATIONAL → refine from email / org name when possible
  if (fromExplicit && fromExplicit !== "EDUCATIONAL") return fromExplicit;
  if (fromBranding && fromBranding !== "EDUCATIONAL") return fromBranding;

  const refined = refineEducationTier(opts);
  if (refined) return refined;

  if (fromExplicit === "EDUCATIONAL" || fromBranding === "EDUCATIONAL") {
    return "EDUCATIONAL";
  }

  const email = (opts.email || "").toLowerCase();
  if (email.includes("gov") || email.includes("lagos.state")) return "GOVERNMENT";
  if (
    email.includes("medical") ||
    email.includes("hospital") ||
    email.includes("clinic") ||
    email.includes("wedding")
  ) {
    return "MEDICAL";
  }
  if (email.includes("batch") || email.includes("manufactur")) {
    return "MANUFACTURING";
  }
  if (
    email.includes("idcard") ||
    email.includes("identity") ||
    email.includes("business")
  ) {
    return "BUSINESS";
  }
  const name = (opts.tenantName || "").toLowerCase();
  if (
    name.includes("authenticity hub") ||
    name.includes("legitscan platform")
  ) {
    return "HUB";
  }
  if (name.includes("hospital") || name.includes("medical")) return "MEDICAL";
  if (name.includes("government") || name.includes("ministry")) {
    return "GOVERNMENT";
  }
  if (name.includes("manufactur") || name.includes("factory")) {
    return "MANUFACTURING";
  }
  if (name.includes("business") || name.includes("identity")) return "BUSINESS";

  // Default new issuers to educational (all levels) — not a multi-rail hub
  return "EDUCATIONAL";
}
