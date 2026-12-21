"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PrintableCertificate } from "@/components/authenticity/PrintableCertificate";
import { PrintableIdCard } from "@/components/authenticity/PrintableIdCard";
import { Icon } from "@/components/marketing/Icon";
import { useInstitutionStore } from "@/lib/institution/store";
import { credentialWithRecipient } from "@/lib/institution/demo-data";

export function CertificatePrintView() {
  const params = useParams();
  const id = String(params?.id || "");
  const { ready, state } = useInstitutionStore();
  const [mounted, setMounted] = useState(false);
  const [qrReady, setQrReady] = useState(false);

  const record = useMemo(
    () => (ready ? credentialWithRecipient(state, id) : null),
    [ready, state, id],
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  // Give the print-mode QR a moment to rasterise before print is allowed.
  useEffect(() => {
    if (!record || !mounted) return;
    const t = window.setTimeout(() => setQrReady(true), 700);
    return () => window.clearTimeout(t);
  }, [record, mounted]);

  if (!ready || !mounted) {
    return (
      <main className="min-h-screen flex items-center justify-center text-gray-500">
        Loading certificate…
      </main>
    );
  }

  if (!record) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-[16px] font-bold text-gray-900">Certificate not found</p>
        <Link href="/institution/credentials" className="text-[#0f766e] font-semibold">
          Back to registry
        </Link>
      </main>
    );
  }

  const { credential, recipient } = record;
  const layoutVariant =
    state.templates.find((t) => t.id === state.activeTemplateId)
      ?.layoutVariant ||
    state.templates.find(
      (t) =>
        (t.rail || "EDUCATION") === credential.rail &&
        (credential.rail !== "EDUCATION" ||
          t.educationLevel === credential.educationLevel),
    )?.layoutVariant ||
    "parchment";

  return (
    <main className="min-h-screen bg-[#e8eef5] print:bg-white">
      <div className="print-toolbar no-print sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur px-4 py-3 flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/institution/credentials/${credential.id}`}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0f766e]"
          >
            <Icon name="arrow_back" size={16} />
            Back
          </Link>
          <p className="text-[13px] text-gray-600 truncate">
            {credential.rail === "ID_CARD"
              ? "Printable ID card · scan-safe QR"
              : `Printable certificate · ${
                  layoutVariant === "verify_card" ? "verify card" : "parchment"
                } · scan-safe QR`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!qrReady}
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Icon name="print" size={16} />
            {qrReady ? "Print / Save PDF" : "Preparing QR…"}
          </button>
        </div>
      </div>

      <div className="py-6 px-3 flex justify-center overflow-x-auto print:p-0 print:block print:overflow-visible">
        <div className="shadow-lg print:shadow-none">
          {credential.rail === "ID_CARD" ? (
            <PrintableIdCard
              issuerName={state.tenantName}
              holderName={recipient?.fullName ?? "Unknown holder"}
              title={credential.title}
              classification={credential.classification}
              program={recipient?.program}
              matricNumber={recipient?.matricNumber}
              photoUrl={credential.photoUrl}
              did={credential.did}
              issuedAt={credential.issuedAt}
              expiresAt={credential.expiresAt}
              status={credential.status}
              educationLevel={credential.educationLevel}
              idCardSector={credential.idCardSector}
            />
          ) : (
            <PrintableCertificate
              issuerName={state.tenantName}
              holderName={recipient?.fullName ?? "Unknown holder"}
              title={credential.title}
              classification={credential.classification}
              program={recipient?.program}
              matricNumber={recipient?.matricNumber}
              graduationYear={recipient?.graduationYear}
              did={credential.did}
              issuedAt={credential.issuedAt}
              rail={credential.rail}
              educationLevel={credential.educationLevel}
              status={credential.status}
              expiresAt={credential.expiresAt}
              layoutVariant={layoutVariant}
            />
          )}
        </div>
      </div>
    </main>
  );
}
