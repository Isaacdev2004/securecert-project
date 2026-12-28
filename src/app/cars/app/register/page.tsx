"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";
import { vehicleQrPriceNgn } from "@/lib/vehicles/pricing";

const FIELDS: { key: string; label: string; placeholder?: string; required?: boolean }[] = [
  { key: "ownerName", label: "Name of owner", placeholder: "As on the proof of ownership", required: true },
  { key: "ownerAddress", label: "Address of owner", placeholder: "House number, street, town, state" },
  { key: "certificateNumber", label: "Certificate number", placeholder: "e.g. A 7009164" },
  { key: "pocVid", label: "POC VID", placeholder: "Proof of ownership VID" },
  { key: "registrationNumber", label: "Registration number", placeholder: "e.g. LND287BF", required: true },
  { key: "plate", label: "Plate", placeholder: "If different from registration number" },
  { key: "previousNumber", label: "Previous number" },
  { key: "make", label: "Vehicle make", placeholder: "e.g. Toyota", required: true },
  { key: "model", label: "Model", placeholder: "e.g. Venza" },
  { key: "color", label: "Color", placeholder: "e.g. ASH" },
  { key: "state", label: "State of registration", placeholder: "e.g. Lagos" },
  { key: "vehicleType", label: "Vehicle type", placeholder: "e.g. Private Motor Vehicles Above 2000cc" },
  { key: "chassisNumber", label: "Chassis / VIN", placeholder: "Unique chassis number", required: true },
  { key: "engineNumber", label: "Engine number", placeholder: "NIL if none" },
  { key: "registrationDate", label: "Registration date", placeholder: "e.g. AUG 2026" },
  { key: "expiryDate", label: "Expiry", placeholder: "e.g. AUG 2027" },
];

export default function RegisterVehiclePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<Record<string, string>>({
    ownerName: user?.fullName || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = vehicleQrPriceNgn();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const created = await fetch("/api/vehicles", {
        method: "POST",
        headers: vehicleActorHeaders(user),
        body: JSON.stringify(form),
      });
      const json = await created.json();
      if (!json.ok) {
        setError(json.error || "Could not save the form.");
        return;
      }
      const pay = await fetch(`/api/vehicles/${json.record.id}/checkout`, {
        method: "POST",
        headers: vehicleActorHeaders(user),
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
        Proof of ownership
      </h1>
      <p className="mt-2 text-[15px] text-gray-600">
        Fill the same details as the Federal Republic of Nigeria proof of
        ownership certificate. Then purchase the unique QR for ₦
        {price.toLocaleString()}.
      </p>
      <form onSubmit={onSubmit} className="mt-8 grid sm:grid-cols-2 gap-4">
        {FIELDS.map((f) => (
          <label key={f.key} className={f.key === "ownerAddress" ? "sm:col-span-2" : ""}>
            <span className="text-[13px] font-bold text-gray-700">{f.label}</span>
            <input
              required={f.required}
              placeholder={f.placeholder}
              value={form[f.key] || ""}
              onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3 text-[14px] outline-none focus:border-[#0f766e]"
            />
          </label>
        ))}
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
          {busy ? "Saving…" : `Save and purchase QR · ₦${price.toLocaleString()}`}
        </button>
      </form>
    </main>
  );
}
