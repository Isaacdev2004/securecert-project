import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { revokeOnLedger, toPublicCredential } from "@/lib/ledger";
import { writeAuditEvent } from "@/lib/ops/audit";
import { notifyCredentialStatusChange } from "@/lib/ops/notify-status";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { dispatchTenantWebhooks } from "@/lib/ops/webhooks";
import { requireOrgPrivilege } from "@/lib/institution/privileges";
import { requireIssuer } from "@/lib/supabase/server-auth";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "credentials:revoke"), 30);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const demoAllowed = isDemoAuthAllowedServer();
  const auth = await requireIssuer();

  if (!auth.ok && !demoAllowed) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  if (auth.ok) {
    const privilege = await requireOrgPrivilege(auth.ctx, "modify_record");
    if (!privilege.ok) {
      return NextResponse.json(
        { ok: false, error: privilege.error },
        { status: privilege.status },
      );
    }
  }

  const id = String(body.id || body.did || "").trim();
  const reason = String(body.reason || "Revoked by registrar").trim();

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "id or did is required." },
      { status: 400 },
    );
  }

  try {
    const { record, persistence } = await revokeOnLedger(
      id,
      reason,
      auth.ok ? { supabase: auth.ctx.client } : undefined,
    );
    if (!record) {
      return NextResponse.json(
        { ok: false, error: "Credential not found on shared ledger." },
        { status: 404 },
      );
    }

    void dispatchTenantWebhooks({
      tenantId: record.tenantId,
      type: "credential.revoked",
      data: {
        id: record.id,
        did: record.did,
        reason: record.revokeReason,
        status: record.status,
      },
      client: auth.ok ? auth.ctx.client : null,
    });

    void notifyCredentialStatusChange({
      email: record.email,
      holder: record.holder,
      title: record.title,
      did: record.did,
      status: "REVOKED",
      expiresAt: record.expiresAt,
      reason: record.revokeReason || reason,
      issuerName: record.tenantName,
    });

    if (auth.ok) {
      void writeAuditEvent(
        {
          actorId: auth.ctx.profile.id,
          actorEmail: auth.ctx.profile.email,
          tenantId: record.tenantId,
          action: "credential.revoke",
          resourceType: "credential",
          resourceId: record.id,
          detail: { did: record.did, reason, persistence },
        },
        auth.ctx.client,
      );
    }

    return NextResponse.json({
      ok: true,
      persistence,
      credential: {
        id: record.id,
        did: record.did,
        status: record.status,
        revokedAt: record.revokedAt,
        revokeReason: record.revokeReason,
      },
      public: toPublicCredential(record),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Revoke failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
