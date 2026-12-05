"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/marketing/AuthShell";
import { useAuth } from "@/lib/auth-context";

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, loading, homeForRole } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not accept invite");
        return;
      }
      router.replace(homeForRole(data.role));
      router.refresh();
    } catch {
      setError("Accept failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      panelTitle="Accept your invite"
      panelBody="Join the tenant and role you were invited to. Sign in with the invited email first."
    >
      <h1 className="text-[1.85rem] font-extrabold tracking-tight text-gray-950">
        You’re invited
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        {loading
          ? "Checking session…"
          : user
            ? `Signed in as ${user.email}`
            : "Sign in with the invited email, then accept."}
      </p>

      <div className="mt-6 rounded-2xl bg-white border border-gray-100 shadow-sm p-6 space-y-4">
        {error && (
          <p className="text-[14px] text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
        {!user ? (
          <Link
            href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
            className="marketing-btn-primary w-full inline-flex justify-center"
          >
            Sign in to accept
          </Link>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void accept()}
            className="marketing-btn-primary w-full disabled:opacity-60"
          >
            {busy ? "Accepting…" : "Accept invite"}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
