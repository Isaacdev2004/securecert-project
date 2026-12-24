import { NextResponse } from "next/server";
import { requireDeskStaff } from "@/lib/ops/desk-auth";
import { listTickets } from "@/lib/ops/desk-store";

export async function GET() {
  const staff = await requireDeskStaff();
  if (!staff.ok) {
    return NextResponse.json({ ok: false, error: staff.error }, { status: staff.status });
  }
  const tickets = await listTickets();
  return NextResponse.json({ ok: true, tickets });
}
