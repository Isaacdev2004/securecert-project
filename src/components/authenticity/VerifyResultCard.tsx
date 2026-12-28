"use client";

import { FormEvent, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import { IdCardVerifyResult } from "@/components/authenticity/IdCardVerifyResult";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import {
  EDUCATION_LEVELS,
  educationLevelFromUnknown,
  symbolFamilyFor,
} from "@/lib/authenticity/symbols";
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

type AccessGate = {
  enabled: boolean;
  required: boolean;
  unlocked: boolean;
  purchaseUrl?: string | null;
  recipientPasscodeAccepted?: boolean;
  recipientPasscodeConfigured?: boolean;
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

export function VerifyResultCard({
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
  const level =
    educationLevelFromUnknown(
      typeof credential?.educationLevel === "string"
        ? credential.educationLevel
        : null,
    ) ?? "UNIVERSITY";
  const symbolFamily = symbolFamilyFor(credential?.family);
  const ledgerFamily = credential?.family || "EDUCATION";
  const credentialType =
    credential?.credentialType ||
    credential?.title ||
    (ledgerFamily === "GOVERNMENT"
      ? "Government document"
      : ledgerFamily === "ID_CARD"
        ? credential?.idCardSector === "BUSINESS"
          ? "Business identity card"
          : "Education identity card"
        : (ledgerFamily === "MEDICAL" || ledgerFamily === "WEDDING")
          ? "Medical report"
          : ledgerFamily === "PRODUCT"
            ? "Manufacturing batch credential"
            : `${EDUCATION_LEVELS[level].label} certificate`);
  const portraitUrl = credential?.photoUrl || null;
  const weddingImage = credential?.imageUrl || null;
  // Fields the issuer switched off are absent from the payload entirely.
  const has = (key: string) =>
    !credential || key in (credential as Record<string, unknown>);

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

  const showGate = Boolean(access?.required && onUnlock);

  if (ledgerFamily === "ID_CARD" && status !== "NOT_FOUND" && credential) {
    return (
      <IdCardVerifyResult
        status={status}
        message={message}
        query={query}
        checkedAt={checkedAt}
        credential={credential}
        access={access}
        onUnlock={onUnlock}
      />
    );
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {/* Brand header */}
      <header className="bg-[#0b3d2e] px-5 py-5 sm:px-7 text-white">
        <div className="flex items-start gap-3">
          {credential?.issuerLogoUrl ? (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-white/25">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={credential.issuerLogoUrl}
                alt={credential.issuer || "Issuer"}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
              <Icon name="verified_user" size={22} className="text-white" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-[1.15rem] font-extrabold leading-tight tracking-tight">
              {credential?.issuer
                ? `${credential.issuer} verification`
                : "LegitScan credential verification"}
            </h1>
            <p className="mt-1 text-[12px] text-white/75">
              LegitScan · official authenticity check
            </p>
          </div>
        </div>
      </header>

      {/* Status strip */}
      <div
        className={`flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-7 ${
          meta.tone === "ok"
            ? "bg-emerald-50"
            : meta.tone === "bad"
              ? "bg-red-50"
              : meta.tone === "warn"
                ? "bg-amber-50"
                : "bg-gray-50"
        }`}
      >
        <p className="flex items-start gap-2 text-[13px] font-medium text-gray-800">
          <Icon
            name={meta.tone === "ok" ? "check_circle" : meta.tone === "bad" ? "cancel" : "info"}
            size={18}
            className={
              meta.tone === "ok"
                ? "text-emerald-700"
                : meta.tone === "bad"
                  ? "text-red-700"
                  : "text-amber-700"
            }
          />
          <span>{message || meta.description}</span>
        </p>
        <span
          className={`inline-flex shrink-0 items-center gap-1 self-start rounded-full border px-3 py-1 text-[11px] font-extrabold tracking-wide sm:self-auto ${meta.badgeClass}`}
        >
          <Icon name="verified" size={14} />
          {meta.label}
        </span>
      </div>

      {/* DID at top for easy access */}
      <section className="border-b border-gray-100 px-5 py-4 sm:px-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">
          DID / credential ID
        </p>
        <p className="mt-1 break-all font-mono text-[13px] font-semibold text-gray-950">
          {credential?.did || query || "—"}
        </p>
        {credential?.matric && (
          <p className="mt-2 text-[13px] text-gray-600">
            Reference:{" "}
            <span className="font-semibold text-gray-900">{credential.matric}</span>
          </p>
        )}
      </section>

      {credential && status !== "NOT_FOUND" && (
        <>
          {/* Personal / recipient */}
          <section className="border-b border-gray-100 px-5 py-5 sm:px-7">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">
              {ledgerFamily === "PRODUCT"
                ? "Batch information"
                : (ledgerFamily === "MEDICAL" || ledgerFamily === "WEDDING")
                  ? "Registry parties"
                  : "Personal information"}
            </p>
            <div className="mt-4 flex gap-4">
              {has("photoUrl") && (
                <div className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                  {portraitUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={portraitUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b3d2e] to-[#14532d] text-[22px] font-extrabold text-white">
                      {initials(credential.holder)}
                    </div>
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-3">
                {has("holder") && (
                  <DetailRow
                    icon="person"
                    label={
                      (ledgerFamily === "MEDICAL" || ledgerFamily === "WEDDING")
                        ? "Spouses"
                        : ledgerFamily === "PRODUCT"
                          ? "Manufacturer desk"
                          : "Full name"
                    }
                    value={credential.holder || "—"}
                    note={
                      credential.holderMasked
                        ? "Abbreviated — unlock with access code for full name"
                        : undefined
                    }
                  />
                )}
                {(has("matric") || has("batchCode")) && (
                  <DetailRow
                    icon="badge"
                    label={
                      ledgerFamily === "PRODUCT" ? "Batch / serial" : "Reference"
                    }
                    value={credential.batchCode || credential.matric || "—"}
                  />
                )}
                {has("issuer") && (
                  <DetailRow
                    icon="apartment"
                    label="Issuer"
                    value={credential.issuer || "—"}
                  />
                )}
              </div>
            </div>
          </section>

          {weddingImage && (
            <section className="border-b border-gray-100 px-5 py-5 sm:px-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">
                Ceremony image
              </p>
              <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={weddingImage}
                  alt=""
                  className="max-h-64 w-full object-cover"
                />
              </div>
            </section>
          )}

          {/* Credential details */}
          <section className="border-b border-gray-100 px-5 py-5 sm:px-7">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">
              Credential details
            </p>
            <div className="mt-4 space-y-3">
              {has("credentialType") && (
                <DetailRow
                  icon="workspace_premium"
                  label="Credential type"
                  value={credentialType}
                />
              )}
              {has("title") && credential.title && (
                <DetailRow
                  icon="title"
                  label="Title"
                  value={credential.title}
                />
              )}
              {has("program") && credential.program && (
                <DetailRow
                  icon="school"
                  label="Programme"
                  value={credential.program}
                />
              )}
              {ledgerFamily === "ID_CARD" && credential.idCardSector && (
                <DetailRow
                  icon="badge"
                  label="ID sector"
                  value={
                    credential.idCardSector === "BUSINESS"
                      ? "Business"
                      : "Education"
                  }
                />
              )}
              {ledgerFamily === "PRODUCT" && credential.batchCode && (
                <DetailRow
                  icon="qr_code_2"
                  label="Batch code"
                  value={credential.batchCode}
                />
              )}
              {credential.classification && (
                <DetailRow
                  icon="military_tech"
                  label="Classification"
                  value={credential.classification}
                />
              )}
              {has("issuedAt") && (
                <DetailRow
                  icon="event"
                  label="Date of issue"
                  value={formatIssued(credential.issuedAt)}
                />
              )}
              {credential.expiresAt ? (
                <DetailRow
                  icon="event_upcoming"
                  label="Valid until"
                  value={formatIssued(credential.expiresAt)}
                />
              ) : null}
              <DetailRow
                icon="verified"
                label="Verification status"
                value={meta.label}
              />
            </div>
          </section>

          {/* Symbol */}
          <section className="flex justify-center bg-gray-50/70 px-5 py-6">
            {symbolFamily === "GOVERNMENT" ? (
              <VerificationSymbol
                family="GOVERNMENT"
                value={credential.did || credential.matric || "gov"}
                size="md"
              />
            ) : (
              <VerificationSymbol
                family="EDUCATION"
                level={ledgerFamily === "PRODUCT" ? "PROFESSIONAL" : level}
                value={credential.did || credential.matric || "edu"}
                size="md"
              />
            )}
          </section>

          {showGate && (
            <section className="border-t border-amber-100 bg-amber-50/60 px-5 py-5 sm:px-7">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-amber-900">
                Unlock full details
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-amber-950/80">
                Scanning the QR confirms authenticity. Enter the{" "}
                <strong>recipient passcode</strong> (given privately with the
                certificate) to reveal full personal details
                {access?.enabled
                  ? ", or a purchased verifier access code"
                  : ""}
                .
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
              {access?.enabled && access?.purchaseUrl && (
                <a
                  href={access.purchaseUrl}
                  className="mt-3 inline-flex text-[13px] font-semibold text-[#0f766e] hover:underline"
                >
                  Purchase a verifier access code →
                </a>
              )}
            </section>
          )}
        </>
      )}

      {status === "NOT_FOUND" && (
        <section className="px-5 py-8 sm:px-7">
          <p className="text-[14px] leading-relaxed text-gray-600">
            No anchored credential matched
            {query ? (
              <>
                {" "}
                <span className="font-mono text-[13px] font-semibold text-gray-900">
                  {query}
                </span>
              </>
            ) : (
              " that identifier"
            )}
            . Check the reference on the document, or ask the issuer to confirm
            it was sealed on LegitScan.
          </p>
        </section>
      )}

      <footer className="flex flex-col gap-1 border-t border-gray-100 bg-gray-50 px-5 py-3 text-[11px] text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <span className="inline-flex items-center gap-1">
          <Icon name="schedule" size={14} />
          Verified: {formatCheckedAt(checkedAt)}
        </span>
        <span>LegitScan authenticity</span>
      </footer>
    </article>
  );
}

function DetailRow({
  icon,
  label,
  value,
  note,
}: {
  icon: string;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex gap-3">
      <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-gray-400" />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400">
          {label}
        </p>
        <p className="mt-0.5 text-[14px] font-semibold text-gray-950 break-words">
          {value}
        </p>
        {note && <p className="mt-0.5 text-[11px] text-gray-500">{note}</p>}
      </div>
    </div>
  );
}
