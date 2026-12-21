"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/marketing/Icon";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { useAuth } from "@/lib/auth-context";
import { useInstitutionStore } from "@/lib/institution/store";
import {
  capabilitiesForCategory,
  idCardSealLevelForCategory,
  inferIssuerCategory,
  templateAllowedForCategory,
} from "@/lib/institution/issuer-category";
import type { CertificateLayoutVariant } from "@/lib/institution/types";
import { PageFrame, Toast } from "./ui";

function VerifyCardPreview(props: {
  tenantName: string;
  accent: string;
  title: string;
  holder: string;
  classification: string;
  reference: string;
  sealLabel: string;
  symbol: React.ReactNode;
}) {
  return (
    <div
      className="mx-auto w-full max-w-[320px] rounded-xl border-2 bg-white px-5 py-6 text-center shadow-sm"
      style={{ borderColor: props.accent }}
    >
      <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold tracking-wide text-emerald-800">
        VERIFIED
      </span>
      <h3 className="mt-4 text-[15px] font-extrabold uppercase tracking-wide text-gray-800">
        {props.tenantName}
      </h3>
      <p className="mt-3 font-mono text-[11px] text-gray-500">
        · {props.title}
      </p>
      <p className="mt-1 font-mono text-[11px] text-gray-500">
        · {props.reference}
      </p>
      <div className="mt-5 flex justify-center">{props.symbol}</div>
      <p className="mt-5 font-mono text-[13px] font-semibold text-gray-900">
        {props.holder}
      </p>
      <p className="mt-1 font-mono text-[12px] text-gray-700">{props.title}</p>
      <p className="mt-1 font-mono text-[12px] text-gray-600">
        {props.classification}
      </p>
      <p className="mt-4 text-[12px] text-gray-600">
        Date of Issue: {new Date().toLocaleDateString("en-GB")}
      </p>
      <p className="mt-4 text-[12px] font-extrabold tracking-wide text-gray-900">
        STATUS: VALID
      </p>
      <p className="mt-1 text-[11px] text-gray-500">
        (The credential is confirmed as valid.)
      </p>
      <p className="mt-5 text-[10px] font-bold text-gray-400">{props.sealLabel}</p>
    </div>
  );
}

