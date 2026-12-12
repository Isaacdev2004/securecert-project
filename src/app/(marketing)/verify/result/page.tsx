"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import {
  EDUCATION_LEVELS,
  educationLevelFromUnknown,
} from "@/lib/authenticity/symbols";
import {
  readLastVerify,
  type StoredVerifySession,
} from "@/lib/authenticity/verify-client";
import {
  normalizeVerifyStatus,
  VERIFY_STATUS_META,
} from "@/lib/authenticity/verify-status";

function formatIssued(iso: string | null | undefined) {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const month = months[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : day;
}

export default function VerifyResultPage() {
  const [session, setSession] = useState<StoredVerifySession | null>(null);

  useEffect(() => {
    setSession(readLastVerify());
  }, []);

  const status = normalizeVerifyStatus(session?.result);
  const meta = VERIFY_STATUS_META[status];
  const credential = session?.credential;
  const level =
    educationLevelFromUnknown(
      typeof credential?.educationLevel === "string"
        ? credential.educationLevel
        : null,
    ) ?? "UNIVERSITY";
  const family =
    credential?.family === "GOVERNMENT" ? "GOVERNMENT" : "EDUCATION";

  const credentialType =
    credential?.credentialType ||
    credential?.title ||
    (family === "GOVERNMENT"
      ? "Government document"
      : `${EDUCATION_LEVELS[level].label} certificate`);

  const rows: { label: string; value: string; note?: string }[] = credential
    ? [
        {
          label: "Issuing organisation",
          value: credential.issuer || "—",
        },
        {
          label: "Credential type",
          value: credentialType,
        },
        {
          label: "Reference number",
          value: credential.matric || "—",
        },
        {
          label: "Recipient",
          value: credential.holder || "—",
          note: credential.holderMasked
            ? "Name abbreviated for privacy on public verify"
            : undefined,
        },
        {
          label: "Date of issue",
          value: formatIssued(credential.issuedAt),
        },
        {
          label: "Verification status",
          value: meta.label,
        },
      ]
    : [];

  return (
    <>
      <PageIntro
        eyebrow="Official LegitScan verification"
        title={
          session
            ? meta.short
            : "No verification in this session"
        }
        lede={
          session
            ? meta.description
            : "Scan a SecureCert QR or enter a reference on the verify page first."
        }
        actions={
          session
            ? [
                { href: "/verify", label: "Verify another", variant: "secondary" },
                { href: "/verify#manual-verify", label: "Manual entry", variant: "text" },
              ]
            : [{ href: "/verify", label: "Go to public verify" }]
        }
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[640px] px-5 md:px-8 py-10 md:py-14">
          {!session && (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
              <p className="text-[15px] font-semibold text-gray-800">
                Nothing to show yet
              </p>
              <p className="mt-2 text-[14px] text-gray-500">
                Use the public verify page to scan a QR or enter a reference.
              </p>
              <Link href="/verify" className="marketing-btn-primary mt-6 inline-flex">
                Open verification
              </Link>
            </div>
          )}

          {session && (
            <article className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 sm:px-7 pt-6 pb-5 border-b border-gray-100">
                <p
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-[12px] font-extrabold tracking-wide ${meta.badgeClass}`}
                >
                  {meta.label}
                </p>
                <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
                  {session.message || meta.description}
                </p>
                {session.checkedAt && (
                  <p className="mt-2 text-[12px] text-gray-400">
                    Checked {formatIssued(session.checkedAt.slice(0, 10))} ·
                    LegitScan public verify
                  </p>
                )}
              </div>

              {credential && status !== "NOT_FOUND" && (
                <>
                  <div className="px-5 sm:px-7 py-6 flex justify-center bg-gray-50/60">
                    {family === "GOVERNMENT" ? (
                      <VerificationSymbol
                        family="GOVERNMENT"
                        value={credential.did || credential.matric || "gov"}
                        size="md"
                      />
                    ) : (
                      <VerificationSymbol
                        family="EDUCATION"
                        level={level}
                        value={credential.did || credential.matric || "edu"}
                        size="md"
                      />
                    )}
                  </div>

                  <dl className="divide-y divide-gray-100">
                    {rows.map((row) => (
                      <div
                        key={row.label}
                        className="px-5 sm:px-7 py-4 flex flex-col sm:flex-row sm:gap-8"
                      >
                        <dt className="text-[12px] font-bold uppercase tracking-wider text-gray-400 sm:w-44 shrink-0">
                          {row.label}
                        </dt>
                        <dd className="mt-1 sm:mt-0 min-w-0">
                          <p className="text-[15px] font-semibold text-gray-950 break-words">
                            {row.value}
                          </p>
                          {row.note && (
                            <p className="mt-1 text-[12px] text-gray-500">
                              {row.note}
                            </p>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <details className="border-t border-gray-100 px-5 sm:px-7 py-4">
                    <summary className="cursor-pointer text-[13px] font-semibold text-gray-600">
                      Technical details
                    </summary>
                    <dl className="mt-3 space-y-3 text-[13px]">
                      <div>
                        <dt className="text-gray-400 font-bold uppercase tracking-wider text-[11px]">
                          DID
                        </dt>
                        <dd className="mt-1 font-mono text-[12px] text-gray-800 break-all">
                          {credential.did || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-400 font-bold uppercase tracking-wider text-[11px]">
                          Seal
                        </dt>
                        <dd className="mt-1 text-gray-800">
                          {credential.crypto?.status === "VALID"
                            ? `Ed25519 confirmed${credential.crypto.keyId ? ` · ${credential.crypto.keyId}` : ""}`
                            : credential.crypto?.status === "UNSIGNED"
                              ? "Unsigned ledger match"
                              : credential.crypto?.status || "—"}
                        </dd>
                      </div>
                    </dl>
                  </details>
                </>
              )}

              {status === "NOT_FOUND" && (
                <div className="px-5 sm:px-7 py-8">
                  <p className="text-[14px] text-gray-600 leading-relaxed">
                    No anchored credential matched
                    {session.query ? (
                      <>
                        {" "}
                        <span className="font-mono text-[13px] font-semibold text-gray-900">
                          {session.query}
                        </span>
                      </>
                    ) : (
                      " that identifier"
                    )}
                    . Check the reference on the document, or ask the issuer to
                    confirm it was sealed on LegitScan.
                  </p>
                </div>
              )}
            </article>
          )}

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link href="/verify" className="marketing-btn-secondary text-center">
              Verify another
            </Link>
            <Link
              href="/verify#manual-verify"
              className="h-11 px-5 rounded-full border border-gray-200 text-[13px] font-semibold text-gray-800 inline-flex items-center justify-center"
            >
              Manual reference entry
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
