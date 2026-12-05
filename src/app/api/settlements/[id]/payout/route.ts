import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import {
  createTransferRecipient,
  initiateTransfer,
  isPaystackConfigured,
  resolveAccount,
} from "@/lib/ops/paystack";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

/** Initiate NGN bank payout for a settlement via Paystack (NIP at the bank). */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(clientKey(req, "settlements:payout"), 10);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const bankCode = String(body.bankCode || "").trim();
  const accountNumber = String(body.accountNumber || "").trim();
  const accountName = String(body.accountName || "").trim();

  const { data: settlement } = await auth.ctx.client
    .from("settlements")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!settlement) {
    return NextResponse.json({ ok: false, error: "Settlement not found" }, { status: 404 });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    settlement.tenant_id !== auth.ctx.profile.tenantId
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }
  if (settlement.status === "PAID") {
    return NextResponse.json({ ok: false, error: "Already paid" }, { status: 409 });
  }

  if (!isPaystackConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: "PAYSTACK_SECRET_KEY not configured",
        hint: "Set Paystack secret to enable NGN bank transfers, or use Mark paid manually.",
      },
      { status: 503 },
    );
  }

  if (!bankCode || !accountNumber) {
    return NextResponse.json(
      { ok: false, error: "bankCode and accountNumber required" },
      { status: 400 },
    );
  }

  const resolved = await resolveAccount({ accountNumber, bankCode });
  const name = accountName || resolved.data?.account_name || "LegitScan payout";

  const recipient = await createTransferRecipient({
    name,
    accountNumber,
    bankCode,
  });
  if (!recipient.ok || !recipient.data?.recipient_code) {
    return NextResponse.json(
      { ok: false, error: recipient.error || "Could not create transfer recipient" },
      { status: 502 },
    );
  }

  const reference = `ls_settle_${id.slice(0, 8)}_${Date.now().toString(36)}`;
  const amount = Number(settlement.net_ngn) || 0;
  if (amount <= 0) {
    return NextResponse.json({ ok: false, error: "Settlement net is zero" }, { status: 400 });
  }

  const transfer = await initiateTransfer({
    amountNgn: amount,
    recipientCode: recipient.data.recipient_code,
    reason: `LegitScan settlement ${settlement.period}`,
    reference,
  });

  const payoutRow = {
    settlement_id: id,
    tenant_id: settlement.tenant_id,
    provider: "paystack",
    amount_ngn: amount,
    bank_code: bankCode,
    account_number: accountNumber,
    account_name: name,
    provider_ref: reference,
    transfer_code: transfer.data?.transfer_code || null,
    status: transfer.ok ? "QUEUED" : "FAILED",
    failure_reason: transfer.ok ? null : transfer.error,
    metadata: { paystack: transfer.data || {}, resolved: resolved.data || {} },
  };

  const { data: payout, error } = await auth.ctx.client
    .from("payouts")
    .insert(payoutRow)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  if (transfer.ok) {
    await auth.ctx.client
      .from("settlements")
      .update({
        status: "PENDING",
        payment_ref: reference,
        metadata: {
          ...(settlement.metadata || {}),
          payoutId: payout.id,
          payoutQueuedAt: new Date().toISOString(),
        },
      })
      .eq("id", id);
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: settlement.tenant_id,
      action: "settlement.payout",
      resourceType: "payout",
      resourceId: payout.id,
      detail: { reference, status: payout.status, amount },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: transfer.ok,
    payout,
    error: transfer.ok ? undefined : transfer.error,
    note: "Paystack queues the NIP bank transfer. Webhook marks settlement PAID on success.",
  });
}
