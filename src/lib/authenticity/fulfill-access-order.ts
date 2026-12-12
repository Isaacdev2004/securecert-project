import {
  mintSoldAccessCode,
  verifyAccessPurchasePath,
} from "@/lib/authenticity/access-code";
import { accessCodePurchasedEmail, sendEmail } from "@/lib/ops/email";
import { createAdminClient } from "@/lib/supabase/admin";

function appOrigin() {
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (env) return env;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

/**
 * Mark a Paystack access-code order paid and mint + email the plain code.
 * Idempotent when the order already has an access_code_id.
 */
export async function fulfillAccessOrder(reference: string): Promise<
  | {
      ok: true;
      already?: boolean;
      code?: string;
      email: string;
      expiresAt?: string | null;
    }
  | { ok: false; error: string }
> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Database unavailable" };

  const { data: order } = await admin
    .from("verify_access_orders")
    .select("id, email, status, access_code_id")
    .eq("paystack_ref", reference)
    .maybeSingle();

  if (!order) return { ok: false, error: "Order not found" };

  if (order.access_code_id) {
    const { data: existing } = await admin
      .from("verify_access_codes")
      .select("expires_at")
      .eq("id", order.access_code_id)
      .maybeSingle();
    return {
      ok: true,
      already: true,
      email: order.email,
      expiresAt: existing?.expires_at ?? null,
    };
  }

  const now = new Date().toISOString();
  if (order.status !== "PAID") {
    await admin
      .from("verify_access_orders")
      .update({ status: "PAID", paid_at: now })
      .eq("id", order.id);
  }

  const minted = await mintSoldAccessCode({
    orderId: order.id,
    buyerEmail: order.email,
  });
  if (!minted.ok) return { ok: false, error: minted.error };

  const { data: codeRow } = await admin
    .from("verify_access_codes")
    .select("expires_at")
    .eq("id", minted.codeId)
    .maybeSingle();

  const verifyUrl = `${appOrigin()}/verify`;
  const mail = accessCodePurchasedEmail({
    code: minted.code,
    expiresAt: codeRow?.expires_at,
    verifyUrl,
  });
  void sendEmail({ to: order.email, ...mail });

  return {
    ok: true,
    code: minted.code,
    email: order.email,
    expiresAt: codeRow?.expires_at ?? null,
  };
}

export function accessCheckoutCallbackUrl() {
  return `${appOrigin()}${verifyAccessPurchasePath()}/success`;
}
