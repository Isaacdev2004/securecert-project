"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { PageFrame, Toast } from "./ui";

type LiveKey = {
  alg: string;
  keyId: string;
  publicKeyPem?: string;
  source?: string;
};

type RegisteredKey = {
  id: string;
  alg: string;
  source: string;
  status: string;
  provider_ref: string | null;
  created_at: string;
  retired_at: string | null;
  public_key_pem: string;
};

export function HsmView() {
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveKey | null>(null);
  const [keys, setKeys] = useState<RegisteredKey[]>([]);
  const [note, setNote] = useState("");
  const [hsm, setHsm] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/crypto/keys");
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Could not load signing keys");
        return;
      }
      setLive(data.live || null);
      setKeys(data.keys || []);
      setNote(data.note || "");
      setHsm(Boolean(data.hardwareHsmProvisioned));
    } catch {
      setToast("Signing keys API unavailable");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function registerLive() {
    setBusy(true);
    try {
      const res = await fetch("/api/crypto/keys", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Register failed");
        return;
      }
      setToast(`Registered signer ${data.key?.id}`);
      await load();
    } catch {
      setToast("Register failed");
    } finally {
      setBusy(false);
    }
  }

  function copyPem() {
    if (!live?.publicKeyPem) {
      setToast("No public key loaded");
      return;
    }
    void navigator.clipboard.writeText(live.publicKeyPem);
    setToast("Public key PEM copied");
  }

  return (
    <PageFrame>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 font-audit-mono text-audit-mono text-secondary mb-1">
            <span>Super Admin</span>
            <span className="text-outline">/</span>
            <span className="text-on-surface font-medium">Platform signing</span>
          </nav>
          <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">
            Signing keys
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-0.5 max-w-2xl">
            {note ||
              "Software Ed25519 seals credentials. Hardware HSM / key shards are not provisioned."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyPem}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container font-title-sm text-title-sm"
          >
            <Icon name="content_copy" size={18} />
            Copy public PEM
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void registerLive()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary-container text-on-primary font-title-sm text-title-sm disabled:opacity-60"
          >
            <Icon name="key" size={18} />
            Register live signer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded bg-surface-container-lowest shadow-sm p-4">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Active kid
          </p>
          <p className="font-headline-md text-headline-md text-primary font-mono mt-1">
            {live?.keyId || "—"}
          </p>
        </div>
        <div className="rounded bg-surface-container-lowest shadow-sm p-4">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Algorithm / source
          </p>
          <p className="font-title-sm text-title-sm mt-1">
            {live?.alg || "Ed25519"} · {live?.source || "unset"}
          </p>
          <p className="font-audit-mono text-audit-mono text-on-surface-variant mt-1">
            Rotate by changing LEGITSCAN_SIGNING_PRIVATE_KEY then re-register
          </p>
        </div>
        <div className="rounded bg-surface-container-lowest shadow-sm p-4">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Hardware HSM
          </p>
          <p className="font-title-sm text-title-sm mt-1">
            {hsm ? "Provisioned" : "Not provisioned"}
          </p>
          <p className="font-audit-mono text-audit-mono text-on-surface-variant mt-1">
            No shard fleet / ceremony custodians in this deployment
          </p>
        </div>
      </div>

      <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
        <div className="p-4 bg-surface-container-low flex items-center justify-between">
          <h2 className="font-title-md text-title-md text-primary">
            Public key registry
          </h2>
          <button
            type="button"
            onClick={() => void load()}
            className="text-[12px] font-semibold text-secondary"
          >
            Refresh
          </button>
        </div>
        {keys.length === 0 ? (
          <p className="p-6 font-body-sm text-body-sm text-on-surface-variant">
            No keys registered yet. Click &quot;Register live signer&quot; after
            setting the env private key (run migration 006 first).
          </p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="font-audit-mono text-audit-mono text-on-surface-variant uppercase text-[11px] bg-surface-container-low">
                <th className="py-3 px-4">KID</th>
                <th className="py-3 px-4">Alg</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {keys.map((k) => (
                <tr key={k.id}>
                  <td className="py-3 px-4 font-mono text-[13px]">{k.id}</td>
                  <td className="py-3 px-4 font-body-sm text-body-sm">{k.alg}</td>
                  <td className="py-3 px-4 font-audit-mono text-audit-mono">
                    {k.source}
                    {k.provider_ref ? ` · ${k.provider_ref}` : ""}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        k.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {k.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-audit-mono text-audit-mono">
                    {new Date(k.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
