import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { requireUser } from "@/lib/supabase/server-auth";
import { resolveTxt } from "dns/promises";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Verify DNS TXT challenge for a tenant domain.
 * Looks up `_legitscan.<domain>` for `legitscan-verify=<token>`.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    auth.ctx.profile.role !== "INSTITUTION" &&
    auth.ctx.profile.role !== "PARTNER"
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { id } = await ctx.params;
  if (
    auth.ctx.profile.role !== "SUPER_ADMIN" &&
    auth.ctx.profile.tenantId !== id
  ) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { data: challenge, error } = await auth.ctx.client
    .from("dns_challenges")
    .select("id, domain, token, verified_at")
    .eq("tenant_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !challenge) {
    return NextResponse.json(
      { ok: false, error: "No DNS challenge found for tenant" },
      { status: 404 },
    );
  }

  const host = `_legitscan.${challenge.domain}`;
  let records: string[][] = [];
  try {
    records = await resolveTxt(host);
  } catch (err) {
    return NextResponse.json({
      ok: false,
      verified: false,
      host,
      error: err instanceof Error ? err.message : "DNS lookup failed",
    });
  }

  const flat = records.map((r) => r.join(""));
  const expected = `legitscan-verify=${challenge.token}`;
  const verified = flat.some((v) => v.includes(expected));

  if (verified) {
    await auth.ctx.client
      .from("dns_challenges")
      .update({ verified_at: new Date().toISOString() })
      .eq("id", challenge.id);

    await auth.ctx.client
      .from("tenants")
      .update({
        branding: { domain: challenge.domain, dnsVerified: true },
      })
      .eq("id", id);

    await writeAuditEvent(
      {
        actorId: auth.ctx.profile.id,
        actorEmail: auth.ctx.profile.email,
        tenantId: id,
        action: "tenant.dns_verified",
        resourceType: "tenant",
        resourceId: id,
        detail: { domain: challenge.domain, host },
      },
      auth.ctx.client,
    );
  }

  return NextResponse.json({
    ok: true,
    verified,
    host,
    expected,
    observed: flat,
  });
}
