"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { VehicleQrCard } from "@/components/vehicles/VehicleQrCard";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import type { VehicleRecord } from "@/lib/vehicles/types";

export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [record, setRecord] = useState<VehicleRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toEmail, setToEmail] = useState("");
  const [toName, setToName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/cars/signup");
      return;
    }
    void fetch("/api/vehicles", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        const found = (json.records || []).find((r: VehicleRecord) => r.id === id);
        if (!found) setError("Vehicle not found in your garage.");
        else setRecord(found);
      });
  }, [user, loading, router, id]);

  async function checkout() {
    if (!user || !record) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/vehicles/${record.id}/checkout`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
      });
      const json = await res.json();
      if (json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }
      if (json.record) setRecord(json.record);
      if (!json.ok) setError(json.error || "Checkout failed.");
    } finally {
      setBusy(false);
    }
  }

  async function transfer(e: FormEvent) {
    e.preventDefault();
    if (!user || !record) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/vehicles/${record.id}/transfer`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({ email: toEmail, name: toName }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error || "Transfer failed.");
        return;
      }
      router.push("/cars/app");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: "STOLEN" | "ACTIVE" | "REVOKED") {
    if (!user || !record) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/vehicles/${record.id}/status`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (json.record) setRecord(json.record);
      if (!json.ok) setError(json.error || "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  if (!record) {
    return (
      <main className="mx-auto max-w-[800px] px-5 py-10">
        <p className="text-gray-600">{error || "Loading…"}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[900px] px-5 py-10 grid lg:grid-cols-[1fr_280px] gap-8">
      <div>
        <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
          {record.status.replace("_", " ")}
        </p>
        <h1 className="mt-1 text-[1.75rem] font-extrabold">
          {record.make} {record.model}
        </h1>
        <p className="text-[14px] text-gray-600">
          VIN {record.vin} · {record.state} · {record.color}
        </p>
        {error && <p className="mt-3 text-red-600 text-[14px]">{error}</p>}

        {record.status === "PENDING_PAYMENT" && (
          <button
            type="button"
            onClick={() => void checkout()}
            disabled={busy}
            className="mt-6 h-11 rounded-full px-6 bg-[#0f766e] text-white font-semibold"
          >
            Purchase unique QR
          </button>
        )}
        <Link
          href={`/cars/app/billing/${record.id}`}
          className="mt-4 inline-flex text-[14px] font-semibold text-[#0f766e] hover:underline"
        >
          View payment invoice
        </Link>

        <dl className="mt-8 grid sm:grid-cols-2 gap-3 text-[14px]">
          {[
            ["Certificate no.", record.certificateNumber],
            ["POC VID", record.pocVid],
            ["Registration", record.registrationNumber],
            ["Plate", record.plate],
            ["Previous no.", record.previousNumber],
            ["Type", record.vehicleType],
            ["Engine", record.engineNumber],
            ["Reg. date", record.registrationDate],
            ["Expires", record.expiryDate],
            ["Owner", record.ownerName],
            ["Address", record.ownerAddress],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white border border-gray-100 p-3">
              <dt className="text-[11px] uppercase tracking-wide text-gray-500">{k}</dt>
              <dd className="mt-1 font-semibold break-words">{v || "—"}</dd>
            </div>
          ))}
        </dl>

        {record.status !== "PENDING_PAYMENT" && (
          <>
            <div className="mt-8 flex flex-wrap gap-2">
              {record.status !== "STOLEN" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void setStatus("STOLEN")}
                  className="h-10 rounded-full px-4 text-[13px] font-semibold border border-red-200 text-red-700"
                >
                  Report stolen
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void setStatus("ACTIVE")}
                  className="h-10 rounded-full px-4 text-[13px] font-semibold border border-emerald-200 text-emerald-800"
                >
                  Clear stolen flag
                </button>
              )}
            </div>

            <form onSubmit={transfer} className="mt-10 rounded-2xl border border-gray-100 bg-white p-5">
              <h2 className="font-extrabold">Transfer QR to another user</h2>
              <p className="mt-1 text-[13px] text-gray-600">
                After you sell the car, move the unique QR to the buyer’s
                LegitScan email so VIN lookup stays accurate.
              </p>
              <input
                required
                type="email"
                placeholder="Buyer email"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                className="mt-4 w-full h-11 rounded-xl border border-gray-200 px-3"
              />
              <input
                placeholder="Buyer full name"
                value={toName}
                onChange={(e) => setToName(e.target.value)}
                className="mt-2 w-full h-11 rounded-xl border border-gray-200 px-3"
              />
              <button
                type="submit"
                disabled={busy}
                className="mt-3 h-11 rounded-full px-5 bg-[#0b1c30] text-white text-[14px] font-semibold"
              >
                Transfer ownership
              </button>
            </form>
          </>
        )}
      </div>
      <VehicleQrCard record={record} />
    </main>
  );
}
