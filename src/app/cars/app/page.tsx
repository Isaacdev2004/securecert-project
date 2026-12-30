"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import type { VehicleRecord } from "@/lib/vehicles/types";

export default function CarsGaragePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<VehicleRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/cars/signup?next=/cars/app");
      return;
    }
    void fetch("/api/auth/otp/status", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        if (!json.verified) router.replace("/cars/verify");
      });
    void fetch("/api/vehicles", { headers: vehicleActorHeaders(user) })
      .then((r) => r.json())
      .then((json) => {
        if (!json.ok) setError(json.error || "Could not load garage.");
        else setRecords(json.records || []);
      });
  }, [user, loading, router]);

  if (!user) return null;

  const due = records.filter((r) => r.status === "PENDING_PAYMENT").length;

  return (
    <main className="mx-auto max-w-[900px] px-5 py-10">
      {due > 0 && (
        <Link
          href="/cars/app/billing"
          className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 hover:border-amber-300"
        >
          <p className="text-[14px] font-semibold text-gray-900">
            {due} required payment{due === 1 ? "" : "s"} for VIN QR
          </p>
          <span className="text-[13px] font-bold text-[#0f766e]">Open billing →</span>
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] font-extrabold tracking-tight">My garage</h1>
          <p className="mt-1 text-[14px] text-gray-600">{user.fullName} · {user.email}</p>
        </div>
        <Link
          href="/cars/app/register"
          className="inline-flex h-11 items-center rounded-full px-5 bg-[#0f766e] text-white text-[14px] font-semibold"
        >
          Register a vehicle
        </Link>
      </div>
      {error && <p className="mt-4 text-red-600 text-[14px]">{error}</p>}
      <div className="mt-8 grid gap-4">
        {records.length === 0 && (
          <p className="text-[15px] text-gray-600">
            No vehicles yet. File the ownership form, then purchase the unique QR.
          </p>
        )}
        {records.map((r) => (
          <Link
            key={r.id}
            href={`/cars/app/${r.id}`}
            className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm hover:border-[#0f766e]/40"
          >
            <div className="flex justify-between gap-3">
              <div>
                <p className="font-extrabold text-gray-950">
                  {r.make} {r.model} {r.color ? `· ${r.color}` : ""}
                </p>
                <p className="text-[13px] text-gray-500 mt-1">
                  VIN {r.vin} · {r.plate || r.registrationNumber || "No plate"}
                </p>
              </div>
              <span
                className={`h-7 px-3 rounded-full text-[11px] font-bold uppercase tracking-wide inline-flex items-center ${
                  r.status === "ACTIVE"
                    ? "bg-emerald-50 text-emerald-800"
                    : r.status === "STOLEN"
                      ? "bg-red-50 text-red-700"
                      : "bg-amber-50 text-amber-800"
                }`}
              >
                {r.status.replace("_", " ")}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
