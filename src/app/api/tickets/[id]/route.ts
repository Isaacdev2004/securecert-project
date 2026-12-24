import { NextRequest, NextResponse } from "next/server";
import { getTicket } from "@/lib/ops/desk-store";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const email = String(req.nextUrl.searchParams.get("email") || "").trim().toLowerCase();
  const row = await getTicket(id);
  if (!row) {
    return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
  }
  if (email && row.ticket.email !== email) {
    return NextResponse.json({ ok: false, error: "Ticket not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, ...row });
}
