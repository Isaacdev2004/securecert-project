import { NextRequest, NextResponse } from "next/server";
import { resolveVehicleActor } from "@/lib/vehicles/actor";
import { getVehicle, patchVehicle } from "@/lib/vehicles/store";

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
  if (record.status !== "ACTIVE" && record.status !== "STOLEN") {
    return NextResponse.json(
      { ok: false, error: "Pay for the QR before transferring it." },
      { status: 400 },
    );
  }
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
  };
  const toEmail = String(body.email || "").trim().toLowerCase();
  if (!toEmail.includes("@")) {
    return NextResponse.json(
      { ok: false, error: "Enter the buyer’s LegitScan email." },
      { status: 400 },
    );
  }
  if (toEmail === actor.email) {
    return NextResponse.json(
      { ok: false, error: "You already own this QR." },
      { status: 400 },
    );
  }
  const toName = String(body.name || toEmail).trim();
  const updated = await patchVehicle(record.id, {
    ownerEmail: toEmail,
    ownerName: toName,
    ownerUserId: "",
    transfers: [
      ...record.transfers,
      {
        at: new Date().toISOString(),
        fromEmail: actor.email,
        fromName: actor.name,
        toEmail,
        toName,
      },
    ],
  });
  return NextResponse.json({ ok: true, record: updated });
}
