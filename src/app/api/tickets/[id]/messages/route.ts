import { NextRequest, NextResponse } from "next/server";
import { addTicketMessage, getTicket } from "@/lib/ops/desk-store";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const message = String(body.body || body.message || "").trim();
  if (!email || !message) {
    return NextResponse.json(
      { ok: false, error: "Email and message are required." },
      { status: 400 },
    );
  }
  const row = await getTicket(id);
  if (!row || row.ticket.email !== email) {
    return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
  }
  const updated = await addTicketMessage({
    ticketId: row.ticket.id,
    author: "CUSTOMER",
    name: row.ticket.name,
    body: message,
  });
  return NextResponse.json({ ok: true, ...updated });
}
