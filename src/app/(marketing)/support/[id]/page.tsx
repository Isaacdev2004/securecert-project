"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

type Message = {
  id: string;
  author: "CUSTOMER" | "STAFF";
  name: string;
  body: string;
  createdAt: string;
};

function Thread() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [email, setEmail] = useState(search.get("email") || "");
  const [ticket, setTicket] = useState<{
    number: string;
    subject: string;
    status: string;
    category: string;
  } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!email) return;
    const res = await fetch(
      `/api/tickets/${encodeURIComponent(params.id)}?email=${encodeURIComponent(email)}`,
    );
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Not found.");
      setTicket(null);
      return;
    }
    setError(null);
    setTicket(data.ticket);
    setMessages(data.messages || []);
  }

  useEffect(() => {
    if (search.get("email")) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onReply(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(params.id)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, body: reply }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error);
        return;
      }
      setReply("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-gray-50 min-h-[70vh]">
      <div className="mx-auto max-w-[760px] px-5 md:px-8 py-12">
        <Link href="/support" className="text-[14px] font-semibold text-[#0f766e]">
          ← All tickets
        </Link>
        <h1 className="mt-4 marketing-display text-[1.75rem] text-gray-950">
          {ticket ? ticket.subject : "Open ticket thread"}
        </h1>
        {ticket ? (
          <p className="mt-1 text-[14px] text-gray-500 font-mono">
            {ticket.number} · {ticket.status} · {ticket.category}
          </p>
        ) : null}

        {!ticket ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
            className="mt-6 flex gap-2"
          >
            <input
              type="email"
              required
              placeholder="Email on the ticket"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 h-12 rounded-xl border border-gray-200 px-4 outline-none focus:border-[#0f766e]"
            />
            <button type="submit" className="marketing-btn-primary !h-12">
              Open
            </button>
          </form>
        ) : null}
        {error ? <p className="mt-3 text-[14px] text-red-600">{error}</p> : null}

        <div className="mt-8 space-y-3">
          {messages.map((m) => (
            <article
              key={m.id}
              className={`rounded-2xl border p-4 ${
                m.author === "STAFF"
                  ? "bg-[#f0fdfa] border-teal-100"
                  : "bg-white border-gray-100"
              }`}
            >
              <p className="text-[12px] font-bold uppercase tracking-wide text-gray-500">
                {m.author === "STAFF" ? "LegitScan" : m.name} ·{" "}
                {new Date(m.createdAt).toLocaleString()}
              </p>
              <p className="mt-2 text-[15px] text-gray-800 whitespace-pre-wrap">{m.body}</p>
            </article>
          ))}
        </div>

        {ticket && ticket.status !== "CLOSED" ? (
          <form onSubmit={onReply} className="mt-6 space-y-3">
            <textarea
              required
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={4}
              placeholder="Reply…"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#0f766e]"
            />
            <button type="submit" disabled={busy} className="marketing-btn-primary">
              {busy ? "Sending…" : "Send reply"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

export default function SupportThreadPage() {
  return (
    <Suspense fallback={<div className="p-10">Loading…</div>}>
      <Thread />
    </Suspense>
  );
}
