import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export function MarketingFooter() {
  return (
    <footer className="bg-[#0b1c30] text-white overflow-x-hidden">
      <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-20 grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center">
            <span className="rounded-md bg-white px-1.5 py-1 inline-flex">
              <BrandLogo height={32} />
            </span>
          </div>
          <p className="mt-4 text-[14px] leading-relaxed text-white/65 max-w-sm">
            Unique QR verification for education · business · medical ·
            manufacturing · government · identity records — The Seal of Trust.
          </p>
        </div>

        <div>
          <p className="text-[12px] font-bold tracking-[0.12em] uppercase text-white/45">
            Platform
          </p>
          <div className="mt-4 flex flex-col gap-2.5 text-[14px]">
            <Link href="/architecture" className="text-white/75 hover:text-white">
              Architecture
            </Link>
            <Link href="/developers" className="text-white/75 hover:text-white">
              Developer APIs
            </Link>
            <Link href="/verify" className="text-white/75 hover:text-white">
              Public verify
            </Link>
            <Link href="/verify/buy-access" className="text-white/75 hover:text-white">
              Buy access codes
            </Link>
            <Link href="/wholesale" className="text-white/75 hover:text-white">
              Pricing / Wholesale
            </Link>
          </div>
        </div>

        <div>
          <p className="text-[12px] font-bold tracking-[0.12em] uppercase text-white/45">
            Solutions
          </p>
          <div className="mt-4 flex flex-col gap-2.5 text-[14px]">
            <Link href="/onboarding?rail=EDUCATION" className="text-white/75 hover:text-white">
              Education certificates
            </Link>
            <Link href="/onboarding?rail=GOVERNMENT" className="text-white/75 hover:text-white">
              Government documents
            </Link>
            <Link href="/onboarding?rail=ID_CARD" className="text-white/75 hover:text-white">
              Identity cards
            </Link>
            <Link href="/onboarding?rail=WEDDING" className="text-white/75 hover:text-white">
              Wedding registry
            </Link>
            <Link href="/onboarding?rail=PRODUCT" className="text-white/75 hover:text-white">
              Manufacturing batches
            </Link>
            <Link href="/cars" className="text-white/75 hover:text-white">
              Private VIN registry
            </Link>
            <Link href="/partners" className="text-white/75 hover:text-white">
              SIS &amp; partners
            </Link>
            <Link href="/partners/apply" className="text-white/75 hover:text-white">
              Become a partner
            </Link>
          </div>
        </div>

        <div>
          <p className="text-[12px] font-bold tracking-[0.12em] uppercase text-white/45">
            Company
          </p>
          <div className="mt-4 flex flex-col gap-2.5 text-[14px]">
            <Link href="/support" className="text-white/75 hover:text-white">
              Support
            </Link>
            <Link href="/affiliate" className="text-white/75 hover:text-white">
              Affiliates
            </Link>
            <Link href="/partners/apply" className="text-white/75 hover:text-white">
              Partner with us
            </Link>
            <Link href="/onboarding" className="text-white/75 hover:text-white">
              Book a demo
            </Link>
            <Link href="/signup" className="text-white/75 hover:text-white">
              Sign up
            </Link>
            <Link href="/login" className="text-white/75 hover:text-white">
              Sign in
            </Link>
            <Link href="/developers" className="text-white/75 hover:text-white">
              API docs
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-5 flex flex-col sm:flex-row gap-2 sm:justify-between text-[12px] text-white/45">
          <span>© 2026 LegitScan. All rights reserved.</span>
          <span>
            Education · Government · ID cards · Weddings · Manufacturing
          </span>
        </div>
      </div>
    </footer>
  );
}
