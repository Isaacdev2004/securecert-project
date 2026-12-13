import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { SandboxHarness } from "@/components/developers/SandboxHarness";

export default function DevelopersSandboxPage() {
  return (
    <>
      <PageIntro
        eyebrow="Developers · Integration sandbox"
        title="Test school-portal → LegitScan before go-live."
        lede="Run the same issue and verify calls a real campus portal or SIS would use. Confirm seals, QR links, and public authenticity checks without waiting on Banner or PowerSchool."
        actions={[
          { href: "/developers", label: "Back to developers", variant: "secondary" },
          { href: "/institution/integrations", label: "API keys" },
        ]}
      />

      <section className="bg-gray-50 border-t border-gray-100">
        <div className="mx-auto max-w-[1200px] px-5 md:px-8 py-12 md:py-16 space-y-8">
          <ol className="grid gap-3 sm:grid-cols-4 text-[13px]">
            {[
              "1 · Authenticate (session or API key)",
              "2 · Issue sealed credential",
              "3 · Show DID + QR to student",
              "4 · Public verify returns VALID",
            ].map((step) => (
              <li
                key={step}
                className="rounded-xl border border-gray-200 bg-white px-4 py-3 font-semibold text-gray-800"
              >
                {step}
              </li>
            ))}
          </ol>

          <SandboxHarness />

          <p className="text-[13px] text-gray-500">
            Prefer CLI? Run{" "}
            <code className="rounded bg-white border border-gray-200 px-1.5 py-0.5 font-mono text-[12px]">
              npm run smoke:integration
            </code>{" "}
            against a local or staging{" "}
            <code className="font-mono text-[12px]">BASE_URL</code>. See also{" "}
            <Link href="/developers" className="font-semibold text-[#0f766e] hover:underline">
              partner checklist
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
