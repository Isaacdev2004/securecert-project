"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import {
  formatVehicleMoney,
  vehicleInvoiceNumber,
  vehicleLineAmount,
} from "@/lib/vehicles/pricing";
import type { VehicleRecord } from "@/lib/vehicles/types";

export default function CarsBillingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<VehicleRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/cars/signup?next=/cars/app/billing");
      return;
    }
    void fetch("/api/auth/otp/status", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        if (!json.verified) router.replace("/cars/verify?next=/cars/app/billing");
      });
    void fetch("/api/vehicles", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        if (!json.ok) setError(json.error || "Could not load billing.");
        else setRecords(json.records || []);
      });
  }, [user, loading, router]);

  const due = useMemo(
    () => records.filter((r) => r.status === "PENDING_PAYMENT"),
    [records],
  );
  const history = useMemo(
    () =>
      records
        .filter((r) => r.status !== "PENDING_PAYMENT")
        .sort((a, b) => (b.paidAt || b.updatedAt).localeCompare(a.paidAt || a.updatedAt)),
    [records],
  );

  const dueTotal = useMemo(() => {
    return due.reduce(
      (acc, r) => {
        const line = vehicleLineAmount(r);
        if (line.currency === "USD") acc.usd += line.amount;
        else acc.ngn += line.amount;
        return acc;
      },
      { ngn: 0, usd: 0 },
    );
  }, [due]);

  async function payNow(id: string) {
    if (!user) return;
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/vehicles/${id}/checkout`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }
      if (json.record) {
        setRecords((prev) =>
          prev.map((r) => (r.id === json.record.id ? json.record : r)),
        );
      }
      if (!json.ok) setError(json.error || "Checkout failed.");
    } finally {
      setBusyId(null);
    }
  }

  if (!user) return null;

  return (
    <main className="mx-auto max-w-[900px] px-5 py-10">
      <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
        Billing
      </p>
      <h1 className="mt-1 text-[1.75rem] font-extrabold tracking-tight">
        Payments and invoices
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Private VIN QR subscription — amounts due, Paystack orders, and invoices.
      </p>
      {error && <p className="mt-4 text-[14px] text-red-600">{error}</p>}

      <section className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[1.1rem] font-extrabold text-gray-950">
              Required payment
            </h2>
            <p className="mt-1 text-[14px] text-gray-600">
              {due.length === 0
                ? "Nothing outstanding."
                : `${due.length} VIN QR ${due.length === 1 ? "order" : "orders"} waiting for payment.`}
            </p>
          </div>
          {due.length > 0 && (
            <p className="text-[15px] font-extrabold text-gray-950">
              {dueTotal.ngn > 0 ? formatVehicleMoney(dueTotal.ngn, "NGN") : null}
              {dueTotal.ngn > 0 && dueTotal.usd > 0 ? " · " : null}
              {dueTotal.usd > 0 ? formatVehicleMoney(dueTotal.usd, "USD") : null}
            </p>
          )}
        </div>
        <div className="mt-4 space-y-3">
          {due.map((r) => {
            const line = vehicleLineAmount(r);
            return (
              <div
                key={r.id}
                className="rounded-xl bg-white border border-amber-100 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-gray-950">
                    {r.make} {r.model} · VIN {r.vin}
                  </p>
                  <p className="text-[13px] text-gray-500">
                    Private VIN QR · {formatVehicleMoney(line.amount, line.currency)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void payNow(r.id)}
                  className="h-10 rounded-full px-4 text-[13px] font-semibold bg-[#0f766e] text-white disabled:opacity-60"
                >
                  {busyId === r.id ? "Opening Paystack…" : "Pay now"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-[1.1rem] font-extrabold text-gray-950">
          Orders / payment history
        </h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-100 bg-white">
          {history.length === 0 ? (
            <p className="p-6 text-[14px] text-gray-600">
              No paid orders yet. Register a vehicle and complete Paystack checkout.
            </p>
          ) : (
            <table className="w-full text-left text-[14px]">
              <thead className="bg-gray-50 text-[12px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice</th>
                  <th className="px-4 py-3 font-semibold">Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {history.map((r) => {
                  const line = vehicleLineAmount(r);
                  const invoice = vehicleInvoiceNumber(r.id, r.paystackRef);
                  return (
                    <tr key={r.id} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-mono text-[12px]">{invoice}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">
                          {r.make} {r.model}
                        </p>
                        <p className="text-[12px] text-gray-500">VIN {r.vin}</p>
                      </td>
                      <td className="px-4 py-3">
                        {formatVehicleMoney(line.amount, line.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#0f766e]">
                          {r.paidAt ? "Paid" : r.status.replace("_", " ")}
                        </span>
                        {r.paidAt && (
                          <p className="text-[11px] text-gray-500">
                            {r.paidAt.slice(0, 10)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/cars/app/billing/${r.id}`}
                          className="font-semibold text-[#0f766e] hover:underline"
                        >
                          Invoice
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </main>
  );
}
