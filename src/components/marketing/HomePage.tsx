import Link from "next/link";
import Image from "next/image";
import { LogoMarquee } from "@/components/marketing/LogoMarquee";
import { StatsCounters } from "@/components/marketing/StatsCounters";
import {
  FaqSection,
  HowItWorks,
  IntegrationsBand,
  SecurityStrip,
  TestimonialBand,
} from "@/components/marketing/HomeExtras";
import { IntroVideo } from "@/components/marketing/IntroVideo";
import { Icon } from "@/components/marketing/Icon";
import { SERVICE_LINE_MARK_SRC } from "@/lib/authenticity/symbols";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";

const SERVICE_CATEGORIES = [
  {
    title: "Education",
    body: "Primary, secondary, university, and professional certificates — each sealed with a unique QR.",
    href: "/onboarding",
    icon: "school",
    accent: "#167636",
    symbol: {
      family: "EDUCATION" as const,
      level: "UNIVERSITY" as const,
      markSrc: SERVICE_LINE_MARK_SRC.EDUCATION,
      value: "did:legitscan:unilag:180407044",
    },
  },
  {
    title: "Business",
    body: "Staff and identity cards authenticated so employers can confirm who is genuine.",
    href: "/onboarding",
    icon: "badge",
    accent: "#f59e0b",
    symbol: {
      family: "EDUCATION" as const,
      level: "UNIVERSITY" as const,
      markSrc: SERVICE_LINE_MARK_SRC.BUSINESS,
      value: "did:legitscan:id:staff",
    },
  },
  {
    title: "Medical",
    body: "Medical reports and clinical records verified without exposing unnecessary personal data.",
    href: "/onboarding",
    icon: "medical_services",
    accent: "#2563eb",
    symbol: {
      family: "EDUCATION" as const,
      level: "UNIVERSITY" as const,
      markSrc: SERVICE_LINE_MARK_SRC.MEDICAL,
      value: "did:legitscan:medical:report",
    },
  },
  {
    title: "Manufacturing",
    body: "Product and batch credentials so buyers can scan a pack and confirm authenticity.",
    href: "/onboarding",
    icon: "precision_manufacturing",
    accent: "#ec4899",
    symbol: {
      family: "EDUCATION" as const,
      level: "PROFESSIONAL" as const,
      markSrc: SERVICE_LINE_MARK_SRC.MANUFACTURING,
      value: "did:legitscan:batch:demo",
    },
  },
];

const BENEFITS = [
  {
    title: "Issue with a unique QR symbol",
    body: "Every record gets its own verification QR. Education, Business, Medical, and Manufacturing each use a distinct mark — so authenticity is visible before you even scan.",
    href: "/onboarding",
    link: "See issuer onboarding",
    image: "/brand/marketing-verified-product.jpg",
    imageAlt:
      "LegitScan phone showing a verified authentic product next to a certificate of authenticity",
  },
  {
    title: "Holders share the real proof",
    body: "People keep credentials in a passport vault and share selective QR links — employers and agencies verify without calling the issuer.",
    href: "/login",
    link: "Open holder passport demo",
    image: "/brand/marketing-who-we-serve.jpg",
    imageAlt:
      "Who we serve — schools, brands, medical, and government documents on LegitScan",
  },
  {
    title: "Scan once. Know if it is genuine.",
    body: "Public verify resolves the unique QR against the ledger. Fake records fail. Genuine records show as verified authentic.",
    href: "/verify",
    link: "Try public verify",
    image: "/brand/marketing-fake-vs-legit.jpg",
    imageAlt:
      "LegitScan scan separating a fake unverified certificate from a genuine verified record",
  },
];

const ADVANTAGES = [
  {
    title: "A unique mark per service line",
    body: "Education, Business, Medical, and Manufacturing each carry a distinctive check colour on the shield QR. Education is further split by level — primary, secondary, university, and professional.",
  },
  {
    title: "Separate government seal",
    body: "Official documents use a different seal design language — so a permit is never confused with a certificate, ID card, or clinical record.",
  },
  {
    title: "Unique code per certificate",
    body: "No two issued records share a QR payload. Scan resolves that specific credential — not a generic portal screenshot.",
  },
  {
    title: "Public-first verification",
    body: "Anyone can scan or enter a reference. Authorised desks handle batch employer, embassy, and agency workflows.",
  },
  {
    title: "Lifecycle you can defend",
    body: "Issue, store, share, verify, and revoke with evidence packs employers and regulators can trust.",
  },
  {
    title: "Your issuer brand, front and centre",
    body: "Templates and seals keep the issuer’s identity visible — school, company, hospital, factory, or agency. LegitScan is the authenticity layer underneath.",
  },
];

