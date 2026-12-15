"use client";

import { Icon } from "@/components/marketing/Icon";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { useAuth } from "@/lib/auth-context";
import {
  capabilitiesForCategory,
  inferIssuerCategory,
} from "@/lib/institution/issuer-category";
import { useInstitutionStore } from "@/lib/institution/store";
import type { PortalShell } from "@/lib/path-map";

type ShellKey = Exclude<PortalShell, "public" | "blank" | "passport">;

const META: Record<
  ShellKey,
  {
    orgFallback: string;
    eyebrow: string;
    search: string;
    statuses: { label: string }[];
    icon: string;
  }
> = {
  institution: {
    orgFallback: "Your institution",
    eyebrow: "Issuer portal · signed-up service line only",
    search: "Search records, DID, serial, reference…",
    statuses: [{ label: "QR symbols live" }, { label: "Webhooks active" }],
    icon: "verified_user",
  },
  partner: {
    orgFallback: "TrustLink Channel Partners",
    eyebrow: "Agencies · SIS · Channel",
    search: "Search issuers, apps, keys…",
    statuses: [{ label: "Gateway healthy" }, { label: "18ms mean" }],
    icon: "hub",
  },
  admin: {
    orgFallback: "LegitScan Platform",
    eyebrow: "Super admin · tenants · support",
    search: "Search tenants, issuers…",
    statuses: [{ label: "Ed25519 ready" }, { label: "Tenants healthy" }],
    icon: "admin_panel_settings",
  },
  verifier: {
    orgFallback: "National Authenticity Desk",
    eyebrow: "Scan unique QR · verify desks",
    search: "Search DID, serial, batch, reference…",
    statuses: [{ label: "Seal checks" }, { label: "Public + desk" }],
    icon: "fact_check",
  },
};

type Props = {
  shell: ShellKey;
  navOpen: boolean;
  onToggleNav: () => void;
};

/** Only mount under InstitutionStoreProvider (institution shell). */
function InstitutionOrgTitle({ fallback }: { fallback: string }) {
  const { state } = useInstitutionStore();
  const { user } = useAuth();
  const category = inferIssuerCategory({
    email: user?.email,
    tenantName: state.tenantName,
    explicit: user?.issuerCategory,
  });
  const caps = capabilitiesForCategory(category);
  return (
    <>
      <p className="truncate text-[13px] font-bold text-gray-950 leading-tight">
        {state.tenantName || fallback}
      </p>
      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-500 leading-tight">
        Issuer · {caps.label}
      </p>
    </>
  );
}

export function PortalTopBar({ shell, navOpen, onToggleNav }: Props) {
  const meta = META[shell];

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-4 lg:px-6">
        <button
          type="button"
          aria-label={navOpen ? "Close menu" : "Open menu"}
          aria-expanded={navOpen}
          onClick={onToggleNav}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 lg:hidden"
        >
          <Icon name={navOpen ? "close" : "menu"} size={20} />
        </button>

        <div className="min-w-0 flex items-center gap-2.5 shrink">
          <span className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f0fdfa] text-[#0f766e]">
            <Icon name={meta.icon} size={18} />
          </span>
          <div className="min-w-0">
            {shell === "institution" ? (
              <InstitutionOrgTitle fallback={meta.orgFallback} />
            ) : (
              <>
                <p className="truncate text-[13px] font-bold text-gray-950 leading-tight">
                  {meta.orgFallback}
                </p>
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-500 leading-tight">
                  {meta.eyebrow}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="hidden md:flex items-center gap-1.5">
            {meta.statuses.map((s) => (
              <span
                key={s.label}
                className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600"
              >
                {s.label}
              </span>
            ))}
          </div>
          <RoleSwitcher />
        </div>
      </div>
    </header>
  );
}
