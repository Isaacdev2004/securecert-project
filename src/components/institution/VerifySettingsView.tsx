"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import {
  VERIFY_PUBLIC_FIELD_KEYS,
  VERIFY_PUBLIC_FIELD_META,
  defaultVerifyPublicFields,
  type VerifyPublicFieldKey,
} from "@/lib/authenticity/verify-public-fields";
import { PageFrame, Toast, formatWhen } from "./ui";

type StatusMeta = {
  label: string;
  short: string;
  description: string;
  badgeClass: string;
};

type AccessCodeRow = {
  id: string;
  code_prefix: string;
  label: string | null;
  source: string;
  status: string;
  buyer_email: string | null;
  max_uses: number | null;
  use_count: number;
  expires_at: string | null;
  created_at: string;
};

export function VerifySettingsView() {
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState(defaultVerifyPublicFields());
  const [statuses, setStatuses] = useState<StatusMeta[]>([]);
  const [statusesNote, setStatusesNote] = useState("");
  const [codes, setCodes] = useState<AccessCodeRow[]>([]);
  const [mintedPlain, setMintedPlain] = useState<string[]>([]);
  const [mintForm, setMintForm] = useState({
    quantity: 1,
    label: "Certificate owner unlock",
    buyerEmail: "",
    maxUses: 5,
    expiresInDays: 180,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, codesRes] = await Promise.all([
        fetch("/api/institution/verify-settings"),
        fetch("/api/institution/access-codes"),
      ]);
      const settings = await settingsRes.json();
      const codesJson = await codesRes.json();
      if (settings.ok && settings.fields) setFields(settings.fields);
      if (settings.statuses) setStatuses(settings.statuses);
      if (settings.statusesNote) setStatusesNote(settings.statusesNote);
      if (codesJson.ok) setCodes(codesJson.codes || []);
      if (!settingsRes.ok) {
        setToast(settings.error || "Could not load verify settings");
      }
    } catch {
      setToast("Could not load verify settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveFields(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/institution/verify-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Save failed");
        return;
      }
      setToast("Verification page fields saved");
    } catch {
      setToast("Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function mintCodes(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMintedPlain([]);
    try {
      const res = await fetch("/api/institution/access-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: mintForm.quantity,
          label: mintForm.label,
          buyerEmail: mintForm.buyerEmail || null,
          maxUses: mintForm.maxUses || null,
          expiresInDays: mintForm.expiresInDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Mint failed");
        return;
      }
      const plains = (data.codes || []).map(
        (c: { code: string }) => c.code,
      ) as string[];
      setMintedPlain(plains);
      setToast(
        `Minted ${plains.length} access code${plains.length === 1 ? "" : "s"} — copy now`,
      );
      await load();
    } catch {
      setToast("Mint failed");
    } finally {
      setSaving(false);
    }
  }

  async function revokeCode(id: string) {
    const res = await fetch("/api/institution/access-codes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "REVOKED" }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setToast(data.error || "Revoke failed");
      return;
    }
    setToast("Access code revoked");
    await load();
  }

  if (loading) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">
          Verify &amp; access
        </h1>
        <p className="text-[14px] text-on-surface-variant mt-1 max-w-2xl">
          Choose what appears on the public verification page, review system
          statuses, and mint access codes to sell or give to certificate owners.
        </p>
      </div>

      <form
        onSubmit={saveFields}
        className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-4"
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-[16px] font-bold">Public verification fields</h2>
            <p className="text-[13px] text-on-surface-variant mt-0.5">
              Untick any field to hide it from the public verify page. DID,
              status, and crypto result always show.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save fields"}
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {VERIFY_PUBLIC_FIELD_KEYS.map((key: VerifyPublicFieldKey) => (
            <label
              key={key}
              className="flex items-start gap-3 rounded-xl border border-outline-variant/40 px-3 py-2.5 cursor-pointer hover:bg-surface-container-low/40"
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={fields[key]}
                onChange={(e) =>
                  setFields((f) => ({ ...f, [key]: e.target.checked }))
                }
              />
              <span>
                <span className="text-[13px] font-semibold block">
                  {VERIFY_PUBLIC_FIELD_META[key].label}
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  {VERIFY_PUBLIC_FIELD_META[key].hint}
                </span>
              </span>
            </label>
          ))}
        </div>
      </form>

      <div className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-3">
        <h2 className="text-[16px] font-bold">Verification statuses</h2>
        <p className="text-[13px] text-on-surface-variant">{statusesNote}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {statuses.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-outline-variant/40 p-3"
            >
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${s.badgeClass}`}
              >
                {s.label}
              </span>
              <p className="mt-2 text-[12px] text-on-surface-variant">
                {s.description}
              </p>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-on-surface-variant">
          To change a credential&apos;s outcome: use <strong>Issue</strong> /
          sandbox for VALID, <strong>Revocations</strong> for REVOKED. EXPIRED
          applies to share links. NOT FOUND means no ledger match. PENDING means
          draft or awaiting seal.
        </p>
      </div>

      <form
        onSubmit={mintCodes}
        className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-[16px] font-bold">Access codes for owners</h2>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Mint codes to sell or hand to certificate owners. They unlock full
            recipient details on the public verify page. Public buyers can also
            purchase at <code className="text-[12px]">/verify/buy-access</code>.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <label className="block">
            <span className="text-[12px] font-bold">Quantity</span>
            <input
              type="number"
              min={1}
              max={50}
              value={mintForm.quantity}
              onChange={(e) =>
                setMintForm((f) => ({
                  ...f,
                  quantity: Number(e.target.value) || 1,
                }))
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3"
            />
          </label>
          <label className="block lg:col-span-2">
            <span className="text-[12px] font-bold">Label</span>
            <input
              value={mintForm.label}
              onChange={(e) =>
                setMintForm((f) => ({ ...f, label: e.target.value }))
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Max uses</span>
            <input
              type="number"
              min={1}
              value={mintForm.maxUses}
              onChange={(e) =>
                setMintForm((f) => ({
                  ...f,
                  maxUses: Number(e.target.value) || 1,
                }))
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Expires (days)</span>
            <input
              type="number"
              min={0}
              value={mintForm.expiresInDays}
              onChange={(e) =>
                setMintForm((f) => ({
                  ...f,
                  expiresInDays: Number(e.target.value) || 0,
                }))
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3"
            />
          </label>
        </div>
        <label className="block max-w-md">
          <span className="text-[12px] font-bold">Owner email (optional)</span>
          <input
            type="email"
            value={mintForm.buyerEmail}
            onChange={(e) =>
              setMintForm((f) => ({ ...f, buyerEmail: e.target.value }))
            }
            placeholder="graduate@example.com"
            className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="h-11 px-4 rounded-xl bg-[#0f766e] text-white text-[14px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Icon name="vpn_key" size={18} filled />
          Mint access codes
        </button>

        {mintedPlain.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
            <p className="text-[12px] font-bold text-amber-900 mb-2">
              Copy now — plain codes are not shown again
            </p>
            <ul className="space-y-1 font-mono text-[13px] text-amber-950">
              {mintedPlain.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </form>

      <div className="rounded-xl bg-white border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-outline-variant/30">
          <h2 className="text-[15px] font-bold">Issued access codes</h2>
        </div>
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-container-low/80 text-[11px] uppercase tracking-wide text-secondary">
            <tr>
              <th className="px-5 py-3 font-bold">Prefix</th>
              <th className="px-3 py-3 font-bold">Label</th>
              <th className="px-3 py-3 font-bold">Uses</th>
              <th className="px-3 py-3 font-bold">Status</th>
              <th className="px-3 py-3 font-bold">Created</th>
              <th className="px-5 py-3 font-bold" />
            </tr>
          </thead>
          <tbody>
            {codes.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-on-surface-variant"
                >
                  No access codes yet.
                </td>
              </tr>
            ) : (
              codes.map((c) => (
                <tr
                  key={c.id}
                  className="border-t border-outline-variant/20 hover:bg-surface-container-low/40"
                >
                  <td className="px-5 py-3 font-mono font-semibold">
                    {c.code_prefix}…
                  </td>
                  <td className="px-3 py-3">{c.label || "—"}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {c.use_count}
                    {c.max_uses != null ? ` / ${c.max_uses}` : ""}
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-[11px] font-bold uppercase">
                      {c.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-on-surface-variant whitespace-nowrap">
                    {formatWhen(c.created_at)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {c.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => void revokeCode(c.id)}
                        className="text-[12px] font-semibold text-red-700"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-teal-100 bg-[#f0fdfa] p-4 text-[13px] text-[#0f766e]">
        <p className="font-bold mb-1">Testing a scannable QR</p>
        <p>
          Only seals from a live <strong>Issue</strong> or{" "}
          <strong>Bulk CSV</strong> run (or{" "}
          <a href="/developers/sandbox" className="underline font-semibold">
            integration sandbox
          </a>
          ) encode a real verify URL. Open the credential detail and scan that
          QR — designer previews are layout only.
        </p>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
