"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";

export default function AffiliatePage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    code: string;
    link: string;
    email: string;
  } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/affiliates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          phone: fd.get("phone"),
          organization: fd.get("organization"),
          channel: fd.get("channel"),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Could not create affiliate.");
        return;
      }
      setResult({
        code: data.affiliate.code,
        link: data.affiliate.link,
        email: data.affiliate.email,
      });
    } catch {
      setError("Could not submit right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Partners · Affiliates"
        title="Earn when organisations join LegitScan."
        lede="Share your unique link. When an issuer, partner, or verifier books a demo or signs up through it, you earn ₦25,000 per converted organisation."
        actions={[
          { href: "/affiliate#join", label: "Become an affiliate" },
          { href: "/affiliate/dashboard", label: "Open dashboard", variant: "secondary" },
        ]}
      />

      <section className="bg-white border-b border-gray-100">
        <div className="mx-auto max-w-[1100px] px-5 md:px-8 py-14 grid md:grid-cols-3 gap-6">
          {[
            {
              t: "Get a link",
              d: "Apply once. You receive a unique LS- code and a homepage URL with ?ref= attached.",
            },
            {
              t: "Share it",
              d: "Send it to schools, hospitals, factories, agencies, or software partners in your network.",
            },
            {
              t: "Earn on conversion",
              d: "Attributed demo requests and signups land in your dashboard. Staff mark commissions paid.",
            },
          ].map((s) => (
            <article
              key={s.t}
              className="rounded-2xl border border-gray-100 bg-gray-50 p-6"
            >
              <h2 className="text-[17px] font-extrabold text-gray-950">{s.t}</h2>
              <p className="mt-2 text-[14px] text-gray-600 leading-relaxed">{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="join" className="bg-gray-50">
        <div className="mx-auto max-w-[720px] px-5 md:px-8 py-16">
          {result ? (
            <div className="rounded-2xl bg-white border border-gray-100 p-8 shadow-sm">
              <p className="text-[13px] font-bold uppercase tracking-wider text-[#0f766e]">
                Your affiliate code
              </p>
              <p className="mt-2 text-[2rem] font-extrabold font-mono text-gray-950">
                {result.code}
              </p>
              <p className="mt-4 text-[14px] text-gray-600 break-all">{result.link}</p>
              <p className="mt-4 text-[14px] text-gray-600">
                Open the dashboard with {result.email} and this code any time.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/affiliate/dashboard" className="marketing-btn-primary">
                  Open dashboard
                </Link>
                <button
                  type="button"
                  className="marketing-btn-secondary"
                  onClick={() => navigator.clipboard.writeText(result.link)}
                >
                  Copy link
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={onSubmit}
              className="rounded-2xl bg-white border border-gray-100 shadow-sm p-6 sm:p-8 space-y-4"
            >
              <h2 className="text-[1.35rem] font-extrabold text-gray-950">
                Join the affiliate programme
              </h2>
              {[
                { name: "name", label: "Full name", type: "text" },
                { name: "email", label: "Email", type: "email" },
                { name: "phone", label: "Phone (optional)", type: "tel" },
                { name: "organization", label: "Organisation (optional)", type: "text" },
                { name: "channel", label: "How you will share (optional)", type: "text" },
              ].map((f) => (
                <label key={f.name} className="block">
                  <span className="text-[13px] font-bold text-gray-700">{f.label}</span>
                  <input
                    name={f.name}
                    type={f.type}
                    required={f.name === "name" || f.name === "email"}
                    className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                  />
                </label>
              ))}
              {error ? <p className="text-[14px] text-red-600">{error}</p> : null}
              <button
                type="submit"
                disabled={busy}
                className="marketing-btn-primary w-full !h-12"
              >
                {busy ? "Creating…" : "Get my affiliate link"}
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
