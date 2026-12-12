"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/PageIntro";
import { VerifyResultCard } from "@/components/authenticity/VerifyResultCard";
import {
  readLastVerify,
  readVerifyAccessCode,
  runPublicVerify,
  storeLastVerify,
  storeVerifyAccessCode,
  type StoredVerifySession,
} from "@/lib/authenticity/verify-client";

export default function VerifyResultPage() {
  const [session, setSession] = useState<StoredVerifySession | null>(null);

  useEffect(() => {
    setSession(readLastVerify());
  }, []);

  const refreshWithAccessCode = useCallback(async (accessCode: string) => {
    const current = readLastVerify();
    if (!current?.query && !current?.token && !current?.credential?.did) {
      return { ok: false, error: "No verification session to unlock." };
    }

    storeVerifyAccessCode(accessCode);
    const data = await runPublicVerify({
      query:
        current.query ||
        current.credential?.did ||
        current.credential?.matric ||
        "",
      token: current.token || current.credential?.shareToken || null,
      accessCode,
    });

    if (!data.ok && data.error) {
      return { ok: false, error: data.error };
    }

    if (data.access?.required && !data.access?.unlocked) {
      return { ok: false, error: "Invalid access code." };
    }

    const next: StoredVerifySession = {
      result: String(data.result || current.result),
      message: data.message || current.message,
      query: current.query,
      token: current.token,
      credential: data.credential
        ? {
            ...data.credential,
            result: String(data.result || current.result),
            message: data.message,
          }
        : current.credential,
      crypto: data.crypto || current.crypto,
      access: data.access,
      checkedAt: new Date().toISOString(),
    };
    storeLastVerify(next);
    setSession(next);
    return { ok: true };
  }, []);

  return (
    <>
      <PageIntro
        eyebrow="Official LegitScan verification"
        title="Verification result"
        lede="Scan a SecureCert QR or enter a reference. DID is shown first. Use an access code when required to unlock full recipient details."
        actions={[
          { href: "/verify", label: "Verify another", variant: "secondary" },
          {
            href: "/verify#manual-verify",
            label: "Manual entry",
            variant: "text",
          },
        ]}
      />

      <section className="bg-gray-50">
        <div className="mx-auto max-w-[640px] px-5 md:px-8 py-10 md:py-14">
          {!session && (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
              <p className="text-[15px] font-semibold text-gray-800">
                Nothing to show yet
              </p>
              <p className="mt-2 text-[14px] text-gray-500">
                Use the public verify page to scan a QR or enter a reference.
              </p>
              <Link
                href="/verify"
                className="marketing-btn-primary mt-6 inline-flex"
              >
                Open verification
              </Link>
            </div>
          )}

          {session && (
            <VerifyResultCard
              status={session.result}
              message={session.message}
              query={session.query}
              checkedAt={session.checkedAt}
              credential={session.credential}
              access={
                session.access
                  ? {
                      enabled: Boolean(session.access.enabled),
                      required: Boolean(session.access.required),
                      unlocked: Boolean(session.access.unlocked),
                      purchaseUrl: session.access.purchaseUrl,
                    }
                  : readVerifyAccessCode()
                    ? { enabled: true, required: false, unlocked: true }
                    : null
              }
              onUnlock={refreshWithAccessCode}
            />
          )}

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link href="/verify" className="marketing-btn-secondary text-center">
              Verify another
            </Link>
            <Link
              href="/verify#manual-verify"
              className="h-11 px-5 rounded-full border border-gray-200 text-[13px] font-semibold text-gray-800 inline-flex items-center justify-center"
            >
              Manual reference entry
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
