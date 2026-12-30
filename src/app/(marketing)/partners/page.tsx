import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { LogoMarquee } from "@/components/marketing/LogoMarquee";
import { Icon } from "@/components/marketing/Icon";

export default function PartnersPage() {
  return (
    <>
      <PageIntro
        eyebrow="Solutions · Education · Government · Partners"
        title="Authenticity programs for every issuer you serve."
        lede="Whether you run a university, a government agency, or a software channel — LegitScan plugs in beside your systems of record with white-label verify and wholesale economics."
        actions={[
          { href: "/partners/apply", label: "Become a partner" },
          { href: "/onboarding", label: "Become an issuer", variant: "secondary" },
          { href: "/login", label: "Partner login →", variant: "text" },
        ]}
      />

      <LogoMarquee />

      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-20 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-gray-200 p-8 hover:border-[#0f766e] transition-colors">
            <span className="h-12 w-12 rounded-2xl bg-[#f0fdfa] text-[#0f766e] inline-flex items-center justify-center">
              <Icon name="school" size={28} weight={500} />
            </span>
            <h2 className="mt-5 text-[1.35rem] font-extrabold text-gray-950">
              Education &amp; agencies
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
              Issue certificates, licences, approvals, and official records
              without replacing systems of record.
            </p>
            <ul className="mt-5 space-y-2 text-[14px] text-gray-600">
              {[
                "Single + bulk issuance",
                "Revocation governance",
                "Evidence packs for audits",
                "Team custody controls",
              ].map((x) => (
                <li key={x} className="flex gap-2 items-center">
                  <Icon name="check" size={18} className="text-[#0f766e]" weight={600} />
                  {x}
                </li>
              ))}
            </ul>
            <Link href="/onboarding" className="marketing-btn-primary mt-8">
              Become an issuer
            </Link>
          </div>

          <div className="rounded-2xl border border-gray-200 p-8 hover:border-[#0f766e] transition-colors">
            <span className="h-12 w-12 rounded-2xl bg-[#f0fdfa] text-[#0f766e] inline-flex items-center justify-center">
              <Icon name="account_balance" size={28} weight={500} />
            </span>
            <h2 className="mt-5 text-[1.35rem] font-extrabold text-gray-950">
              Government &amp; agencies
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
              Seal permits, approvals, and official records with a distinct
              government QR — so citizens and desks verify without calling the
              issuer.
            </p>
            <ul className="mt-5 space-y-2 text-[14px] text-gray-600">
              {[
                "Official document seals",
                "Public scan verify",
                "Revoke compromised records",
                "Agency desk reporting",
              ].map((x) => (
                <li key={x} className="flex gap-2 items-center">
                  <Icon name="check" size={18} className="text-[#0f766e]" weight={600} />
                  {x}
                </li>
              ))}
            </ul>
            <Link href="/onboarding" className="marketing-btn-secondary mt-8">
              Talk government authenticity
            </Link>
          </div>

          <div className="rounded-2xl border border-gray-200 p-8 hover:border-[#0f766e] transition-colors">
            <span className="h-12 w-12 rounded-2xl bg-[#f0fdfa] text-[#0f766e] inline-flex items-center justify-center">
              <Icon name="hub" size={28} weight={500} />
            </span>
            <h2 className="mt-5 text-[1.35rem] font-extrabold text-gray-950">
              Software &amp; channel partners
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
              Map fields, ship webhooks, theme the verify portal, and settle
              wholesale commissions from one partner hub.
            </p>
            <ul className="mt-5 space-y-2 text-[14px] text-gray-600">
              {[
                "OAuth API keys",
                "Field mapping",
                "White-label verify portals",
                "Commission settlement",
              ].map((x) => (
                <li key={x} className="flex gap-2 items-center">
                  <Icon name="check" size={18} className="text-[#0f766e]" weight={600} />
                  {x}
                </li>
              ))}
            </ul>
            <Link href="/partners/apply" className="marketing-btn-primary mt-8">
              Apply to partner
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-white border-t border-gray-100">
        <div className="mx-auto max-w-[800px] px-5 md:px-8 py-16 md:py-20 text-center">
          <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#0f766e]">
            School channel partners
          </p>
          <h2 className="marketing-display mt-3 text-[clamp(1.6rem,3vw,2.25rem)] text-gray-950">
            Already talking to schools? Bring them authenticity QR.
          </h2>
          <p className="mt-4 text-[16px] text-gray-600 leading-relaxed">
            Share a partner application if you can introduce LegitScan to
            primary, secondary, or tertiary schools. We follow up with a briefing
            and a commercial path — you do not need a portal login first.
          </p>
          <Link href="/partners/apply" className="marketing-btn-primary mt-8">
            Open partner form
          </Link>
        </div>
      </section>

      <section className="bg-[#134e4a] text-white">
        <div className="mx-auto max-w-[800px] px-5 md:px-8 py-16 text-center">
          <h2 className="marketing-display text-[clamp(1.6rem,3vw,2.25rem)]">
            Grow with authenticity demand
          </h2>
          <p className="mt-4 text-[16px] text-teal-50/85 leading-relaxed">
            Whether you issue education certificates or government approvals —
            LegitScan gives verifiers a reliable way to confirm authenticity and
            gives issuers a path to verification revenue.
          </p>
          <Link
            href="/partners/apply"
            className="mt-8 inline-flex h-12 items-center rounded-full px-7 text-[15px] font-semibold bg-white text-[#134e4a] hover:bg-teal-50"
          >
            Apply as a partner
          </Link>
        </div>
      </section>
    </>
  );
}
