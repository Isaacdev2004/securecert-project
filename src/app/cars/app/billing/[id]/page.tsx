"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import {
  formatVehicleMoney,
  vehicleInvoiceNumber,
  vehicleLineAmount,
} from "@/lib/vehicles/pricing";
import type { VehicleRecord } from "@/lib/vehicles/types";

export default function VehicleInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [record, setRecord] = useState<VehicleRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/cars/signup?next=/cars/app/billing/${id}`);
      return;
    }
    void fetch("/api/vehicles", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        const found = (json.records || []).find((r: VehicleRecord) => r.id === id);
        if (!found) setError("Invoice not found.");
        else setRecord(found);
      });
  }, [user, loading, router, id]);

  if (!user) return null;
  if (!record) {
    return (
      <main className="mx-auto max-w-[720px] px-5 py-10">
        <p className="text-gray-600">{error || "Loading invoice…"}</p>
      </main>
    );
  }

  const line = vehicleLineAmount(record);
  const invoice = vehicleInvoiceNumber(record.id, record.paystackRef);
  const paid = Boolean(record.paidAt) || record.status === "ACTIVE";

  return (
    <main className="mx-auto max-w-[720px] px-5 py-10">
      <div className="print:hidden mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/cars/app/billing" className="text-[14px] font-semibold text-[#0f766e]">
          ← Billing
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 rounded-full px-5 text-[13px] font-semibold bg-[#0f766e] text-white"
        >
          Print / save PDF
        </button>
      </div>

      <article className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-wrap justify-between gap-4 border-b border-gray-100 pb-6">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
              LegitScan
            </p>
            <h1 className="mt-1 text-[1.5rem] font-extrabold">Payment invoice</h1>
            <p className="text-[13px] text-gray-500">Private VIN registry · not a licence QR</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[13px] font-bold">{invoice}</p>
            <p className="text-[13px] text-gray-500">
              {paid ? `Paid ${record.paidAt?.slice(0, 10) || ""}` : "Payment due"}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid sm:grid-cols-2 gap-4 text-[14px]">
          <div>
            <dt className="text-[12px] font-bold uppercase tracking-wide text-gray-500">Bill to</dt>
            <dd className="mt-1 font-semibold">{record.ownerName}</dd>
            <dd className="text-gray-600">{user.email}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-bold uppercase tracking-wide text-gray-500">Vehicle</dt>
            <dd className="mt-1 font-semibold">
              {record.make} {record.model} {record.plate ? `· ${record.plate}` : ""}
            </dd>
            <dd className="text-gray-600">VIN {record.vin}</dd>
          </div>
        </dl>

        <table className="mt-8 w-full text-[14px]">
          <thead>
            <tr className="border-b border-gray-200 text-left text-[12px] uppercase tracking-wide text-gray-500">
              <th className="pb-2 font-semibold">Description</th>
              <th className="pb-2 font-semibold text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-gray-100">
              <td className="py-3">
                Private VIN QR subscription
                <p className="text-[12px] text-gray-500">One unique sticker for this chassis</p>
              </td>
              <td className="py-3 text-right font-semibold">
                {formatVehicleMoney(line.amount, line.currency)}
              </td>
            </tr>
          </tbody>
        </table>

        <p className="mt-6 text-right text-[1.15rem] font-extrabold">
          Total {formatVehicleMoney(line.amount, line.currency)}
        </p>
        {record.paystackRef && (
          <p className="mt-2 text-right text-[12px] text-gray-500 font-mono">
            Paystack ref {record.paystackRef}
          </p>
        )}
        <p className="mt-8 text-[12px] text-gray-500">
          This invoice is for a private LegitScan VIN registry subscription. It is not a
          government vehicle licence fee.
        </p>
      </article>
    </main>
  );
}
