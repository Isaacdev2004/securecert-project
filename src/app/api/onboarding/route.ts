import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AFFILIATE_COOKIE, recordReferral } from "@/lib/ops/desk-store";
import {
  partnerLeadConfirmEmail,
  partnerLeadNotifyEmail,
  sendEmail,
} from "@/lib/ops/email";

function inboxEmail(): string | null {
  const explicit = String(process.env.LEADS_INBOX_EMAIL || "").trim();
  if (explicit) return explicit;
  const from = String(process.env.RESEND_FROM_EMAIL || "");
  const match = from.match(/<([^>]+)>/);
  return (match?.[1] || from || "").trim() || null;
}

function composeNotes(body: Record<string, unknown>, notes: string | null) {
  const extra = [
    body.partner_kind ? `Partner type: ${String(body.partner_kind).trim()}` : "",
    body.phone ? `Phone: ${String(body.phone).trim()}` : "",
    body.region ? `Region: ${String(body.region).trim()}` : "",
    body.reach ? `Reach: ${String(body.reach).trim()}` : "",
  ].filter(Boolean);
  const merged = [...extra, notes].filter(Boolean).join("\n");
  return merged || null;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const organization_name = String(body.organization_name || body.organization || "").trim();
  const contact_email = String(body.contact_email || body.email || "").trim();
  const contact_name = String(body.contact_name || body.name || "").trim();
  const persona = String(body.persona || "").trim() || null;
  const notes = composeNotes(
    body as Record<string, unknown>,
    String(body.notes || "").trim() || null,
  );
  const preferred_tier = String(body.preferred_tier || body.tier || "").trim() || null;

  if (!organization_name || !contact_email) {
    return NextResponse.json(
      { ok: false, error: "organization_name and contact_email are required." },
      { status: 400 },
    );
  }

  const affCode = String(
    body.affiliate_code || req.cookies.get(AFFILIATE_COOKIE)?.value || "",
  )
    .trim()
    .toUpperCase();
  if (affCode) {
    await recordReferral({
      code: affCode,
      kind: "LEAD",
      email: contact_email,
      organization: organization_name,
      notes: persona || notes,
    });
  }

  const supabase = await createClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("onboarding_requests")
      .insert({
        organization_name,
        contact_email,
        contact_name: contact_name || null,
        persona,
        notes,
        preferred_tier,
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    await notifyPartnerLead({
      id: data.id,
      organization_name,
      contact_name,
      contact_email,
      persona,
      notes,
    });
    return NextResponse.json({ ok: true, id: data.id });
  }

  const demoId = `demo-${Date.now()}`;
  await notifyPartnerLead({
    id: demoId,
    organization_name,
    contact_name,
    contact_email,
    persona,
    notes,
  });
  return NextResponse.json({
    ok: true,
    id: demoId,
    demo: true,
    message: "Onboarding request accepted in demo mode.",
  });
}

async function notifyPartnerLead(opts: {
  id: string;
  organization_name: string;
  contact_name: string;
  contact_email: string;
  persona: string | null;
  notes: string | null;
}) {
  if (opts.persona !== "CHANNEL_PARTNER") return;
  const desk = inboxEmail();
  const notify = partnerLeadNotifyEmail({
    id: opts.id,
    organization: opts.organization_name,
    name: opts.contact_name,
    email: opts.contact_email,
    notes: opts.notes,
  });
  if (desk) {
    await sendEmail({ to: desk, ...notify });
  }
  if (opts.contact_email) {
    await sendEmail({
      to: opts.contact_email,
      ...partnerLeadConfirmEmail({ name: opts.contact_name, id: opts.id }),
    });
  }
}
