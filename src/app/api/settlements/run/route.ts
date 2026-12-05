import { NextRequest, NextResponse } from "next/server";
import { listLedgerRecords } from "@/lib/ledger/list";
import { writeAuditEvent } from "@/lib/ops/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

const RETAIL = 250;
const COGS = 120;

/**
 * Month-end settlement upsert for all ACTIVE tenants.
 * Auth: SUPER_ADMIN session OR Bearer CRON_SECRET / LEGITSCAN_CRON_SECRET.
 * Vercel Cron invokes GET — POST also supported for manual runs.
 */
async function runSettlements(req: NextRequest) {
  const cronSecret =
    process.env.LEGITSCAN_CRON_SECRET || process.env.CRON_SECRET || "";
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const cronOk = Boolean(cronSecret && bearer && bearer === cronSecret);

  if (!cronOk) {
    const auth = await requireSuperAdmin();
    if (!auth.ok) {
      return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
    }
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Service role required" },
      { status: 503 },
    );
  }

  const body =
    req.method === "GET"
      ? Object.fromEntries(req.nextUrl.searchParams.entries())
      : await req.json().catch(() => ({}));
  const period =
    String(body.period || "").trim() || new Date().toISOString().slice(0, 7);

  const { data: tenants, error } = await admin
    .from("tenants")
    .select("id, name, kind, status")
    .eq("status", "ACTIVE");

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const results: { tenantId: string; certCount: number; id?: string; error?: string }[] =
    [];

  for (const t of tenants || []) {
    if (t.kind === "PLATFORM") continue;
    const { records } = await listLedgerRecords({ tenantId: t.id });
    const certCount = records.length;
    const row = {
      tenant_id: t.id,
      period,
      cert_count: certCount,
      gross_ngn: certCount * RETAIL,
      cogs_ngn: certCount * COGS,
      net_ngn: certCount * (RETAIL - COGS),
      status: "PENDING",
      metadata: {
        retail: RETAIL,
        cogs: COGS,
        generatedAt: new Date().toISOString(),
        source: "settlements.run",
      },
    };
    const { data, error: upErr } = await admin
      .from("settlements")
      .upsert(row, { onConflict: "tenant_id,period" })
      .select("id")
      .single();
    results.push({
      tenantId: t.id,
      certCount,
      id: data?.id,
      error: upErr?.message,
    });
  }

  await writeAuditEvent(
    {
      actorId: null,
      actorEmail: cronOk ? "cron" : "super_admin",
      tenantId: null,
      action: "settlement.run",
      resourceType: "settlement",
      resourceId: period,
      detail: { count: results.length, period },
    },
    admin,
  );

  return NextResponse.json({
    ok: true,
    period,
    results,
    note: "Statuses set to PENDING — use PATCH /api/settlements/[id] to mark PAID after external payout.",
  });
}

export async function GET(req: NextRequest) {
  return runSettlements(req);
}

export async function POST(req: NextRequest) {
  return runSettlements(req);
}
