"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/marketing/Icon";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import {
  EDUCATION_LEVEL_LIST,
  EDUCATION_LEVELS,
  symbolFamilyFor,
  type EducationLevel,
} from "@/lib/authenticity/symbols";
import { useAuth } from "@/lib/auth-context";
import { useInstitutionStore } from "@/lib/institution/store";
import {
  capabilitiesForCategory,
  educationLevelAllowedForCategory,
  idCardSectorAllowedForCategory,
  inferIssuerCategory,
  normalizeRail,
} from "@/lib/institution/issuer-category";
import type { AssetRail, IdCardSector } from "@/lib/institution/types";
import { MediaUploadField } from "./MediaUploadField";
import { PageFrame, Toast } from "./ui";

const STEPS = ["Recipient", "Credential", "Review"] as const;

const FAMILY_OPTIONS: { rail: AssetRail; label: string; hint: string }[] = [
  {
    rail: "EDUCATION",
    label: "Educational",
    hint: "Primary · secondary · university · professional",
  },
  {
    rail: "GOVERNMENT",
    label: "Government",
    hint: "Agencies · registry certificates",
  },
  {
    rail: "MEDICAL",
    label: "Medical",
    hint: "Medical reports authentication",
  },
  {
    rail: "ID_CARD",
    label: "ID card QR-code",
    hint: "Staff / student identity cards",
  },
  {
    rail: "PRODUCT",
    label: "Manufacturing",
    hint: "Product authentication",
  },
];

function sealLabel(
  rail: AssetRail,
  educationLevel: EducationLevel,
  idCardSector: IdCardSector,
) {
  if (rail === "GOVERNMENT") return "Government official seal";
  if (rail === "ID_CARD") {
    return idCardSector === "BUSINESS"
      ? "Business identity · official seal"
      : "Education identity · official seal";
  }
  if (rail === "MEDICAL" || rail === "WEDDING") {
    return "Medical report · official seal";
  }
  if (rail === "PRODUCT") return "Manufacturing · product QR mark";
  return `${EDUCATION_LEVELS[educationLevel].label} · ${EDUCATION_LEVELS[educationLevel].shortLabel.toLowerCase()} mark`;
}

