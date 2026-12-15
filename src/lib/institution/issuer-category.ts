import type { EducationLevel } from "@/lib/authenticity/symbols";
import type { AssetRail, CertificateTemplate } from "@/lib/institution/types";

/**
 * Service line the issuer signed up for.
 * Only this category’s modules are visible in issue / designer / dashboard.
 * HUB = LegitScan platform / multi-service tenants only.
 */
export type IssuerCategory =
  | "EDUCATIONAL"
  | "GOVERNMENT"
  | "MEDICAL"
  | "BUSINESS"
  | "MANUFACTURING"
  | "HUB"
  /** @deprecated mapped → EDUCATIONAL */
  | "PRIMARY"
  | "SECONDARY"
  | "UNIVERSITY"
  | "PROFESSIONAL"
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

export const ISSUER_CATEGORY_LABEL: Record<string, string> = {
  EDUCATIONAL: "Educational",
  GOVERNMENT: "Government",
  MEDICAL: "Medical",
  BUSINESS: "Businesses",
  MANUFACTURING: "Manufacturing",
  HUB: "Platform hub (all services)",
  PRIMARY: "Educational",
  SECONDARY: "Educational",
  UNIVERSITY: "Educational",
  PROFESSIONAL: "Educational",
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

/** Collapse legacy category ids into the five client service lines (+ hub). */
export function normalizeIssuerCategory(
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
  ID_CARD: "Business / ID",
  PRODUCT: "Manufacturing",
  WEDDING: "Medical reports",
};

export type IssuerCapabilities = {
  category: ServiceLine | "HUB";
  label: string;
  hint: string;
  educationLevels: EducationLevel[] | "ALL";
  rails: AssetRail[] | "ALL";
};

export function capabilitiesForCategory(
  category: IssuerCategory | null | undefined,
): IssuerCapabilities {
  const cat = normalizeIssuerCategory(category);
  const label = ISSUER_CATEGORY_LABEL[cat] || cat;
  const hint =
    cat === "HUB"
      ? "All service lines (platform / multi-tenant hub)"
      : SERVICE_LINE_HINT[cat];

  switch (cat) {
    case "EDUCATIONAL":
      return {
        category: cat,
        label,
        hint,
        educationLevels: "ALL",
        rails: ["EDUCATION"],
      };
    case "GOVERNMENT":
      return {
        category: cat,
        label,
        hint,
        educationLevels: [],
        rails: ["GOVERNMENT"],
      };
    case "MEDICAL":
      return {
        category: cat,
        label,
        hint,
        educationLevels: [],
        rails: ["MEDICAL"],
      };
    case "BUSINESS":
      return {
        category: cat,
        label,
        hint,
        educationLevels: [],
        rails: ["ID_CARD"],
      };
    case "MANUFACTURING":
      return {
        category: cat,
        label,
        hint,
        educationLevels: [],
        rails: ["PRODUCT"],
      };
    case "HUB":
    default:
      return {
        category: "HUB",
        label: ISSUER_CATEGORY_LABEL.HUB,
        hint,
        educationLevels: "ALL",
        rails: "ALL",
      };
  }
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
  return caps.educationLevels.includes(level);
}

/** Map demo emails / tenant branding → service line. */
export function inferIssuerCategory(opts: {
  email?: string | null;
  tenantName?: string | null;
  explicit?: IssuerCategory | null;
  brandingCategory?: string | null;
}): IssuerCategory {
  if (opts.explicit) return normalizeIssuerCategory(opts.explicit);
  if (opts.brandingCategory) {
    return normalizeIssuerCategory(opts.brandingCategory);
  }
  const email = (opts.email || "").toLowerCase();
  if (email.includes("waec") || email.includes("neco") || email.includes("secondary")) {
    return "EDUCATIONAL";
  }
  if (email.includes("primary") || email.includes("subeb") || email.includes("unilag") || email.includes(".edu")) {
    return "EDUCATIONAL";
  }
  if (email.includes("ican") || email.includes("professional")) {
    return "EDUCATIONAL";
  }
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
  if (email.includes("idcard") || email.includes("identity") || email.includes("business")) {
    return "BUSINESS";
  }
  const name = (opts.tenantName || "").toLowerCase();
  if (name.includes("authenticity hub") || name.includes("legitscan platform")) {
    return "HUB";
  }
  if (name.includes("hospital") || name.includes("medical")) return "MEDICAL";
  if (name.includes("waec") || name.includes("university") || name.includes("school")) {
    return "EDUCATIONAL";
  }
  // Default new issuers to educational — not a multi-rail hub
  return "EDUCATIONAL";
}
