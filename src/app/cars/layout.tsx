import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export default function CarsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-950">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto max-w-[1100px] px-5 h-16 flex items-center justify-between">
          <Link href="/cars" className="inline-flex items-center gap-2">
            <BrandLogo height={28} />
            <span className="text-[13px] font-extrabold tracking-tight text-[#0f766e]">
              Cars
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-[14px] font-semibold">
            <Link href="/cars/lookup" className="text-gray-600 hover:text-[#0f766e]">
              VIN lookup
            </Link>
            <Link href="/cars/app" className="text-gray-600 hover:text-[#0f766e]">
              My garage
            </Link>
            <Link
              href="/cars/signup"
              className="inline-flex h-9 items-center rounded-full px-4 bg-[#0f766e] text-white"
            >
              Register a car
            </Link>
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
