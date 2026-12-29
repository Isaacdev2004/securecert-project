"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";

export default function CarsVerifyPage() {
  const { user, loading } = useAuth();
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    if (!user) return;
    setError(null);
    const res = await fetch("/api/auth/otp/send", {
      method: "POST",
      headers: vehicleActorHeaders(user),
    });
    const json = await res.json();
    if (!json.ok) {
      setError(json.error || "Could not send the code.");
      return;
    }
    setHint(`We sent a 6-digit code to ${json.emailHint}.`);
    setDemoCode(json.demoCode || null);
  }

  useEffect(() => {
    if (loading) return;
    if (!user) {
      window.location.assign("/cars/signup?next=/cars/verify");
      return;
    }
    void sendCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error || "That code is not correct.");
        return;
      }
      window.location.assign("/cars/app");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[480px] px-5 py-12">
      <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
        Step 2 of 2
      </p>
      <h1 className="mt-2 text-[1.85rem] font-extrabold tracking-tight">
        Verify it is you
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Password accepted. Enter the 6-digit code we emailed to finish signing in.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-2xl bg-white border border-gray-100 p-6 shadow-sm">
        <label className="block">
          <span className="text-[13px] font-bold">Verification code</span>
          <input
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-center text-[22px] tracking-[0.4em] font-bold"
            placeholder="••••••"
          />
        </label>
        {hint && <p className="text-[14px] text-gray-600">{hint}</p>}
        {demoCode && (
          <p className="text-[13px] text-amber-800 bg-amber-50 rounded-xl px-3 py-2">
            Email skipped in demo. Code: <strong>{demoCode}</strong>
          </p>
        )}
        {error && <p className="text-[14px] text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="w-full h-12 rounded-xl bg-[#0f766e] text-white font-semibold disabled:opacity-60"
        >
          {busy ? "Checking…" : "Verify and open garage"}
        </button>
        <button
          type="button"
          onClick={() => void sendCode()}
          className="w-full text-[14px] font-semibold text-[#0f766e]"
        >
          Send a new code
        </button>
      </form>
    </main>
  );
}
