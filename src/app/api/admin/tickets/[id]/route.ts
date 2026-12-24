import { NextRequest, NextResponse } from "next/server";
import { requireDeskStaff } from "@/lib/ops/desk-auth";
import {
  addTicketMessage,
  getTicket,
  patchTicket,
  type TicketStatus,
} from "@/lib/ops/desk-store";

const STATUSES: TicketStatus[] = ["OPEN", "PENDING", "RESOLVED", "CLOSED"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const staff = await requireDeskStaff();
  if (!staff.ok) {
    return NextResponse.json({ ok: false, error: staff.error }, { status: staff.status });
  }
  const { id } = await params;
  const row = await getTicket(id);
  if (!row) {
    return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, ...row });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const staff = await requireDeskStaff();
  if (!staff.ok) {
    return NextResponse.json({ ok: false, error: staff.error }, { status: staff.status });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const message = String(body.body || body.message || "").trim();
  if (message) {
    const updated = await addTicketMessage({
      ticketId: id,
      author: "STAFF",
      name: "LegitScan support",
      body: message,
    });
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }
    if (body.status && STATUSES.includes(body.status)) {
      await patchTicket(id, { status: body.status });
    }
    const row = await getTicket(id);
    return NextResponse.json({ ok: true, ...row });
  }
  if (body.status && STATUSES.includes(body.status)) {
    const ticket = await patchTicket(id, { status: body.status });
    if (!ticket) {
      return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ticket });
  }
  return NextResponse.json({ ok: false, error: "Nothing to update." }, { status: 400 });
}
