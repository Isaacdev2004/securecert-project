"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { BrandLogo } from "@/components/BrandLogo";
import { Icon } from "@/components/marketing/Icon";

const TABS = [
  { href: "/passport", label: "Passport", icon: "badge" },
  { href: "/passport/vault", label: "Credentials", icon: "school" },
  { href: "/passport/share", label: "Share", icon: "qr_code_scanner" },
  { href: "/passport/activity", label: "Audit", icon: "history_edu" },
];

export function PassportShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="portal-root antialiased flex flex-col min-h-screen">
      <header className="fixed top-0 w-full z-50 pt-safe bg-white/95 backdrop-blur-xl border-b border-gray-200">
        <div className="h-16 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo height={32} className="shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f766e] leading-none">
                Passport
              </span>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0f766e] animate-pulse" />
                <span className="text-[10px] font-semibold text-gray-500 tracking-wider uppercase">
                  Ledger synced
                </span>
              </div>
            </div>
          </div>
          <RoleSwitcher />
        </div>
      </header>

      <div className="flex flex-col relative w-full pt-16 pb-24 bg-[#f8faf9] min-h-screen">
        {children}
      </div>

      <nav className="fixed bottom-0 w-full z-50 pb-safe bg-white/95 backdrop-blur-xl border-t border-gray-200">
        <div className="h-16 px-1 flex items-center justify-around">
          {TABS.map((tab) => {
            const active =
              tab.href === "/passport"
                ? pathname === "/passport"
                : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex-1 flex flex-col items-center justify-center h-12 rounded-xl transition-colors ${
                  active
                    ? "text-[#0f766e] font-semibold"
                    : "text-gray-500 hover:text-gray-900"
                }`}
              >
                <Icon name={tab.icon} size={22} filled={active} weight={500} />
                <span className="text-[10px] mt-0.5 tracking-tight uppercase font-bold">
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
