import type { EducationLevel } from "@/lib/authenticity/symbols";
import type { AssetRail, CertificateTemplate } from "@/lib/institution/types";

/**
 * What an issuer tenancy is allowed to design / issue.
 * HUB = multi-rail authenticity hub (all modules).
 */
export type IssuerCategory =
  | "PRIMARY"
  | "SECONDARY"
  | "UNIVERSITY"
  | "PROFESSIONAL"
  | "GOVERNMENT"
  | "ID_CARD"
  | "WEDDING"
  | "PRODUCT"
  | "HUB";

export const ISSUER_CATEGORY_LABEL: Record<IssuerCategory, string> = {
  PRIMARY: "Primary school",
  SECONDARY: "Secondary school",
  UNIVERSITY: "University",
  PROFESSIONAL: "Professional body",
  GOVERNMENT: "Government agency",
  ID_CARD: "Identity cards",
  WEDDING: "Wedding registry",
  PRODUCT: "Manufacturing / batch",
  HUB: "Authenticity hub (all)",
};

export type IssuerCapabilities = {
  category: IssuerCategory;
  label: string;
  educationLevels: EducationLevel[] | "ALL";
  rails: AssetRail[] | "ALL";
};

export function capabilitiesForCategory(
  category: IssuerCategory | null | undefined,
): IssuerCapabilities {
  const cat = category || "HUB";
  const label = ISSUER_CATEGORY_LABEL[cat];
  switch (cat) {
    case "PRIMARY":
      return {
        category: cat,
        label,
        educationLevels: ["PRIMARY"],
        rails: ["EDUCATION"],
      };
    case "SECONDARY":
      return {
        category: cat,
        label,
        educationLevels: ["SECONDARY"],
        rails: ["EDUCATION"],
      };
    case "UNIVERSITY":
      return {
        category: cat,
        label,
        educationLevels: ["UNIVERSITY"],
        rails: ["EDUCATION"],
      };
    case "PROFESSIONAL":
      return {
        category: cat,
        label,
        educationLevels: ["PROFESSIONAL"],
        rails: ["EDUCATION"],
      };
    case "GOVERNMENT":
      return {
        category: cat,
        label,
        educationLevels: [],
        rails: ["GOVERNMENT"],
      };
    case "ID_CARD":
      return {
        category: cat,
        label,
        educationLevels: [],
        rails: ["ID_CARD"],
      };
    case "WEDDING":
      return {
        category: cat,
        label,
        educationLevels: [],
        rails: ["WEDDING"],
      };
    case "PRODUCT":
      return {
        category: cat,
        label,
        educationLevels: [],
        rails: ["PRODUCT"],
      };
    case "HUB":
    default:
      return {
        category: "HUB",
        label: ISSUER_CATEGORY_LABEL.HUB,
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
  const rail =
    template.rail ||
    (template.symbolFamily === "GOVERNMENT" ? "GOVERNMENT" : "EDUCATION");

  if (caps.rails !== "ALL" && !caps.rails.includes(rail)) return false;

  if (rail === "EDUCATION") {
    if (caps.educationLevels === "ALL") return true;
    if (!template.educationLevel) return false;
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
  return caps.rails.includes(rail);
}

export function educationLevelAllowedForCategory(
  level: EducationLevel,
  category: IssuerCategory | null | undefined,
): boolean {
  const caps = capabilitiesForCategory(category);
  if (caps.educationLevels === "ALL") return true;
  return caps.educationLevels.includes(level);
}

/** Map demo emails / tenant hints → category when profile has no explicit value. */
export function inferIssuerCategory(opts: {
  email?: string | null;
  tenantName?: string | null;
  explicit?: IssuerCategory | null;
}): IssuerCategory {
  if (opts.explicit) return opts.explicit;
  const email = (opts.email || "").toLowerCase();
  if (email.includes("waec") || email.includes("neco") || email.includes("secondary")) {
    return "SECONDARY";
  }
  if (email.includes("primary") || email.includes("subeb")) return "PRIMARY";
  if (email.includes("ican") || email.includes("professional")) {
    return "PROFESSIONAL";
  }
  if (email.includes("gov") || email.includes("lagos.state")) return "GOVERNMENT";
  if (email.includes("wedding") || email.includes("registry")) return "WEDDING";
  if (email.includes("batch") || email.includes("manufactur")) return "PRODUCT";
  if (email.includes("idcard") || email.includes("identity")) return "ID_CARD";
  const name = (opts.tenantName || "").toLowerCase();
  if (name.includes("authenticity hub") || name.includes("legitscan")) {
    return "HUB";
  }
  if (name.includes("waec") || name.includes("secondary")) return "SECONDARY";
  return "UNIVERSITY";
}
