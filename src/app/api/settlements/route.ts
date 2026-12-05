import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { listLedgerRecords } from "@/lib/ledger/list";
import { requireIssuer } from "@/lib/supabase/server-auth";

const RETAIL = 250;
const COGS = 120;

/** List or generate period settlements from ledger volume. */
export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "settlements:get"), 40);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? req.nextUrl.searchParams.get("tenantId") || auth.ctx.profile.tenantId
      : auth.ctx.profile.tenantId;

  let q = auth.ctx.client
    .from("settlements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (tenantId) q = q.eq("tenant_id", tenantId);

  const { data, error } = await q;
  if (error) {
    // Table may not exist yet before migration — fall back to live estimate
    const { records } = await listLedgerRecords({ tenantId });
    const period = new Date().toISOString().slice(0, 7);
    const certCount = records.length;
    return NextResponse.json({
      ok: true,
      source: "ledger-estimate",
      settlements: [
        {
          id: `est-${period}`,
          tenant_id: tenantId,
          period,
          cert_count: certCount,
          gross_ngn: certCount * RETAIL,
          cogs_ngn: certCount * COGS,
          net_ngn: certCount * (RETAIL - COGS),
          status: "DRAFT",
        },
      ],
    });
  }

  return NextResponse.json({ ok: true, source: "db", settlements: data || [] });
}

/** Upsert current-month settlement from ledger counts. */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "settlements:post"), 10);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const tenantId =
    auth.ctx.profile.role === "SUPER_ADMIN"
      ? String(body.tenantId || auth.ctx.profile.tenantId || "")
      : auth.ctx.profile.tenantId;

  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const period =
    String(body.period || "").trim() || new Date().toISOString().slice(0, 7);
  const { records } = await listLedgerRecords({ tenantId });
  const certCount = records.length;
  const row = {
    tenant_id: tenantId,
    period,
    cert_count: certCount,
    gross_ngn: certCount * RETAIL,
    cogs_ngn: certCount * COGS,
    net_ngn: certCount * (RETAIL - COGS),
    status: "PENDING",
    metadata: { retail: RETAIL, cogs: COGS, generatedAt: new Date().toISOString() },
  };

  const { data, error } = await auth.ctx.client
    .from("settlements")
    .upsert(row, { onConflict: "tenant_id,period" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId,
      action: "settlement.generate",
      resourceType: "settlement",
      resourceId: data.id,
      detail: { period, certCount },
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true, settlement: data });
}
