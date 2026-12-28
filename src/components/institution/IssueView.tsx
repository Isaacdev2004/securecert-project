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
import {
  IssueRejectedError,
  useInstitutionStore,
} from "@/lib/institution/store";
import {
  capabilitiesForCategory,
  educationLevelAllowedForCategory,
  idCardSealLevelForCategory,
  idCardSectorAllowedForCategory,
  inferIssuerCategory,
  normalizeRail,
} from "@/lib/institution/issuer-category";
import type { AssetRail, IdCardSector } from "@/lib/institution/types";
import type { VerifyPublicFieldKey } from "@/lib/authenticity/verify-public-fields";
import { MediaUploadField } from "./MediaUploadField";
import { PageFrame, Toast } from "./ui";

const STEPS = ["Category", "Details", "Review"] as const;

type FieldPrefs = Partial<Record<VerifyPublicFieldKey, boolean>>;

const FAMILY_OPTIONS: { rail: AssetRail; label: string; hint: string }[] = [
  {
    rail: "ID_CARD",
    label: "ID Card",
    hint: "Staff / student identity cards — ID card fields only",
  },
  {
    rail: "EDUCATION",
    label: "Educational",
    hint: "Primary · secondary · university · professional certificates",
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
    rail: "PRODUCT",
    label: "Manufacturing",
    hint: "Product authentication",
  },
];

