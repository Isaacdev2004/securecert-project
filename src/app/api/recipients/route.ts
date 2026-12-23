import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";
import { randomUUID } from "crypto";

export async function GET(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "recipients:get"), 120);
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

  if (!tenantId) {
    return NextResponse.json({ ok: false, error: "tenantId required" }, { status: 400 });
  }

  const { data, error } = await auth.ctx.client
    .from("recipients")
    .select(
      "id, tenant_id, matric_number, full_name, email, program, graduation_year, created_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    recipients: (data || []).map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      matricNumber: r.matric_number,
      fullName: r.full_name,
      email: r.email,
      program: r.program,
      graduationYear: r.graduation_year,
      createdAt: r.created_at,
    })),
  });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "recipients:post"), 40);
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
    return NextResponse.json({ ok: false, error: "No tenant assigned" }, { status: 403 });
  }

  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim();
  const matricNumber = String(body.matricNumber || "").trim();
  const program = String(body.program || "").trim();
  const graduationYear = Number(body.graduationYear) || new Date().getFullYear();

  if (!fullName || !matricNumber) {
    return NextResponse.json(
      { ok: false, error: "fullName and matricNumber required" },
      { status: 400 },
    );
  }

  const emailKey = email.toLowerCase();
  if (emailKey && !emailKey.endsWith("@issuer.local")) {
    const { data: existing } = await auth.ctx.client
      .from("recipients")
      .select("id")
      .eq("tenant_id", tenantId)
      .ilike("email", emailKey.replace(/[%_\\]/g, "\\$&"))
      .limit(1);
    if (existing?.length) {
      return NextResponse.json(
        {
          ok: false,
          error: "This email is already on the roster.",
        },
        { status: 409 },
      );
    }
  }

  const id = randomUUID();
  const { data, error } = await auth.ctx.client
    .from("recipients")
    .insert({
      id,
      tenant_id: tenantId,
      full_name: fullName,
      email,
      matric_number: matricNumber,
      program,
      graduation_year: graduationYear,
      metadata: { source: "api/recipients" },
    })
    .select("id, matric_number, full_name, email, program, graduation_year")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId,
      action: "recipient.create",
      resourceType: "recipient",
      resourceId: id,
      detail: { matricNumber, fullName },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    recipient: {
      id: data.id,
      matricNumber: data.matric_number,
      fullName: data.full_name,
      email: data.email,
      program: data.program,
      graduationYear: data.graduation_year,
    },
  });
}
