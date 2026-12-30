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
import Image from "next/image";
import { VerifyQrScanner } from "@/components/authenticity/VerifyQrScanner";
import {
  parseVerifySearchParams,
  runPublicVerify,
  storeLastVerify,
} from "@/lib/authenticity/verify-client";
import { extractVinFromScanInput } from "@/lib/vehicles/pricing";

function VerifyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramKey = searchParams.toString();

  const initial = parseVerifySearchParams(new URLSearchParams(paramKey));

  const [query, setQuery] = useState(initial.query || "");
  const [busy, setBusy] = useState(Boolean(initial.query || initial.token));
  const [error, setError] = useState<string | null>(null);
  const [deepLinkHint, setDeepLinkHint] = useState<string | null>(
    initial.query || initial.token
      ? "Opening LegitScan verification…"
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
        setError("Enter a credential reference, DID, or share token.");
        return false;
      }

      const vin = extractVinFromScanInput(q || token || "");
      if (
        vin.length >= 8 &&
        (/cars\/lookup/i.test(q) ||
          /did:legitscan:vin/i.test(q) ||
          /[?&]vin=/i.test(q))
      ) {
        router.push(`/cars/lookup?vin=${encodeURIComponent(vin)}`);
        return true;
      }

      setBusy(true);
      setError(null);

      try {
        const data = await runPublicVerify({
          query: q || token || "",
          token,
        });
        if (opts?.signal?.aborted) return false;

        const result =
          data.result || (data.ok === false ? "NOT_FOUND" : "NOT_FOUND");
        storeLastVerify({
          result: String(result),
          message: data.message || data.error,
          query: q || token || undefined,
          token,
          credential: data.credential
            ? {
                ...data.credential,
                result: String(result),
                message: data.message,
              }
            : null,
          crypto: data.crypto,
          access: data.access,
          checkedAt: new Date().toISOString(),
        });
        router.push("/verify/result");
        return true;
      } catch {
        if (!opts?.signal?.aborted) {
          setError("Verification service unavailable. Try again shortly.");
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
        ? "Opening shared LegitScan verification…"
        : "Resolving scanned LegitScan QR…",
    );
    void resolveRef.current(q || token || "", token, { signal: ac.signal });
    return () => ac.abort();
  }, [paramKey]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void resolve(query, query.startsWith("shr_") ? query : null);
  }

  const onScanDecoded = useCallback(
    (payload: string) => {
      setQuery(payload);
      void resolve(
        payload,
        payload.startsWith("shr_") ? payload : null,
      );
    },
    [resolve],
  );

  return (
    <section className="bg-[#f8faf9]">
      <div className="relative w-full overflow-hidden bg-[#020617]">
        <div className="relative mx-auto max-w-3xl aspect-[21/9] min-h-[140px] max-h-[220px]">
          <Image
            src="/brand/legitscan-hero-banner.jpg"
            alt="LegitScan — The Seal of Trust"
            fill
            priority
            sizes="(max-width: 768px) 100vw, 768px"
            className="object-cover object-[center_40%]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#020617]/50 to-transparent"
            aria-hidden
          />
        </div>
      </div>

      <div className="mx-auto max-w-[560px] px-5 md:px-8 py-10 md:py-14">
        <div className="text-center mb-8">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#0f766e]">
            Official verification
          </p>
          <h1 className="mt-2 text-[1.65rem] font-extrabold tracking-tight text-gray-950">
            Confirm a LegitScan credential
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-gray-600">
            Scan the certificate QR with your camera, or enter the credential
            reference. Powered by LegitScan.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-gray-100 shadow-sm p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#0f766e]">
              Option 1
            </p>
            <h2 className="mt-1 text-[1.05rem] font-extrabold text-gray-950">
              Scan QR code
            </h2>
            <p className="mt-1 text-[13px] text-gray-600">
              Use the live camera, or scan a photo if your phone struggles to
              focus on the seal QR.
            </p>
            <div className="mt-4">
              <VerifyQrScanner onDecoded={onScanDecoded} disabled={busy} />
            </div>
          </div>

          <div className="relative flex items-center gap-3">
            <div className="h-px flex-1 bg-gray-100" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              or
            </span>
            <div className="h-px flex-1 bg-gray-100" />
          </div>

          <div id="manual-verify">
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#0f766e]">
              Option 2
            </p>
            <h2 className="mt-1 text-[1.05rem] font-extrabold text-gray-950">
              Credential reference
            </h2>
            <p className="mt-1 text-[13px] text-gray-600">
              Type the reference, DID, or share token printed on the certificate.
            </p>

            <form onSubmit={onSubmit} className="mt-4">
              {deepLinkHint && (
                <p className="mb-4 rounded-xl bg-[#f0fdfa] border border-teal-100 px-3 py-2 text-[13px] font-medium text-[#0f766e]">
                  {deepLinkHint}
                </p>
              )}
              <label className="block">
                <span className="text-[13px] font-bold text-gray-700">
                  Credential reference
                </span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="mt-2 w-full h-12 rounded-xl border border-gray-200 px-4 text-[15px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20"
                  placeholder="Matric / ref · DID · share token"
                  autoComplete="off"
                  inputMode="text"
                  required
                />
              </label>
              {error && (
                <p className="mt-3 text-[14px] text-red-600" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="mt-5 w-full h-12 rounded-xl bg-[#0b3d2e] text-white text-[14px] font-bold disabled:opacity-60 hover:bg-[#0a3528]"
              >
                {busy ? "Verifying…" : "Verify credential"}
              </button>
            </form>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-gray-200 bg-white/70 p-5">
          <p className="text-[13px] font-bold text-gray-900">
            Statuses you may see
          </p>
          <ul className="mt-3 space-y-2 text-[13px] text-gray-600">
            <li>
              <span className="font-semibold text-emerald-700">VALID</span> —
              confirmed as valid
            </li>
            <li>
              <span className="font-semibold text-red-700">REVOKED</span> —
              withdrawn by the issuer
            </li>
            <li>
              <span className="font-semibold text-amber-700">EXPIRED</span> —
              no longer valid
            </li>
            <li>
              <span className="font-semibold text-gray-700">NOT FOUND</span> —
              no matching record
            </li>
            <li>
              <span className="font-semibold text-sky-700">PENDING</span> —
              awaiting completion
            </li>
          </ul>
        </div>

        <p className="mt-6 text-center text-[14px] text-gray-500">
          Consular or bulk checks?{" "}
          <Link href="/login" className="font-semibold text-[#0f766e]">
            Open the verifier desk
          </Link>
        </p>
      </div>
    </section>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[560px] px-5 py-20 text-center text-gray-500">
          Loading verification…
        </div>
      }
    >
      <VerifyInner />
    </Suspense>
  );
}
