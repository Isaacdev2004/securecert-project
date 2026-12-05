"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/marketing/AuthShell";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { homeForRole } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      if (!supabase) {
        setError("Auth not configured.");
        return;
      }
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) {
        setError(updErr.message);
        return;
      }
      const { data } = await supabase.auth.getUser();
      const { data: profile } = data.user
        ? await supabase
            .from("profiles")
            .select("role")
            .eq("id", data.user.id)
            .maybeSingle()
        : { data: null };
      router.replace(
        homeForRole((profile?.role as "STUDENT") || "STUDENT"),
      );
    } catch {
      setError("Could not update password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      panelTitle="Choose a new password"
      panelBody="You opened this page from a recovery email. Set a new password to finish."
    >
      <h1 className="text-[1.85rem] font-extrabold tracking-tight text-gray-950">
        Reset password
      </h1>
      <form
        onSubmit={onSubmit}
        className="mt-6 rounded-2xl bg-white border border-gray-100 shadow-sm p-6 space-y-5"
      >
        <label className="block">
          <span className="text-[13px] font-bold text-gray-700">New password</span>
          <input
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-bold text-gray-700">Confirm</span>
          <input
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
            type="password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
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
          {busy ? "Saving…" : "Update password"}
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
