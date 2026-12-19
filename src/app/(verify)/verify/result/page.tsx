"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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

  const isIdCard = session?.credential?.family === "ID_CARD";

  return (
    <section className="bg-[#f8faf9]">
      <div className="mx-auto max-w-[640px] px-5 md:px-8 py-10 md:py-14">
        {!isIdCard && (
          <div className="mb-8 text-center sm:text-left">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#0f766e]">
              Official verification
            </p>
            <h1 className="mt-2 text-[1.5rem] font-extrabold tracking-tight text-gray-950">
              Verification result
            </h1>
            <p className="mt-2 text-[14px] text-gray-600">
              Result from LegitScan.{" "}
              <Link href="/" className="font-semibold text-[#0f766e] hover:underline">
                Visit the website
              </Link>{" "}
              for product and issuer info.
            </p>
          </div>
        )}

        {isIdCard && (
          <p className="mb-4 text-center text-[13px] leading-relaxed text-gray-600 sm:text-left">
            Match the portrait and identity details with the person presenting
            the card.{" "}
            <Link href="/" className="font-semibold text-[#0f766e] hover:underline">
              Visit the website
            </Link>
          </p>
        )}

        {!session && (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
            <p className="text-[15px] font-semibold text-gray-800">
              Nothing to show yet
            </p>
            <p className="mt-2 text-[14px] text-gray-500">
              Scan a QR or enter a credential reference to verify.
            </p>
            <Link
              href="/verify"
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#0b3d2e] px-5 text-[13px] font-semibold text-white"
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
                      recipientPasscodeAccepted: Boolean(
                        session.access.recipientPasscodeAccepted,
                      ),
                      recipientPasscodeConfigured: Boolean(
                        session.access.recipientPasscodeConfigured,
                      ),
                    }
                  : {
                      enabled: false,
                      required: true,
                      unlocked: false,
                      recipientPasscodeAccepted: true,
                    }
              }
            onUnlock={refreshWithAccessCode}
          />
        )}

        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Link
            href="/verify"
            className="h-11 px-5 rounded-xl bg-[#0b3d2e] text-white text-[13px] font-semibold inline-flex items-center justify-center"
          >
            Verify another
          </Link>
          <Link
            href="/verify#manual-verify"
            className="h-11 px-5 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-800 inline-flex items-center justify-center bg-white"
          >
            Enter reference
          </Link>
          <Link
            href="/"
            className="h-11 px-5 rounded-xl text-[13px] font-semibold text-[#0f766e] inline-flex items-center justify-center hover:underline"
          >
            LegitScan website →
          </Link>
        </div>
      </div>
    </section>
  );
}
