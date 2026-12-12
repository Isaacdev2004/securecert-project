import { NextRequest, NextResponse } from "next/server";
import { fulfillAccessOrder } from "@/lib/authenticity/fulfill-access-order";
import { verifyTransaction } from "@/lib/ops/paystack";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

/** Confirm Paystack payment and return the minted access code once. */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "access:fulfill"), 30);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const reference = String(body.reference || "").trim();
  if (!reference) {
    return NextResponse.json(
      { ok: false, error: "Payment reference is required." },
      { status: 400 },
    );
  }

  const verified = await verifyTransaction(reference);
  if (!verified.ok || !verified.data) {
    return NextResponse.json(
      { ok: false, error: verified.error || "Could not verify payment." },
      { status: 502 },
    );
  }
  if (verified.data.status !== "success") {
    return NextResponse.json(
      { ok: false, error: `Payment status: ${verified.data.status}` },
      { status: 402 },
    );
  }

  const fulfilled = await fulfillAccessOrder(reference);
  if (!fulfilled.ok) {
    return NextResponse.json(
      { ok: false, error: fulfilled.error },
      { status: 400 },
    );
  }

  // Already fulfilled earlier — do not re-expose plain code from DB (hash only)
  if (fulfilled.already && !fulfilled.code) {
    const admin = createAdminClient();
    const { data: order } = admin
      ? await admin
          .from("verify_access_orders")
          .select("email, access_code_id")
          .eq("paystack_ref", reference)
          .maybeSingle()
      : { data: null };
    return NextResponse.json({
      ok: true,
      already: true,
      email: fulfilled.email,
      code: null,
      message:
        "This payment was already fulfilled. Check your email for the access code.",
      accessCodeId: order?.access_code_id || null,
      expiresAt: fulfilled.expiresAt,
    });
  }

  return NextResponse.json({
    ok: true,
    email: fulfilled.email,
    code: fulfilled.code,
    expiresAt: fulfilled.expiresAt,
    message: "Access code ready. Save it now — it is also emailed to you.",
  });
}
