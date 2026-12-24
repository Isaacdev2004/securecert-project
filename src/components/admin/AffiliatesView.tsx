"use client";

import { useEffect, useState } from "react";
import { PageFrame, Toast } from "./ui";

type Affiliate = {
  id: string;
  code: string;
  name: string;
  email: string;
  status: string;
  commissionNgn: number;
  stats: {
    clicks: number;
    leads: number;
    conversions: number;
    earnedNgn: number;
    pendingNgn: number;
  };
};

type Referral = {
  id: string;
  code: string;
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

export function AffiliatesView() {
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/affiliates");
    const data = await res.json();
    if (data.ok) {
      setAffiliates(data.affiliates);
      setReferrals(data.referrals);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function setStatus(id: string, status: string) {
    await fetch("/api/admin/affiliates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ affiliateId: id, status }),
    });
    await refresh();
    setToast(`Affiliate ${status}`);
  }

  async function markPaid(id: string) {
    await fetch("/api/admin/affiliates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referralId: id, commissionStatus: "PAID" }),
    });
    await refresh();
    setToast("Commission marked paid");
  }

  return (
    <PageFrame>
      <div>
        <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
          Growth
        </p>
        <h1 className="mt-1 text-[1.75rem] font-extrabold text-gray-950">
          Affiliates
        </h1>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="bg-gray-50 text-[12px] uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Affiliate</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Clicks</th>
              <th className="px-4 py-3">Leads</th>
              <th className="px-4 py-3">Pending</th>
              <th className="px-4 py-3">Paid</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {affiliates.map((a) => (
              <tr key={a.id} className="border-t border-gray-100">
                <td className="px-4 py-3">
                  <p className="font-bold">{a.name}</p>
                  <p className="text-[12px] text-gray-500">{a.email}</p>
                </td>
                <td className="px-4 py-3 font-mono">{a.code}</td>
                <td className="px-4 py-3">{a.stats.clicks}</td>
                <td className="px-4 py-3">{a.stats.leads}</td>
                <td className="px-4 py-3">{naira(a.stats.pendingNgn)}</td>
                <td className="px-4 py-3">{naira(a.stats.earnedNgn)}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      void setStatus(a.id, a.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE")
                    }
                    className="text-[11px] font-bold uppercase border rounded-full px-2 py-1"
                  >
                    {a.status}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-[17px] font-extrabold text-gray-950">Attributed activity</h2>
      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white">
        <table className="w-full text-left text-[14px]">
          <thead className="bg-gray-50 text-[12px] uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Kind</th>
              <th className="px-4 py-3">Org / email</th>
              <th className="px-4 py-3">Commission</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {referrals.filter((r) => r.kind !== "CLICK").length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No leads yet.
                </td>
              </tr>
            ) : (
              referrals
                .filter((r) => r.kind !== "CLICK")
                .map((r) => (
                  <tr key={r.id} className="border-t border-gray-100">
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono">{r.code}</td>
                    <td className="px-4 py-3">{r.kind}</td>
                    <td className="px-4 py-3">{r.organization || r.email || "—"}</td>
                    <td className="px-4 py-3">
                      {naira(r.commissionNgn)} · {r.commissionStatus}
                    </td>
                    <td className="px-4 py-3">
                      {r.commissionStatus === "PENDING" ? (
                        <button
                          type="button"
                          onClick={() => void markPaid(r.id)}
                          className="text-[12px] font-semibold text-[#0f766e]"
                        >
                          Mark paid
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