function sealLabel(
  rail: AssetRail,
  educationLevel: EducationLevel,
  idCardSector: IdCardSector,
  idCardLevel?: EducationLevel | null,
) {
  if (rail === "GOVERNMENT") return "Government official seal";
  if (rail === "ID_CARD") {
    if (idCardLevel) {
      return `ID card · ${EDUCATION_LEVELS[idCardLevel].label} seal (matches certificates)`;
    }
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
  const [issuedEmail, setIssuedEmail] = useState("");
  const [issuedEmailStatus, setIssuedEmailStatus] = useState<string>("none");
  const [picked, setPicked] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<{
    certificate: FieldPrefs;
    id_card: FieldPrefs;
  } | null>(null);

  // The issuer's verification-page template decides which optional fields
  // are collected for each kind of credential.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/institution/verify-settings");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.ok) {
          setPrefs({
            certificate: data.fields || {},
            id_card: data.idCardFields || {},
          });
        }
      } catch {
        /* keep all fields on */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isIdCard = form.rail === "ID_CARD";
  const show = (key: VerifyPublicFieldKey) =>
    (isIdCard ? prefs?.id_card : prefs?.certificate)?.[key] !== false;

  // ID cards wear the same seal as the certificates of that service line.
  const idCardLevel: EducationLevel | null = isIdCard
    ? form.idCardSector === "EDUCATION"
      ? (idCardSealLevelForCategory(category, form.educationLevel) ??
        form.educationLevel)
      : idCardSealLevelForCategory(category)
    : null;

  const levelMeta = EDUCATION_LEVELS[form.educationLevel];
  const symbolFamily = isIdCard
    ? idCardLevel
      ? "EDUCATION"
      : "GOVERNMENT"
    : symbolFamilyFor(form.rail);
  const showLevelPicker =
    form.rail === "EDUCATION" ||
    (isIdCard && form.idCardSector === "EDUCATION");
  const allowedSectors = (["EDUCATION", "BUSINESS"] as const).filter((s) =>
    idCardSectorAllowedForCategory(s, category),
  );

  const categoryRails = useMemo<AssetRail[]>(() => {
    const all: AssetRail[] =
      caps.rails === "ALL"
        ? ["ID_CARD", "EDUCATION", "GOVERNMENT", "MEDICAL", "PRODUCT"]
        : [...caps.rails];
    return all.sort(
      (a, b) => (a === "ID_CARD" ? -1 : 0) - (b === "ID_CARD" ? -1 : 0),
    );
  }, [caps.rails]);

  // Issuers with one option (e.g. Business → ID card) skip the choice.
  useEffect(() => {
    if (categoryRails.length === 1 && !picked) {
      setForm((f) => ({ ...f, rail: categoryRails[0] }));
      setPicked(true);
    }
  }, [categoryRails, picked]);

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

  function pickRail(rail: AssetRail) {
    setPicked(true);
    setForm((f) => {
      const n = { ...f, rail };
      if (rail === "ID_CARD") {
        n.title = f.title || "Staff identity card";
        n.classification = f.classification || "Active";
        if (caps.idCardSectors !== "ALL" && caps.idCardSectors[0]) {
          n.idCardSector = caps.idCardSectors[0];
        }
      } else if (rail === "MEDICAL" || rail === "WEDDING") {
        n.title = f.title || "Medical report";
        n.classification = "Authenticated · Valid";
      } else if (rail === "PRODUCT") {
        n.title = f.title || "Manufacturing batch credential";
        n.classification = "Released · Traceable";
      }
      return n;
    });
  }

  function localEmailConflict(): string | null {
    const email = form.email.trim().toLowerCase();
    if (!email || email.endsWith("@issuer.local")) return null;
    const kind =
      form.rail === "ID_CARD"
        ? "ID_CARD"
        : form.rail === "PRODUCT"
          ? null
          : "CERTIFICATE";
    if (!kind) return null;
    const byId = new Map(state.recipients.map((r) => [r.id, r]));
    const hit = state.credentials.find((c) => {
      if (c.status === "REVOKED") return false;
      const rec = byId.get(c.recipientId);
      if (rec?.email.trim().toLowerCase() !== email) return false;
      const cKind =
        c.rail === "ID_CARD"
          ? "ID_CARD"
          : c.rail === "PRODUCT"
            ? null
            : "CERTIFICATE";
      return cKind === kind;
    });
    if (!hit) return null;
    return kind === "ID_CARD"
      ? `${email} already has an active ID card with this issuer. Only one ID card is allowed per email — revoke the existing card first or use a different email.`
      : `${email} already has an active certificate with this issuer. Only one certificate is allowed per email — revoke the existing one first or use a different email.`;
  }

  async function next(e?: FormEvent) {
    e?.preventDefault();
    if (step === 0 && !picked) {
      setToast("Choose ID Card or a certificate category to continue");
      return;
    }
    if (step === 1) {
      const local = localEmailConflict();
      if (local) {
        setEmailError(local);
        setToast(local);
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/credentials/holder-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: form.email.trim(),
            family: form.rail,
            rail: form.rail,
            matricNumber:
              form.matricNumber.trim() || `__check_${Date.now()}`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (data?.conflict) {
          const msg =
            String(data.error || "") ||
            "This email already has a record with this issuer.";
          setEmailError(msg);
          setToast(msg);
          return;
        }
      } catch {
        /* roster check already ran locally */
      } finally {
        setBusy(false);
      }
      setEmailError(null);
    }
    if (step < STEPS.length - 1) setStep((s) => s + 1);
  }

  function resetIssue() {
    setIssuedId(null);
    setIssuedPasscode(null);
    setIssuedEmail("");
    setIssuedEmailStatus("none");
    setForm((f) => ({
      ...f,
      fullName: "",
      email: "",
      matricNumber: "",
      program: "",
      title: "",
      classification: f.rail === "EDUCATION" ? "First Class Honours" : "",
      photoUrl: "",
      imageUrl: "",
      batchCode: "",
      validityEnabled: false,
      expiresAt: "",
      recipientPasscode: "",
    }));
    setStep(0);
    setPicked(categoryRails.length === 1);
  }

  // Escape closes the passcode popup.
  useEffect(() => {
    if (!issuedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") resetIssue();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issuedId]);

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
        graduationYear:
          form.rail === "EDUCATION"
            ? Number(form.graduationYear) || new Date().getFullYear()
            : new Date().getFullYear(),
        title:
          form.title ||
          form.program ||
          (isIdCard ? "Identity card" : levelMeta.exampleTitle),
        classification: form.classification,
        rail: form.rail,
        educationLevel:
          form.rail === "EDUCATION"
            ? form.educationLevel
            : isIdCard
              ? idCardLevel
              : null,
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
      setIssuedEmail(form.email.trim());
      setIssuedEmailStatus(issued.emailStatus);
      setToast(
        isIdCard ? "ID card sealed" : "Credential sealed",
      );
      setBusy(false);
    } catch (err) {
      setBusy(false);
      if (err instanceof IssueRejectedError) {
        setToast(err.message);
        setStep(1);
      } else {
        setToast("Issue failed — try again");
      }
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetIssue();
          }}
        >
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <button
              type="button"
              aria-label="Close"
              onClick={resetIssue}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
            >
              <Icon name="close" size={20} />
            </button>
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#0f766e]">
              {isIdCard ? "ID card sealed" : "Credential sealed"}
            </p>
            <h2 className="pr-8 text-[1.25rem] font-extrabold text-gray-950">
              Give this passcode to the holder
            </h2>
            <p className="text-[14px] text-gray-600">
              The QR proves authenticity only. Full personal details unlock with
              this private passcode — do not print it on the face of the
              document.
            </p>
            {issuedPasscode ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center font-mono text-[1.75rem] font-extrabold tracking-[0.2em] text-emerald-950">
                {issuedPasscode}
              </p>
            ) : (
              <p className="text-[13px] text-amber-800">
                The passcode you set was applied. It is not shown again.
              </p>
            )}
            {issuedEmailStatus === "sent" && (
              <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-900">
                <Icon name="mark_email_read" size={18} />
                Passcode emailed to {issuedEmail}
              </p>
            )}
            {issuedEmailStatus === "skipped" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                Email delivery is not configured on this server, so nothing was
                sent to {issuedEmail}. Copy the passcode and give it to the
                holder.
              </p>
            )}
            {issuedEmailStatus === "failed" && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800">
                We could not email {issuedEmail}. Copy the passcode and give it
                to the holder.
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
            <button
              type="button"
              className="h-11 w-full rounded-xl border border-[#0f766e]/40 text-[14px] font-semibold text-[#0f766e] hover:bg-[#f0fdfa]"
              onClick={resetIssue}
            >
              Done — issue another
            </button>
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
            Choose ID Card or your certificate category first. Each one only
            asks for the fields that belong to it.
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
            <div>
              <p className="text-[13px] font-bold mb-1">
                What are you issuing?
                <span className="font-medium text-gray-500">
                  {" "}
                  · scoped to {caps.label}
                </span>
              </p>
              <p className="text-[12px] text-on-surface-variant mb-3">
                ID Card shows identity-card fields only. Certificate categories
                show only the fields in your verification template.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {categoryRails
                  .map((rail) => FAMILY_OPTIONS.find((opt) => opt.rail === rail))
                  .filter((opt): opt is (typeof FAMILY_OPTIONS)[number] =>
                    Boolean(opt),
                  )
                  .map(({ rail, label, hint }) => {
                    const selected = picked && form.rail === rail;
                    return (
                      <button
                        key={rail}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => pickRail(rail)}
                        className={`flex items-start gap-3 rounded-2xl border-2 px-4 py-4 text-left transition-colors ${
                          selected
                            ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                            : "border-outline-variant/50 hover:bg-gray-50"
                        }`}
                      >
                        <Icon
                          name={
                            rail === "ID_CARD"
                              ? "badge"
                              : rail === "EDUCATION"
                                ? "school"
                                : rail === "GOVERNMENT"
                                  ? "account_balance"
                                  : rail === "MEDICAL"
                                    ? "medical_services"
                                    : "inventory_2"
                          }
                          size={26}
                        />
                        <span>
                          <span className="block text-[15px] font-extrabold">
                            {label}
                          </span>
                          <span className="mt-0.5 block text-[12px] font-medium text-gray-500">
                            {hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {step === 1 && (
            <>
              <p className="rounded-lg bg-[#f0fdfa] px-3 py-2 text-[12px] font-bold text-[#0f766e]">
                {FAMILY_OPTIONS.find((f) => f.rail === form.rail)?.label ||
                  "Credential"}{" "}
                ·{" "}
                {isIdCard
                  ? "ID card fields"
                  : "fields from your verification template"}
              </p>

              <label className="block">
                <span className="text-[12px] font-bold">
                  {form.rail === "MEDICAL" || form.rail === "WEDDING"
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
                <span className="text-[12px] font-bold">
                  Email (passcode is sent here)
                </span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => {
                    setEmailError(null);
                    update("email", e.target.value);
                  }}
                  aria-invalid={Boolean(emailError)}
                  className={`mt-1.5 w-full h-11 rounded-xl border px-3 outline-none focus:border-[#0f766e] ${
                    emailError
                      ? "border-red-400 bg-red-50"
                      : "border-outline-variant/60"
                  }`}
                />
                {emailError ? (
                  <span className="mt-1.5 block text-[12px] font-semibold text-red-600">
                    {emailError}
                  </span>
                ) : (
                  <span className="mt-1 block text-[11px] text-on-surface-variant">
                    One email can hold only one ID card and one certificate
                    record per organisation. An existing email cannot continue
                    to Review.
                  </span>
                )}
              </label>
              <label className="block">
                <span className="text-[12px] font-bold">
                  {form.rail === "PRODUCT"
                    ? "Batch / serial reference"
                    : form.rail === "MEDICAL" || form.rail === "WEDDING"
                      ? "Report / file number"
                      : isIdCard
                        ? "ID / staff / student number"
                        : "Reference ID (matric / candidate / file no.)"}
                </span>
                <input
                  required
                  value={form.matricNumber}
                  onChange={(e) => update("matricNumber", e.target.value)}
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              {form.rail === "EDUCATION" && (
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
              )}

              {isIdCard && allowedSectors.length > 1 && (
                <div>
                  <p className="text-[12px] font-bold mb-2">ID card sector</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {(
                      [
                        ["EDUCATION", "Education ID"],
                        ["BUSINESS", "Business / staff ID"],
                      ] as const
                    ).map(([sector, label]) => (
                      <button
                        key={sector}
                        type="button"
                        onClick={() => update("idCardSector", sector)}
                        className={`rounded-xl border px-3 py-3 text-left text-[13px] font-semibold transition-colors ${
                          form.idCardSector === sector
                            ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                            : "border-outline-variant/50 hover:bg-gray-50"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showLevelPicker && (
                <div>
                  <p className="text-[12px] font-bold mb-2">
                    Education level · QR seal colour{" "}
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
                            if (!form.title && !isIdCard) {
                              update("title", lvl.exampleTitle);
                            }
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

              {(isIdCard ||
                form.rail === "EDUCATION" ||
                form.rail === "GOVERNMENT") &&
                show("photoUrl") && (
                  <MediaUploadField
                    label={
                      isIdCard
                        ? "Portrait photo (optional)"
                        : form.rail === "GOVERNMENT"
                          ? "Document / seal image (optional)"
                          : "Recipient portrait (optional)"
                    }
                    kind="photo"
                    value={form.photoUrl}
                    onChange={(url) => update("photoUrl", url)}
                    hint="JPEG / PNG / WebP · max 5 MB · shown after the holder passcode is entered"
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

              {show("program") && (
                <label className="block">
                  <span className="text-[12px] font-bold">
                    {isIdCard
                      ? "Department / role (optional)"
                      : form.rail === "GOVERNMENT"
                        ? "Document / program"
                        : form.rail === "PRODUCT"
                          ? "Product line"
                          : form.rail === "MEDICAL" || form.rail === "WEDDING"
                            ? "Report type"
                            : "Program / award"}
                  </span>
                  <input
                    required={!isIdCard}
                    value={form.program}
                    onChange={(e) => update("program", e.target.value)}
                    placeholder={
                      isIdCard
                        ? form.idCardSector === "EDUCATION"
                          ? "Faculty of Science"
                          : "Finance department"
                        : form.rail === "GOVERNMENT"
                          ? "Building Plan Approval"
                          : form.rail === "PRODUCT"
                            ? "Beverage · 50cl"
                            : form.rail === "MEDICAL" || form.rail === "WEDDING"
                              ? "Lab / clinical report"
                              : levelMeta.exampleTitle
                    }
                    className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                  />
                </label>
              )}
              <label className="block">
                <span className="text-[12px] font-bold">
                  {isIdCard ? "Card title" : "Credential title"}
                </span>
                <input
                  required
                  value={form.title}
                  onChange={(e) => update("title", e.target.value)}
                  placeholder={
                    isIdCard
                      ? "Staff identity card"
                      : form.rail === "GOVERNMENT"
                        ? "Building Plan Approval"
                        : form.rail === "PRODUCT"
                          ? "Manufacturing batch credential"
                          : form.rail === "MEDICAL" || form.rail === "WEDDING"
                            ? "Medical report"
                            : levelMeta.exampleTitle
                  }
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                />
              </label>
              {show("classification") && (
                <label className="block">
                  <span className="text-[12px] font-bold">
                    {isIdCard
                      ? "Card status note (optional)"
                      : "Classification / status"}
                  </span>
                  <input
                    value={form.classification}
                    onChange={(e) => update("classification", e.target.value)}
                    placeholder={
                      isIdCard
                        ? "Active · Full-time"
                        : form.rail === "GOVERNMENT"
                          ? "Approved"
                          : form.rail === "PRODUCT"
                            ? "Released · Traceable"
                            : form.rail === "MEDICAL" || form.rail === "WEDDING"
                              ? "Authenticated · Valid"
                              : "First Class Honours"
                    }
                    className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-[12px] font-bold">
                  Holder verify passcode (optional)
                </span>
                <input
                  value={form.recipientPasscode}
                  onChange={(e) => update("recipientPasscode", e.target.value)}
                  placeholder="Leave blank to auto-generate a 5-digit PIN"
                  autoComplete="off"
                  className="mt-1.5 w-full h-11 rounded-xl border border-outline-variant/60 px-3 font-mono outline-none focus:border-[#0f766e]"
                />
                <span className="mt-1 block text-[11px] text-on-surface-variant">
                  Emailed to the holder when issued and not printed in the QR.
                  Scanners see authenticity status only until this PIN (or a
                  purchased verifier access code) is entered.
                </span>
              </label>

              {show("expiresAt") && (
                <div className="rounded-xl border border-outline-variant/40 p-4 space-y-3 bg-surface-container-low/40">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-bold">
                        {isIdCard ? "Card validity period" : "QR validity period"}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {isIdCard
                          ? "Enable to give the card an expiry date."
                          : "Enable for renewable documents (e.g. government licences). Leave off when there is no renewal term."}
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
                        <span className="text-[12px] font-bold">
                          Valid until
                        </span>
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
                            becomes EXPIRED (uses holder email).
                          </span>
                        </span>
                      </label>
                    </>
                  )}
                </div>
              )}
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
                  {sealLabel(
                    form.rail,
                    form.educationLevel,
                    form.idCardSector,
                    idCardLevel,
                  )}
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
              {step === 2
                ? busy
                  ? "Sealing…"
                  : "Seal & issue"
                : busy
                  ? "Checking…"
                  : "Continue"}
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
                form.rail === "PRODUCT"
                  ? "PROFESSIONAL"
                  : isIdCard
                    ? (idCardLevel ?? form.educationLevel)
                    : form.educationLevel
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
