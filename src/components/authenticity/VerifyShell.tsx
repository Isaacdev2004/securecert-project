import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

/** Minimal public verify chrome — no marketing nav/footer. */
export function VerifyShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8faf9]">
      <header className="border-b border-gray-200/80 bg-white">
        <div className="mx-auto max-w-3xl px-5 md:px-8 h-14 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center min-w-0" aria-label="LegitScan home">
            <BrandLogo height={28} />
          </Link>
          <Link
            href="/"
            className="text-[12px] font-semibold text-[#0f766e] hover:underline shrink-0"
          >
            Visit website →
          </Link>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-gray-200/80 bg-white">
        <div className="mx-auto max-w-3xl px-5 md:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <p className="text-[12px] text-gray-500">
            Powered by{" "}
            <Link href="/" className="font-bold text-gray-800 hover:text-[#0f766e]">
              LegitScan
            </Link>
          </p>
          <p className="text-[11px] text-gray-400">
            Official credential verification ·{" "}
            <Link href="/" className="underline hover:text-[#0f766e]">
              legitscan.ng
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
