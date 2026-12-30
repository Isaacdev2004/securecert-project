/**
 * Paystack transfer rails for NGN bank payouts (NIP under the hood at the bank).
 * No-ops with clear errors when PAYSTACK_SECRET_KEY is unset.
 */

const BASE = "https://api.paystack.co";

function secret() {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || "";
}

export function isPaystackConfigured() {
  return Boolean(secret());
}

async function paystack<T>(
  path: string,
  init?: RequestInit,
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const key = secret();
  if (!key) return { ok: false, error: "PAYSTACK_SECRET_KEY unset" };

  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
      data?: T;
    };
    if (!res.ok || json.status === false) {
      return { ok: false, error: json.message || `Paystack HTTP ${res.status}` };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Paystack request failed",
    };
  }
}

export async function resolveAccount(opts: {
  accountNumber: string;
  bankCode: string;
}) {
  return paystack<{ account_number: string; account_name: string; bank_id: number }>(
    `/bank/resolve?account_number=${encodeURIComponent(opts.accountNumber)}&bank_code=${encodeURIComponent(opts.bankCode)}`,
  );
}

export async function createTransferRecipient(opts: {
  name: string;
  accountNumber: string;
  bankCode: string;
}) {
  return paystack<{ recipient_code: string; details?: { account_number: string } }>(
    "/transferrecipient",
    {
      method: "POST",
      body: JSON.stringify({
        type: "nuban",
        name: opts.name,
        account_number: opts.accountNumber,
        bank_code: opts.bankCode,
        currency: "NGN",
      }),
    },
  );
}

export async function initiateTransfer(opts: {
  amountNgn: number;
  recipientCode: string;
  reason: string;
  reference: string;
}) {
  // Paystack amounts are in kobo
  const amount = Math.round(opts.amountNgn * 100);
  return paystack<{
    transfer_code: string;
    status: string;
    reference: string;
  }>("/transfer", {
    method: "POST",
    body: JSON.stringify({
      source: "balance",
      amount,
      recipient: opts.recipientCode,
      reason: opts.reason,
      reference: opts.reference,
      currency: "NGN",
    }),
  });
}

export async function initializeTransaction(opts: {
  email: string;
  amountNgn?: number;
  amountMajor?: number;
  currency?: "NGN" | "USD";
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}) {
  const currency = opts.currency || "NGN";
  const major = opts.amountMajor ?? opts.amountNgn ?? 0;
  const amount = Math.round(major * 100);
  return paystack<{
    authorization_url: string;
    access_code: string;
    reference: string;
  }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: opts.email,
      amount,
      reference: opts.reference,
      callback_url: opts.callbackUrl,
      currency,
      metadata: opts.metadata || {},
    }),
  });
}

export async function verifyTransaction(reference: string) {
  return paystack<{
    status: string;
    reference: string;
    amount: number;
    currency: string;
    customer?: { email?: string };
    metadata?: Record<string, unknown>;
  }>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export function verifyPaystackSignature(
  rawBody: string,
  signature: string | null,
): boolean {
  const secretKey = secret();
  if (!secretKey || !signature) return false;
  const { createHmac, timingSafeEqual } = require("crypto") as typeof import("crypto");
  const hash = createHmac("sha512", secretKey).update(rawBody).digest("hex");
  try {
    const a = Buffer.from(hash);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
