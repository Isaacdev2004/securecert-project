import { NextRequest, NextResponse } from "next/server";
import {
  createTicket,
  listTickets,
  type TicketCategory,
} from "@/lib/ops/desk-store";
import { sendEmail } from "@/lib/ops/email";

const CATEGORIES: TicketCategory[] = [
  "ONBOARDING",
  "BILLING",
  "TECHNICAL",
  "ACCOUNT",
  "VERIFY",
  "OTHER",
];

export async function GET(req: NextRequest) {
  const email = String(req.nextUrl.searchParams.get("email") || "").trim();
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "email is required." },
      { status: 400 },
    );
  }
  const tickets = await listTickets(email);
  return NextResponse.json({ ok: true, tickets });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim();
  const subject = String(body.subject || "").trim();
  const message = String(body.body || body.message || "").trim();
  const categoryRaw = String(body.category || "OTHER").toUpperCase();
  const category = CATEGORIES.includes(categoryRaw as TicketCategory)
    ? (categoryRaw as TicketCategory)
    : "OTHER";

  if (!name || !email || !subject || !message) {
    return NextResponse.json(
      { ok: false, error: "Name, email, subject, and message are required." },
      { status: 400 },
    );
  }

  const created = await createTicket({
    name,
    email,
    subject,
    category,
    body: message,
  });

  await sendEmail({
    to: email,
    subject: `LegitScan support ${created.ticket.number}: ${subject}`,
    html: `<p>We received your request <strong>${created.ticket.number}</strong>.</p><p>${subject}</p><p>Reply on the support page with this ticket number.</p>`,
    text: `We received your request ${created.ticket.number}.`,
  });

  return NextResponse.json({ ok: true, ticket: created.ticket });
}
