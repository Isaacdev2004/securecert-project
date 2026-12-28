import { NextRequest, NextResponse } from "next/server";
import { isPaystackConfigured, verifyTransaction } from "@/lib/ops/paystack";
import { resolveVehicleActor } from "@/lib/vehicles/actor";
import { getVehicle, getVehicleByRef, markPaid } from "@/lib/vehicles/store";

export async function POST(req: NextRequest) {
  const actor = await resolveVehicleActor(req);
  if (!actor) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    reference?: string;
  };
  let record = body.id ? await getVehicle(body.id) : null;
  if (!record && body.reference) {
    record = await getVehicleByRef(body.reference);
  }
  if (!record || record.ownerEmail !== actor.email) {
    return NextResponse.json({ ok: false, error: "Vehicle not found." }, { status: 404 });
  }
  if (record.status === "ACTIVE") {
    return NextResponse.json({ ok: true, record });
  }
  if (!isPaystackConfigured()) {
    const updated = await markPaid(record.id, body.reference || "local");
    return NextResponse.json({ ok: true, record: updated });
  }
  const reference = body.reference || record.paystackRef;
  if (!reference) {
    return NextResponse.json(
      { ok: false, error: "Missing payment reference." },
      { status: 400 },
    );
  }
  const verified = await verifyTransaction(reference);
  if (!verified.ok || verified.data?.status !== "success") {
    return NextResponse.json(
      { ok: false, error: verified.error || "Payment is not complete yet." },
      { status: 402 },
    );
  }
  const updated = await markPaid(record.id, reference);
  return NextResponse.json({ ok: true, record: updated });
}
