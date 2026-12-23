"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/marketing/Icon";
import { useInstitutionStore } from "@/lib/institution/store";
import type { DemoCredential, DemoRecipient } from "@/lib/institution/types";
import { PageFrame, Toast, formatWhen } from "./ui";

function recordCreatedAt(credentials: DemoCredential[]) {
  const latest = credentials[0];
  return latest?.createdAt || latest?.issuedAt || null;
}

type RosterRow = {
  key: string;
  recipient: DemoRecipient;
  credentials: DemoCredential[];
};

function rosterKey(recipient: DemoRecipient) {
  const email = recipient.email.trim().toLowerCase();
  // Synthetic addresses are unique per record, so they are not merged.
  if (
    !email ||
    email.endsWith("@issuer.local") ||
    email.endsWith("@cohort.local") ||
    email.endsWith("@legacy.local")
  ) {
    return `id:${recipient.id}`;
  }
  return `email:${email}`;
}

function credentialLabel(credential: DemoCredential) {
  if (credential.rail === "ID_CARD") return "ID card";
  if (credential.rail === "PRODUCT") return "Batch";
  return "Certificate";
}

export function RecipientsView() {
  const { ready, state, removeRecipient } = useInstitutionStore();
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const roster = useMemo(() => {
    const groups = new Map<string, DemoRecipient[]>();
    for (const recipient of state.recipients) {
      const key = rosterKey(recipient);
      const list = groups.get(key) || [];
      list.push(recipient);
      groups.set(key, list);
    }

    const rows: RosterRow[] = [];
    for (const [key, people] of groups) {
      const ids = new Set(people.map((p) => p.id));
      const credentials = state.credentials
        .filter((c) => ids.has(c.recipientId))
        .sort((a, b) =>
          String(b.issuedAt || b.createdAt).localeCompare(
            String(a.issuedAt || a.createdAt),
          ),
        );
      const preferredId = credentials[0]?.recipientId;
      const recipient =
        people.find((p) => p.id === preferredId) || people[0];
      rows.push({ key, recipient, credentials });
    }
    return rows;
  }, [state.recipients, state.credentials]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(({ recipient, credentials }) => {
      const hay = [
        recipient.fullName,
        recipient.matricNumber,
        recipient.email,
        recipient.program,
        ...credentials.map((c) => `${c.title} ${c.did}`),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [roster, query]);

  if (!ready) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">
          Recipients &amp; candidates
        </h1>
        <p className="text-[14px] text-on-surface-variant mt-1">
          {roster.length} {roster.length === 1 ? "person" : "people"} in the{" "}
          {state.tenantName} roster. One email appears once. People are added
          when you issue a credential.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Icon
          name="search"
          size={16}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-outline"
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, matric, program…"
          className="h-10 w-full rounded-xl border border-outline-variant/50 bg-white pl-8 pr-3 text-[13px] outline-none focus:border-[#0f766e]"
        />
      </div>

      <div className="rounded-xl bg-white border border-outline-variant/30 shadow-sm overflow-hidden">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-container-low/80 text-[11px] uppercase tracking-wide text-secondary">
            <tr>
              <th className="px-5 py-3 font-bold">Name</th>
              <th className="px-3 py-3 font-bold">Matric</th>
              <th className="px-3 py-3 font-bold">Program</th>
              <th className="px-3 py-3 font-bold">Created</th>
              <th className="px-5 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-8 text-center text-on-surface-variant"
                >
                  No recipients yet. Issue a credential to add someone.
                </td>
              </tr>
            ) : (
              rows.map(({ key, recipient, credentials }) => (
                <tr
                  key={key}
                  className="border-t border-outline-variant/20 hover:bg-surface-container-low/40"
                >
                  <td className="px-5 py-3">
                    <p className="font-semibold">{recipient.fullName}</p>
                    <p className="text-[12px] text-on-surface-variant">
                      {recipient.email}
                    </p>
                  </td>
                  <td className="px-3 py-3 font-audit-mono text-[12px]">
                    {recipient.matricNumber}
                  </td>
                  <td className="px-3 py-3 max-w-[220px] truncate">
                    {recipient.program}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-on-surface-variant">
                    {formatWhen(recordCreatedAt(credentials))}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1 items-center">
                      {credentials.length === 0 ? (
                        <Link
                          href="/institution/issue"
                          className="h-8 px-2 rounded-lg text-[#0f766e] text-[12px] font-bold"
                        >
                          Issue
                        </Link>
                      ) : (
                        credentials.map((credential) => (
                          <Link
                            key={credential.id}
                            href={`/institution/credentials/${credential.id}`}
                            className="h-8 px-2 rounded-lg text-[#0f766e] text-[12px] font-bold"
                            title={credential.title}
                          >
                            {credentialLabel(credential)}
                          </Link>
                        ))
                      )}
                      {credentials.length === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            void removeRecipient(recipient.id);
                            setToast("Recipient removed");
                          }}
                          className="h-8 w-8 rounded-lg text-red-600 hover:bg-red-50 inline-flex items-center justify-center"
                          aria-label="Remove recipient"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
