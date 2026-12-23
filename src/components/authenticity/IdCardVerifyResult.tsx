"use client";

import { FormEvent, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { idCardSealLevel } from "@/lib/authenticity/symbols";
import type { PublicVerifyCredential } from "@/lib/authenticity/verify-client";
import {
  normalizeVerifyStatus,
  VERIFY_STATUS_META,
  type PublicVerifyStatus,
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

function formatCheckedAt(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function initials(name: string | null | undefined) {
  if (!name?.trim()) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function sectorLabel(credential: PublicVerifyCredential) {
  if (credential.idCardSector === "BUSINESS") return "Business / staff";
  if (credential.idCardSector === "EDUCATION") return "Education";
  const type = `${credential.credentialType || ""} ${credential.title || ""}`;
  if (/business|staff/i.test(type)) return "Business / staff";
  if (/education|student/i.test(type)) return "Education";
  return "Identity card";
}

function statusCopy(status: PublicVerifyStatus) {
  if (status === "VALID") {
    return {
      banner: "This identity card has been authenticated.",
      badge: "VERIFIED",
    };
  }
  if (status === "REVOKED") {
    return {
      banner: "This identity card has been revoked by the issuer.",
      badge: "REVOKED",
    };
  }
  if (status === "EXPIRED") {
    return {
      banner: "This identity card is no longer valid.",
      badge: "EXPIRED",
    };
  }
  if (status === "PENDING") {
    return {
      banner: "This identity card is awaiting issuer completion.",
      badge: "PENDING",
    };
  }
  return {
    banner: VERIFY_STATUS_META[status].description,
    badge: VERIFY_STATUS_META[status].label,
  };
}

type AccessGate = {
  enabled: boolean;
  required: boolean;
  unlocked: boolean;
  purchaseUrl?: string | null;
};

type Props = {
  status: PublicVerifyStatus | string;
  message?: string;
  query?: string;
  checkedAt?: string;
  credential?: PublicVerifyCredential | null;
  access?: AccessGate | null;
  onUnlock?: (accessCode: string) => Promise<{ ok: boolean; error?: string }>;
};

export function IdCardVerifyResult({
  status: rawStatus,
  message,
  query,
  checkedAt,
  credential,
  access,
  onUnlock,
}: Props) {
  const status = normalizeVerifyStatus(rawStatus);
  const meta = VERIFY_STATUS_META[status];
  const copy = statusCopy(status);
  const locked = Boolean(credential?.holderMasked);
  const portraitUrl = credential?.photoUrl || null;
  const issuer = credential?.issuer || "Issuing organisation";
  // Fields the issuer switched off are absent from the payload entirely.
  const has = (key: string) =>
    Boolean(credential) && key in (credential as Record<string, unknown>);
  const sealSector =
    credential?.idCardSector ||
    (/education|student/i.test(
      `${credential?.credentialType || ""} ${credential?.title || ""}`,
    )
      ? "EDUCATION"
      : "BUSINESS");
  const sealLevel = idCardSealLevel(sealSector, credential?.educationLevel);

  const [code, setCode] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  async function submitUnlock(e: FormEvent) {
    e.preventDefault();
    if (!onUnlock) return;
    setUnlockBusy(true);
    setUnlockError(null);
    const res = await onUnlock(code.trim());
    setUnlockBusy(false);
    if (!res.ok) setUnlockError(res.error || "Invalid access code.");
  }

  const showGate = Boolean(access?.required && onUnlock && credential);

  const stripClass =
    meta.tone === "ok"
      ? "bg-emerald-50 text-emerald-950"
      : meta.tone === "bad"
        ? "bg-red-50 text-red-950"
        : meta.tone === "warn"
          ? "bg-amber-50 text-amber-950"
          : "bg-gray-50 text-gray-900";

  const badgeClass =
    meta.tone === "ok"
      ? "border-emerald-700/20 bg-emerald-700 text-white"
      : meta.tone === "bad"
        ? "border-red-700/20 bg-red-700 text-white"
        : meta.tone === "warn"
          ? "border-amber-700/20 bg-amber-600 text-white"
          : "border-gray-300 bg-white text-gray-800";

  return (
    <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <header className="bg-[#0b3d2e] px-5 py-5 text-white sm:px-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 ring-1 ring-white/20">
            <Icon name="badge" size={24} className="text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-teal-100/80">
              LegitScan
            </p>
            <h1 className="mt-0.5 text-[1.2rem] font-extrabold leading-tight tracking-tight">
              Identity card verification
            </h1>
            <p className="mt-1 text-[12px] text-white/75">
              {issuer} · authenticity check against the sealed ledger
            </p>
          </div>
        </div>
      </header>

      <div
        className={`flex items-center justify-between gap-3 px-5 py-3 sm:px-6 ${stripClass}`}
      >
        <p className="flex min-w-0 items-start gap-2 text-[13px] font-semibold leading-snug">
          <Icon
            name={
              meta.tone === "ok"
                ? "check_circle"
                : meta.tone === "bad"
                  ? "cancel"
                  : "info"
            }
            size={18}
            className={`mt-0.5 shrink-0 ${
              meta.tone === "ok"
                ? "text-emerald-700"
                : meta.tone === "bad"
                  ? "text-red-700"
                  : "text-amber-700"
            }`}
          />
          <span>{message && status !== "VALID" ? message : copy.banner}</span>
        </p>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold tracking-[0.12em] ${badgeClass}`}
        >
          <Icon name="verified" size={14} filled />
          {copy.badge}
        </span>
      </div>

      {credential && (
        <>
          <section className="px-5 py-5 sm:px-6">
            <div className="overflow-hidden rounded-2xl border border-[#cce7e2] bg-[linear-gradient(180deg,#f3fbf8_0%,#ffffff_70%)]">
              <div className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                {has("photoUrl") && (
                  <div className="relative h-[132px] w-[104px] shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-sm">
                    {portraitUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={portraitUrl}
                        alt="Card holder portrait"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0b3d2e] to-[#14532d] px-2 text-center text-white">
                        <span className="text-[26px] font-extrabold leading-none">
                          {initials(credential.holder)}
                        </span>
                        {locked && (
                          <span className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-white/80">
                            Photo locked
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#0f766e]">
                    {sectorLabel(credential)} identity card
                  </p>
                  {has("holder") && (
                    <p className="mt-1 text-[1.35rem] font-extrabold leading-tight text-gray-950">
                      {credential.holder || "—"}
                    </p>
                  )}
                  {has("holder") && locked && (
                    <p className="mt-1 text-[12px] text-gray-500">
                      Abbreviated until the holder passcode is entered
                    </p>
                  )}
                  {has("title") && (
                    <p className="mt-2 text-[13px] font-semibold text-[#0f766e]">
                      {credential.title || "Identity card"}
                    </p>
                  )}
                  {has("matric") && (
                    <p className="mt-3 font-mono text-[12px] font-semibold text-gray-800">
                      ID {credential.matric || "—"}
                    </p>
                  )}
                  {has("issuer") && (
                    <p className="mt-1 text-[12px] text-gray-600">{issuer}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1 border-t border-[#cce7e2] bg-white/80 px-4 py-2.5 text-[11px] text-gray-500 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-semibold text-gray-700">
                  Match this portrait and name with the physical card
                </span>
                {has("expiresAt") && (
                  <span>
                    {credential.expiresAt
                      ? `Valid until ${formatIssued(credential.expiresAt)}`
                      : "No expiry date on record"}
                  </span>
                )}
              </div>
            </div>
          </section>

          {showGate && (
            <section className="mx-5 mb-5 rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-4 sm:mx-6">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-amber-900">
                Unlock portrait and full identity
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-amber-950/80">
                The scan already confirmed authenticity. Enter the{" "}
                <strong>recipient passcode</strong> given privately with this
                card to reveal the full name, ID number, and photo
                {access?.enabled ? ", or a purchased verifier access code" : ""}.
              </p>
              <form
                onSubmit={submitUnlock}
                className="mt-4 flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Recipient passcode or access code"
                  autoComplete="off"
                  inputMode="numeric"
                  className="h-11 flex-1 rounded-xl border border-amber-200 bg-white px-3 text-[14px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                  required
                />
                <button
                  type="submit"
                  disabled={unlockBusy}
                  className="h-11 rounded-xl bg-[#0b3d2e] px-5 text-[13px] font-semibold text-white disabled:opacity-60"
                >
                  {unlockBusy ? "Checking…" : "Unlock"}
                </button>
              </form>
              {unlockError && (
                <p className="mt-2 text-[13px] text-red-700" role="alert">
                  {unlockError}
                </p>
              )}
            </section>
          )}

          <FactSection
            title="Personal information"
            rows={[
              ...(has("holder")
                ? [
                    {
                      icon: "person",
                      label: "Full name",
                      value: credential.holder || "—",
                    },
                  ]
                : []),
              ...(has("matric")
                ? [
                    {
                      icon: "badge",
                      label: "ID number",
                      value: credential.matric || "—",
                    },
                  ]
                : []),
              ...(has("title")
                ? [
                    {
                      icon: "work",
                      label: "Card title",
                      value: credential.title || "—",
                    },
                  ]
                : []),
              ...(has("program") && credential.program
                ? [
                    {
                      icon: "groups",
                      label: "Department / role",
                      value: credential.program,
                    },
                  ]
                : []),
            ]}
          />

          <FactSection
            title="Identity card details"
            rows={[
              ...(has("issuer")
                ? [{ icon: "apartment", label: "Issued by", value: issuer }]
                : []),
              ...(has("idCardSector") && credential.idCardSector
                ? [
                    {
                      icon: "category",
                      label: "Sector",
                      value: sectorLabel(credential),
                    },
                  ]
                : []),
              ...(has("classification") && credential.classification
                ? [
                    {
                      icon: "military_tech",
                      label: "Card status note",
                      value: credential.classification,
                    },
                  ]
                : []),
              ...(has("issuedAt")
                ? [
                    {
                      icon: "event",
                      label: "Date of issue",
                      value: formatIssued(credential.issuedAt),
                    },
                  ]
                : []),
              ...(has("expiresAt")
                ? [
                    {
                      icon: "event_upcoming",
                      label: "Valid until",
                      value: credential.expiresAt
                        ? formatIssued(credential.expiresAt)
                        : "No expiry date",
                      emphasize: Boolean(credential.expiresAt),
                    },
                  ]
                : []),
              {
                icon: "verified_user",
                label: "Verification status",
                value: copy.badge,
              },
              {
                icon: "fingerprint",
                label: "Unique credential ID",
                value: credential.did || query || "—",
                mono: true,
              },
            ]}
          />

          <section className="flex justify-center bg-gray-50/80 px-5 py-6">
            <div className="text-center">
              {sealLevel ? (
                <VerificationSymbol
                  family="EDUCATION"
                  level={sealLevel}
                  value={credential.did || credential.matric || "id"}
                  size="md"
                />
              ) : (
                <VerificationSymbol
                  family="GOVERNMENT"
                  value={credential.did || credential.matric || "id"}
                  size="md"
                />
              )}
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Unique seal for this card
              </p>
            </div>
          </section>

          {showGate && access?.enabled && access?.purchaseUrl && (
            <section className="mx-5 mb-5 rounded-2xl border border-[#cce7e2] bg-[#f3fbf8] px-4 py-4 sm:mx-6">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#0f766e]">
                No holder passcode?
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-gray-700">
                Verifiers can purchase an access code to unlock the full name,
                ID number, and photo.
              </p>
              <a
                href={access.purchaseUrl}
                className="mt-3 inline-flex text-[13px] font-semibold text-[#0f766e] hover:underline"
              >
                Purchase a verifier access code →
              </a>
            </section>
          )}
        </>
      )}

      <footer className="flex flex-col gap-1 border-t border-gray-100 bg-gray-50 px-5 py-3 text-[11px] text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <span className="inline-flex items-center gap-1">
          <Icon name="schedule" size={14} />
          Verified: {formatCheckedAt(checkedAt)}
        </span>
        <span>LegitScan identity card authentication</span>
      </footer>
    </article>
  );
}

function FactSection({
  title,
  rows,
}: {
  title: string;
  rows: Array<{
    icon: string;
    label: string;
    value: string;
    emphasize?: boolean;
    mono?: boolean;
  }>;
}) {
  return (
    <section className="border-t border-gray-100 px-5 py-5 sm:px-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">
        {title}
      </p>
      <dl className="mt-3 divide-y divide-gray-100">
        {rows.map((row) => (
          <div
            key={row.label}
            className={
              row.mono
                ? "py-3"
                : "flex items-start justify-between gap-4 py-3"
            }
          >
            <dt className="flex min-w-0 items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-gray-500">
              <Icon name={row.icon} size={16} className="shrink-0 text-gray-400" />
              {row.label}
            </dt>
            <dd
              className={`text-[14px] font-semibold break-words ${
                row.mono
                  ? "mt-1.5 break-all text-left font-mono text-[12px] text-gray-950"
                  : `max-w-[58%] text-right ${
                      row.emphasize ? "text-[#0f766e]" : "text-gray-950"
                    }`
              }`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
