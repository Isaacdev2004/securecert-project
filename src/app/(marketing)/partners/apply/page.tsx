import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { PartnerApplyForm } from "@/components/marketing/PartnerApplyForm";

export default function PartnerApplyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Partners · Schools · Channels"
        title="Introduce LegitScan to the schools you already serve."
        lede="If you can open doors at schools, exam bodies, or education networks, apply here. We will follow up with a short briefing and a commercial path — not a login until we agree the partnership."
        actions={[
          { href: "/partners", label: "See partner programmes", variant: "secondary" },
          { href: "/affiliate", label: "Affiliate programme →", variant: "text" },
        ]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-12 md:py-16 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 items-start">
          <aside className="rounded-3xl bg-white border border-gray-100 p-7 shadow-sm">
            <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#0f766e]">
              A good fit if you
            </p>
            <ul className="mt-5 space-y-4">
              {[
                "Already work with primary, secondary, or tertiary schools",
                "Can introduce authenticity QR to registrars and proprietors",
                "Want a defined commercial relationship, not a cold signup",
                "Need a shareable link for other people in your network",
              ].map((item) => (
                <li key={item} className="flex gap-3 text-[14px] text-gray-700">
                  <span className="material-symbols-outlined text-[#0f766e] text-[20px] shrink-0">
                    check_circle
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-8 text-[13px] text-gray-500">
              Schools that want to issue themselves should{" "}
              <Link href="/onboarding" className="font-semibold text-[#0f766e]">
                book an issuer demo
              </Link>
              . Software vendors use the same form and pick SIS / software channel.
            </p>
          </aside>
          <PartnerApplyForm />
        </div>
      </section>
    </>
  );
}
