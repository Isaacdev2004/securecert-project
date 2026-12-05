"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/marketing/Icon";
import { usePartnerStore } from "@/lib/partner/store";
import { KeyChip, PageFrame, Toast, formatWhen } from "./ui";

type OauthClient = {
  id: string;
  name: string;
  client_id: string;
  scopes: string[];
  mtls_fingerprint: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};

export function ApiKeysView() {
  const { state, createApiKey, rollSecret, revokeApiKey } = usePartnerStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "apps" ? "apps" : "keys";
  const [label, setLabel] = useState("");
  const [secretOnce, setSecretOnce] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [oauthClients, setOauthClients] = useState<OauthClient[]>([]);
  const [appName, setAppName] = useState("");
  const [mtlsFp, setMtlsFp] = useState("");
  const [oauthSecretOnce, setOauthSecretOnce] = useState<string | null>(null);

  const loadOauth = useCallback(async () => {
    try {
      const res = await fetch("/api/oauth/clients");
      const data = await res.json();
      if (res.ok) setOauthClients(data.clients || []);
    } catch {
      /* migration may be pending */
    }
  }, []);

  useEffect(() => {
    if (tab === "apps") void loadOauth();
  }, [tab, loadOauth]);

  const title = useMemo(
    () =>
      tab === "apps"
        ? "OAuth M2M applications"
        : "API Keys & OAuth Credentials",
    [tab],
  );

  return (
    <PageFrame>
      <div>
        <nav className="flex items-center gap-2 font-audit-mono text-audit-mono text-secondary mb-1">
          <span>Partner</span>
          <span className="text-outline">/</span>
          <span className="text-on-surface font-medium">{title}</span>
        </nav>
        <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">
          {title}
        </h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
          Machine clients for SIS sync, batch ingress, and webhook listeners.
        </p>
        <div className="flex gap-1 mt-3">
          {(
            [
              ["apps", "Applications"],
              ["keys", "API Keys"],
            ] as const
          ).map(([id, labelText]) => (
            <button
              key={id}
              type="button"
              onClick={() => router.replace(`/partner/apikeys?tab=${id}`)}
              className={`px-3 py-1.5 rounded font-title-sm text-title-sm ${
                tab === id
                  ? "bg-primary-container text-on-primary"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              {labelText}
            </button>
          ))}
        </div>
      </div>

      {tab === "apps" && (
        <div className="space-y-4">
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Client-credentials tokens via{" "}
            <code className="font-mono text-[12px]">POST /api/oauth/token</code>
            . Optional mTLS: set SHA-256 fingerprint; edge must forward{" "}
            <code className="font-mono text-[12px]">x-client-cert-sha256</code>.
          </p>
          <div className="rounded bg-surface-container-lowest shadow-sm p-4 flex flex-wrap gap-3 items-end">
            <label className="flex-1 min-w-[180px]">
              <span className="font-label-status text-label-status uppercase text-secondary">
                App name
              </span>
              <input
                className="mt-1 w-full rounded bg-surface-container-low px-3 py-2"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="SIS production connector"
              />
            </label>
            <label className="flex-1 min-w-[180px]">
              <span className="font-label-status text-label-status uppercase text-secondary">
                mTLS fingerprint (optional)
              </span>
              <input
                className="mt-1 w-full rounded bg-surface-container-low px-3 py-2 font-mono text-[12px]"
                value={mtlsFp}
                onChange={(e) => setMtlsFp(e.target.value)}
                placeholder="sha256 hex"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const res = await fetch("/api/oauth/clients", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name: appName.trim() || "M2M app",
                      mtlsFingerprint: mtlsFp.trim() || null,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    setToast(data.error || "Create failed");
                    return;
                  }
                  setOauthSecretOnce(data.clientSecret || null);
                  setAppName("");
                  setMtlsFp("");
                  setToast("OAuth client created — copy secret now");
                  await loadOauth();
                })();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary-container text-on-primary font-title-sm text-title-sm"
            >
              <Icon name="add" size={18} />
              Create M2M client
            </button>
          </div>
          {oauthSecretOnce && (
            <div className="rounded border border-amber-200 bg-amber-50 p-4">
              <code className="font-mono text-[12px] break-all">{oauthSecretOnce}</code>
            </div>
          )}
          <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
            <ul className="divide-y divide-surface-container">
              {oauthClients.map((c) => (
                <li
                  key={c.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-title-sm text-title-sm text-primary">
                      {c.name}
                    </p>
                    <p className="font-audit-mono text-audit-mono text-on-surface-variant">
                      {c.client_id}
                      {c.mtls_fingerprint ? " · mTLS bound" : " · secret-only"}
                      {c.revoked_at ? " · REVOKED" : ""}
                    </p>
                  </div>
                  {!c.revoked_at && (
                    <button
                      type="button"
                      className="text-[12px] font-semibold text-error"
                      onClick={() => {
                        void fetch(`/api/oauth/clients/${c.id}/revoke`, {
                          method: "POST",
                        }).then(() => {
                          setToast("Client revoked");
                          void loadOauth();
                        });
                      }}
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
              {oauthClients.length === 0 && (
                <li className="p-6 text-on-surface-variant text-[14px]">
                  No OAuth clients yet (run migration 007).
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {tab === "keys" && (
        <>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded bg-surface-container-lowest shadow-sm">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Live clients
          </p>
          <p className="font-headline-md text-headline-md text-primary font-bold mt-1">
            {state.apiKeys.filter((k) => k.status !== "REVOKED").length}
          </p>
        </div>
        <div className="p-4 rounded bg-surface-container-lowest shadow-sm">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Revoked
          </p>
          <p className="font-headline-md text-headline-md text-primary font-bold mt-1">
            {state.apiKeys.filter((k) => k.status === "REVOKED").length}
          </p>
        </div>
        <div className="p-4 rounded bg-surface-container-lowest shadow-sm">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Storage
          </p>
          <p className="font-title-sm text-title-sm text-primary font-bold mt-1">
            Hashed in Supabase
          </p>
        </div>
      </div>


      <div className="rounded bg-surface-container-lowest shadow-sm p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="font-label-status text-label-status uppercase text-secondary">
            New key label
          </label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. HRIS production"
            className="mt-1 w-full rounded bg-surface-container-low px-3 py-2 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            void (async () => {
              const result = await createApiKey(label.trim() || "Partner key");
              if (result.error || !result.secret) {
                setToast(result.error || "Could not create key");
                return;
              }
              setSecretOnce(result.secret);
              setLabel("");
              setToast("API key created — copy the secret now");
            })();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary-container text-on-primary font-title-sm text-title-sm"
        >
          <Icon name="add" size={18} />
          Create key
        </button>
      </div>

      {secretOnce && (
        <div className="rounded border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <code className="font-audit-mono text-audit-mono text-amber-950 break-all">
            {secretOnce}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(secretOnce);
              setToast("Secret copied");
            }}
            className="px-3 py-1.5 rounded bg-amber-900 text-white font-title-sm text-title-sm"
          >
            Copy
          </button>
        </div>
      )}

      <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="font-audit-mono text-audit-mono text-on-surface-variant uppercase text-[11px] bg-surface-container-low">
              <th className="py-3 px-4">Label</th>
              <th className="py-3 px-4">Prefix</th>
              <th className="py-3 px-4">Kind</th>
              <th className="py-3 px-4">Rate / IPs</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Last used</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container">
            {state.apiKeys.map((k) => (
              <tr key={k.id}>
                <td className="py-3 px-4 font-title-sm text-title-sm">{k.label}</td>
                <td className="py-3 px-4 font-audit-mono text-audit-mono">
                  {k.prefix}…
                </td>
                <td className="py-3 px-4 font-body-sm text-body-sm">{k.kind}</td>
                <td className="py-3 px-4 font-audit-mono text-audit-mono text-on-surface-variant">
                  {k.rateLimit}
                  <br />
                  {k.ips.join(", ")}
                </td>
                <td className="py-3 px-4">
                  <KeyChip status={k.status} />
                </td>
                <td className="py-3 px-4 font-audit-mono text-audit-mono text-on-surface-variant">
                  {formatWhen(k.lastUsedAt)}
                </td>
                <td className="py-3 px-4 text-right space-x-2">
                  {k.status !== "REVOKED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const secret = rollSecret(k.id);
                          setSecretOnce(secret);
                          setToast("Secret rolled");
                        }}
                        className="text-[12px] font-semibold text-secondary hover:text-primary"
                      >
                        Roll
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void revokeApiKey(k.id).then(() =>
                            setToast("Key revoked"),
                          );
                        }}
                        className="text-[12px] font-semibold text-error hover:underline"
                      >
                        Revoke
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
