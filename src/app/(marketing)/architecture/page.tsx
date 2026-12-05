import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { SecurityStrip } from "@/components/marketing/HomeExtras";

export default function ArchitecturePage() {
  return (
    <>
      <PageIntro
        eyebrow="Platform · Verify · Authenticate · Trust"
        title="One trust stack for certificates and official documents."
        lede="Ed25519-signed credentials, content digests, and selective disclosure — so schools and agencies can scale authenticity and verifiers can prove it in milliseconds, without trusting a PDF."
        actions={[
          { href: "/onboarding", label: "Book a demo" },
          { href: "/developers", label: "View APIs", variant: "secondary" },
        ]}
      />

      <SecurityStrip />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-24 grid gap-5 md:grid-cols-2">
          {[
            {
              t: "Ed25519 credential seals",
              d: "Each issued record is signed over a canonical payload. Production keys come from env (or HSM); local demos persist a platform key under .data.",
              icon: "vpn_key",
            },
            {
              t: "Content digests",
              d: "sha256 of the sealed payload binds identity, title, and issuance fields. Verifiers recompute the digest and check the signature — not a fake Merkle proof.",
              icon: "tag",
            },
            {
              t: "Selective disclosure",
              d: "Holders reveal only what a verifier needs. Sensitive attributes stay private unless granted.",
              icon: "visibility_off",
            },
            {
              t: "Multi-issuer tenancy",
              d: "Isolated enclaves for universities, schools, and agencies — with partner wholesale rails and shard-aware operations.",
              icon: "domain",
            },
          ].map((item) => (
            <article
              key={item.t}
              className="rounded-2xl bg-white border border-gray-100 p-8 shadow-sm hover:shadow-md transition-shadow"
            >
              <span className="h-11 w-11 rounded-xl bg-[#f0fdfa] text-[#0f766e] inline-flex items-center justify-center">
                <span className="material-symbols-outlined">{item.icon}</span>
              </span>
              <h2 className="mt-4 text-[1.35rem] font-extrabold text-gray-950">
                {item.t}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-gray-600">
                {item.d}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-20 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#0f766e]">
              Proof path
            </p>
            <h2 className="marketing-display mt-3 text-[clamp(1.75rem,3vw,2.5rem)] text-gray-950">
              Verification that recomputes — never “trust the PDF.”
            </h2>
            <p className="mt-4 text-[16px] text-gray-600 leading-relaxed">
              Every public resolve recomputes the content digest, verifies the
              Ed25519 signature, and consults ledger status (including
              revocation) before returning VALID.
            </p>
            <Link href="/verify" className="marketing-btn-primary mt-8">
              Try it live
            </Link>
          </div>
          <div className="rounded-2xl bg-[#0b1c30] text-white p-6 sm:p-8 space-y-3 font-mono text-[12px]">
            {[
              ["Digest", "sha256:canonical(json)"],
              ["Alg", "Ed25519"],
              ["Seal", "base64url signature"],
              ["Key id", "sha256(spki)[:16]"],
              ["Revocation", "ledger status"],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex justify-between gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
              >
                <span className="text-white/45">{k}</span>
                <span className="text-[#5eead4] truncate">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-gray-50 border-t border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-14 flex flex-wrap gap-3">
          <Link href="/onboarding" className="marketing-btn-primary">
            Book a demo
          </Link>
          <Link href="/developers" className="marketing-btn-secondary">
            View developer APIs
          </Link>
        </div>
      </section>
    </>
  );
}
