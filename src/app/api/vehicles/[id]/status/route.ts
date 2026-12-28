import { NextRequest, NextResponse } from "next/server";
import { resolveVehicleActor } from "@/lib/vehicles/actor";
import { getVehicle, patchVehicle } from "@/lib/vehicles/store";
import type { VehicleStatus } from "@/lib/vehicles/types";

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
  const body = (await req.json().catch(() => ({}))) as { status?: string };
  const status = String(body.status || "").toUpperCase() as VehicleStatus;
  if (status !== "STOLEN" && status !== "ACTIVE" && status !== "REVOKED") {
    return NextResponse.json({ ok: false, error: "Invalid status." }, { status: 400 });
  }
  if (record.status === "PENDING_PAYMENT") {
    return NextResponse.json(
      { ok: false, error: "Complete payment first." },
      { status: 400 },
    );
  }
  const updated = await patchVehicle(record.id, { status });
  return NextResponse.json({ ok: true, record: updated });
}
