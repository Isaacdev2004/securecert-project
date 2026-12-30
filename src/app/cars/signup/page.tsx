"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { CarPersona } from "@/lib/types";

export default function CarsSignupPage() {
  const { signUp, signIn } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [persona, setPersona] = useState<CarPersona>("OWNER");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "login") {
        const result = await signIn(email, password);
        if (result.error) {
          const msg = result.error.toLowerCase();
          setError(
            msg.includes("invalid")
              ? "No account for that email yet, or the password is wrong. Create an account first. If you just signed up, open the confirmation email before signing in. Demo logins (like owner@cars.legitscan.ng) only work in local demo mode — not on the live site."
              : result.error,
          );
          return;
        }
        window.location.assign("/cars/verify");
        return;
      }
      const result = await signUp({
        email,
        password,
        fullName,
        role: "CAR_OWNER",
        next: "/cars/verify",
        carPersona: persona,
      });
      if (result.notice) {
        setNotice(result.notice);
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }
      window.location.assign("/cars/verify");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[480px] px-5 py-12">
      <h1 className="text-[1.85rem] font-extrabold tracking-tight">
        {mode === "signup" ? "Create a Cars account" : "Sign in"}
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Owners, dealers, and insurers. Private VIN check — not a government
        licence QR. Step 1 of 2 — then we email a 6-digit code.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-2xl bg-white border border-gray-100 p-6 shadow-sm">
        {mode === "signup" && (
          <div className="flex gap-2">
            {(["OWNER", "DEALER", "INSURER"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPersona(p)}
                className={`flex-1 min-w-[30%] h-11 rounded-xl text-[13px] font-semibold border ${
                  persona === p
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "border-gray-200"
                }`}
              >
                {p === "OWNER" ? "Owner" : p === "DEALER" ? "Dealer" : "Insurer"}
              </button>
            ))}
          </div>
        )}
        {mode === "signup" && (
          <label className="block">
            <span className="text-[13px] font-bold">Full name</span>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4"
            />
          </label>
        )}
        <label className="block">
          <span className="text-[13px] font-bold">Email</span>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-bold">Password</span>
          <input
            required
            type="password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4"
          />
        </label>
        {notice && (
          <p className="text-[14px] text-[#0f766e] bg-[#f0fdfa] rounded-xl px-3 py-2">
            {notice}
          </p>
        )}
        {error && <p className="text-[14px] text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-xl bg-[#0f766e] text-white font-semibold disabled:opacity-60"
        >
          {busy
            ? "Please wait…"
            : mode === "signup"
              ? "Create account · step 1"
              : "Sign in · step 1"}
        </button>
      </form>
      <p className="mt-4 text-[14px] text-gray-600">
        {mode === "signup" ? (
          <>
            Already registered?{" "}
            <button type="button" className="font-semibold text-[#0f766e]" onClick={() => setMode("login")}>
              Sign in
            </button>
          </>
        ) : (
          <>
            New here?{" "}
            <button type="button" className="font-semibold text-[#0f766e]" onClick={() => setMode("signup")}>
              Create an account
            </button>
          </>
        )}
        {" · "}
        <Link href="/login?next=/cars/app" className="font-semibold text-[#0f766e]">
          Main login
        </Link>
      </p>
    </main>
  );
}
