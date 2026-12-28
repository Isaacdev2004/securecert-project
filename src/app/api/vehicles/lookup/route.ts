import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { maskOwnerName, normalizeVin } from "@/lib/vehicles/pricing";
import { getVehicleByVin } from "@/lib/vehicles/store";
import type { PublicVehicleLookup } from "@/lib/vehicles/types";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "vehicle:lookup"), 40);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }
  const vin = normalizeVin(req.nextUrl.searchParams.get("vin") || "");
  if (vin.length < 8) {
    return NextResponse.json(
      { ok: false, error: "Enter a chassis / VIN to search." },
      { status: 400 },
    );
  }
  const record = await getVehicleByVin(vin);
  if (!record) {
    const payload: PublicVehicleLookup = {
      found: false,
      vin,
      message:
        "No LegitScan QR is registered for this chassis number. Treat an unverified vehicle as higher risk until the seller registers it.",
      safeToBuy: null,
    };
    return NextResponse.json({ ok: true, lookup: payload });
  }

  const stolen = record.status === "STOLEN";
  const active = record.status === "ACTIVE";
  const payload: PublicVehicleLookup = {
    found: true,
    vin: record.vin,
    plate: record.plate || record.registrationNumber,
    make: record.make,
    model: record.model,
    color: record.color,
    state: record.state,
    status: record.status,
    ownerHint: maskOwnerName(record.ownerName),
    did: record.did,
    expiryDate: record.expiryDate,
    lastTransferAt: record.transfers.at(-1)?.at ?? null,
    safeToBuy: active && !stolen,
    message: stolen
      ? "FLAGGED STOLEN. Do not buy this vehicle. Contact the police and the registered owner."
      : record.status === "PENDING_PAYMENT"
        ? "A registration was started but the unique QR has not been paid for yet."
        : record.status === "REVOKED"
          ? "This QR was revoked. Do not trust a sticker that still shows this VIN."
          : "This chassis is registered on LegitScan. Confirm the seller matches the registered owner before you pay.",
  };
  return NextResponse.json({ ok: true, lookup: payload });
}
