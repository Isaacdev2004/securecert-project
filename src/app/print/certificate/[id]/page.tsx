"use client";

import { Suspense } from "react";
import { CertificatePrintView } from "@/components/authenticity/CertificatePrintView";
import { InstitutionStoreProvider } from "@/lib/institution/store";

export default function CertificatePrintPage() {
  return (
    <InstitutionStoreProvider>
      <Suspense
        fallback={
          <main className="min-h-screen flex items-center justify-center text-gray-500">
            Loading print layout…
          </main>
        }
      >
        <CertificatePrintView />
      </Suspense>
    </InstitutionStoreProvider>
  );
}
