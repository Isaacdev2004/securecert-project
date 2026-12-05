import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { settlementPaidEmail, sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

/** Mark settlement paid (status automation — bank NIP stays external). */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(clientKey(req, "settlements:patch"), 20);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const status = String(body.status || "PAID").toUpperCase();
  const paymentRef = body.paymentRef ? String(body.paymentRef).trim() : null;

  if (!["PAID", "PENDING", "DRAFT"].includes(status)) {
    return NextResponse.json({ ok: false, error: "Invalid status" }, { status: 400 });
  }

  const { data: existing } = await auth.ctx.client
    .from("settlements")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    existing.tenant_id !== auth.ctx.profile.tenantId
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const patch: Record<string, unknown> = { status };
  if (status === "PAID") {
    patch.paid_at = new Date().toISOString();
    if (paymentRef) patch.payment_ref = paymentRef;
  }

  const { data, error } = await auth.ctx.client
    .from("settlements")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: existing.tenant_id,
      action: "settlement.status",
      resourceType: "settlement",
      resourceId: id,
      detail: { status, paymentRef },
    },
    auth.ctx.client,
  );

  if (status === "PAID" && auth.ctx.profile.email) {
    const mail = settlementPaidEmail({
      period: data.period,
      netNgn: Number(data.net_ngn) || 0,
      paymentRef: data.payment_ref || undefined,
    });
    void sendEmail({ to: auth.ctx.profile.email, ...mail });
  }

  return NextResponse.json({
    ok: true,
    settlement: data,
    note: "Marked in-app only — bank/NIP payout is external.",
  });
}
