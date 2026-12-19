"use client";

import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { useEffect, useState } from "react";
import {
  EDUCATION_LEVELS,
  qrPayloadForVerify,
  symbolFamilyFor,
  type EducationLevel,
} from "@/lib/authenticity/symbols";
import { QR_MIN_PRINT_SIZE_MM } from "@/lib/authenticity/print";
import { isCredentialExpired } from "@/lib/ledger/validity";
import type {
  AssetRail,
  CertificateLayoutVariant,
} from "@/lib/institution/types";

export type PrintableCertificateProps = {
  issuerName: string;
  holderName: string;
  title: string;
  classification?: string | null;
  program?: string | null;
  matricNumber?: string | null;
  graduationYear?: number | null;
  did: string;
  issuedAt?: string | null;
  rail: AssetRail;
  educationLevel?: EducationLevel | null;
  status?: string;
  expiresAt?: string | null;
  layoutVariant?: CertificateLayoutVariant;
};

function certificateStatusMeta(status?: string, expiresAt?: string | null) {
  const raw = String(status || "ISSUED").toUpperCase();
  if (raw === "REVOKED") {
    return {
      label: "REVOKED",
      hint: "This credential has been revoked.",
      bg: "#fee2e2",
      fg: "#991b1b",
      border: "#f87171",
    };
  }
  if (raw === "EXPIRED" || (raw === "ISSUED" && isCredentialExpired(expiresAt))) {
    return {
      label: "EXPIRED",
      hint: "The validity period has ended.",
      bg: "#ffedd5",
      fg: "#9a3412",
      border: "#fb923c",
    };
  }
  if (raw === "SUSPENDED") {
    return {
      label: "SUSPENDED",
      hint: "Verification is paused pending issuer review.",
      bg: "#ffedd5",
      fg: "#9a3412",
      border: "#fdba74",
    };
  }
  if (raw === "PENDING" || raw === "PENDING_SIGNATURE" || raw === "DRAFT") {
    return {
      label: "PENDING",
      hint: "Verification is awaiting completion by the issuer.",
      bg: "#e0f2fe",
      fg: "#075985",
      border: "#7dd3fc",
    };
  }
  return {
    label: "VALID",
    hint: "The credential is confirmed as valid.",
    bg: "#d1fae5",
    fg: "#065f46",
    border: "#34d399",
  };
}

const MONTHS = [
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
] as const;

