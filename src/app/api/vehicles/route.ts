import { NextRequest, NextResponse } from "next/server";
import { resolveVehicleActor } from "@/lib/vehicles/actor";
import { normalizeVin } from "@/lib/vehicles/pricing";
import { createVehicle, listVehiclesForOwner } from "@/lib/vehicles/store";
import type { VehicleForm } from "@/lib/vehicles/types";

export async function GET(req: NextRequest) {
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const records = await listVehiclesForOwner(actor.email);
  return NextResponse.json({ ok: true, records });
}

export async function POST(req: NextRequest) {
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Partial<VehicleForm>;
  const chassisNumber = String(body.chassisNumber || "").trim();
  const vin = normalizeVin(chassisNumber);
  if (vin.length < 8) {
    return NextResponse.json(
      { ok: false, error: "Enter a valid chassis / VIN (at least 8 characters)." },
      { status: 400 },
    );
  }
  const ownerName = String(body.ownerName || actor.name).trim();
  if (!ownerName) {
    return NextResponse.json(
      { ok: false, error: "Registered name is required." },
      { status: 400 },
    );
  }
  const form: VehicleForm = {
    certificateNumber: String(body.certificateNumber || "").trim(),
    pocVid: String(body.pocVid || "").trim(),
    registrationNumber: String(body.registrationNumber || "").trim(),
    plate: String(body.plate || body.registrationNumber || "").trim(),
    previousNumber: String(body.previousNumber || "").trim(),
    make: String(body.make || "").trim(),
    model: String(body.model || "").trim(),
    color: String(body.color || "").trim(),
    state: String(body.state || "").trim(),
    country: String(body.country || "").trim(),
    vehicleType: String(body.vehicleType || "").trim(),
    chassisNumber,
    engineNumber: String(body.engineNumber || "").trim(),
    registrationDate: String(body.registrationDate || "").trim(),
    expiryDate: String(body.expiryDate || "").trim(),
    ownerName,
    ownerAddress: String(body.ownerAddress || "").trim(),
    persona:
      body.persona === "DEALER"
        ? "DEALER"
        : body.persona === "INSURER"
          ? "INSURER"
          : "OWNER",
  };
  try {
    const record = await createVehicle({
      form,
      vin,
      ownerEmail: actor.email,
      ownerUserId: actor.id,
    });
    return NextResponse.json({ ok: true, record });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not register vehicle." },
      { status: 409 },
    );
  }
}
