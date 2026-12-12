"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageIntro } from "@/components/marketing/PageIntro";
import { storeVerifyAccessCode } from "@/lib/authenticity/verify-client";

function SuccessInner() {
  const params = useSearchParams();
  const initialRef = params.get("reference") || params.get("trxref") || "";
  const [reference, setReference] = useState(initialRef);
  const [busy, setBusy] = useState(Boolean(initialRef));
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  async function fulfill(ref: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/verify/access/fulfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: ref }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not confirm payment.");
        setBusy(false);
        return;
      }
      setEmail(data.email || null);
      setMessage(data.message || null);
      if (data.code) {
        setCode(String(data.code));
        storeVerifyAccessCode(String(data.code));
      }
    } catch {
      setError("Network error — try again.");
    }
    setBusy(false);
  }

  useEffect(() => {
    if (initialRef) void fulfill(initialRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount with Paystack callback ref
  }, [initialRef]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reference.trim()) return;
    void fulfill(reference.trim());
  }

  return (
    <>
      <PageIntro
        eyebrow="Payment"
        title="Access code delivery"
        lede="Confirm your Paystack payment to reveal the verification access code. It is also emailed to you."
        actions={[{ href: "/verify", label: "Go to verify", variant: "secondary" }]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-lg px-5 md:px-8 py-12 md:py-16 space-y-4">
          {!code && (
            <form
              onSubmit={onSubmit}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4"
            >
              <label className="block">
                <span className="text-[12px] font-bold">Paystack reference</span>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3 font-mono text-[13px] outline-none focus:border-[#0f766e]"
                  placeholder="lsacc_…"
                  required
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-xl bg-[#0b3d2e] text-white text-[14px] font-semibold disabled:opacity-60"
              >
                {busy ? "Confirming…" : "Reveal access code"}
              </button>
            </form>
          )}

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
              {error}
            </p>
          )}

          {code && (
            <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-3">
              <p className="text-[12px] font-bold uppercase tracking-wider text-emerald-800">
                Your access code
              </p>
              <p className="break-all font-mono text-[18px] font-extrabold tracking-wide text-gray-950">
                {code}
              </p>
              {email && (
                <p className="text-[13px] text-gray-600">
                  Also sent to <strong>{email}</strong>
                </p>
              )}
              {message && (
                <p className="text-[13px] text-gray-600">{message}</p>
              )}
              <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                Save this code now. Reloading this page after fulfillment will not
                show it again — check your email.
              </p>
              <Link
                href="/verify"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0f766e] px-5 text-[13px] font-semibold text-white"
              >
                Use on verify page
              </Link>
            </div>
          )}

          {!code && message && !error && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-950">
              {message}
            </p>
          )}
        </div>
      </section>
    </>
  );
}

export default function BuyAccessSuccessPage() {
  return (
    <Suspense
      fallback={
        <p className="py-20 text-center text-gray-500">Loading payment…</p>
      }
    >
      <SuccessInner />
    </Suspense>
  );
}
