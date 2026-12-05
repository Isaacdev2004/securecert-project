"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { PageFrame, Toast } from "./ui";

type AdminRow = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  tenant_id: string | null;
};

type InviteRow = {
  id: string;
  email: string;
  app_role: string;
  org_role: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};

export function IamView() {
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastUrl, setLastUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, i] = await Promise.all([
        fetch("/api/members?scope=admins"),
        fetch("/api/invites"),
      ]);
      const ad = await a.json();
      const inv = await i.json();
      if (a.ok) setAdmins(ad.admins || []);
      if (i.ok) {
        setInvites(
          (inv.invites || []).filter(
            (x: InviteRow) => x.app_role === "SUPER_ADMIN",
          ),
        );
      }
    } catch {
      setToast("Could not load IAM");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLastUrl(null);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          appRole: "SUPER_ADMIN",
          orgRole: "ADMIN",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Invite failed");
        return;
      }
      setLastUrl(data.acceptUrl || null);
      setToast(
        data.emailSkipped
          ? "Invite created (email skipped — Resend not configured). Copy the link."
          : `Invite emailed to ${email}`,
      );
      setEmail("");
      await load();
    } catch {
      setToast("Invite failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageFrame>
      <div>
        <nav className="flex items-center gap-2 font-audit-mono text-audit-mono text-secondary mb-1">
          <span>Super Admin</span>
          <span className="text-outline">/</span>
          <span className="text-on-surface font-medium">IAM</span>
        </nav>
        <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">
          Platform admins
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
          Multi-admin IAM via invites. Issuers/partners use tenant memberships
          from Team / Schools.
        </p>
      </div>

      <form
        onSubmit={onInvite}
        className="rounded bg-surface-container-lowest shadow-sm p-4 flex flex-wrap gap-3 items-end"
      >
        <label className="block flex-1 min-w-[220px]">
          <span className="font-label-status text-label-status uppercase text-secondary">
            Invite SUPER_ADMIN
          </span>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full h-11 rounded border border-outline-variant/60 px-3"
            placeholder="ops@legitscan.ng"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="h-11 px-4 rounded bg-primary-container text-on-primary font-title-sm text-title-sm inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Icon name="person_add" size={18} />
          Invite admin
        </button>
      </form>

      {lastUrl && (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-[13px] break-all">
          Accept link: <code>{lastUrl}</code>
        </div>
      )}

      <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
        <div className="p-4 bg-surface-container-low">
          <h2 className="font-title-md text-title-md text-primary">
            Active SUPER_ADMIN accounts
          </h2>
        </div>
        <ul className="divide-y divide-surface-container">
          {admins.map((a) => (
            <li key={a.id} className="px-4 py-3 flex justify-between gap-2">
              <div>
                <p className="font-title-sm text-title-sm">{a.full_name}</p>
                <p className="font-audit-mono text-audit-mono text-on-surface-variant">
                  {a.email}
                </p>
              </div>
              <span className="px-2 py-0.5 h-fit rounded-full text-[11px] font-bold uppercase bg-emerald-50 text-emerald-800">
                {a.role}
              </span>
            </li>
          ))}
          {admins.length === 0 && (
            <li className="p-6 text-on-surface-variant text-[14px]">
              No admins loaded (check auth / migration).
            </li>
          )}
        </ul>
      </div>

      <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
        <div className="p-4 bg-surface-container-low">
          <h2 className="font-title-md text-title-md text-primary">
            Pending admin invites
          </h2>
        </div>
        <ul className="divide-y divide-surface-container">
          {invites
            .filter((i) => !i.accepted_at)
            .map((i) => (
              <li key={i.id} className="px-4 py-3 flex justify-between gap-2">
                <div>
                  <p className="font-title-sm text-title-sm">{i.email}</p>
                  <p className="font-audit-mono text-audit-mono text-on-surface-variant">
                    Expires {new Date(i.expires_at).toLocaleString()}
                  </p>
                </div>
                <span className="px-2 py-0.5 h-fit rounded-full text-[11px] font-bold uppercase bg-amber-50 text-amber-800">
                  pending
                </span>
              </li>
            ))}
          {invites.filter((i) => !i.accepted_at).length === 0 && (
            <li className="p-6 text-on-surface-variant text-[14px]">
              No pending SUPER_ADMIN invites.
            </li>
          )}
        </ul>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
