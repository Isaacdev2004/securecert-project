"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { PageFrame, Toast } from "./ui";

type Ceremony = {
  id: string;
  signing_key_id: string;
  threshold: number;
  total_shares: number;
  status: string;
  note: string | null;
  created_at: string;
  unlock_expires_at: string | null;
  key_shard_receipts?: {
    share_index: number;
    share_fingerprint: string;
    custodian_label: string | null;
  }[];
};

export function ShardsView() {
  const [toast, setToast] = useState<string | null>(null);
  const [ceremonies, setCeremonies] = useState<Ceremony[]>([]);
  const [unlocked, setUnlocked] = useState<{
    ceremonyId: string;
    keyId: string;
    expiresAt: string;
  } | null>(null);
  const [threshold, setThreshold] = useState(3);
  const [total, setTotal] = useState(5);
  const [sharesOnce, setSharesOnce] = useState<string[] | null>(null);
  const [unlockCeremonyId, setUnlockCeremonyId] = useState("");
  const [unlockShares, setUnlockShares] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/crypto/shards");
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Could not load ceremonies");
        return;
      }
      setCeremonies(data.ceremonies || []);
      setUnlocked(data.unlocked || null);
    } catch {
      setToast("Shards API unavailable — run migration 007");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function split() {
    setBusy(true);
    setSharesOnce(null);
    try {
      const res = await fetch("/api/crypto/shards/split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threshold,
          totalShares: total,
          custodians: Array.from({ length: total }, (_, i) => `Custodian ${i + 1}`),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Split failed");
        return;
      }
      setSharesOnce(data.shares || []);
      setUnlockCeremonyId(data.ceremony?.id || "");
      setToast("Ceremony created — copy shares offline now");
      await load();
    } catch {
      setToast("Split failed");
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    setBusy(true);
    try {
      const shares = unlockShares
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/crypto/shards/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ceremonyId: unlockCeremonyId,
          shares,
          ttlMinutes: 60,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Unlock failed");
        return;
      }
      setToast(`Unlocked until ${data.expiresAt}`);
      setUnlockShares("");
      await load();
    } catch {
      setToast("Unlock failed");
    } finally {
      setBusy(false);
    }
  }

  async function lock() {
    await fetch("/api/crypto/shards/unlock", { method: "DELETE" });
    setToast("Signing locked (shamir session cleared)");
    await load();
  }

  return (
    <PageFrame>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 font-audit-mono text-audit-mono text-secondary mb-1">
            <span>Super Admin</span>
            <span className="text-outline">/</span>
            <span className="text-on-surface font-medium">Key shards</span>
          </nav>
          <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">
            Shamir key ceremonies
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-0.5 max-w-2xl">
            Split the platform Ed25519 private key into M-of-N shares. Share
            bytes are never stored — only fingerprints. Unlock reconstructs
            in-memory for a TTL. Remote HSM sealing remains available via
            LEGITSCAN_HSM_SIGN_URL.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unlocked && (
            <button
              type="button"
              onClick={() => void lock()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-surface-container font-title-sm text-title-sm"
            >
              <Icon name="lock" size={18} />
              Lock now
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded bg-surface-container-lowest shadow-sm p-4">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Unlock status
          </p>
          <p className="font-title-sm text-title-sm mt-1">
            {unlocked ? `Unlocked · ${unlocked.keyId}` : "Locked"}
          </p>
          {unlocked && (
            <p className="font-audit-mono text-audit-mono text-on-surface-variant mt-1">
              Expires {new Date(unlocked.expiresAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="rounded bg-surface-container-lowest shadow-sm p-4 space-y-2">
          <p className="font-label-status text-label-status uppercase text-secondary">
            New ceremony
          </p>
          <div className="flex gap-2">
            <label className="text-[12px]">
              Threshold
              <input
                type="number"
                min={2}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="mt-1 w-full rounded border px-2 py-1"
              />
            </label>
            <label className="text-[12px]">
              Shares
              <input
                type="number"
                min={threshold}
                value={total}
                onChange={(e) => setTotal(Number(e.target.value))}
                className="mt-1 w-full rounded border px-2 py-1"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void split()}
            className="w-full h-10 rounded bg-primary-container text-on-primary font-title-sm text-title-sm disabled:opacity-60"
          >
            Split active key
          </button>
        </div>
        <div className="rounded bg-surface-container-lowest shadow-sm p-4 space-y-2">
          <p className="font-label-status text-label-status uppercase text-secondary">
            Unlock with shares
          </p>
          <input
            className="w-full rounded border px-2 py-1 text-[12px] font-mono"
            placeholder="Ceremony UUID"
            value={unlockCeremonyId}
            onChange={(e) => setUnlockCeremonyId(e.target.value)}
          />
          <textarea
            className="w-full h-24 rounded border px-2 py-1 text-[11px] font-mono"
            placeholder="Paste threshold shares, one per line"
            value={unlockShares}
            onChange={(e) => setUnlockShares(e.target.value)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void unlock()}
            className="w-full h-10 rounded bg-surface-container font-title-sm text-title-sm disabled:opacity-60"
          >
            Reconstruct &amp; unlock
          </button>
        </div>
      </div>

      {sharesOnce && (
        <div className="rounded border border-amber-200 bg-amber-50 p-4 space-y-2">
          <p className="font-title-sm text-title-sm text-amber-950">
            Offline distribution — shown once
          </p>
          <pre className="text-[11px] font-mono whitespace-pre-wrap break-all max-h-48 overflow-auto">
            {sharesOnce.join("\n\n")}
          </pre>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(sharesOnce.join("\n"));
              setToast("All shares copied");
            }}
            className="px-3 py-1.5 rounded bg-amber-900 text-white text-[12px] font-semibold"
          >
            Copy all
          </button>
        </div>
      )}

      <div className="rounded bg-surface-container-lowest shadow-sm overflow-hidden">
        <div className="p-4 bg-surface-container-low">
          <h2 className="font-title-md text-title-md text-primary">Ceremonies</h2>
        </div>
        {ceremonies.length === 0 ? (
          <p className="p-6 text-on-surface-variant text-[14px]">
            No ceremonies yet.
          </p>
        ) : (
          <ul className="divide-y divide-surface-container">
            {ceremonies.map((c) => (
              <li key={c.id} className="px-4 py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-title-sm text-title-sm font-mono">{c.id}</p>
                    <p className="font-audit-mono text-audit-mono text-on-surface-variant">
                      kid {c.signing_key_id} · {c.threshold}-of-{c.total_shares} ·{" "}
                      {c.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-[12px] font-semibold text-secondary"
                    onClick={() => setUnlockCeremonyId(c.id)}
                  >
                    Use for unlock
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