/** Deterministic date label (avoids SSR/client locale hydration mismatches). */
function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return day;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** A4 certificate sheet optimised for print + phone scan of the verification QR. */
export function PrintableCertificate(props: PrintableCertificateProps) {
  const {
    issuerName,
    holderName,
    title,
    classification,
    program,
    matricNumber,
    graduationYear,
    did,
    issuedAt,
    rail,
    educationLevel,
    status,
    expiresAt,
    layoutVariant = "parchment",
  } = props;

  const statusMeta = certificateStatusMeta(status, expiresAt);

  const symbolFamily = symbolFamilyFor(rail);
  const level =
    rail === "EDUCATION"
      ? educationLevel ?? "UNIVERSITY"
      : rail === "PRODUCT"
        ? ("PROFESSIONAL" as const)
        : null;
  const levelMeta = level ? EDUCATION_LEVELS[level] : null;
  const accent =
    symbolFamily === "GOVERNMENT"
      ? "#c9a227"
      : levelMeta?.markColor ?? "#0f766e";

  // Absolute verify URL only after mount (origin can differ SSR vs browser).
  const [verifyUrl, setVerifyUrl] = useState(
    () => `/verify?q=${encodeURIComponent(did)}`,
  );
  const [symbolValue, setSymbolValue] = useState(did);
  useEffect(() => {
    const absolute = qrPayloadForVerify(did);
    setVerifyUrl(absolute);
    setSymbolValue(absolute);
  }, [did]);

  const symbolNode =
    symbolFamily === "GOVERNMENT" ? (
      <VerificationSymbol
        family="GOVERNMENT"
        value={symbolValue}
        size="xl"
        mode="print"
      />
    ) : (
      <VerificationSymbol
        family="EDUCATION"
        level={level ?? "UNIVERSITY"}
        value={symbolValue}
        size="xl"
        mode="print"
      />
    );

  if (layoutVariant === "verify_card") {
    return (
      <article
        className="printable-certificate mx-auto bg-white text-[#0b1c30] flex flex-col items-center text-center"
        style={{
          width: "210mm",
          minHeight: "297mm",
          padding: "18mm 20mm",
          boxSizing: "border-box",
          border: `2px solid ${accent}`,
        }}
      >
        <span
          className="inline-flex rounded-full border-2 px-5 py-2 text-[13px] font-extrabold tracking-[0.14em]"
          style={{
            backgroundColor: statusMeta.bg,
            color: statusMeta.fg,
            borderColor: statusMeta.border,
          }}
        >
          {statusMeta.label}
        </span>
        <h1 className="mt-8 text-[26px] font-extrabold uppercase tracking-wide">
          {issuerName}
        </h1>
        <p className="mt-4 font-mono text-[13px] text-[#555]">· {title}</p>
        {matricNumber && (
          <p className="mt-1 font-mono text-[13px] text-[#555]">
            · {matricNumber}
          </p>
        )}
        <div className="mt-10">{symbolNode}</div>
        <p className="mt-10 font-mono text-[18px] font-semibold">{holderName}</p>
        <p className="mt-2 font-mono text-[14px] text-[#333]">{title}</p>
        {classification && (
          <p className="mt-1 font-mono text-[14px] text-[#555]">
            {classification}
          </p>
        )}
        <p className="mt-8 text-[14px] text-[#444]">
          Date of Issue: {formatDate(issuedAt)}
        </p>
        <p
          className="mt-8 inline-flex rounded-full border-2 px-5 py-2 text-[14px] font-extrabold tracking-[0.14em]"
          style={{
            backgroundColor: statusMeta.bg,
            color: statusMeta.fg,
            borderColor: statusMeta.border,
          }}
        >
          STATUS: {statusMeta.label}
        </p>
        <p className="mt-2 text-[12px] text-[#666]">({statusMeta.hint})</p>
        <p className="mt-auto pt-12 text-[11px] text-[#888] font-mono break-all">
          {verifyUrl}
        </p>
      </article>
    );
  }

  return (
    <article
      className="printable-certificate mx-auto bg-white text-[#0b1c30]"
      style={{
        width: "210mm",
        minHeight: "297mm",
        padding: "14mm 16mm",
        boxSizing: "border-box",
      }}
    >
      <header className="border-b-2 pb-4" style={{ borderColor: accent }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p
              className="text-[11px] font-bold uppercase tracking-[0.18em]"
              style={{ color: accent }}
            >
              LegitScan authenticated record
            </p>
            <h1 className="mt-2 text-[22px] font-extrabold tracking-tight">
              {issuerName}
            </h1>
            <p className="mt-1 text-[13px] text-[#44474d]">
              {rail === "GOVERNMENT"
                ? "Official government document"
                : rail === "ID_CARD"
                  ? "Identity card"
                  : rail === "MEDICAL" || rail === "WEDDING"
                    ? "Medical report"
                    : rail === "PRODUCT"
                      ? "Manufacturing batch credential"
                      : levelMeta
                        ? `${levelMeta.label} certificate`
                        : "Education certificate"}
            </p>
          </div>
          <span
            className="inline-flex items-center rounded-full border-[3px] px-5 py-2 text-[15px] font-extrabold tracking-[0.18em]"
            style={{
              backgroundColor: statusMeta.bg,
              color: statusMeta.fg,
              borderColor: statusMeta.border,
            }}
          >
            {statusMeta.label}
          </span>
        </div>
        <div
          className="mt-4 rounded-xl border-2 px-4 py-3 text-center"
          role="status"
          style={{
            backgroundColor: statusMeta.bg,
            color: statusMeta.fg,
            borderColor: statusMeta.border,
          }}
        >
          <p className="text-[18px] font-extrabold tracking-[0.2em]">
            {statusMeta.label}
          </p>
          <p className="mt-1 text-[12px] font-semibold">{statusMeta.hint}</p>
        </div>
      </header>

      <div className="mt-10 text-center">
        <p className="text-[13px] text-[#44474d]">This is to certify that</p>
        <p className="mt-3 text-[28px] font-extrabold tracking-tight leading-tight">
          {holderName}
        </p>
        <p className="mt-6 text-[13px] text-[#44474d]">has been awarded</p>
        <p
          className="mt-2 text-[22px] font-bold leading-snug"
          style={{ color: accent }}
        >
          {title}
        </p>
        {classification && (
          <p className="mt-2 text-[15px] font-semibold text-[#0b1c30]">
            {classification}
          </p>
        )}
        {(program || graduationYear) && (
          <p className="mt-4 text-[13px] text-[#44474d]">
            {[program, graduationYear ? String(graduationYear) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {matricNumber && (
          <p className="mt-2 font-mono text-[12px] text-[#44474d]">
            Ref: {matricNumber}
          </p>
        )}
      </div>

      <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-8">
        <div className="text-left space-y-2 text-[12px] text-[#44474d] max-w-[55%]">
          <p>
            <span className="font-bold text-[#0b1c30]">Issued</span>{" "}
            {formatDate(issuedAt)}
          </p>
          <p className="break-all">
            <span className="font-bold text-[#0b1c30]">DID</span>{" "}
            <span className="font-mono text-[11px]">{did}</span>
          </p>
          <p className="break-all">
            <span className="font-bold text-[#0b1c30]">Verify</span>{" "}
            <span className="font-mono text-[10px]">{verifyUrl}</span>
          </p>
          <p className="pt-2 text-[11px] leading-relaxed">
            Scan the LegitScan trademark mark (shield + QR + verified check) with
            a phone camera. High error correction keeps it readable after print
            or photocopy. Minimum symbol size: {QR_MIN_PRINT_SIZE_MM} mm.
          </p>
        </div>

        <div
          className="shrink-0 flex flex-col items-center"
          style={{ minWidth: `${QR_MIN_PRINT_SIZE_MM}mm` }}
        >
          {symbolNode}
          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[#44474d]">
            Scan to verify authenticity
          </p>
        </div>
      </div>

      <footer className="mt-auto pt-10 border-t border-[#c5c6ce]/80 flex justify-between gap-4 text-[10px] text-[#75777e]">
        <span>LegitScan · trademark verification mark</span>
        <span>
          {symbolFamily === "GOVERNMENT"
            ? "Official approved seal"
            : `${levelMeta?.shortLabel ?? "Education"} · shield QR`}
        </span>
      </footer>
    </article>
  );
}
