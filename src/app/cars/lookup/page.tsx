"use client";

import { FormEvent, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { PublicVehicleLookup } from "@/lib/vehicles/types";

function LookupForm() {
  const search = useSearchParams();
  const initial = search.get("vin") || "";
  const [vin, setVin] = useState(initial);
  const [lookup, setLookup] = useState<PublicVehicleLookup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tone = useMemo(() => {
    if (!lookup?.found) return "neutral";
    if (lookup.status === "STOLEN") return "danger";
    if (lookup.safeToBuy) return "ok";
    return "warn";
  }, [lookup]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/vehicles/lookup?vin=${encodeURIComponent(vin)}`,
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        lookup?: PublicVehicleLookup;
      };
      if (!json.ok || !json.lookup) {
        setError(json.error || "Lookup failed.");
        setLookup(null);
        return;
      }
      setLookup(json.lookup);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[640px] px-5 py-12">
      <h1 className="text-[1.85rem] font-extrabold tracking-tight">
        VIN / chassis lookup
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Buyers: search the chassis number before you pay. If it is flagged
        stolen, do not complete the purchase.
      </p>
      <form onSubmit={onSubmit} className="mt-6 flex gap-2">
        <input
          value={vin}
          onChange={(e) => setVin(e.target.value)}
          placeholder="e.g. 4T3ZR11A99U005558"
          className="flex-1 h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded-xl px-5 font-semibold bg-[#0f766e] text-white disabled:opacity-60"
        >
          {busy ? "Checking…" : "Check"}
        </button>
      </form>
      {error && <p className="mt-4 text-[14px] text-red-600">{error}</p>}
      {lookup && (
        <div
          className={`mt-8 rounded-2xl border p-6 ${
            tone === "danger"
              ? "border-red-200 bg-red-50"
              : tone === "ok"
                ? "border-emerald-200 bg-emerald-50"
                : "border-gray-200 bg-white"
          }`}
        >
          <p className="text-[13px] font-bold uppercase tracking-wider">
            {lookup.found ? lookup.status : "Not registered"}
          </p>
          <p className="mt-2 text-[16px] leading-relaxed">{lookup.message}</p>
          {lookup.found && (
            <dl className="mt-5 grid grid-cols-2 gap-3 text-[14px]">
              <div>
                <dt className="text-gray-500">VIN</dt>
                <dd className="font-semibold break-all">{lookup.vin}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Plate</dt>
                <dd className="font-semibold">{lookup.plate || "—"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Vehicle</dt>
                <dd className="font-semibold">
                  {[lookup.make, lookup.model, lookup.color]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Registered owner</dt>
                <dd className="font-semibold">{lookup.ownerHint}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </main>
  );
}

export default function CarsLookupPage() {
  return (
    <Suspense>
      <LookupForm />
    </Suspense>
  );
}
