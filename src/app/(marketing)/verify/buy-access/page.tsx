"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";

export default function BuyAccessPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    void fetch("/api/verify/access")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.priceNgn === "number") setPrice(d.priceNgn);
      })
      .catch(() => undefined);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/verify/access/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.authorizationUrl) {
        setError(data?.error || "Could not start Paystack checkout.");
        setBusy(false);
        return;
      }
      window.location.href = data.authorizationUrl as string;
    } catch {
      setError("Network error — try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Verification access"
        title="Buy a verify access code"
        lede="Pay once with Paystack. You receive a private access code by email to unlock full recipient details on LegitScan verify pages."
        actions={[
          { href: "/verify", label: "Back to verify", variant: "secondary" },
        ]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-lg px-5 md:px-8 py-12 md:py-16">
          <form
            onSubmit={submit}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
          >
            <p className="text-[14px] text-gray-600 leading-relaxed">
              Price:{" "}
              <strong className="text-gray-950">
                ₦{(price ?? 500).toLocaleString("en-NG")}
              </strong>{" "}
              · valid for 90 days after purchase.
            </p>
            <label className="block">
              <span className="text-[12px] font-bold text-gray-800">
                Email for receipt + code
              </span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3 outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                placeholder="you@company.com"
              />
            </label>
            {error && (
              <p className="text-[13px] text-red-700" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-xl bg-[#0b3d2e] text-white text-[14px] font-semibold disabled:opacity-60"
            >
              {busy ? "Redirecting to Paystack…" : "Continue to Paystack"}
            </button>
            <p className="text-[12px] text-gray-500">
              Already paid?{" "}
              <Link
                href="/verify/buy-access/success"
                className="font-semibold text-[#0f766e] hover:underline"
              >
                Open success page
              </Link>{" "}
              with your payment reference.
            </p>
          </form>
        </div>
      </section>
    </>
  );
}