export function IssueView() {
  const router = useRouter();
  const { user } = useAuth();
  const { issueCredential, ready, state } = useInstitutionStore();
  const category = inferIssuerCategory({
    email: user?.email,
    tenantName: state.tenantName,
    explicit: user?.issuerCategory,
  });
  const caps = capabilitiesForCategory(category);
  const [step, setStep] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const defaultRail =
    (caps.rails === "ALL" ? "EDUCATION" : caps.rails[0]) || "EDUCATION";
  const defaultLevel =
    (caps.educationLevels === "ALL"
      ? "UNIVERSITY"
      : caps.educationLevels[0]) || "UNIVERSITY";
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    matricNumber: "",
    program: "",
    graduationYear: 2026,
    title: "",
    classification: "First Class Honours",
    rail: defaultRail as AssetRail,
    educationLevel: defaultLevel as EducationLevel,
    idCardSector: (caps.idCardSectors === "ALL" ||
    caps.idCardSectors[0] === "EDUCATION"
      ? "EDUCATION"
      : "BUSINESS") as IdCardSector,
    photoUrl: "",
    imageUrl: "",
    batchCode: "",
    validityEnabled: false,
    expiresAt: "",
    renewalReminderEnabled: true,
    recipientPasscode: "",
  });
  const [issuedPasscode, setIssuedPasscode] = useState<string | null>(null);
  const [issuedId, setIssuedId] = useState<string | null>(null);

  const levelMeta = EDUCATION_LEVELS[form.educationLevel];
  const symbolFamily = symbolFamilyFor(form.rail);

  const previewValue = useMemo(
    () =>
      form.matricNumber
        ? `did:legitscan:preview:${form.matricNumber}`
        : `did:legitscan:preview:${form.rail.toLowerCase()}`,
    [form.matricNumber, form.rail],
  );

  // Lock rail / education level / ID sector to the issuer's category.
  useEffect(() => {
    setForm((f) => {
      const next = { ...f };
      let changed = false;

      if (caps.rails !== "ALL" && caps.rails.length > 0) {
        if (!caps.rails.includes(normalizeRail(f.rail))) {
          next.rail = caps.rails[0];
          changed = true;
        }
      }

      if (
        caps.educationLevels !== "ALL" &&
        caps.educationLevels.length > 0 &&
        !caps.educationLevels.includes(f.educationLevel)
      ) {
        next.educationLevel = caps.educationLevels[0];
        changed = true;
      }

      if (
        caps.idCardSectors !== "ALL" &&
        caps.idCardSectors.length > 0 &&
        !caps.idCardSectors.includes(f.idCardSector)
      ) {
        next.idCardSector = caps.idCardSectors[0];
        changed = true;
      }

      return changed ? next : f;
    });
  }, [caps]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function next(e?: FormEvent) {
    e?.preventDefault();
    if (step < STEPS.length - 1) setStep((s) => s + 1);
  }

  function back() {
    setStep((s) => Math.max(0, s - 1));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const issued = await issueCredential({
        fullName: form.fullName,
        email: form.email,
        matricNumber: form.matricNumber,
        program: form.program || form.title,
        graduationYear: Number(form.graduationYear) || new Date().getFullYear(),
        title: form.title || form.program || levelMeta.exampleTitle,
        classification: form.classification,
        rail: form.rail,
        educationLevel: form.rail === "EDUCATION" ? form.educationLevel : null,
        idCardSector: form.rail === "ID_CARD" ? form.idCardSector : null,
        photoUrl: form.photoUrl.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        batchCode:
          form.rail === "PRODUCT"
            ? form.batchCode.trim() || form.matricNumber
            : null,
        validityEnabled: form.validityEnabled,
        expiresAt: form.validityEnabled ? form.expiresAt || null : null,
        renewalReminderEnabled:
          form.validityEnabled && form.renewalReminderEnabled,
        recipientPasscode: form.recipientPasscode.trim() || null,
      });
      setIssuedId(issued.id);
      setIssuedPasscode(issued.recipientPasscode);
      setToast(`${sealLabel(form.rail, form.educationLevel, form.idCardSector)} sealed`);
      setBusy(false);
    } catch {
      setBusy(false);
      setToast("Issue failed — try again");
    }
  }

  if (!ready) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      {issuedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
              Credential sealed
            </p>
            <h2 className="text-[1.25rem] font-extrabold text-gray-950">
              Give this passcode to the recipient
            </h2>
            <p className="text-[14px] text-gray-600">
              The QR proves authenticity only. Full personal details unlock with
              this private passcode — do not print it on the certificate face.
            </p>
            {issuedPasscode ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center font-mono text-[1.75rem] font-extrabold tracking-[0.2em] text-emerald-950">
                {issuedPasscode}
              </p>
            ) : (
              <p className="text-[13px] text-amber-800">
                Passcode was emailed to the recipient when an email was
                provided.
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                className="h-11 flex-1 rounded-xl bg-[#0f766e] text-white text-[14px] font-semibold"
                onClick={() => router.push(`/institution/credentials/${issuedId}`)}
              >
                Open credential
              </button>
              <button
                type="button"
                className="h-11 flex-1 rounded-xl border border-gray-200 text-[14px] font-semibold"
                onClick={() => {
                  if (issuedPasscode && navigator.clipboard) {
                    void navigator.clipboard.writeText(issuedPasscode);
                    setToast("Passcode copied");
                  }
                }}
              >
                Copy passcode
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <Link
            href="/institution/dashboard"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0f766e]"
          >
            <Icon name="arrow_back" size={16} />
            Dashboard
          </Link>
          <h1 className="mt-2 text-[28px] font-bold tracking-tight text-on-surface">
            Issue authenticated credential
          </h1>
          <p className="text-[14px] text-on-surface-variant max-w-xl">
            Your service line is first. ID card QR-code is the second option on
            every issue desk, so staff and student cards stay distinct from
            certificates.
          </p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={`px-3 py-1.5 rounded-full text-[12px] font-bold ${
              i === step
                ? "bg-[#0f766e] text-white"
                : i < step
                  ? "bg-[#ccfbf1] text-[#0f766e]"
                  : "bg-surface-container-low text-on-surface-variant"
            }`}
          >
            {i + 1}. {label}
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_240px] gap-6 items-start">
        <form
          onSubmit={step === 2 ? submit : next}
          className="rounded-xl bg-white border border-outline-variant/30 shadow-sm p-6 max-w-2xl space-y-4"
        >
          {step === 0 && (
            <>
              <label className="block">
                <span className="text-[12px] font-bold">
                  {(form.rail === "MEDICAL" || form.rail === "WEDDING")
                    ? "Patient / subject"
                    : form.rail === "PRODUCT"
                      ? "Manufacturer / brand desk"
                      : "Full name"}
                </span>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => update("fullName", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">Email</span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">
                  {form.rail === "PRODUCT"
                    ? "Batch / serial reference"
                    : (form.rail === "MEDICAL" || form.rail === "WEDDING")
                      ? "Report / file number"
                      : form.rail === "ID_CARD"
                        ? "ID / staff / matric number"
                        : "Reference ID (matric / candidate / file no.)"}
                </span>
                <input
                  required
                  value={form.matricNumber}
                  onChange={(e) => update("matricNumber", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">Year</span>
                <input
                  required
                  type="number"
                  value={form.graduationYear}
                  onChange={(e) =>
                    update("graduationYear", Number(e.target.value))
                  }
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <p className="text-[12px] font-bold mb-2">
                  Document family{" "}
                  <span className="font-medium text-gray-500">
                    · scoped to {caps.label}
                  </span>
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {(caps.rails === "ALL"
                    ? ([
                        "EDUCATION",
                        "ID_CARD",
                        "GOVERNMENT",
                        "MEDICAL",
                        "PRODUCT",
                      ] as AssetRail[])
                    : caps.rails
                  )
                    .map((rail) => FAMILY_OPTIONS.find((opt) => opt.rail === rail))
                    .filter((opt): opt is (typeof FAMILY_OPTIONS)[number] =>
                      Boolean(opt),
                    )
                    .map(({ rail, label, hint }) => {
                    const allowed = true;
                    return (
                      <button
                        key={rail}
                        type="button"
                        disabled={!allowed}
                        title={
                          allowed
                            ? label
                            : `Disabled for ${caps.label} issuers`
                        }
                        onClick={() => {
                          if (!allowed) return;
                          update("rail", rail);
                          if (
                            (rail === "MEDICAL" || rail === "WEDDING") &&
                            !form.title
                          ) {
                            update("title", "Medical report");
                            update("classification", "Authenticated · Valid");
                          }
                          if (rail === "PRODUCT" && !form.title) {
                            update("title", "Manufacturing batch credential");
                            update("classification", "Released · Traceable");
                          }
                          if (rail === "ID_CARD") {
                            if (!form.title) {
                              update("title", "Staff identity card");
                              update("classification", "Active");
                            }
                            if (
                              caps.idCardSectors !== "ALL" &&
                              caps.idCardSectors[0]
                            ) {
                              update("idCardSector", caps.idCardSectors[0]);
                            }
                          }
                        }}
                        className={`rounded-xl border px-3 py-3 text-left text-[13px] font-semibold transition-colors ${
                          !allowed
                            ? "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed opacity-60"
                            : form.rail === rail
                              ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                              : "border-outline-variant/50 hover:bg-gray-50"
                        }`}
                      >
                        {label}
                        {!allowed ? " · locked" : ""}
                        <span className="mt-0.5 block text-[11px] font-medium text-gray-500">
                          {hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {form.rail === "EDUCATION" && (
                <div>
                  <p className="text-[12px] font-bold mb-2">
                    Education level · QR mark colour{" "}
                    {caps.educationLevels !== "ALL" && (
                      <span className="font-medium text-gray-500">
                        · locked to {caps.label}
                      </span>
                    )}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {EDUCATION_LEVEL_LIST.map((lvl) => {
                      const allowed = educationLevelAllowedForCategory(
                        lvl.id,
                        category,
                      );
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          disabled={!allowed}
                          title={
                            allowed
                              ? lvl.label
                              : `Disabled for ${caps.label} issuers`
                          }
                          onClick={() => {
                            if (!allowed) return;
                            update("educationLevel", lvl.id);
                            if (!form.title) update("title", lvl.exampleTitle);
                          }}
                          className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                            !allowed
                              ? "border-gray-200 bg-gray-50 text-gray-400 opacity-60 cursor-not-allowed"
                              : form.educationLevel === lvl.id
                                ? "border-current bg-white shadow-sm"
                                : "border-outline-variant/50 hover:bg-gray-50"
                          }`}
                          style={
                            allowed && form.educationLevel === lvl.id
                              ? {
                                  borderColor: lvl.markColor,
                                  color: lvl.markColorDark,
                                }
                              : undefined
                          }
                        >
                          <span className="flex items-center gap-2 text-[13px] font-bold">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{
                                backgroundColor: allowed
                                  ? lvl.markColor
                                  : "#d1d5db",
                              }}
                            />
                            {lvl.label}
                            {!allowed ? " · locked" : ""}
                          </span>
                          <span className="mt-1 block text-[11px] font-medium text-gray-500">
                            {lvl.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {form.rail === "ID_CARD" && (
                <div>
                  <p className="text-[12px] font-bold mb-2">
                    ID card sector{" "}
                    {caps.idCardSectors !== "ALL" && (
                      <span className="font-medium text-gray-500">
                        · locked to {caps.label}
                      </span>
                    )}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {(
                      [
                        ["EDUCATION", "Education ID"],
                        ["BUSINESS", "Business / staff ID"],
                      ] as const
                    ).map(([sector, label]) => {
                      const allowed = idCardSectorAllowedForCategory(
                        sector,
                        category,
                      );
                      return (
                        <button
                          key={sector}
                          type="button"
                          disabled={!allowed}
                          title={
                            allowed
                              ? label
                              : `Disabled for ${caps.label} issuers`
                          }
                          onClick={() => {
                            if (!allowed) return;
                            update("idCardSector", sector);
                          }}
                          className={`rounded-xl border px-3 py-3 text-left text-[13px] font-semibold transition-colors ${
                            !allowed
                              ? "border-gray-200 bg-gray-50 text-gray-400 opacity-60 cursor-not-allowed"
                              : form.idCardSector === sector
                                ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                                : "border-outline-variant/50 hover:bg-gray-50"
                          }`}
                        >
                          {label}
                          {!allowed ? " · locked" : ""}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4">
                    <MediaUploadField
                      label="Portrait photo (optional)"
                      kind="photo"
                      value={form.photoUrl}
                      onChange={(url) => update("photoUrl", url)}
                      hint="JPEG / PNG / WebP · max 5 MB · stored in LegitScan media"
                    />
                  </div>
                </div>
              )}

              {(form.rail === "EDUCATION" || form.rail === "GOVERNMENT") && (
                <MediaUploadField
                  label={
                    form.rail === "GOVERNMENT"
                      ? "Document / seal image (optional)"
                      : "Recipient portrait (optional)"
                  }
                  kind="photo"
                  value={form.photoUrl}
                  onChange={(url) => update("photoUrl", url)}
                  hint="JPEG / PNG / WebP · max 5 MB · shown after verify unlock"
                />
              )}

              {(form.rail === "MEDICAL" || form.rail === "WEDDING") && (
                <MediaUploadField
                  label="Report image (optional)"
                  kind="wedding"
                  value={form.imageUrl}
                  onChange={(url) => update("imageUrl", url)}
                  hint="JPEG / PNG / WebP · max 5 MB · stored in LegitScan media"
                />
              )}

              {form.rail === "PRODUCT" && (
                <>
                  <label className="block">
                    <span className="text-[12px] font-bold">
                      Batch code (printed on pack)
                    </span>
                    <input
                      value={form.batchCode}
                      onChange={(e) => update("batchCode", e.target.value)}
                      placeholder={form.matricNumber || "BATCH-…"}
                      className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                    />
                  </label>
                  <MediaUploadField
                    label="Product / pack image (optional)"
                    kind="product"
                    value={form.imageUrl}
                    onChange={(url) => update("imageUrl", url)}
                    hint="JPEG / PNG / WebP · max 5 MB · stored in LegitScan media"
                  />
                </>
              )}

              <label className="block">
                <span className="text-[12px] font-bold">
                  {form.rail === "GOVERNMENT"
                    ? "Document / program"
                    : form.rail === "PRODUCT"
                      ? "Product line"
                      : (form.rail === "MEDICAL" || form.rail === "WEDDING")
                        ? "Report type"
                        : "Program / award"}
                </span>
                <input
                  required
                  value={form.program}
                  onChange={(e) => update("program", e.target.value)}
                  placeholder={
                    form.rail === "GOVERNMENT"
                      ? "Building Plan Approval"
                      : form.rail === "PRODUCT"
                        ? "Beverage · 50cl"
                        : (form.rail === "MEDICAL" || form.rail === "WEDDING")
                          ? "Lab / clinical report"
                          : levelMeta.exampleTitle
                  }
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">Credential title</span>
                <input
                  required
                  value={form.title}
                  onChange={(e) => update("title", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">
                  Classification / status
                </span>
                <input
                  value={form.classification}
                  onChange={(e) => update("classification", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>

              <label className="block">
                <span className="text-[12px] font-bold">
                  Recipient verify passcode (optional)
                </span>
                <input
                  value={form.recipientPasscode}
                  onChange={(e) => update("recipientPasscode", e.target.value)}
                  placeholder="Leave blank to auto-generate a 5-digit PIN"
                  autoComplete="off"
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 font-mono outline-none focus:border-[#0f766e]"
                />
                <span className="mt-1 block text-[11px] text-on-surface-variant">
                  Given privately to the holder — not printed in the QR. Scanners
                  see authenticity status only until this PIN (or a purchased
                  verifier access code) is entered.
                </span>
              </label>

              <div className="rounded-xl border border-outline-variant/40 p-4 space-y-3 bg-surface-container-low/40">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-bold">QR validity period</p>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Enable for renewable documents (e.g. government licences).
                      Leave off when there is no renewal term.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[12px] font-semibold shrink-0">
                    <input
                      type="checkbox"
                      checked={form.validityEnabled}
                      onChange={(e) =>
                        update("validityEnabled", e.target.checked)
                      }
                    />
                    Enable
                  </label>
                </div>
                {form.validityEnabled && (
                  <>
                    <label className="block">
                      <span className="text-[12px] font-bold">Valid until</span>
                      <input
                        required={form.validityEnabled}
                        type="date"
                        value={form.expiresAt}
                        onChange={(e) => update("expiresAt", e.target.value)}
                        className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                      />
                    </label>
                    <label className="flex items-start gap-2 text-[12px]">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={form.renewalReminderEnabled}
                        onChange={(e) =>
                          update("renewalReminderEnabled", e.target.checked)
                        }
                      />
                      <span>
                        <span className="font-semibold block">
                          Email renewal reminders
                        </span>
                        <span className="text-on-surface-variant">
                          Auto-email the holder before expiry and when status
                          becomes EXPIRED (uses recipient email).
                        </span>
                      </span>
                    </label>
                  </>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <div className="rounded-xl bg-surface-container-low p-4 space-y-2 text-[14px]">
              <p>
                <span className="text-on-surface-variant">Recipient:</span>{" "}
                <strong>{form.fullName}</strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Reference:</span>{" "}
                <strong className="font-audit-mono">{form.matricNumber}</strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Title:</span>{" "}
                <strong>{form.title || form.program}</strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Family:</span>{" "}
                <strong>
                  {FAMILY_OPTIONS.find((f) => f.rail === form.rail)?.label}
                </strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Symbol:</span>{" "}
                <strong>
                  {sealLabel(form.rail, form.educationLevel, form.idCardSector)}
                </strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Validity:</span>{" "}
                <strong>
                  {form.validityEnabled && form.expiresAt
                    ? `Until ${form.expiresAt}${
                        form.renewalReminderEnabled
                          ? " · renewal emails on"
                          : ""
                      }`
                    : "No renewal term (disabled)"}
                </strong>
              </p>
              <p>
                <span className="text-on-surface-variant">Verify passcode:</span>{" "}
                <strong className="font-audit-mono">
                  {form.recipientPasscode.trim() || "Auto-generate on seal"}
                </strong>
              </p>
              {(form.photoUrl || form.imageUrl) && (
                <p>
                  <span className="text-on-surface-variant">Image:</span>{" "}
                  <strong>Attached</strong>
                </p>
              )}
              {form.rail === "PRODUCT" && (
                <p>
                  <span className="text-on-surface-variant">Batch:</span>{" "}
                  <strong className="font-audit-mono">
                    {form.batchCode || form.matricNumber}
                  </strong>
                </p>
              )}
              <p className="text-[12px] text-on-surface-variant pt-2">
                Sealing assigns a unique QR verification symbol so anyone can
                confirm authenticity without calling the issuer. After issue,
                open the credential detail and scan that QR with a phone camera
                — designer previews are not live records.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={back}
              disabled={step === 0 || busy}
              className="h-11 px-4 rounded-xl border border-outline-variant/50 text-[14px] font-semibold disabled:opacity-40"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-5 rounded-xl bg-[#0f766e] text-white text-[14px] font-semibold hover:bg-[#0d9488] disabled:opacity-60"
            >
              {step === 2 ? (busy ? "Sealing…" : "Seal & issue") : "Continue"}
            </button>
          </div>
        </form>

        <aside className="rounded-2xl border border-outline-variant/30 bg-white p-4 shadow-sm flex flex-col items-center text-center sticky top-24">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-3">
            Unique verification symbol
          </p>
          {symbolFamily === "GOVERNMENT" ? (
            <VerificationSymbol
              family="GOVERNMENT"
              value={previewValue}
              size="md"
              showLegend
            />
          ) : (
            <VerificationSymbol
              family="EDUCATION"
              level={
                form.rail === "PRODUCT" ? "PROFESSIONAL" : form.educationLevel
              }
              value={previewValue}
              size="md"
              showLegend
            />
          )}
        </aside>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
