"use client";

import { Icon } from "@/components/marketing/Icon";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import type { PortalShell } from "@/lib/path-map";

type ShellKey = Exclude<PortalShell, "public" | "blank" | "passport">;

const META: Record<
  ShellKey,
  {
    org: string;
    eyebrow: string;
    search: string;
    statuses: { label: string }[];
    icon: string;
  }
> = {
  institution: {
    org: "Lagos Authenticity Hub",
    eyebrow: "Issuer · Unique QR · Education levels · Gov seal",
    search: "Search records, DID, serial, reference…",
    statuses: [{ label: "QR symbols live" }, { label: "Webhooks active" }],
    icon: "verified_user",
  },
  partner: {
    org: "TrustLink Channel Partners",
    eyebrow: "Agencies · SIS · Channel",
    search: "Search issuers, apps, keys…",
    statuses: [{ label: "Gateway healthy" }, { label: "18ms mean" }],
    icon: "hub",
  },
  admin: {
    org: "LegitScan Platform",
    eyebrow: "Tenants · Education · Government",
    search: "Search tenants, issuers…",
    statuses: [{ label: "Ed25519 ready" }, { label: "Tenants healthy" }],
    icon: "admin_panel_settings",
  },
  verifier: {
    org: "National Authenticity Desk",
    eyebrow: "Scan unique QR · Education marks · Gov seal",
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
            <p className="truncate text-[13px] font-bold text-gray-950 leading-tight">
              {meta.org}
            </p>
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-500 leading-tight">
              {meta.eyebrow}
            </p>
          </div>
        </div>

        <div className="hidden md:flex flex-1 max-w-md mx-2 lg:mx-4">
          <label className="relative w-full">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <Icon name="search" size={18} />
            </span>
            <input
              type="search"
              placeholder={meta.search}
              className="h-9 w-full rounded-full border border-gray-200 bg-gray-50 pl-9 pr-3 text-[13px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
            />
          </label>
        </div>

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-2">
            {meta.statuses.map((s) => (
              <span
                key={s.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0f766e]" />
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
