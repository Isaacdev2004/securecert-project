import { NextRequest, NextResponse } from "next/server";
import { fulfillAccessOrder } from "@/lib/authenticity/fulfill-access-order";
import { writeAuditEvent } from "@/lib/ops/audit";
import { verifyPaystackSignature } from "@/lib/ops/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVehicle, getVehicleByRef, markPaid } from "@/lib/vehicles/store";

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
      metadata?: Record<string, unknown> | string;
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

  // Access-code purchases (charge.success)
  const metaRaw = event.data?.metadata;
  const meta =
    typeof metaRaw === "string"
      ? (() => {
          try {
            return JSON.parse(metaRaw) as Record<string, unknown>;
          } catch {
            return {};
          }
        })()
      : metaRaw || {};
  const isVehicleQr =
    meta.purpose === "vehicle_qr" || reference.startsWith("lsvin_");
  if (
    isVehicleQr &&
    (event.event === "charge.success" || event.data?.status === "success")
  ) {
    const vehicleId = String(meta.vehicle_id || "");
    const vehicle =
      (vehicleId ? await getVehicle(vehicleId) : null) ||
      (await getVehicleByRef(reference));
    if (vehicle) {
      await markPaid(vehicle.id, reference);
      await writeAuditEvent(
        {
          actorEmail: "paystack",
          tenantId: null,
          action: "vehicle_qr.purchased",
          resourceType: "vehicle_qr",
          resourceId: vehicle.id,
          detail: { vin: vehicle.vin, reference },
        },
        admin,
      );
    }
    return NextResponse.json({ ok: true, vehicle: Boolean(vehicle) });
  }

  const isAccessPurchase =
    meta.purpose === "verify_access_code" ||
    reference.startsWith("lsacc_");

  if (
    isAccessPurchase &&
    (event.event === "charge.success" || event.data?.status === "success")
  ) {
    const fulfilled = await fulfillAccessOrder(reference);
    await writeAuditEvent(
      {
        actorEmail: "paystack",
        tenantId: null,
        action: "access_code.purchased",
        resourceType: "verify_access_order",
        resourceId: reference,
        detail: { ok: fulfilled.ok, already: fulfilled.ok && fulfilled.already },
      },
      admin,
    );
    return NextResponse.json({ ok: true, accessCode: fulfilled.ok });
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
