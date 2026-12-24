"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

/** Records a click when a visitor arrives with ?ref=LS-XXXX */
export function AffiliateCapture() {
  const params = useSearchParams();
  const code = params.get("ref");

  useEffect(() => {
    const ref = (code || "").trim().toUpperCase();
    if (!ref.startsWith("LS-")) return;
    void fetch("/api/affiliates/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: ref }),
    });
  }, [code]);

  return null;
}
