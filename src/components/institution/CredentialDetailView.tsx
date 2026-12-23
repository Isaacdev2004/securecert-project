"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Icon } from "@/components/marketing/Icon";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import {
  EDUCATION_LEVELS,
  idCardSealLevel,
  symbolFamilyFor,
} from "@/lib/authenticity/symbols";
import { useInstitutionStore } from "@/lib/institution/store";
import { useOrgPrivilege } from "@/lib/institution/use-org-privilege";
import { credentialWithRecipient } from "@/lib/institution/demo-data";
import { PageFrame, StatusChip, Toast, formatWhen } from "./ui";

export function CredentialDetailView() {
  const params = useParams();
  const id = String(params?.id || "");
  const { ready, state, revokeCredential, updateCredentialStatus } =
    useInstitutionStore();
  const canModify = useOrgPrivilege("modify_record");
  const [toast, setToast] = useState<string | null>(null);
  const [renewDate, setRenewDate] = useState("");

  const record = useMemo(
    () => (ready ? credentialWithRecipient(state, id) : null),
    [ready, state, id],
  );

  if (!ready) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  if (!record) {
    return (
      <PageFrame>
        <Link
          href="/institution/credentials"
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0f766e]"
        >
          <Icon name="arrow_back" size={16} />
          Back to registry
        </Link>
        <div className="mt-8 rounded-xl border border-dashed border-outline-variant p-10 text-center">
          <p className="text-[16px] font-bold text-on-surface">
            Credential not found
          </p>
          <p className="mt-2 text-[14px] text-on-surface-variant">
            No demo record for <span className="font-audit-mono">{id}</span>
          </p>
        </div>
      </PageFrame>
    );
  }

  const { credential, recipient } = record;

  return (
    <PageFrame>
      <Link
        href="/institution/credentials"
        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0f766e]"
      >
        <Icon name="arrow_back" size={16} />
        Credentials
      </Link>

      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip
              status={credential.status}
              expiresAt={credential.expiresAt}
            />
            <span className="font-audit-mono text-[11px] text-secondary">
              {credential.id}
            </span>
          </div>
          <h1 className="mt-2 text-[26px] font-bold tracking-tight text-on-surface max-w-3xl">
            {credential.title}
          </h1>
          <p className="mt-1 text-[14px] text-[#0f766e] font-semibold">
            {credential.classification || "—"}
          </p>
          {credential.rail === "EDUCATION" && credential.educationLevel && (
            <p
              className="mt-2 text-[13px] font-semibold"
              style={{ color: EDUCATION_LEVELS[credential.educationLevel].markColor }}
            >
              {EDUCATION_LEVELS[credential.educationLevel].label} certificate ·
              unique QR verification mark
            </p>
          )}
          {credential.rail === "GOVERNMENT" && (
            <p className="mt-2 text-[13px] font-semibold text-[#c9a227]">
              Government document · official seal QR
            </p>
          )}
          {credential.rail === "ID_CARD" && (
            <p className="mt-2 text-[13px] font-semibold text-[#c9a227]">
              Identity card ·{" "}
              {credential.idCardSector === "BUSINESS" ? "business" : "education"}{" "}
              · official seal QR
            </p>
          )}
          {credential.rail === "MEDICAL" && (
            <p className="mt-2 text-[13px] font-semibold text-[#c9a227]">
              MEDICAL registry · official seal QR
            </p>
          )}
          {credential.rail === "PRODUCT" && (
            <p className="mt-2 text-[13px] font-semibold text-[#7c3aed]">
              Manufacturing batch · QR mark
              {credential.batchCode ? ` · ${credential.batchCode}` : ""}
            </p>
          )}
        </div>
        <div className="shrink-0">
          {(credential.rail === "ID_CARD"
            ? !idCardSealLevel(credential.idCardSector, credential.educationLevel)
            : symbolFamilyFor(credential.rail) === "GOVERNMENT") ? (
            <VerificationSymbol
              family="GOVERNMENT"
              value={credential.did}
              size="md"
              showLegend
            />
          ) : (
            <VerificationSymbol
              family="EDUCATION"
              level={
                credential.rail === "PRODUCT"
                  ? "PROFESSIONAL"
                  : credential.rail === "ID_CARD"
                    ? (idCardSealLevel(
                        credential.idCardSector,
                        credential.educationLevel,
                      ) ?? "UNIVERSITY")
                    : (credential.educationLevel ?? "UNIVERSITY")
              }
              value={credential.did}
              size="lg"
              showLegend
            />
          )}
          <p className="mt-2 max-w-[220px] text-[11px] text-on-surface-variant text-center">
            Phone-scannable when this credential is on the live ledger. Opens
            the public verify page for this DID.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/print/certificate/${credential.id}`}
            className="h-10 px-3 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Icon name="print" size={16} />
            Print / PDF
          </Link>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(credential.did);
                setToast("DID copied");
              } catch {
                setToast(credential.did);
              }
            }}
            className="h-10 px-3 rounded-xl border border-outline-variant/50 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Icon name="content_copy" size={16} />
            Copy DID
          </button>
          {canModify && credential.status !== "REVOKED" && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Revoke this credential?")) {
                  void revokeCredential(credential.id)
                    .then(() => setToast("Credential revoked"))
                    .catch((err: Error) =>
                      setToast(err.message || "Revoke was not allowed"),
                    );
                }
              }}
              className="h-10 px-3 rounded-xl bg-red-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <Icon name="gavel" size={16} />
              Revoke
            </button>
          )}
          {canModify && credential.status === "REVOKED" && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Restore this QR as valid again?")) {
                  void updateCredentialStatus(credential.id, "ISSUED")
                    .then(() =>
                      setToast("Credential restored — verify reports VALID"),
                    )
                    .catch((err: Error) =>
                      setToast(err.message || "Change was not allowed"),
                    );
                }
              }}
              className="h-10 px-3 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
            >
              <Icon name="verified" size={16} />
              Re-validate
            </button>
          )}
          {canModify && credential.status === "ISSUED" && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Suspend this credential pending review?")) {
                  void updateCredentialStatus(credential.id, "SUSPENDED")
                    .then(() => setToast("Credential suspended"))
                    .catch((err: Error) =>
                      setToast(err.message || "Change was not allowed"),
                    );
                }
              }}
              className="h-10 px-3 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 text-[13px] font-semibold"
            >
              Suspend
            </button>
          )}
          {canModify && credential.status === "SUSPENDED" && (
            <button
              type="button"
              onClick={() => {
                void updateCredentialStatus(credential.id, "ISSUED")
                  .then(() => setToast("Credential unsuspended"))
                  .catch((err: Error) =>
                    setToast(err.message || "Change was not allowed"),
                  );
              }}
              className="h-10 px-3 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold"
            >
              Resume / validate
            </button>
          )}
        </div>
      </div>

      {canModify && credential.status === "ISSUED" && (
        <form
          className="rounded-xl border border-outline-variant/30 bg-white p-4 flex flex-col sm:flex-row gap-2 sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!renewDate) return;
            void updateCredentialStatus(credential.id, "ISSUED", {
              renew: true,
              expiresAt: renewDate,
            }).then(() => setToast("Validity period updated"));
          }}
        >
          <label className="block flex-1">
            <span className="text-[12px] font-bold">
              Renew / set validity (optional)
            </span>
            <input
              type="date"
              value={renewDate}
              onChange={(e) => setRenewDate(e.target.value)}
              className="mt-1.5 w-full h-10 rounded-xl border border-outline-variant/50 px-3 text-[13px]"
            />
          </label>
          <button
            type="submit"
            className="h-10 px-4 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold"
          >
            Save expiry
          </button>
        </form>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-3">
          <h2 className="text-[15px] font-bold">Recipient</h2>
          <dl className="space-y-2 text-[14px]">
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Name</dt>
              <dd className="font-semibold">{recipient?.fullName ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Matric</dt>
              <dd className="font-audit-mono text-[12px]">
                {recipient?.matricNumber ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Email</dt>
              <dd>{recipient?.email ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Program</dt>
              <dd className="text-right max-w-[60%]">
                {recipient?.program ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Grad year</dt>
              <dd>{recipient?.graduationYear ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-3">
          <h2 className="text-[15px] font-bold">Cryptographic binding</h2>
          <dl className="space-y-2 text-[14px]">
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">DID</dt>
              <dd className="font-audit-mono text-[11px] text-right break-all max-w-[65%]">
                {credential.did}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Content digest</dt>
              <dd className="font-audit-mono text-[11px] text-right break-all max-w-[65%]">
                {credential.merkleRoot || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Signature</dt>
              <dd className="font-audit-mono text-[11px] text-right break-all max-w-[65%]">
                {credential.signature
                  ? `${credential.signingAlg || "Ed25519"} · ${credential.signature.slice(0, 18)}…`
                  : "Unsigned (legacy)"}
              </dd>
            </div>
            {credential.signingKeyId ? (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Signing key</dt>
                <dd className="font-audit-mono text-[12px]">
                  {credential.signingKeyId}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Issued</dt>
              <dd>{formatWhen(credential.issuedAt)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Valid until</dt>
              <dd>{formatWhen(credential.expiresAt ?? null)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Revoked</dt>
              <dd>{formatWhen(credential.revokedAt)}</dd>
            </div>
            {credential.revokeReason && (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Reason</dt>
                <dd className="text-right max-w-[65%]">
                  {credential.revokeReason}
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <div className="rounded-xl bg-[#f0fdfa] border border-teal-100 p-5 flex flex-wrap gap-3">
        <Link
          href={`/print/certificate/${credential.id}`}
          className="h-10 px-4 rounded-xl bg-white border border-teal-200 text-[#0f766e] text-[13px] font-semibold inline-flex items-center gap-1.5"
        >
          <Icon name="picture_as_pdf" size={16} />
          Printable certificate
        </Link>
        <Link
          href="/verify"
          className="h-10 px-4 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold inline-flex items-center"
        >
          Open public verify
        </Link>
        <Link
          href="/institution/dashboard"
          className="h-10 px-4 rounded-xl bg-white border border-outline-variant/50 text-[13px] font-semibold inline-flex items-center"
        >
          Back to dashboard
        </Link>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
