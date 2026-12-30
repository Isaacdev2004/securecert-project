"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import type { PublicVehicleLookup } from "@/lib/vehicles/types";

function LookupForm() {
  const search = useSearchParams();
  const initial = search.get("vin") || "";
  const [vin, setVin] = useState(initial);
  const autoRan = useRef(false);
  const [accessCode, setAccessCode] = useState("");
  const [lookup, setLookup] = useState<PublicVehicleLookup | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tone = useMemo(() => {
    if (!lookup?.found) return "neutral";
    if (lookup.status === "STOLEN") return "danger";
    if (lookup.locked) return "warn";
    if (lookup.safeToBuy) return "ok";
    return "warn";
  }, [lookup]);

  async function runLookup(code: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/vehicles/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin, accessCode: code }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        lookup?: PublicVehicleLookup;
        needsAccessCode?: boolean;
      };
      if (!json.ok || !json.lookup) {
        setError(json.error || "Lookup failed.");
        setLookup(null);
        return;
      }
      setNeedsCode(Boolean(json.needsAccessCode || json.lookup.locked));
      setLookup(json.lookup);
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await runLookup(accessCode);
  }

  useEffect(() => {
    if (autoRan.current) return;
    if (!initial.trim()) return;
    autoRan.current = true;
    void runLookup("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  return (
    <main className="mx-auto max-w-[640px] px-5 py-12">
      <h1 className="text-[1.85rem] font-extrabold tracking-tight">
        VIN / chassis lookup
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Private LegitScan registry — not the QR on a government vehicle
        licence. Full details require a subscription access code.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        <input
          value={vin}
          onChange={(e) => setVin(e.target.value)}
          placeholder="VIN / chassis number"
          className="w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
        />
        <input
          value={accessCode}
          onChange={(e) => setAccessCode(e.target.value)}
          placeholder="Access code (required to view details)"
          className="w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
        />
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded-xl px-5 font-semibold bg-[#0f766e] text-white disabled:opacity-60"
        >
          {busy ? "Checking…" : "Check"}
        </button>
      </form>
      <p className="mt-3 text-[13px] text-gray-500">
        Need a code?{" "}
        <Link href="/verify/buy-access" className="font-semibold text-[#0f766e]">
          Buy an access code
        </Link>
      </p>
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
            {lookup.found
              ? lookup.locked
                ? "Registered · locked"
                : lookup.status
              : "Not registered"}
          </p>
          <p className="mt-2 text-[16px] leading-relaxed">{lookup.message}</p>
          {lookup.found && !lookup.locked && (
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
                <dt className="text-gray-500">Registered name</dt>
                <dd className="font-semibold">{lookup.ownerHint}</dd>
              </div>
            </dl>
          )}
          {needsCode && (
            <p className="mt-4 text-[13px] text-gray-600">
              Enter your access code above and tap Check again.
            </p>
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
