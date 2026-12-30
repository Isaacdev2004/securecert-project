import { NextRequest, NextResponse } from "next/server";
import {
  initializeTransaction,
  isPaystackConfigured,
} from "@/lib/ops/paystack";
import { resolveVehicleActor } from "@/lib/vehicles/actor";
import { vehicleQrPriceNgn, vehicleQrPriceUsd } from "@/lib/vehicles/pricing";
import { getVehicle, markPaid, patchVehicle } from "@/lib/vehicles/store";
import type { VehicleCurrency } from "@/lib/vehicles/types";

function appOrigin(req: NextRequest) {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    req.nextUrl.origin
  );
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const { id } = await ctx.params;
  const record = await getVehicle(id);
  if (!record || record.ownerEmail !== actor.email) {
    return NextResponse.json({ ok: false, error: "Vehicle not found." }, { status: 404 });
  }
  if (record.status === "ACTIVE") {
    return NextResponse.json({ ok: true, alreadyPaid: true, record });
  }

  const body = (await req.json().catch(() => ({}))) as { currency?: string };
  const currency: VehicleCurrency = body.currency === "USD" ? "USD" : "NGN";
  const amountMajor = currency === "USD" ? vehicleQrPriceUsd() : vehicleQrPriceNgn();

  const demo = String(req.nextUrl.searchParams.get("demo") || "") === "1";
  if (demo || !isPaystackConfigured()) {
    const updated = await markPaid(record.id, demo ? "demo" : "local");
    return NextResponse.json({
      ok: true,
      demo: true,
      record: updated,
      authorizationUrl: null,
    });
  }

  const reference = `lsvin_${record.id.replace(/-/g, "").slice(0, 12)}_${Date.now().toString(36)}`;
  await patchVehicle(record.id, {
    paystackRef: reference,
    currency,
    amountNgn: currency === "NGN" ? amountMajor : record.amountNgn,
    amountUsd: currency === "USD" ? amountMajor : record.amountUsd,
  });
  const init = await initializeTransaction({
    email: actor.email,
    amountMajor,
    currency,
    reference,
    callbackUrl: `${appOrigin(req)}/cars/app/paid?id=${record.id}`,
    metadata: {
      purpose: "vehicle_qr",
      vehicle_id: record.id,
      vin: record.vin,
      currency,
    },
  });
  if (!init.ok || !init.data?.authorization_url) {
    return NextResponse.json(
      { ok: false, error: init.error || "Could not start Paystack checkout." },
      { status: 502 },
    );
  }
  return NextResponse.json({
    ok: true,
    authorizationUrl: init.data.authorization_url,
    reference,
  });
}
