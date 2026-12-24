"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";

type Ticket = {
  id: string;
  number: string;
  email?: string;
  subject: string;
  status: string;
  category: string;
  updatedAt: string;
};

export default function SupportPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Ticket | null>(null);
  const [lookupEmail, setLookupEmail] = useState("");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          subject: fd.get("subject"),
          category: fd.get("category"),
          body: fd.get("body"),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Could not open ticket.");
        return;
      }
      setCreated(data.ticket);
      setLookupEmail(String(fd.get("email") || ""));
    } catch {
      setError("Could not submit right now.");
    } finally {
      setBusy(false);
    }
  }

  async function loadTickets(e: FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/tickets?email=${encodeURIComponent(lookupEmail)}`);
    const data = await res.json();
    if (data.ok) setTickets(data.tickets);
  }

  return (
    <>
      <PageIntro
        eyebrow="Support · Tickets"
        title="Talk to the LegitScan desk."
        lede="Open a ticket for onboarding, billing, verify issues, or technical help. You get a ticket number and can follow the thread by email."
        actions={[
          { href: "/support#new", label: "Open a ticket" },
          { href: "/login", label: "Sign in", variant: "secondary" },
        ]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[1100px] px-5 md:px-8 py-14 grid lg:grid-cols-2 gap-10">
          <div id="new">
            {created ? (
              <div className="rounded-2xl bg-white border border-gray-100 p-8 shadow-sm">
                <p className="text-[13px] font-bold uppercase tracking-wider text-[#0f766e]">
                  Ticket opened
                </p>
                <p className="mt-2 text-[2rem] font-extrabold font-mono">{created.number}</p>
                <p className="mt-3 text-[15px] text-gray-600">{created.subject}</p>
                <Link
                  href={`/support/${created.number}?email=${encodeURIComponent(created.email || lookupEmail)}`}
                  className="marketing-btn-primary mt-6 inline-flex"
                >
                  Open thread
                </Link>
              </div>
            ) : (
              <form
                onSubmit={onSubmit}
                className="rounded-2xl bg-white border border-gray-100 shadow-sm p-6 sm:p-8 space-y-4"
              >
                <h2 className="text-[1.25rem] font-extrabold text-gray-950">
                  New ticket
                </h2>
                <label className="block">
                  <span className="text-[13px] font-bold text-gray-700">Your name</span>
                  <input name="name" required className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]" />
                </label>
                <label className="block">
                  <span className="text-[13px] font-bold text-gray-700">Email</span>
                  <input name="email" type="email" required className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]" />
                </label>
                <label className="block">
                  <span className="text-[13px] font-bold text-gray-700">Category</span>
                  <select name="category" className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]">
                    <option value="ONBOARDING">Onboarding / demo</option>
                    <option value="BILLING">Billing / wholesale</option>
                    <option value="TECHNICAL">Technical</option>
                    <option value="ACCOUNT">Account / access</option>
                    <option value="VERIFY">Public verify</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[13px] font-bold text-gray-700">Subject</span>
                  <input name="subject" required className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]" />
                </label>
                <label className="block">
                  <span className="text-[13px] font-bold text-gray-700">Message</span>
                  <textarea name="body" required rows={5} className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#0f766e]" />
                </label>
                {error ? <p className="text-[14px] text-red-600">{error}</p> : null}
                <button type="submit" disabled={busy} className="marketing-btn-primary w-full !h-12">
                  {busy ? "Sending…" : "Submit ticket"}
                </button>
              </form>
            )}
          </div>

          <div>
            <h2 className="text-[1.25rem] font-extrabold text-gray-950">Find your tickets</h2>
            <form onSubmit={loadTickets} className="mt-4 flex gap-2">
              <input
                type="email"
                required
                placeholder="Email used on the ticket"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                className="flex-1 h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]"
              />
              <button type="submit" className="marketing-btn-secondary !h-12">
                Look up
              </button>
            </form>
            <div className="mt-4 space-y-2">
              {tickets?.length === 0 ? (
                <p className="text-[14px] text-gray-500">No tickets for that email.</p>
              ) : null}
              {tickets?.map((t) => (
                <Link
                  key={t.id}
                  href={`/support/${t.number}?email=${encodeURIComponent(lookupEmail)}`}
                  className="block rounded-xl border border-gray-100 bg-white p-4 hover:border-[#0f766e]"
                >
                  <div className="flex justify-between gap-3">
                    <p className="font-bold text-gray-950">{t.subject}</p>
                    <span className="text-[11px] font-bold uppercase text-[#0f766e]">
                      {t.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-gray-500 font-mono">
                    {t.number} · {t.category}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
