"use client";

import { Suspense } from "react";
import { EmailOtpVerify } from "@/components/auth/EmailOtpVerify";

export default function LoginVerifyPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-[480px] px-5 py-12">Loading…</main>}>
      <EmailOtpVerify
        defaultNext="/institution/dashboard"
        unsignedRedirect="/login"
        submitLabel="Verify and open portal"
      />
    </Suspense>
  );
}
