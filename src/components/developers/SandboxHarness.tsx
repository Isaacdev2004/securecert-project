"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { Icon } from "@/components/marketing/Icon";
import { useAuth } from "@/lib/auth-context";
import type { EducationLevel } from "@/lib/authenticity/symbols";

type IssuedCredential = {
  id: string;
  did: string;
  status: string;
  title: string;
  holder?: string;
  matricNumber?: string;
  educationLevel?: string | null;
  signature?: string | null;
  signingAlg?: string | null;
  merkleRoot?: string;
};

type VerifyResult = {
  result?: string;
  message?: string;
  crypto?: { status?: string };
  credential?: { holder?: string; holderMasked?: boolean; title?: string };
};

const LEVELS: { id: EducationLevel; label: string }[] = [
  { id: "SECONDARY", label: "Secondary (WAEC-style)" },
  { id: "UNIVERSITY", label: "University degree" },
];

const ISSUER_ROLES = new Set(["INSTITUTION", "PARTNER", "SUPER_ADMIN"]);

export function SandboxHarness() {
  const { user, loading: authLoading } = useAuth();
  const [apiKey, setApiKey] = useState("");
  const [level, setLevel] = useState<EducationLevel>("UNIVERSITY");
  const [fullName, setFullName] = useState("Adaeze Okonkwo");
  const [email, setEmail] = useState("adaeze.okonkwo@school.test");
  const [matric, setMatric] = useState("");
  const [title, setTitle] = useState("B.Sc. Computer Science");
  const [classification, setClassification] = useState("Second Class Upper");
  const [busy, setBusy] = useState<"issue" | "verify" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedCredential | null>(null);
  const [verifyPath, setVerifyPath] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const hasApiKey = Boolean(apiKey.trim());
  const sessionIsIssuer = Boolean(
    user && ISSUER_ROLES.has(user.role) && user.mode !== undefined,
  );
  const canIssue = hasApiKey || sessionIsIssuer;

  const loginHref = useMemo(() => {
    const next = encodeURIComponent("/developers/sandbox");
    return `/login?next=${next}`;
  }, []);

  const effectiveMatric = useMemo(
    () =>
      matric.trim() ||
      `PORTAL-${level.slice(0, 3)}-${Date.now().toString(36).toUpperCase()}`,
    [matric, level],
  );

  function authHeaders(): HeadersInit {
    const headers: HeadersInit = { "Content-Type": "application/json" };
    const key = apiKey.trim();
    if (key) headers.Authorization = `Bearer ${key}`;
    return headers;
  }

  function pushLog(line: string) {
    setLog((prev) => [`${new Date().toLocaleTimeString()} · ${line}`, ...prev].slice(0, 12));
  }

  async function onIssue(e: FormEvent) {
    e.preventDefault();
    setBusy("issue");
    setError(null);
    setVerifyResult(null);
    try {
      const body = {
        fullName: fullName.trim(),
        email: email.trim(),
        matricNumber: effectiveMatric,
        program: title.trim(),
        graduationYear: new Date().getFullYear(),
        title: title.trim(),
        classification: classification.trim() || "Issued",
        family: "EDUCATION",
        educationLevel: level,
        tenantName: "Sandbox School Portal",
      };
      const res = await fetch("/api/credentials/issue", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.credential?.did) {
        const msg =
          res.status === 401 || res.status === 403
            ? `${data?.error || "Authentication required"}. Sign in as an issuer or paste a valid API key, then try again.`
            : data?.error || `Issue failed (HTTP ${res.status})`;
        setError(msg);
        setIssued(null);
        setVerifyPath(null);
        pushLog(`Issue failed · ${data?.error || res.status}`);
        setBusy(null);
        return;
      }
      setError(null);
      setIssued(data.credential as IssuedCredential);
      setVerifyPath(data.verifyPath || `/verify?q=${encodeURIComponent(data.credential.did)}`);
      pushLog(
        `Issued · ${data.credential.did}${data.persistence ? ` · ${data.persistence}` : ""}`,
      );
    } catch {
      setError("Network error while issuing.");
      pushLog("Issue network error");
    }
    setBusy(null);
  }

  async function onVerify() {
    if (!issued?.did) return;
    setBusy("verify");
    setError(null);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: issued.did }),
      });
      const data = (await res.json()) as VerifyResult;
      setVerifyResult(data);
      pushLog(`Verify · ${data.result || "?"} · crypto ${data.crypto?.status || "?"}`);
      if (data.result !== "VALID") {
        setError(data.message || `Verify returned ${data.result}`);
      }
    } catch {
      setError("Network error while verifying.");
      pushLog("Verify network error");
    }
    setBusy(null);
  }

  async function onVerifyUnknown() {
    setBusy("verify");
    setError(null);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: `did:legitscan:missing:${Date.now()}` }),
      });
      const data = (await res.json()) as VerifyResult;
      setVerifyResult(data);
      pushLog(`Unknown DID · ${data.result || "?"}`);
    } catch {
      setError("Network error on NOT_FOUND probe.");
    }
    setBusy(null);
  }

  async function onRevoke() {
    if (!issued?.did && !issued?.id) return;
    setBusy("revoke");
    setError(null);
    try {
      const res = await fetch("/api/credentials/revoke", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          id: issued.id || issued.did,
          reason: "Sandbox integration test revoke",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(
          data?.error ||
            `Revoke failed (HTTP ${res.status}). Sign in as issuer or use a scoped API key.`,
        );
        pushLog(`Revoke failed · ${data?.error || res.status}`);
        setBusy(null);
        return;
      }
      setIssued((prev) =>
        prev ? { ...prev, status: data.credential?.status || "REVOKED" } : prev,
      );
      pushLog(`Revoked · ${issued.did}`);
      setVerifyResult(null);
    } catch {
      setError("Network error while revoking.");
    }
    setBusy(null);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#0f766e]">
            Mock school portal
          </p>
          <h2 className="mt-1 text-[1.35rem] font-extrabold text-gray-950">
            Issue → show QR → verify
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
            Same contract a real SIS would use: authenticate, call{" "}
            <code className="text-[12px] bg-gray-100 px-1 rounded">POST /api/credentials/issue</code>
            , then resolve with{" "}
            <code className="text-[12px] bg-gray-100 px-1 rounded">POST /api/verify</code>.
          </p>
        </div>

        <div
          className={`rounded-xl border px-4 py-3 text-[13px] space-y-2 ${
            canIssue
              ? "border-emerald-100 bg-emerald-50/70 text-emerald-950"
              : "border-amber-100 bg-amber-50/70 text-amber-950"
          }`}
        >
          <p className="font-semibold">
            {authLoading
              ? "Checking sign-in…"
              : canIssue
                ? sessionIsIssuer
                  ? `Signed in as issuer · ${user?.email}`
                  : "Using pasted API key"
                : "Authentication required (this is why you saw 401)"}
          </p>
          {!canIssue && (
            <p className="text-amber-900/90 leading-relaxed">
              On production, issue is blocked until you sign in as an issuer
              (Institution / Partner / Admin) or paste a live API key. Public
              visitors cannot seal credentials.
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {!sessionIsIssuer && (
              <Link
                href={loginHref}
                className="inline-flex h-9 items-center rounded-lg bg-[#0b3d2e] px-3 text-[12px] font-semibold text-white"
              >
                Sign in as issuer
              </Link>
            )}
            <Link
              href="/institution/integrations"
              className="inline-flex h-9 items-center rounded-lg border border-current/20 px-3 text-[12px] font-semibold"
            >
              Create API key
            </Link>
          </div>
          <label className="block pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wide opacity-70">
              Or paste API key (Bearer)
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="ls_live_… / sc_live_…"
              className="mt-1 w-full h-10 rounded-lg border border-black/10 bg-white px-3 font-mono text-[12px] outline-none focus:border-[#0f766e]"
              autoComplete="off"
            />
          </label>
        </div>

        <form onSubmit={onIssue} className="space-y-3">
          <div>
            <p className="text-[12px] font-bold mb-2">Education level</p>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setLevel(l.id);
                    if (l.id === "SECONDARY") {
                      setTitle("WAEC Senior School Certificate");
                      setClassification("6 Distinctions");
                    } else {
                      setTitle("B.Sc. Computer Science");
                      setClassification("Second Class Upper");
                    }
                  }}
                  className={`h-9 px-3 rounded-full text-[12px] font-semibold border ${
                    level === l.id
                      ? "bg-[#0f766e] text-white border-[#0f766e]"
                      : "bg-white border-gray-200 text-gray-700"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-[12px] font-bold">Student full name</span>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full h-11 rounded-xl border border-gray-200 px-3 outline-none focus:border-[#0f766e]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full h-11 rounded-xl border border-gray-200 px-3 outline-none focus:border-[#0f766e]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">
              Matric / candidate no. (auto if blank)
            </span>
            <input
              value={matric}
              onChange={(e) => setMatric(e.target.value)}
              placeholder={effectiveMatric}
              className="mt-1 w-full h-11 rounded-xl border border-gray-200 px-3 font-mono text-[13px] outline-none focus:border-[#0f766e]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Credential title</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full h-11 rounded-xl border border-gray-200 px-3 outline-none focus:border-[#0f766e]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-bold">Classification</span>
            <input
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
              className="mt-1 w-full h-11 rounded-xl border border-gray-200 px-3 outline-none focus:border-[#0f766e]"
            />
          </label>

          {error && (
            <p className="text-[13px] text-red-700" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy !== null || (!canIssue && !authLoading)}
            className="h-11 w-full rounded-xl bg-[#0b3d2e] text-white text-[14px] font-semibold disabled:opacity-60"
          >
            {busy === "issue"
              ? "Sealing via LegitScan…"
              : !canIssue
                ? "Sign in required to issue"
                : "Issue from school portal"}
          </button>
        </form>
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Portal response
          </p>
          {!issued ? (
            <p className="mt-4 text-[14px] text-gray-500">
              Issue a credential to see DID, verify URL, and scannable QR.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex justify-center">
                <VerificationSymbol
                  family="EDUCATION"
                  level={level}
                  value={issued.did}
                  size="md"
                  showLegend
                />
              </div>
              <dl className="space-y-2 text-[13px]">
                <div>
                  <dt className="text-gray-400 text-[11px] font-bold uppercase">DID</dt>
                  <dd className="font-mono text-[12px] break-all font-semibold text-gray-950">
                    {issued.did}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-400 text-[11px] font-bold uppercase">Status</dt>
                  <dd className="font-semibold">{issued.status}</dd>
                </div>
                <div>
                  <dt className="text-gray-400 text-[11px] font-bold uppercase">Seal</dt>
                  <dd className="font-mono text-[12px]">
                    {issued.signingAlg || "—"} ·{" "}
                    {issued.signature ? "signature present" : "unsigned"}
                  </dd>
                </div>
                {verifyPath && (
                  <div>
                    <dt className="text-gray-400 text-[11px] font-bold uppercase">
                      Verify URL
                    </dt>
                    <dd>
                      <Link
                        href={verifyPath}
                        className="font-mono text-[12px] text-[#0f766e] break-all hover:underline"
                      >
                        {verifyPath}
                      </Link>
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void onVerify()}
                  className="h-10 rounded-xl bg-[#0f766e] text-white text-[13px] font-semibold disabled:opacity-60"
                >
                  {busy === "verify" ? "Verifying…" : "Call public verify API"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void onVerifyUnknown()}
                  className="h-10 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-700 disabled:opacity-60"
                >
                  Probe NOT_FOUND (unknown DID)
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void onRevoke()}
                  className="h-10 rounded-xl border border-red-200 text-[13px] font-semibold text-red-700 disabled:opacity-60"
                >
                  {busy === "revoke" ? "Revoking…" : "Revoke (issuer session)"}
                </button>
              </div>

              {verifyResult && (
                <div
                  className={`rounded-xl border px-4 py-3 text-[13px] ${
                    verifyResult.result === "VALID"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                      : verifyResult.result === "REVOKED"
                        ? "border-red-200 bg-red-50 text-red-950"
                        : "border-gray-200 bg-gray-50 text-gray-800"
                  }`}
                >
                  <p className="font-extrabold tracking-wide">
                    RESULT: {verifyResult.result || "—"}
                  </p>
                  <p className="mt-1">
                    Crypto: {verifyResult.crypto?.status || "—"}
                  </p>
                  {verifyResult.message && (
                    <p className="mt-1 text-[12px] opacity-90">{verifyResult.message}</p>
                  )}
                  {verifyResult.credential?.holder && (
                    <p className="mt-1 font-mono text-[12px]">
                      Holder: {verifyResult.credential.holder}
                      {verifyResult.credential.holderMasked ? " (masked)" : ""}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-gray-200 bg-[#0b1c30] p-5 text-white">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <Icon name="terminal" size={14} className="text-teal-300" />
            Harness log
          </p>
          {log.length === 0 ? (
            <p className="mt-3 text-[12px] text-white/50">No calls yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 font-mono text-[11px] text-teal-50/85">
              {log.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