export function DesignerView() {
  const { user } = useAuth();
  const { ready, state, setActiveTemplate, updateTemplate } =
    useInstitutionStore();
  const [toast, setToast] = useState<string | null>(null);

  const category = useMemo(
    () =>
      inferIssuerCategory({
        email: user?.email,
        tenantName: state.tenantName,
        explicit: user?.issuerCategory,
      }),
    [user?.email, user?.issuerCategory, state.tenantName],
  );
  const caps = useMemo(() => capabilitiesForCategory(category), [category]);

  const active = useMemo(
    () =>
      state.templates.find((t) => t.id === state.activeTemplateId) ||
      state.templates[0],
    [state.templates, state.activeTemplateId],
  );

  const sampleCredentialId = useMemo(
    () => state.credentials.find((c) => c.status === "ISSUED")?.id ?? null,
    [state.credentials],
  );

  // Auto-select first allowed template when current is out of scope
  useEffect(() => {
    if (!ready || !active) return;
    if (templateAllowedForCategory(active, category)) return;
    const first = state.templates.find((t) =>
      templateAllowedForCategory(t, category),
    );
    if (first) setActiveTemplate(first.id);
  }, [ready, active, category, state.templates, setActiveTemplate]);

  if (!ready || !active) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  const layout: CertificateLayoutVariant =
    active.layoutVariant || "parchment";
  const idLevel =
    active.rail === "ID_CARD" ? idCardSealLevelForCategory(category) : null;
  const useGovSymbol =
    active.rail === "ID_CARD"
      ? !idLevel
      : active.symbolFamily === "GOVERNMENT";
  const symbol = useGovSymbol ? (
      <VerificationSymbol
        family="GOVERNMENT"
        value={`tpl:${active.id}`}
        size="sm"
        mode="print"
      />
    ) : (
      <VerificationSymbol
        family="EDUCATION"
        level={idLevel ?? active.educationLevel ?? "UNIVERSITY"}
        value={`tpl:${active.id}`}
        size="sm"
        mode="print"
      />
    );

  return (
    <PageFrame>
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">
          Verification designers
        </h1>
        <p className="text-[14px] text-on-surface-variant mt-1 max-w-2xl">
          Templates for your signed-up service line only ({caps.label}). Other
          categories are hidden — not shown.
        </p>
        <p className="mt-2 inline-flex rounded-full bg-[#f0fdfa] px-3 py-1 text-[11px] font-bold text-[#0f766e]">
          Service · {caps.label}
        </p>
        <p className="mt-1 text-[12px] text-on-surface-variant max-w-xl">
          {caps.hint}
        </p>
        <Link
          href="/institution/verify-settings"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#0f766e]/40 bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#0f766e] hover:bg-[#f0fdfa]"
        >
          <Icon name="tune" size={14} />
          Customise verification page (certificate &amp; ID card)
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {state.templates
          .filter((t) => templateAllowedForCategory(t, category))
          .map((t) => {
            const selected = t.id === active.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.name}
                onClick={() => setActiveTemplate(t.id)}
                className={`h-10 px-4 rounded-full text-[13px] font-semibold border ${
                  selected
                    ? "bg-[#0f766e] text-white border-[#0f766e]"
                    : "bg-white text-on-surface border-outline-variant/50 hover:bg-gray-50"
                }`}
              >
                {t.name}
              </button>
            );
          })}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <section className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-4">
          <label className="block">
            <span className="text-[12px] font-bold">Template name</span>
            <input
              value={active.name}
              disabled={!templateAllowedForCategory(active, category)}
              onChange={(e) =>
                updateTemplate(active.id, { name: e.target.value })
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e] disabled:opacity-50"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Accent color</span>
            <div className="mt-1 flex gap-2">
              <input
                type="color"
                value={active.accent}
                disabled={!templateAllowedForCategory(active, category)}
                onChange={(e) =>
                  updateTemplate(active.id, { accent: e.target.value })
                }
                className="h-11 w-14 rounded-lg border border-outline-variant/50 disabled:opacity-50"
              />
              <input
                value={active.accent}
                disabled={!templateAllowedForCategory(active, category)}
                onChange={(e) =>
                  updateTemplate(active.id, { accent: e.target.value })
                }
                className="flex-1 h-11 rounded-xl border border-outline-variant/60 px-3 font-audit-mono text-[13px] outline-none disabled:opacity-50"
              />
            </div>
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Seal label</span>
            <input
              value={active.sealLabel}
              disabled={!templateAllowedForCategory(active, category)}
              onChange={(e) =>
                updateTemplate(active.id, { sealLabel: e.target.value })
              }
              className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e] disabled:opacity-50"
            />
          </label>

          <div>
            <p className="text-[12px] font-bold mb-2">Design variation</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["parchment", "Parchment sheet"],
                  ["verify_card", "Verify card"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  disabled={!templateAllowedForCategory(active, category)}
                  onClick={() =>
                    updateTemplate(active.id, { layoutVariant: id })
                  }
                  className={`rounded-xl border px-3 py-3 text-left text-[13px] font-semibold disabled:opacity-50 ${
                    layout === id
                      ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                      : "border-outline-variant/50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-on-surface-variant">
              Verify card matches the digital verification certificate layout
              (status badge · shield QR · STATUS: VALID).
            </p>
          </div>

          <div>
            <p className="text-[12px] font-bold mb-2">Mapped fields</p>
            <ul className="space-y-2">
              {active.fields.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2 text-[13px]"
                >
                  <span className="font-semibold">{f.label}</span>
                  <span className="font-audit-mono text-[11px] text-secondary">
                    {f.source}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            disabled={!templateAllowedForCategory(active, category)}
            onClick={() => setToast("Template saved to demo ledger")}
            className="h-11 px-4 rounded-xl bg-[#0f766e] text-white text-[14px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Icon name="save" size={18} />
            Save template
          </button>
        </section>

        <section
          className="rounded-xl border shadow-sm p-6 min-h-[360px] relative overflow-hidden"
          style={{
            background:
              layout === "verify_card"
                ? "#f8fafc"
                : `linear-gradient(160deg, ${active.accent}14, #fff 45%)`,
            borderColor: `${active.accent}33`,
          }}
        >
          {active.rail === "ID_CARD" ? (
            <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl border-2 border-[#0f766e] bg-white shadow-sm">
              <div className="flex items-center justify-between bg-[#0f766e] px-4 py-3 text-white">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-teal-100">
                    LegitScan authenticated ID
                  </p>
                  <p className="text-[14px] font-extrabold">{state.tenantName}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  VALID
                </span>
              </div>
              <div className="grid grid-cols-[72px_1fr_96px] gap-3 px-4 py-4">
                <div className="h-[88px] rounded-lg border border-gray-200 bg-gray-100 text-center text-[10px] font-semibold text-gray-400 flex items-center justify-center">
                  Portrait
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Card holder
                  </p>
                  <p className="text-[16px] font-extrabold">Alawode Oluyemi</p>
                  <p className="mt-1 text-[12px] font-semibold text-[#0f766e]">
                    Staff identity card
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-gray-500">
                    ID · 180407044
                  </p>
                </div>
                <div className="flex items-center justify-center">{symbol}</div>
              </div>
            </div>
          ) : layout === "verify_card" ? (
            <VerifyCardPreview
              tenantName={state.tenantName}
              accent={active.accent}
              title={
                active.educationLevel === "SECONDARY"
                  ? "WAEC Senior School Certificate"
                  : active.rail === "PRODUCT"
                    ? "Batch authenticity"
                    : "B.Sc. Computer Science"
              }
              holder={
                active.rail === "PRODUCT"
                  ? "Quality Desk"
                  : "Alawode Oluyemi"
              }
              classification={
                active.educationLevel === "SECONDARY"
                  ? "6 Distinctions"
                  : "Upper Credit"
              }
              reference={
                active.rail === "PRODUCT"
                  ? "BATCH-NBC-2026-0312"
                  : "180407044"
              }
              sealLabel={active.sealLabel}
              symbol={symbol}
            />
          ) : (
            <>
              <div
                className="h-1.5 w-full rounded-full mb-6"
                style={{ background: active.accent }}
              />
              <p
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: active.accent }}
              >
                {state.tenantName}
              </p>
              <h2 className="mt-3 text-[22px] font-extrabold text-on-surface">
                Preview parchment
              </h2>
              <p className="mt-6 text-[14px] text-on-surface-variant">
                This certifies that
              </p>
              <p className="mt-1 text-[20px] font-bold">Babatunde A. Emmanuel</p>
              <p className="mt-4 text-[14px] text-on-surface-variant">
                has been awarded
              </p>
              <p
                className="mt-1 text-[18px] font-semibold"
                style={{ color: active.accent }}
              >
                {active.name}
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center gap-4">
                {symbol}
                <div>
                  <p className="text-[13px] font-bold">{active.sealLabel}</p>
                  <p className="text-[11px] text-on-surface-variant font-audit-mono">
                    {state.chainId}
                  </p>
                  <p className="mt-1 text-[11px] text-on-surface-variant">
                    Print-safe QR (ECL H, quiet zone, mark clear of modules)
                  </p>
                  {sampleCredentialId ? (
                    <Link
                      href={`/print/certificate/${sampleCredentialId}`}
                      className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-[#0f766e]"
                    >
                      <Icon name="print" size={14} />
                      Open A4 print / PDF layout
                    </Link>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
