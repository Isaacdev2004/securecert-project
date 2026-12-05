"use client";

import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import {
  parseVerifySearchParams,
  runPublicVerify,
  storeLastVerify,
} from "@/lib/authenticity/verify-client";
import { STORAGE_KEY as PASSPORT_STORAGE_KEY } from "@/lib/passport/demo-data";
import type { PassportDemoState } from "@/lib/passport/types";

function tryResolveShareFromPassport(token: string): {
  query: string;
  credentialPatch?: Record<string, unknown>;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PASSPORT_STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as PassportDemoState;
    const share = state.shares?.find((s) => s.token === token);
    if (!share) return null;
    if (share.revokedAt) {
      return { query: "", credentialPatch: { revoked: true } };
    }
    if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
      return { query: "", credentialPatch: { expired: true } };
    }
    if (share.viewCount >= share.maxViews) {
      return { query: "", credentialPatch: { exhausted: true } };
    }
    const cred = state.credentials?.find((c) => c.id === share.credentialId);
    if (!cred) return null;
    return {
      query: cred.did || cred.matricNumber,
      credentialPatch: {
        revealedFields: share.revealedFields,
        shareToken: share.token,
        holder: state.holderName,
        title: cred.title,
        issuer: cred.issuer,
        family: cred.rail === "GOVERNMENT" ? "GOVERNMENT" : "EDUCATION",
        educationLevel: cred.educationLevel ?? null,
        matric: cred.matricNumber,
        did: cred.did,
        issuedAt: cred.issuedAt,
      },
    };
  } catch {
    return null;
  }
}

function VerifyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramKey = searchParams.toString();

  const initial = parseVerifySearchParams(new URLSearchParams(paramKey));

  const [query, setQuery] = useState(initial.query || "180407044");
  const [busy, setBusy] = useState(Boolean(initial.query || initial.token));
  const [error, setError] = useState<string | null>(null);
  const [deepLinkHint, setDeepLinkHint] = useState<string | null>(
    initial.query || initial.token
      ? "Resolving scanned verification symbol…"
      : null,
  );

  const resolve = useCallback(
    async (
      rawQuery: string,
      token: string | null,
      opts?: { signal?: AbortSignal },
    ) => {
      const q = rawQuery.trim();
      if (!q && !token) {
        setError("Provide a DID, reference ID, or share token.");
        return false;
      }

      setBusy(true);
      setError(null);

      try {
        // Holder share tokens created in the passport demo live in localStorage.
        if (token) {
          const local = tryResolveShareFromPassport(token);
          if (local?.credentialPatch?.revoked) {
            if (!opts?.signal?.aborted) {
              setError("This share link has been revoked by the holder.");
              setDeepLinkHint(null);
            }
            return false;
          }
          if (local?.credentialPatch?.expired) {
            if (!opts?.signal?.aborted) {
              setError("This share link has expired.");
              setDeepLinkHint(null);
            }
            return false;
          }
          if (local?.credentialPatch?.exhausted) {
            if (!opts?.signal?.aborted) {
              setError("This share link has reached its maximum view count.");
              setDeepLinkHint(null);
            }
            return false;
          }
          if (local?.query) {
            const data = await runPublicVerify({
              query: local.query,
              token,
            });
            if (opts?.signal?.aborted) return false;
            if (data.result === "VALID" && data.credential) {
              storeLastVerify({
                ...data.credential,
                ...local.credentialPatch,
              });
              router.push("/verify/result");
              return true;
            }
          }
        }

        const data = await runPublicVerify({
          query: q || token || "",
          token,
        });
        if (opts?.signal?.aborted) return false;

        if (data.result === "VALID" && data.credential) {
          storeLastVerify({
            ...data.credential,
            shareToken: token || data.credential.shareToken,
          });
          router.push("/verify/result");
          return true;
        }

        if (data.result === "REVOKED") {
          setError("This credential has been revoked by the issuer.");
        } else {
          setError(
            data.message ||
              data.error ||
              `Result: ${data.result || "NOT_FOUND"}`,
          );
        }
        return false;
      } catch {
        if (!opts?.signal?.aborted) {
          setError("Verification service unavailable.");
        }
        return false;
      } finally {
        if (!opts?.signal?.aborted) {
          setBusy(false);
          setDeepLinkHint(null);
        }
      }
    },
    [router],
  );

  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;

  useEffect(() => {
    const { query: q, token } = parseVerifySearchParams(
      new URLSearchParams(paramKey),
    );
    if (!q && !token) return;

    const ac = new AbortController();
    setQuery(q || token || "");
    setDeepLinkHint(
      token
        ? "Opening shared verification symbol…"
        : "Resolving scanned verification symbol…",
    );
    void resolveRef.current(q || token || "", token, { signal: ac.signal });
    return () => ac.abort();
  }, [paramKey]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void resolve(query, query.startsWith("shr_") ? query : null);
  }

  return (
    <>
      <PageIntro
        eyebrow="Public verify · Unique QR symbols"
        title="Scan the certificate QR. Know if it is genuine."
        lede="Every education certificate carries a distinctive verification symbol — orange for primary, blue for secondary, green for university, violet for professional. Government documents use a separate official seal. Scan the QR or paste a DID / reference — no account required."
        actions={[
          { href: "/login", label: "Open verifier desk", variant: "secondary" },
          { href: "/onboarding", label: "Issue with LegitScan →", variant: "text" },
        ]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[560px] px-5 md:px-8 py-14 md:py-20">
          <form
            onSubmit={onSubmit}
            className="rounded-2xl bg-white border border-gray-100 shadow-sm p-6 sm:p-8"
          >
            {deepLinkHint && (
              <p className="mb-4 rounded-xl bg-[#f0fdfa] border border-teal-100 px-3 py-2 text-[13px] font-medium text-[#0f766e]">
                {deepLinkHint}
              </p>
            )}
            <label className="block">
              <span className="text-[13px] font-bold text-gray-700">
                DID · ID · Share token
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                placeholder="e.g. 180407044 · did:legitscan:… · shr_…"
                required
              />
            </label>
            {error && (
              <p className="mt-3 text-[14px] text-red-600">{error}</p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="marketing-btn-primary mt-6 w-full disabled:opacity-60"
            >
              {busy ? "Resolving…" : "Verify credential"}
            </button>
            <p className="mt-4 text-[12px] leading-relaxed text-gray-500">
              Tip: try{" "}
              <button
                type="button"
                className="font-semibold text-[#0f766e] hover:underline"
                onClick={() => setQuery("did:legitscan:unilag:180407044")}
              >
                university DID
              </button>
              ,{" "}
              <button
                type="button"
                className="font-semibold text-[#0f766e] hover:underline"
                onClick={() => setQuery("4123456789")}
              >
                secondary ref
              </button>
              , or{" "}
              <button
                type="button"
                className="font-semibold text-[#0f766e] hover:underline"
                onClick={() => setQuery("did:legitscan:lagos:bld:88421")}
              >
                government DID
              </button>
              .
            </p>
          </form>
          <p className="mt-6 text-center text-[14px] text-gray-500">
            Consular bulk checks?{" "}
            <Link href="/login" className="font-semibold text-[#0f766e]">
              Open the verifier desk
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[560px] px-5 py-20 text-center text-gray-500">
          Loading verify…
        </div>
      }
    >
      <VerifyInner />
    </Suspense>
  );
}
