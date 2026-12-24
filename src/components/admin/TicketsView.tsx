"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { PageFrame, Toast } from "./ui";

type Ticket = {
  id: string;
  number: string;
  name: string;
  email: string;
  subject: string;
  category: string;
  status: string;
  updatedAt: string;
};

type Message = {
  id: string;
  author: string;
  name: string;
  body: string;
  createdAt: string;
};

export function TicketsView() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/tickets");
    const data = await res.json();
    if (data.ok) setTickets(data.tickets);
  }

  async function openTicket(id: string) {
    setActive(id);
    const res = await fetch(`/api/admin/tickets/${id}`);
    const data = await res.json();
    if (data.ok) setMessages(data.messages || []);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const current = tickets.find((t) => t.id === active);

  async function sendReply() {
    if (!active || !reply.trim()) return;
    const res = await fetch(`/api/admin/tickets/${active}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: reply, status: "PENDING" }),
    });
    const data = await res.json();
    if (data.ok) {
      setReply("");
      setMessages(data.messages || []);
      setToast("Reply sent");
      await refresh();
    }
  }

  async function setStatus(status: string) {
    if (!active) return;
    await fetch(`/api/admin/tickets/${active}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await refresh();
    setToast(`Marked ${status}`);
  }

  return (
    <PageFrame>
      <div>
        <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
          Support desk
        </p>
        <h1 className="mt-1 text-[1.75rem] font-extrabold text-gray-950">Tickets</h1>
      </div>
      <div className="grid lg:grid-cols-[340px_1fr] gap-4 min-h-[520px]">
        <div className="rounded-2xl border border-gray-100 bg-white overflow-hidden">
          {tickets.length === 0 ? (
            <p className="p-6 text-[14px] text-gray-500">No tickets yet.</p>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void openTicket(t.id)}
                className={`w-full text-left px-4 py-3 border-b border-gray-50 ${
                  active === t.id ? "bg-[#f0fdfa]" : "hover:bg-gray-50"
                }`}
              >
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-[14px] text-gray-950 line-clamp-1">
                    {t.subject}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-[#0f766e]">
                    {t.status}
                  </span>
                </div>
                <p className="text-[12px] text-gray-500 font-mono mt-0.5">
                  {t.number} · {t.email}
                </p>
              </button>
            ))
          )}
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 flex flex-col">
          {!current ? (
            <p className="text-[14px] text-gray-500 m-auto">Select a ticket.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-extrabold">{current.subject}</h2>
                  <p className="text-[13px] text-gray-500">
                    {current.name} · {current.email} · {current.category}
                  </p>
                </div>
                <div className="flex gap-2">
                  {["OPEN", "PENDING", "RESOLVED", "CLOSED"].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void setStatus(s)}
                      className="text-[11px] font-bold uppercase border border-gray-200 rounded-full px-2 py-1 hover:border-[#0f766e]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex-1 space-y-3 overflow-y-auto max-h-[360px]">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-[14px] ${
                      m.author === "STAFF" ? "bg-[#f0fdfa]" : "bg-gray-50"
                    }`}
                  >
                    <p className="text-[11px] font-bold uppercase text-gray-500">
                      {m.name} · {new Date(m.createdAt).toLocaleString()}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                  className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-[14px] outline-none focus:border-[#0f766e]"
                  placeholder="Reply as support…"
                />
                <button
                  type="button"
                  onClick={() => void sendReply()}
                  className="self-end h-11 px-4 rounded-full bg-[#0f766e] text-white text-[14px] font-semibold"
                >
                  <Icon name="send" size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
