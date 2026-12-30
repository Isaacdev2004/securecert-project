"use client";

import { Suspense } from "react";
import { EmailOtpVerify } from "@/components/auth/EmailOtpVerify";

export default function CarsVerifyPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-[480px] px-5 py-12">Loading…</main>}>
      <EmailOtpVerify
        defaultNext="/cars/app"
        unsignedRedirect="/cars/signup"
        submitLabel="Verify and open garage"
      />
    </Suspense>
  );
}
