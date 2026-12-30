import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { CarsUserMenu } from "@/components/vehicles/CarsUserMenu";

export default function CarsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-950">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto max-w-[1100px] px-5 h-16 flex items-center justify-between gap-3">
          <Link href="/cars" className="inline-flex items-center gap-2 shrink-0">
            <BrandLogo height={28} />
            <span className="text-[13px] font-extrabold tracking-tight text-[#0f766e]">
              Cars
            </span>
          </Link>
          <nav className="flex items-center gap-3 sm:gap-4 text-[14px] font-semibold">
            <Link href="/cars/lookup" className="text-gray-600 hover:text-[#0f766e]">
              VIN lookup
            </Link>
            <Link href="/cars/app" className="hidden sm:inline text-gray-600 hover:text-[#0f766e]">
              My garage
            </Link>
            <Link href="/cars/app/billing" className="hidden sm:inline text-gray-600 hover:text-[#0f766e]">
              Billing
            </Link>
            <CarsUserMenu />
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
