"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { DEMO_USERS, type AppRole } from "@/lib/types";
import { AuthShell } from "@/components/marketing/AuthShell";

const ROLE_META: Record<
  AppRole,
  { label: string; blurb: string; icon: string }
> = {
  INSTITUTION: {
    label: "Registrar",
    blurb: "Issue & registry console",
    icon: "account_balance",
  },
  PARTNER: {
    label: "Partner",
    blurb: "SIS / reseller hub",
    icon: "hub",
  },
  VERIFIER: {
    label: "Verifier",
    blurb: "Embassy / WES desk",
    icon: "fact_check",
  },
  STUDENT: {
    label: "Student",
    blurb: "Sovereign passport",
    icon: "badge",
  },
  CAR_OWNER: {
    label: "Car owner",
    blurb: "Private VIN registry",
    icon: "directions_car",
  },
  SUPER_ADMIN: {
    label: "Admin",
    blurb: "Platform governance",
    icon: "admin_panel_settings",
  },
  SUPPORT: {
    label: "Support",
    blurb: "Staff assistance desk",
    icon: "support_agent",
  },
};

function LoginForm() {
  const { signIn, switchRole, homeForRole, supabaseReady, demoAuthAllowed } =
    useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState(
    demoAuthAllowed ? "registrar@unilag.edu.ng" : "",
  );
  const [password, setPassword] = useState(demoAuthAllowed ? "demo1234" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"password" | "demo">("password");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await signIn(email, password);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    const next = search.get("next");
    const dest = next || homeForRole(result.user?.role);
    const verify = dest.startsWith("/cars") ? "/cars/verify" : "/login/verify";
    window.location.assign(
      result.user?.mode === "demo"
        ? dest
        : `${verify}?next=${encodeURIComponent(dest)}`,
    );
  }

  async function quickEnter(demoEmail: string, role: AppRole) {
    setBusy(true);
    setError(null);
    const demo = DEMO_USERS.find((u) => u.email === demoEmail);
    if (demo) {
      const result = await signIn(demo.email, demo.password);
      setBusy(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push(homeForRole(result.user?.role || role));
      return;
    }
    switchRole(role);
    setBusy(false);
    router.push(homeForRole(role));
  }

  return (
    <AuthShell
      panelTitle="Sign in to your portal"
      panelBody={
        demoAuthAllowed
          ? "Access the registrar suite, partner hub, verifier desk, student passport, or platform admin — with demo roles ready instantly."
          : "Sign in with your organisation account to access your LegitScan portal."
      }
    >
      <div className="lg:hidden mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-gray-600"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Back to home
        </Link>
      </div>

      <h1 className="text-[1.85rem] font-extrabold tracking-tight text-gray-950">
        Welcome back
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        {demoAuthAllowed
          ? "Sign in with email, or jump straight into a demo portal."
          : "Use your work email and password."}
      </p>

      {demoAuthAllowed && (
        <div className="mt-6 flex rounded-full bg-gray-100 p-1">
          <button
            type="button"
            onClick={() => setTab("password")}
            className={`flex-1 h-10 rounded-full text-[14px] font-semibold transition-colors ${
              tab === "password"
                ? "bg-white text-gray-950 shadow-sm"
                : "text-gray-500"
            }`}
          >
            Email sign in
          </button>
          <button
            type="button"
            onClick={() => setTab("demo")}
            className={`flex-1 h-10 rounded-full text-[14px] font-semibold transition-colors ${
              tab === "demo"
                ? "bg-white text-gray-950 shadow-sm"
                : "text-gray-500"
            }`}
          >
            Demo portals
          </button>
        </div>
      )}

      {tab === "password" || !demoAuthAllowed ? (
        <form
          onSubmit={onSubmit}
          className="mt-6 rounded-2xl bg-white border border-gray-100 shadow-sm p-6 space-y-5"
        >
          <label className="block">
            <span className="text-[13px] font-bold text-gray-700">Work email</span>
            <input
              className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="username"
              required
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-bold text-gray-700">Password</span>
            <div className="mt-2 relative">
              <input
                className="w-full h-12 rounded-xl border border-gray-200 px-4 pr-12 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
          </label>

          {error && (
            <p className="text-[14px] text-red-600 bg-red-50 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="marketing-btn-primary w-full disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>

          <p className="text-[13px] text-center">
            <Link href="/login/forgot" className="font-semibold text-[#0f766e]">
              Forgot password?
            </Link>
          </p>

          {demoAuthAllowed && !supabaseReady ? (
            <p className="text-[12px] text-gray-500 text-center">
              Hub: registrar@unilag.edu.ng · Secondary: registrar@waec.gov.ng /
              demo1234
            </p>
          ) : null}
        </form>
      ) : (
        <div className="mt-6 space-y-2">
          {DEMO_USERS.map((u) => {
            const meta = ROLE_META[u.role];
            const categoryLabel =
              u.issuerCategory === "UNIVERSITY"
                ? "University"
                : u.issuerCategory === "SECONDARY"
                  ? "Secondary school"
                  : u.issuerCategory === "PRIMARY"
                    ? "Primary school"
                    : u.issuerCategory === "PROFESSIONAL"
                      ? "Professional body"
                      : u.issuerCategory === "HUB"
                        ? "Authenticity hub"
                        : meta.blurb;
            return (
              <button
                key={u.id}
                type="button"
                disabled={busy}
                onClick={() => void quickEnter(u.email, u.role)}
                className="w-full text-left rounded-2xl bg-white border border-gray-100 px-4 py-3.5 hover:border-[#0f766e] hover:shadow-sm transition-all flex items-center gap-3 disabled:opacity-60"
              >
                <span className="h-11 w-11 rounded-xl bg-[#f0fdfa] text-[#0f766e] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined">{meta.icon}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold text-gray-950">
                    {meta.label} · {u.fullName}
                  </span>
                  <span className="block text-[12px] text-gray-500 truncate">
                    {categoryLabel} · {u.email}
                  </span>
                </span>
                <span className="material-symbols-outlined text-gray-300">
                  arrow_forward
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-dashed border-gray-200 bg-white/70 p-5 text-center">
        <p className="text-[14px] text-gray-600">New to LegitScan?</p>
        <div className="mt-3 flex flex-col sm:flex-row gap-2 justify-center">
          <Link href="/signup" className="marketing-btn-secondary !h-10">
            Create an account
          </Link>
          <Link href="/onboarding" className="marketing-btn-primary !h-10">
            Book a demo
          </Link>
        </div>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1 text-[13px] font-semibold text-[#0f766e]"
        >
          <span className="material-symbols-outlined text-[16px]">home</span>
          Back to homepage
        </Link>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center text-gray-500">
          Loading…
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
