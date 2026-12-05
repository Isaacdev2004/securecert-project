import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireUser } from "@/lib/supabase/server-auth";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "audit:get"), 60);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const limit = Math.min(
    200,
    Number(req.nextUrl.searchParams.get("limit")) || 50,
  );

  let q = auth.ctx.client
    .from("audit_events")
    .select(
      "id, actor_email, tenant_id, action, resource_type, resource_id, detail, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, events: data || [] });
}
