"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import { vehicleQrPriceNgn, vehicleQrPriceUsd } from "@/lib/vehicles/pricing";
import type { VehicleCurrency, VehiclePersona } from "@/lib/vehicles/types";

const FIELDS: { key: string; label: string; placeholder?: string; required?: boolean; wide?: boolean }[] = [
  { key: "chassisNumber", label: "VIN / chassis number", placeholder: "Required — unique chassis or VIN", required: true, wide: true },
  { key: "ownerName", label: "Registered name", placeholder: "Owner or dealership name", required: true },
  { key: "ownerAddress", label: "Address", placeholder: "Street, city", wide: true },
  { key: "country", label: "Country", placeholder: "Any country", required: true },
  { key: "state", label: "State / region", placeholder: "e.g. Lagos, California" },
  { key: "make", label: "Vehicle make", placeholder: "e.g. Toyota", required: true },
  { key: "model", label: "Model", placeholder: "e.g. Venza" },
  { key: "color", label: "Color" },
  { key: "vehicleType", label: "Vehicle type", placeholder: "Private, commercial, etc." },
  { key: "registrationNumber", label: "Registration / plate" },
  { key: "plate", label: "Plate (if different)" },
  { key: "previousNumber", label: "Previous number" },
  { key: "engineNumber", label: "Engine number" },
  { key: "certificateNumber", label: "Certificate / title number" },
  { key: "pocVid", label: "Document VID (if any)" },
  { key: "registrationDate", label: "Registration date" },
  { key: "expiryDate", label: "Expiry" },
];

export default function RegisterVehiclePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [persona, setPersona] = useState<VehiclePersona>(
    user?.carPersona === "DEALER" ? "DEALER" : "OWNER",
  );
  const [currency, setCurrency] = useState<VehicleCurrency>("NGN");
  const [form, setForm] = useState<Record<string, string>>({
    ownerName: user?.fullName || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const priceNgn = vehicleQrPriceNgn();
  const priceUsd = vehicleQrPriceUsd();
  const priceLabel = currency === "USD" ? `$${priceUsd}` : `₦${priceNgn.toLocaleString()}`;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const vin = (form.chassisNumber || "").replace(/[^a-zA-Z0-9]/g, "");
    if (vin.length < 8) {
      setError("VIN / chassis number is required (at least 8 characters).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await fetch("/api/vehicles", {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({ ...form, persona }),
      });
      const json = await created.json();
      if (!json.ok) {
        setError(json.error || "Could not save the form.");
        return;
      }
      const pay = await fetch(`/api/vehicles/${json.record.id}/checkout`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify({ currency }),
      });
      const paid = await pay.json();
      if (!paid.ok) {
        setError(paid.error || "Checkout failed.");
        router.push(`/cars/app/${json.record.id}`);
        return;
      }
      if (paid.authorizationUrl) {
        window.location.href = paid.authorizationUrl;
        return;
      }
      router.push(`/cars/app/${json.record.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[720px] px-5 py-10">
      <h1 className="text-[1.75rem] font-extrabold tracking-tight">
        Register a vehicle QR
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Private subscription QR for owners, dealers, and insurers. This is not
        a government licence seal. VIN / chassis is required. Pay with Paystack
        in naira or US dollars.
      </p>
      <form onSubmit={onSubmit} className="mt-8 grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 flex flex-wrap gap-2">
          {(["OWNER", "DEALER", "INSURER"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPersona(p)}
              className={`h-10 rounded-full px-4 text-[13px] font-semibold border ${
                persona === p
                  ? "bg-[#0f766e] text-white border-[#0f766e]"
                  : "border-gray-200 text-gray-700"
              }`}
            >
              {p === "OWNER"
                ? "I am the car owner"
                : p === "DEALER"
                  ? "I am a car dealer"
                  : "I am an insurer"}
            </button>
          ))}
        </div>
        {FIELDS.map((f) => (
          <label key={f.key} className={f.wide ? "sm:col-span-2" : ""}>
            <span className="text-[13px] font-bold text-gray-700">
              {f.label}
              {f.required ? " *" : ""}
            </span>
            <input
              required={f.required}
              placeholder={f.placeholder}
              value={form[f.key] || ""}
              onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3 text-[14px] outline-none focus:border-[#0f766e]"
            />
          </label>
        ))}
        <div className="sm:col-span-2">
          <p className="text-[13px] font-bold text-gray-700">Pay with Paystack</p>
          <div className="mt-2 flex gap-2">
            {(["NGN", "USD"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={`h-10 rounded-full px-4 text-[13px] font-semibold border ${
                  currency === c
                    ? "bg-[#0b1c30] text-white border-[#0b1c30]"
                    : "border-gray-200 text-gray-700"
                }`}
              >
                {c === "NGN" ? `Naira · ₦${priceNgn.toLocaleString()}` : `US dollar · $${priceUsd}`}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="sm:col-span-2 text-[14px] text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !user}
          className="sm:col-span-2 h-12 rounded-xl bg-[#0f766e] text-white font-semibold disabled:opacity-60"
        >
          {busy ? "Saving…" : `Save and purchase QR · ${priceLabel}`}
        </button>
      </form>
    </main>
  );
}