const SOLUTIONS = [
  {
    t: "Education",
    d: "School, university, and professional certificates — each with a level-coloured mark on a unique shield QR",
    href: "/onboarding",
  },
  {
    t: "Business & identity",
    d: "Staff and identity cards so employers can confirm who is genuine",
    href: "/onboarding",
  },
  {
    t: "Medical",
    d: "Reports and clinical records verified without exposing unnecessary personal data",
    href: "/onboarding",
  },
  {
    t: "Manufacturing",
    d: "Product and batch credentials buyers can scan to confirm authenticity",
    href: "/onboarding",
  },
  {
    t: "Government & agencies",
    d: "Approvals and official records with a distinct government seal QR",
    href: "/onboarding",
  },
  {
    t: "Car owners",
    d: "Private VIN subscription for owners, dealers, and insurers — not a government licence QR. Buyers look it up before they pay",
    href: "/cars",
  },
  {
    t: "Employers & verifiers",
    d: "Scan the symbol — confirm authenticity in seconds",
    href: "/verify",
  },
  {
    t: "School partners",
    d: "Introduce LegitScan to schools in your network — apply here, no login required",
    href: "/partners/apply",
  },
];

export function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden bg-[#020617]">
        <div className="absolute inset-0">
          <Image
            src="/brand/legitscan-hero-banner.jpg"
            alt="LegitScan — The Seal of Trust. Shield QR verification with camera scan"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#020617]/92 via-[#020617]/55 to-transparent"
            aria-hidden
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#020617]/70 via-transparent to-[#020617]/25"
            aria-hidden
          />
        </div>

        <div className="relative mx-auto max-w-[1200px] px-5 md:px-8 min-h-[min(78vh,720px)] flex flex-col justify-end pb-14 md:pb-20 pt-28 md:pt-36">
          <div className="max-w-xl marketing-rise">
            <p className="text-[13px] font-bold tracking-[0.16em] uppercase text-[#4ade80]">
              Scan · Verify · Trust
            </p>
            <h1 className="marketing-display mt-3 text-[clamp(2.2rem,4.5vw,3.75rem)] text-white drop-shadow-sm">
              Unique QR codes that prove a certificate is genuine.
            </h1>
            <p className="marketing-rise-delay mt-5 text-[16px] md:text-[17px] leading-relaxed text-white/80 max-w-lg">
              Scan the seal — confirm issuer, type, and status in seconds. No
              phone calls. No wet-stamp guesswork.
            </p>
            <div className="marketing-rise-delay-2 mt-8 flex flex-wrap gap-3">
              <Link
                href="/onboarding"
                className="inline-flex h-12 items-center rounded-full px-7 text-[15px] font-semibold bg-[#22c55e] text-[#052e16] hover:bg-[#4ade80]"
              >
                Book a demo
              </Link>
              <Link
                href="/verify"
                className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold border border-white/35 text-white hover:bg-white/10"
              >
                Verify now
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center h-12 px-2 text-[15px] font-semibold text-white/85 hover:text-white"
              >
                Sign up →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <LogoMarquee />

      <SecurityStrip />

      <IntroVideo />

      <section className="bg-white overflow-x-hidden">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-20 md:py-28 min-w-0">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="marketing-display text-[clamp(1.85rem,3.5vw,2.75rem)] text-gray-950">
              From paper doubt to scan-and-know
            </h2>
            <p className="mt-4 text-[17px] leading-relaxed text-gray-600">
              Issuers seal each certificate with a unique QR verification
              symbol. Holders share it. Employers and agencies confirm
              authenticity in seconds — without manual letters or courier stamps.
            </p>
          </div>

          <div className="mt-16 space-y-20 md:space-y-28">
            {BENEFITS.map((b, i) => (
              <div
                key={b.title}
                className={`grid lg:grid-cols-2 gap-10 lg:gap-16 items-center min-w-0 ${
                  i % 2 === 1 ? "lg:[&>*:first-child]:order-2" : ""
                }`}
              >
                <div className="min-w-0">
                  <h3 className="text-[1.75rem] md:text-[2rem] font-extrabold tracking-tight text-gray-950">
                    {b.title}
                  </h3>
                  <p className="mt-4 text-[16px] leading-relaxed text-gray-600">
                    {b.body}
                  </p>
                  <Link
                    href={b.href}
                    className="mt-6 inline-flex items-center gap-1 text-[15px] font-semibold text-[#0f766e] hover:underline"
                  >
                    {b.link}
                    <Icon name="arrow_forward" size={18} />
                  </Link>
                </div>
                <div className="relative w-full min-w-0 overflow-hidden rounded-2xl border border-gray-100 bg-[#020617] aspect-[16/10] sm:aspect-[16/8] shadow-sm">
                  <Image
                    src={b.image}
                    alt={b.imageAlt}
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-cover object-center"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-16 text-center">
            <Link href="/architecture" className="marketing-btn-secondary">
              Explore our platform
            </Link>
          </div>
        </div>
      </section>

      <HowItWorks />

      <section className="bg-[#020617] overflow-x-hidden">
        <div className="relative mx-auto max-w-[1200px] px-5 md:px-8 py-10 md:py-14 min-w-0">
          <div className="relative w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 aspect-[16/9] md:aspect-[21/9]">
            <Image
              src="/brand/marketing-who-we-serve.jpg"
              alt="Who we serve — trusted verification for schools, brands, medical, and government"
              fill
              sizes="100vw"
              className="object-cover object-center"
            />
          </div>
        </div>
      </section>

      <section className="bg-white border-y border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-20 md:py-24">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#0f766e]">
              Service categories
            </p>
            <h2 className="marketing-display mt-3 text-[clamp(1.75rem,3.2vw,2.5rem)] text-gray-950">
              One platform. Four authenticity lines.
            </h2>
            <p className="mt-4 text-[16px] leading-relaxed text-gray-600">
              Education, Business, Medical, and Manufacturing each seal records
              with a unique QR — so anyone can scan and confirm the issuer,
              type, and current status.
            </p>
          </div>
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {SERVICE_CATEGORIES.map((cat) => (
              <Link
                key={cat.title}
                href={cat.href}
                className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 text-center shadow-sm hover:shadow-md hover:border-[#0f766e]/30 transition-all"
              >
                <div className="flex justify-center">
                  <VerificationSymbol
                    family="EDUCATION"
                    level={cat.symbol.level}
                    markSrc={cat.symbol.markSrc}
                    value={cat.symbol.value}
                    size="sm"
                  />
                </div>
                <p
                  className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-extrabold"
                  style={{ color: cat.accent }}
                >
                  <Icon name={cat.icon} size={18} />
                  {cat.title}
                </p>
                <p className="mt-2 text-[12px] leading-relaxed text-gray-600">
                  {cat.body}
                </p>
              </Link>
            ))}
          </div>
          <div className="mt-14 grid md:grid-cols-2 gap-8 items-center max-w-4xl mx-auto">
            <div className="rounded-2xl border border-gray-100 bg-[#0b1c3a]/[0.03] p-6 flex flex-col items-center">
              <VerificationSymbol
                family="GOVERNMENT"
                value="did:legitscan:lagos:bld:88421"
                size="lg"
                showLegend
              />
            </div>
            <div>
              <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#c9a227]">
                Government documents
              </p>
              <h3 className="mt-2 text-[1.5rem] font-extrabold text-gray-950">
                A different seal entirely
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
                Approvals, permits, and official records use a distinct
                government seal design — so they are never confused with other
                certificate QR.
              </p>
              <Link
                href="/verify"
                className="mt-5 inline-flex text-[15px] font-semibold text-[#0f766e] hover:underline"
              >
                Try verifying a government DID →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <TestimonialBand />

      <section className="bg-gray-50 border-y border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-20 md:py-28">
          <div className="max-w-3xl">
            <h2 className="marketing-display text-[clamp(1.85rem,3.5vw,2.75rem)] text-gray-950">
              Why LegitScan is different
            </h2>
            <p className="mt-4 text-[17px] leading-relaxed text-gray-600">
              Not another consulting-only identity stack. An authenticity
              network built around unique QR verification symbols — Education,
              Business, Medical, and Manufacturing each with their own mark, plus
              a distinct seal for government documents.
            </p>
          </div>

          <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {ADVANTAGES.map((a) => (
              <article
                key={a.title}
                className="rounded-2xl bg-white border border-gray-100 p-6 shadow-sm hover:shadow-md hover:border-[#0f766e]/30 transition-all"
              >
                <div className="h-11 w-11 rounded-xl bg-[#ccfbf1] text-[#0f766e] flex items-center justify-center mb-4">
                  <Icon name="check_circle" size={24} filled weight={600} />
                </div>
                <h3 className="text-[17px] font-extrabold text-gray-950">
                  {a.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
                  {a.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <StatsCounters />
      <IntegrationsBand />

      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-20 md:py-28">
          <h2 className="marketing-display text-[clamp(1.85rem,3.5vw,2.5rem)] text-gray-950 text-center max-w-2xl mx-auto">
            Solutions for every authenticity program
          </h2>
          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SOLUTIONS.map((s) => (
              <Link
                key={s.t}
                href={s.href}
                className="rounded-2xl border border-gray-200 p-6 hover:border-[#0f766e] hover:shadow-md transition-all group"
              >
                <h3 className="text-[17px] font-extrabold text-gray-950 group-hover:text-[#0f766e]">
                  {s.t}
                </h3>
                <p className="mt-2 text-[14px] text-gray-600">{s.d}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <FaqSection />

      <section className="relative overflow-hidden bg-[#020617]">
        <div className="relative w-full min-w-0 aspect-[16/10] md:aspect-[21/9]">
          <Image
            src="/brand/marketing-start-verifying.jpg"
            alt="Start verifying today — Scan. Verify. Trust. The Seal of Trust"
            fill
            sizes="100vw"
            className="object-cover object-left md:object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#020617]/70 via-transparent to-[#020617]/20"
            aria-hidden
          />
          <div className="absolute inset-0 mx-auto max-w-[1200px] px-5 md:px-8 flex flex-col justify-end pb-10 md:pb-14">
            <div className="flex flex-wrap gap-3">
              <Link
                href="/verify"
                className="inline-flex h-12 items-center rounded-full px-8 text-[15px] font-semibold bg-[#22c55e] text-[#052e16] hover:bg-[#4ade80]"
              >
                Start verifying
              </Link>
              <Link
                href="/onboarding"
                className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold border border-white/35 text-white hover:bg-white/10"
              >
                Book a demo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
