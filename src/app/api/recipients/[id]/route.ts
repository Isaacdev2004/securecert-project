import { NextRequest, NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireOrgPrivilege } from "@/lib/institution/privileges";
import { requireIssuer } from "@/lib/supabase/server-auth";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const rl = rateLimit(clientKey(req, "recipients:patch"), 40);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const privilege = await requireOrgPrivilege(auth.ctx, "edit_recipient");
  if (!privilege.ok) {
    return NextResponse.json(
      { ok: false, error: privilege.error },
      { status: privilege.status },
    );
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (body.fullName != null) patch.full_name = String(body.fullName).trim();
  if (body.email != null) patch.email = String(body.email).trim();
  if (body.matricNumber != null) patch.matric_number = String(body.matricNumber).trim();
  if (body.program != null) patch.program = String(body.program).trim();
  if (body.graduationYear != null) {
    patch.graduation_year = Number(body.graduationYear);
  }

  let q = auth.ctx.client.from("recipients").update(patch).eq("id", id);
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }
  const { data, error } = await q
    .select("id, matric_number, full_name, email, program, graduation_year")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: auth.ctx.profile.tenantId,
      action: "recipient.update",
      resourceType: "recipient",
      resourceId: id,
      detail: patch,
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

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const rl = rateLimit(clientKey(req, "recipients:delete"), 40);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireIssuer();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const privilege = await requireOrgPrivilege(auth.ctx, "edit_recipient");
  if (!privilege.ok) {
    return NextResponse.json(
      { ok: false, error: privilege.error },
      { status: privilege.status },
    );
  }

  const { id } = await ctx.params;
  let q = auth.ctx.client.from("recipients").delete().eq("id", id);
  if (auth.ctx.profile.role !== "SUPER_ADMIN" && auth.ctx.profile.tenantId) {
    q = q.eq("tenant_id", auth.ctx.profile.tenantId);
  }
  const { error } = await q;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: auth.ctx.profile.tenantId,
      action: "recipient.delete",
      resourceType: "recipient",
      resourceId: id,
    },
    auth.ctx.client,
  );

  return NextResponse.json({ ok: true });
}
