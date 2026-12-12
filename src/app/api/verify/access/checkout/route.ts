import { NextRequest, NextResponse } from "next/server";
import {
  isVerifyAccessGateEnabled,
  verifyAccessPriceNgn,
} from "@/lib/authenticity/access-code";
import { accessCheckoutCallbackUrl } from "@/lib/authenticity/fulfill-access-order";
import {
  initializeTransaction,
  isPaystackConfigured,
} from "@/lib/ops/paystack";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "access:checkout"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  if (!isVerifyAccessGateEnabled()) {
    return NextResponse.json(
      { ok: false, error: "Access-code purchases are disabled." },
      { status: 400 },
    );
  }
  if (!isPaystackConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Paystack is not configured on this deployment." },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { ok: false, error: "A valid email is required." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Database unavailable." },
      { status: 503 },
    );
  }

  const amountNgn = verifyAccessPriceNgn();
  const reference = `lsacc_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`;

  const { data: order, error: orderErr } = await admin
    .from("verify_access_orders")
    .insert({
      email,
      amount_ngn: amountNgn,
      currency: "NGN",
      paystack_ref: reference,
      status: "PENDING",
      metadata: { purpose: "verify_access_code" },
    })
    .select("id")
    .single();

  if (orderErr || !order) {
    return NextResponse.json(
      { ok: false, error: orderErr?.message || "Could not create order." },
      { status: 500 },
    );
  }

  const init = await initializeTransaction({
    email,
    amountNgn,
    reference,
    callbackUrl: accessCheckoutCallbackUrl(),
    metadata: {
      purpose: "verify_access_code",
      order_id: order.id,
    },
  });

  if (!init.ok || !init.data?.authorization_url) {
    await admin
      .from("verify_access_orders")
      .update({ status: "FAILED" })
      .eq("id", order.id);
    return NextResponse.json(
      { ok: false, error: init.error || "Paystack initialize failed." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    reference,
    amountNgn,
    authorizationUrl: init.data.authorization_url,
  });
}
