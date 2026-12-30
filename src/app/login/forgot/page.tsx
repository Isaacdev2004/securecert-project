"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/marketing/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Request failed");
        return;
      }
      setMessage(
        data.message ||
          "If that account exists, we sent a LegitScan email. Open it and tap Set a new password, then sign in.",
      );
    } catch {
      setError("Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      panelTitle="Reset your password"
      panelBody="We’ll email a secure link if an account exists for that address."
    >
      <h1 className="text-[1.85rem] font-extrabold tracking-tight text-gray-950">
        Forgot password
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Enter the work email on your LegitScan account.
      </p>

      <form
        onSubmit={onSubmit}
        className="mt-6 rounded-2xl bg-white border border-gray-100 shadow-sm p-6 space-y-5"
      >
        <label className="block">
          <span className="text-[13px] font-bold text-gray-700">Work email</span>
          <input
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        {error && (
          <p className="text-[14px] text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
        {message && (
          <p className="text-[14px] text-emerald-800 bg-emerald-50 rounded-xl px-3 py-2">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="marketing-btn-primary w-full disabled:opacity-60"
        >
          {busy ? "Sending…" : "Send reset link"}
        </button>
        <p className="text-center text-[13px]">
          <Link href="/login" className="font-semibold text-[#0f766e]">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
