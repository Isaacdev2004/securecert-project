import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { verifyPaystackSignature } from "@/lib/ops/paystack";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");
  if (!verifyPaystackSignature(raw, signature)) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(raw) as {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      transfer_code?: string;
      reason?: string;
    };
  };

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "No admin client" }, { status: 503 });
  }

  const reference = event.data?.reference;
  if (!reference) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const { data: payout } = await admin
    .from("payouts")
    .select("*")
    .eq("provider_ref", reference)
    .maybeSingle();

  if (!payout) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const success =
    event.event === "transfer.success" || event.data?.status === "success";
  const failed =
    event.event === "transfer.failed" ||
    event.event === "transfer.reversed" ||
    event.data?.status === "failed";

  if (success) {
    await admin
      .from("payouts")
      .update({
        status: "SUCCESS",
        updated_at: new Date().toISOString(),
        transfer_code: event.data?.transfer_code || payout.transfer_code,
      })
      .eq("id", payout.id);
    await admin
      .from("settlements")
      .update({
        status: "PAID",
        paid_at: new Date().toISOString(),
        payment_ref: reference,
      })
      .eq("id", payout.settlement_id);
    await writeAuditEvent(
      {
        actorEmail: "paystack",
        tenantId: payout.tenant_id,
        action: "payout.success",
        resourceType: "payout",
        resourceId: payout.id,
        detail: { reference },
      },
      admin,
    );
  } else if (failed) {
    await admin
      .from("payouts")
      .update({
        status: event.event === "transfer.reversed" ? "REVERSED" : "FAILED",
        failure_reason: event.data?.reason || event.event,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payout.id);
  }

  return NextResponse.json({ ok: true });
}
