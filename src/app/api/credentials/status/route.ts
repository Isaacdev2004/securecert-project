import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import {
  setCredentialStatusOnLedger,
  toPublicCredential,
} from "@/lib/ledger";
import { normalizeExpiresAt } from "@/lib/ledger/validity";
import { writeAuditEvent } from "@/lib/ops/audit";
import { notifyCredentialStatusChange } from "@/lib/ops/notify-status";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { dispatchTenantWebhooks } from "@/lib/ops/webhooks";
import { requireOrgPrivilege } from "@/lib/institution/privileges";
import { requireIssuer } from "@/lib/supabase/server-auth";

const ALLOWED = new Set(["ISSUED", "REVOKED", "SUSPENDED"]);

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "credentials:status"), 40);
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
  const status = String(body.status || "").toUpperCase();
  const reason = body.reason ? String(body.reason).trim() : null;
  const renew = body.renew === true || body.validityEnabled === true;
  const expiresAt = renew
    ? normalizeExpiresAt(body.expiresAt ? String(body.expiresAt) : null, true)
    : body.clearExpiry === true
      ? null
      : undefined;

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "id or did is required." },
      { status: 400 },
    );
  }
  if (!ALLOWED.has(status) && expiresAt === undefined) {
    return NextResponse.json(
      { ok: false, error: "status must be ISSUED, REVOKED, or SUSPENDED." },
      { status: 400 },
    );
  }

  const nextStatus = ALLOWED.has(status)
    ? (status as "ISSUED" | "REVOKED" | "SUSPENDED")
    : "ISSUED";

  try {
    const { record, persistence } = await setCredentialStatusOnLedger(
      id,
      nextStatus,
      {
        supabase: auth.ok ? auth.ctx.client : undefined,
        reason,
        expiresAt,
      },
    );
    if (!record) {
      return NextResponse.json(
        { ok: false, error: "Credential not found on shared ledger." },
        { status: 404 },
      );
    }

    const publicStatus =
      nextStatus === "ISSUED" ? "VALID" : nextStatus;

    void dispatchTenantWebhooks({
      tenantId: record.tenantId,
      type:
        nextStatus === "REVOKED"
          ? "credential.revoked"
          : nextStatus === "SUSPENDED"
            ? "credential.suspended"
            : "credential.restored",
      data: {
        id: record.id,
        did: record.did,
        status: record.status,
        expiresAt: record.expiresAt,
      },
      client: auth.ok ? auth.ctx.client : null,
    });

    void notifyCredentialStatusChange({
      email: record.email,
      holder: record.holder,
      title: record.title,
      did: record.did,
      status: publicStatus,
      expiresAt: record.expiresAt,
      reason,
      issuerName: record.tenantName,
    });

    if (auth.ok) {
      void writeAuditEvent(
        {
          actorId: auth.ctx.profile.id,
          actorEmail: auth.ctx.profile.email,
          tenantId: record.tenantId,
          action: "credential.status",
          resourceType: "credential",
          resourceId: record.id,
          detail: { did: record.did, status: nextStatus, persistence, expiresAt },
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
        expiresAt: record.expiresAt,
      },
      public: toPublicCredential(record),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Status update failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
