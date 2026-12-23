"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/marketing/Icon";
import { useInstitutionStore } from "@/lib/institution/store";
import { useOrgPrivilege } from "@/lib/institution/use-org-privilege";
import { recipientFor } from "@/lib/institution/demo-data";
import { isCredentialExpired } from "@/lib/ledger/validity";
import { PageFrame, StatusChip, Toast, formatWhen } from "./ui";

export function ExpiredView() {
  const { ready, state, updateCredentialStatus } = useInstitutionStore();
  const canModify = useOrgPrivilege("modify_record");
  const [toast, setToast] = useState<string | null>(null);
  const [renewId, setRenewId] = useState<string | null>(null);
  const [renewDate, setRenewDate] = useState("");

  const expired = useMemo(
    () =>
      state.credentials
        .filter(
          (c) =>
            c.status === "ISSUED" && isCredentialExpired(c.expiresAt || null),
        )
        .map((c) => ({
          credential: c,
          recipient: recipientFor(state, c.recipientId),
        })),
    [state],
  );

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
        <h1 className="text-[28px] font-bold tracking-tight">Expired QR codes</h1>
        <p className="text-[14px] text-on-surface-variant mt-1">
          Credentials whose validity period has ended. Public verify already
          returns EXPIRED. Renew to make the same QR valid again.
        </p>
      </div>

      <section className="rounded-xl bg-white border border-outline-variant/30 shadow-sm overflow-hidden">
        {expired.length === 0 ? (
          <p className="p-5 text-[13px] text-on-surface-variant">
            No expired credentials. Set a validity period when issuing, then
            they appear here automatically after that date.
          </p>
        ) : (
          <ul className="divide-y divide-outline-variant/20">
            {expired.map(({ credential, recipient }) => (
              <li key={credential.id} className="px-5 py-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[14px]">
                      {recipient?.fullName ?? "Unknown"}
                    </p>
                    <p className="text-[12px] text-on-surface-variant">
                      {credential.title}
                    </p>
                    <p className="mt-1 text-[11px] font-audit-mono text-secondary break-all">
                      {credential.did}
                    </p>
                    <p className="mt-1 text-[12px] text-amber-800">
                      Expired {formatWhen(credential.expiresAt ?? null)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <StatusChip
                      status={credential.status}
                      expiresAt={credential.expiresAt}
                    />
                    <Link
                      href={`/institution/credentials/${credential.id}`}
                      className="h-8 px-3 rounded-lg bg-[#f0fdfa] text-[#0f766e] text-[12px] font-bold inline-flex items-center"
                    >
                      Open
                    </Link>
                    {canModify && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenewId(credential.id);
                        setRenewDate("");
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0f766e] text-white text-[12px] font-bold"
                    >
                      Renew
                    </button>
                    )}
                  </div>
                </div>
                {renewId === credential.id && (
                  <form
                    className="mt-3 flex flex-col sm:flex-row gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!renewDate) return;
                      void updateCredentialStatus(credential.id, "ISSUED", {
                        renew: true,
                        expiresAt: renewDate,
                      }).then(() => {
                        setToast("Validity renewed — QR is valid again");
                        setRenewId(null);
                      });
                    }}
                  >
                    <input
                      required
                      type="date"
                      value={renewDate}
                      onChange={(e) => setRenewDate(e.target.value)}
                      className="h-10 rounded-xl border border-outline-variant/50 px-3 text-[13px]"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-[#0b3d2e] text-white text-[13px] font-semibold"
                    >
                      Save new expiry
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenewId(null)}
                      className="h-10 px-4 rounded-xl border border-outline-variant/50 text-[13px] font-semibold"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-[12px] text-on-surface-variant inline-flex items-center gap-1">
        <Icon name="info" size={14} />
        Expiry is automatic: the ledger status stays Issued, but verify reports
        EXPIRED after the validity date.
      </p>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
