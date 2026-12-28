"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { vehicleActorHeaders } from "@/lib/vehicles/client";

function PaidInner() {
  const search = useSearchParams();
  const { user, loading } = useAuth();
  const [message, setMessage] = useState("Confirming payment…");
  const id = search.get("id") || "";
  const reference = search.get("reference") || search.get("trxref") || "";

  useEffect(() => {
    if (loading || !user) return;
    void fetch("/api/vehicles/confirm", {
      method: "POST",
      headers: vehicleActorHeaders(user),
      body: JSON.stringify({ id, reference }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json.ok) setMessage("Payment confirmed. Your unique QR is ready to download.");
        else setMessage(json.error || "Payment is still pending.");
      });
  }, [user, loading, id, reference]);

  return (
    <main className="mx-auto max-w-[560px] px-5 py-16 text-center">
      <h1 className="text-[1.75rem] font-extrabold">QR purchase</h1>
      <p className="mt-3 text-[15px] text-gray-600">{message}</p>
      {id && (
        <Link
          href={`/cars/app/${id}`}
          className="mt-6 inline-flex h-11 items-center rounded-full px-6 bg-[#0f766e] text-white font-semibold"
        >
          Open vehicle
        </Link>
      )}
    </main>
  );
}

export default function PaidPage() {
  return (
    <Suspense>
      <PaidInner />
    </Suspense>
  );
}
