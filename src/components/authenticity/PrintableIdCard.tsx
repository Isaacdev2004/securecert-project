"use client";

import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { useEffect, useState } from "react";
import { idCardSealLevel, qrPayloadForVerify } from "@/lib/authenticity/symbols";
import { QR_MIN_PRINT_SIZE_MM } from "@/lib/authenticity/print";
import { isCredentialExpired } from "@/lib/ledger/validity";

export type PrintableIdCardProps = {
  issuerName: string;
  holderName: string;
  title: string;
  classification?: string | null;
  program?: string | null;
  matricNumber?: string | null;
  photoUrl?: string | null;
  did: string;
  issuedAt?: string | null;
  expiresAt?: string | null;
  status?: string;
  /** Seal follows the issuer's certificate seal (education level mark or government seal). */
  educationLevel?: string | null;
  idCardSector?: string | null;
};

function cardStatus(status?: string, expiresAt?: string | null) {
  const raw = String(status || "ISSUED").toUpperCase();
  if (raw === "REVOKED") {
    return { label: "REVOKED", bg: "#fee2e2", fg: "#991b1b", border: "#f87171" };
  }
  if (raw === "EXPIRED" || (raw === "ISSUED" && isCredentialExpired(expiresAt))) {
    return { label: "EXPIRED", bg: "#ffedd5", fg: "#9a3412", border: "#fb923c" };
  }
  if (raw === "SUSPENDED") {
    return { label: "SUSPENDED", bg: "#ffedd5", fg: "#9a3412", border: "#fdba74" };
  }
  if (raw === "PENDING" || raw === "PENDING_SIGNATURE" || raw === "DRAFT") {
    return { label: "PENDING", bg: "#e0f2fe", fg: "#075985", border: "#7dd3fc" };
  }
  return { label: "VALID", bg: "#d1fae5", fg: "#065f46", border: "#34d399" };
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  return `${Number(m[3])}/${m[2]}/${m[1]}`;
}

/** Printable staff / student ID card using the LegitScan verify-card sample. */
export function PrintableIdCard(props: PrintableIdCardProps) {
  const statusMeta = cardStatus(props.status, props.expiresAt);
  const [symbolValue, setSymbolValue] = useState(props.did);

  useEffect(() => {
    setSymbolValue(qrPayloadForVerify(props.did));
  }, [props.did]);

  const sealLevel = idCardSealLevel(props.idCardSector, props.educationLevel);
  const sectorLabel =
    props.idCardSector === "EDUCATION" ? "Student identity card" : "Staff identity card";

  return (
    <article
      className="printable-certificate printable-id-card mx-auto bg-white text-[#0b1c30]"
      style={{
        width: "210mm",
        minHeight: "297mm",
        padding: "16mm 16mm",
        boxSizing: "border-box",
      }}
    >
      <div
        className="mx-auto overflow-hidden rounded-[18px] border-[3px] bg-white shadow-sm"
        style={{
          width: "170mm",
          minHeight: "92mm",
          borderColor: "#0f766e",
        }}
      >
        <div className="flex items-center justify-between bg-[#0f766e] px-5 py-3 text-white">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-100">
              LegitScan authenticated ID
            </p>
            <h1 className="text-[18px] font-extrabold leading-tight">
              {props.issuerName}
            </h1>
          </div>
          <span
            className="inline-flex rounded-full border-2 px-3 py-1 text-[11px] font-extrabold tracking-[0.14em]"
            style={{
              backgroundColor: statusMeta.bg,
              color: statusMeta.fg,
              borderColor: statusMeta.border,
            }}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-[38mm_1fr_42mm] gap-4 px-5 py-5">
          <div className="flex flex-col items-center">
            <div className="h-[46mm] w-[36mm] overflow-hidden rounded-lg border border-[#c5c6ce] bg-[#f3f4f6]">
              {props.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={props.photoUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center px-2 text-center text-[10px] font-semibold text-[#75777e]">
                  Portrait
                </div>
              )}
            </div>
            <p className="mt-2 text-center text-[10px] font-bold uppercase tracking-wider text-[#0f766e]">
              {sectorLabel}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#75777e]">
              Card holder
            </p>
            <p className="mt-1 text-[22px] font-extrabold leading-tight">
              {props.holderName}
            </p>
            <p className="mt-3 text-[13px] font-semibold text-[#0f766e]">
              {props.title}
            </p>
            {props.program && (
              <p className="mt-1 text-[12px] text-[#44474d]">{props.program}</p>
            )}
            {props.classification && (
              <p className="mt-1 text-[12px] text-[#44474d]">
                {props.classification}
              </p>
            )}
            <dl className="mt-4 space-y-1 text-[12px] text-[#44474d]">
              <div>
                <span className="font-bold text-[#0b1c30]">ID no. </span>
                <span className="font-mono">{props.matricNumber || "—"}</span>
              </div>
              <div>
                <span className="font-bold text-[#0b1c30]">Issued </span>
                {formatDate(props.issuedAt)}
              </div>
              {props.expiresAt && (
                <div>
                  <span className="font-bold text-[#0b1c30]">Valid until </span>
                  {formatDate(props.expiresAt)}
                </div>
              )}
            </dl>
          </div>

          <div
            className="flex flex-col items-center justify-center"
            style={{ minWidth: `${QR_MIN_PRINT_SIZE_MM}mm` }}
          >
            {sealLevel ? (
              <VerificationSymbol
                family="EDUCATION"
                level={sealLevel}
                value={symbolValue}
                size="md"
                mode="print"
              />
            ) : (
              <VerificationSymbol
                family="GOVERNMENT"
                value={symbolValue}
                size="md"
                mode="print"
              />
            )}
            <p className="mt-2 text-center text-[9px] font-bold uppercase tracking-wider text-[#44474d]">
              Scan to verify
            </p>
          </div>
        </div>

        <div className="border-t border-[#c5c6ce]/80 px-5 py-2 text-[10px] text-[#75777e]">
          Unique QR · {props.did}
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-[170mm] text-center text-[11px] leading-relaxed text-[#75777e]">
        Print at actual size. The ID-card QR is unique to this holder and is
        distinct from certificate QRs issued by the same organisation. Minimum
        symbol size: {QR_MIN_PRINT_SIZE_MM} mm.
      </p>
    </article>
  );
}
