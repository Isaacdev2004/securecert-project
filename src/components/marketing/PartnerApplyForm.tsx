"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export function PartnerApplyForm() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization_name: fd.get("organization_name"),
          contact_name: fd.get("contact_name"),
          contact_email: fd.get("contact_email"),
          persona: "CHANNEL_PARTNER",
          preferred_tier: "Partner",
          partner_kind: fd.get("partner_kind"),
          phone: fd.get("phone"),
          region: fd.get("region"),
          reach: fd.get("reach"),
          notes: fd.get("notes"),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Request failed");
        return;
      }
      setDone(data.id);
      e.currentTarget.reset();
    } catch {
      setError("Could not submit right now.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-white border border-gray-100 p-8 shadow-sm">
        <span className="material-symbols-outlined text-[#0f766e] text-[40px]">
          handshake
        </span>
        <p className="mt-3 text-[1.5rem] font-extrabold text-gray-950">
          Partner interest received
        </p>
        <p className="mt-3 text-[15px] text-gray-600">
          Reference{" "}
          <span className="font-mono font-semibold text-[#0f766e]">{done}</span>
          . We will follow up by email to discuss how you introduce LegitScan to
          schools and other issuers.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="marketing-btn-secondary">
            Back to home
          </Link>
          <Link href="/partners" className="marketing-btn-primary">
            Partner programmes
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl bg-white border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5"
    >
      <h2 className="text-[1.25rem] font-extrabold text-gray-950">
        Apply to partner
      </h2>
      <p className="text-[14px] text-gray-600 -mt-2">
        For people and firms who can introduce LegitScan to schools, ministries,
        or issuer networks.
      </p>

      {[
        { name: "contact_name", label: "Your name", type: "text" },
        { name: "contact_email", label: "Work email", type: "email" },
        { name: "phone", label: "Phone / WhatsApp", type: "tel", required: false },
        { name: "organization_name", label: "Company, consultancy, or association", type: "text" },
      ].map((field) => (
        <label key={field.name} className="block">
          <span className="text-[13px] font-bold text-gray-700">{field.label}</span>
          <input
            name={field.name}
            type={field.type}
            required={field.required !== false}
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
          />
        </label>
      ))}

      <label className="block">
        <span className="text-[13px] font-bold text-gray-700">
          How you want to partner
        </span>
        <select
          name="partner_kind"
          className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e]"
          defaultValue="SCHOOLS_CHANNEL"
        >
          <option value="SCHOOLS_CHANNEL">Push LegitScan into schools</option>
          <option value="SIS">SIS / software channel</option>
          <option value="GOVERNMENT">Government or ministry channel</option>
          <option value="OTHER">Other issuer network</option>
        </select>
      </label>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="text-[13px] font-bold text-gray-700">
            Country / region you cover
          </span>
          <input
            name="region"
            type="text"
            placeholder="e.g. Lagos, Nigeria"
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
          />
        </label>
        <label className="block">
          <span className="text-[13px] font-bold text-gray-700">
            Schools or issuers in your network
          </span>
          <input
            name="reach"
            type="text"
            placeholder="e.g. 40 secondary schools"
            className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
          />
        </label>
      </div>

      <label className="block">
        <span className="text-[13px] font-bold text-gray-700">Notes</span>
        <textarea
          name="notes"
          rows={4}
          placeholder="Tell us about the schools or organisations you can introduce, and how you work with them."
          className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 text-[15px] outline-none focus:border-[#0f766e] resize-none"
        />
      </label>

      {error && (
        <p className="text-[14px] text-red-600 bg-red-50 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="marketing-btn-primary w-full disabled:opacity-60"
      >
        {busy ? "Submitting…" : "Submit partner interest"}
      </button>
    </form>
  );
}
