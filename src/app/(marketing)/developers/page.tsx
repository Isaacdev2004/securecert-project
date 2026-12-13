import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";

const CHECKLIST = [
  {
    step: "1",
    title: "Authenticate",
    body: "Create an API key under Institution → Integrations, or use OAuth client_credentials (POST /api/oauth/token). Send Authorization: Bearer … on every write.",
  },
  {
    step: "2",
    title: "Issue from the school portal",
    body: "POST /api/credentials/issue with student name, matric, title, family EDUCATION, and educationLevel. Receive DID, Ed25519 seal, and verifyPath for the QR.",
  },
  {
    step: "3",
    title: "Print or show the QR",
    body: "Embed verifyPath (or /v/{code}) as a LegitScan trademark QR on the certificate the portal already prints. Do not invent a second seal.",
  },
  {
    step: "4",
    title: "Public verify",
    body: "Employers and agencies call POST /api/verify with the DID or scan the QR. Expect VALID, REVOKED, EXPIRED, or NOT_FOUND — never guess from the portal alone.",
  },
  {
    step: "5",
    title: "Webhooks (optional)",
    body: "Subscribe to credential.issued and credential.revoked so the SIS can mirror status without polling.",
  },
];

export default function DevelopersPage() {
  return (
    <>
      <PageIntro
        eyebrow="Developers · APIs · Webhooks · Sandbox"
        title="Ship authenticity into your product — not a side portal."
        lede="Issue, revoke, and resolve education certificates and official records from the systems you already run. Sandbox keys, webhooks, and a live school-portal harness before go-live."
        actions={[
          { href: "/developers/sandbox", label: "Open integration sandbox" },
          { href: "/architecture", label: "See architecture", variant: "secondary" },
        ]}
      />

      <section className="bg-white">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 pb-10 grid gap-10 lg:grid-cols-[1fr_0.95fr]">
          <div className="space-y-8">
            {[
              {
                t: "Credentials API",
                d: "Create, batch-ingest, and fetch signed credentials with Ed25519 seals attached.",
                icon: "api",
              },
              {
                t: "Webhooks",
                d: "Subscribe to issuance, verification ingress, and revocation events.",
                icon: "webhook",
              },
              {
                t: "Field mapping",
                d: "Transform Banner / PowerSchool schemas into VC 2.0 without rewriting your ERP.",
                icon: "schema",
              },
              {
                t: "Sandbox & logs",
                d: "Ship synthetic degrees from a mock school portal, inspect verify results, then go live.",
                icon: "terminal",
                href: "/developers/sandbox",
              },
            ].map((item) => (
              <div key={item.t} className="flex gap-4 border-t border-gray-100 pt-6">
                <span className="h-11 w-11 rounded-xl bg-[#f0fdfa] text-[#0f766e] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined">{item.icon}</span>
                </span>
                <div>
                  <h2 className="text-[1.25rem] font-extrabold text-gray-950">
                    {"href" in item && item.href ? (
                      <Link href={item.href} className="hover:text-[#0f766e]">
                        {item.t}
                      </Link>
                    ) : (
                      item.t
                    )}
                  </h2>
                  <p className="mt-2 text-[15px] text-gray-600">{item.d}</p>
                </div>
              </div>
            ))}
          </div>

          <aside className="rounded-2xl bg-[#0b1c30] text-white p-8 h-fit sticky top-28">
            <p className="text-[12px] font-bold tracking-[0.14em] uppercase text-teal-300">
              Example resolve
            </p>
            <pre className="mt-5 overflow-x-auto font-mono text-[12px] leading-relaxed text-teal-50/80">
{`POST /api/verify
{ "query": "did:legitscan:unilag:180407044" }

→ result: VALID
→ crypto: Ed25519 verified
→ issuer: University of Lagos`}
            </pre>
            <Link
              href="/developers/sandbox"
              className="mt-8 marketing-btn-primary !bg-[#0f766e] w-full"
            >
              Run school-portal sandbox
            </Link>
            <Link
              href="/login"
              className="mt-3 inline-flex w-full h-11 items-center justify-center rounded-full border border-white/20 text-[14px] font-semibold hover:bg-white/5"
            >
              Create sandbox API key
            </Link>
          </aside>
        </div>
      </section>

      <section className="bg-gray-50 border-t border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-20">
          <p className="text-[13px] font-bold tracking-[0.14em] uppercase text-[#0f766e]">
            Partner integration checklist
          </p>
          <h2 className="mt-2 text-[1.75rem] font-extrabold text-gray-950 max-w-2xl">
            Pre-live steps for any school portal or existing app
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] text-gray-600">
            LegitScan does not replace your portal. Your system remains the
            student record; LegitScan seals credentials and answers authenticity
            checks.
          </p>

          <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CHECKLIST.map((item) => (
              <li
                key={item.step}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0f766e]">
                  Step {item.step}
                </p>
                <h3 className="mt-1 text-[1.05rem] font-extrabold text-gray-950">
                  {item.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
                  {item.body}
                </p>
              </li>
            ))}
            <li className="rounded-2xl border border-teal-100 bg-[#f0fdfa] p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0f766e]">
                CLI
              </p>
              <h3 className="mt-1 text-[1.05rem] font-extrabold text-gray-950">
                Automated smoke
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
                Against a running app:{" "}
                <code className="rounded bg-white border border-teal-100 px-1.5 py-0.5 font-mono text-[12px]">
                  npm run smoke:integration
                </code>
                . Set{" "}
                <code className="font-mono text-[12px]">BASE_URL</code> and
                optionally{" "}
                <code className="font-mono text-[12px]">LEGITSCAN_API_KEY</code>.
              </p>
              <Link
                href="/developers/sandbox"
                className="mt-4 inline-flex text-[13px] font-semibold text-[#0f766e] hover:underline"
              >
                Or use the interactive harness →
              </Link>
            </li>
          </ol>
        </div>
      </section>

      <section className="bg-white border-t border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-16 grid sm:grid-cols-3 gap-6 text-center">
          {[
            { t: "< 15 min", d: "to first sandbox credential" },
            { t: "REST + webhooks", d: "no proprietary SDK lock-in" },
            { t: "W3C VC 2.0", d: "portable JSON-LD payloads" },
          ].map((x) => (
            <div key={x.t} className="rounded-2xl bg-gray-50 border border-gray-100 p-6">
              <p className="text-[1.35rem] font-extrabold text-[#0f766e]">{x.t}</p>
              <p className="mt-2 text-[14px] text-gray-600">{x.d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
