"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

type Stats = {
  clicks: number;
  leads: number;
  conversions: number;
  earnedNgn: number;
  pendingNgn: number;
};

type Referral = {
  id: string;
  kind: string;
  email: string | null;
  organization: string | null;
  commissionNgn: number;
  commissionStatus: string;
  createdAt: string;
};

function naira(n: number) {
  return `₦${n.toLocaleString("en-NG")}`;
}

export default function AffiliateDashboardPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    affiliate: { code: string; name: string; status: string };
    link: string;
    stats: Stats;
    referrals: Referral[];
  } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/affiliates/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error || "Could not open dashboard.");
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError("Could not load dashboard.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-gray-50 min-h-[70vh]">
      <div className="mx-auto max-w-[960px] px-5 md:px-8 py-12 md:py-16">
        <p className="text-[13px] font-bold uppercase tracking-wider text-[#0f766e]">
          Affiliate dashboard
        </p>
        <h1 className="mt-2 marketing-display text-[clamp(1.75rem,3vw,2.4rem)] text-gray-950">
          Track clicks, leads, and commissions
        </h1>
        <p className="mt-3 text-[15px] text-gray-600">
          Sign in with the email and code from when you joined. Demo:{" "}
          <span className="font-mono">affiliate@legitscan.ng</span> /{" "}
          <span className="font-mono">LS-DEMO</span>
        </p>

        <form
          onSubmit={onSubmit}
          className="mt-8 grid sm:grid-cols-[1fr_1fr_auto] gap-3 rounded-2xl bg-white border border-gray-100 p-4"
        >
          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
          />
          <input
            required
            placeholder="Code (LS-XXXX)"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] font-mono"
          />
          <button type="submit" disabled={busy} className="marketing-btn-primary !h-12">
            {busy ? "Loading…" : "Open"}
          </button>
        </form>
        {error ? <p className="mt-3 text-[14px] text-red-600">{error}</p> : null}

        {data ? (
          <div className="mt-10 space-y-6">
            <div className="rounded-2xl bg-white border border-gray-100 p-5">
              <p className="text-[13px] text-gray-500">Share this link</p>
              <p className="mt-1 font-mono text-[14px] break-all text-gray-950">{data.link}</p>
              <p className="mt-2 text-[13px] text-gray-500">
                Status: {data.affiliate.status} · {data.affiliate.name}
              </p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                ["Clicks", data.stats.clicks],
                ["Leads", data.stats.leads],
                ["Conversions", data.stats.conversions],
                ["Pending", naira(data.stats.pendingNgn)],
                ["Paid", naira(data.stats.earnedNgn)],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl bg-white border border-gray-100 p-4">
                  <p className="text-[12px] font-bold uppercase tracking-wide text-gray-500">
                    {k}
                  </p>
                  <p className="mt-1 text-[1.25rem] font-extrabold text-gray-950">{v}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <table className="w-full text-left text-[14px]">
                <thead className="bg-gray-50 text-[12px] uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3">When</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Organisation</th>
                    <th className="px-4 py-3">Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {data.referrals.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                        No attributed leads yet. Share your link.
                      </td>
                    </tr>
                  ) : (
                    data.referrals.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100">
                        <td className="px-4 py-3 text-gray-600">
                          {new Date(r.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-semibold">{r.kind}</td>
                        <td className="px-4 py-3">
                          {r.organization || r.email || "—"}
                        </td>
                        <td className="px-4 py-3">
                          {r.commissionNgn ? naira(r.commissionNgn) : "—"}{" "}
                          <span className="text-gray-500">{r.commissionStatus}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <p className="mt-10 text-[14px]">
          <Link href="/affiliate" className="font-semibold text-[#0f766e]">
            ← Affiliate programme
          </Link>
        </p>
      </div>
    </div>
  );
}
