import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import type { EducationLevel } from "@/lib/authenticity/symbols";
import { issueToLedger, toPublicCredential } from "@/lib/ledger";
import type { LedgerFamily } from "@/lib/ledger/types";
import { writeAuditEvent } from "@/lib/ops/audit";
import { credentialIssuedEmail, sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { dispatchTenantWebhooks } from "@/lib/ops/webhooks";
import { requireIssuer } from "@/lib/supabase/server-auth";

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "credentials:issue"), 30);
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

  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim();
  const matricNumber = String(body.matricNumber || body.matric || "").trim();
  const program = String(body.program || body.title || "").trim();
  const title = String(body.title || program).trim();
  const classification = String(body.classification || "").trim();
  const graduationYear = Number(body.graduationYear) || new Date().getFullYear();
  const family = (String(body.family || body.rail || "EDUCATION").toUpperCase() ||
    "EDUCATION") as LedgerFamily;
  const educationLevelRaw = body.educationLevel
    ? String(body.educationLevel).toUpperCase()
    : null;
  const educationLevel =
    family === "EDUCATION"
      ? ((educationLevelRaw as EducationLevel) || "UNIVERSITY")
      : null;

  if (!fullName || !matricNumber || !title) {
    return NextResponse.json(
      {
        ok: false,
        error: "fullName, matricNumber, and title are required.",
      },
      { status: 400 },
    );
  }

  // Tenant is always taken from the authenticated profile (no body spoofing).
  let tenantId = DEFAULT_TENANT_ID;
  let tenantName = body.tenantName
    ? String(body.tenantName)
    : "Lagos Authenticity Hub";

  if (auth.ok) {
    if (auth.ctx.profile.role === "SUPER_ADMIN") {
      tenantId = body.tenantId
        ? String(body.tenantId)
        : auth.ctx.profile.tenantId || DEFAULT_TENANT_ID;
    } else {
      tenantId = auth.ctx.profile.tenantId!;
    }

    const { data: tenant } = await auth.ctx.client
      .from("tenants")
      .select("name")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenant?.name) tenantName = tenant.name;
  }

  try {
    const holderEmail = email || `${matricNumber.toLowerCase()}@issuer.local`;
    const { record, persistence } = await issueToLedger(
      {
        fullName,
        email: holderEmail,
        matricNumber,
        program: program || title,
        graduationYear,
        title,
        classification: classification || "Issued",
        family: family === "GOVERNMENT" ? "GOVERNMENT" : "EDUCATION",
        educationLevel,
        tenantId,
        tenantName,
      },
      auth.ok ? { supabase: auth.ctx.client } : undefined,
    );

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000");
    const verifyPath = `/verify?q=${encodeURIComponent(record.did)}`;
    const verifyUrl = `${appUrl.replace(/\/$/, "")}${verifyPath}`;

    if (email) {
      const mail = credentialIssuedEmail({
        holder: fullName,
        title,
        did: record.did,
        verifyUrl,
      });
      void sendEmail({ to: email, ...mail });
    }

    void dispatchTenantWebhooks({
      tenantId,
      type: "credential.issued",
      data: {
        id: record.id,
        did: record.did,
        title: record.title,
        holder: record.holder,
        status: record.status,
      },
      client: auth.ok ? auth.ctx.client : null,
    });

    if (auth.ok) {
      void writeAuditEvent(
        {
          actorId: auth.ctx.profile.id,
          actorEmail: auth.ctx.profile.email,
          tenantId,
          action: "credential.issue",
          resourceType: "credential",
          resourceId: record.id,
          detail: { did: record.did, persistence },
        },
        auth.ctx.client,
      );
    }

    return NextResponse.json({
      ok: true,
      persistence,
      credential: {
        id: record.id,
        recipientId: record.recipientId,
        did: record.did,
        status: record.status,
        rail: record.family,
        educationLevel: record.educationLevel,
        credentialType: record.credentialType,
        title: record.title,
        classification: record.classification,
        issuedAt: record.issuedAt,
        revokedAt: record.revokedAt,
        revokeReason: record.revokeReason,
        merkleRoot: record.merkleRoot,
        signature: record.signature,
        signingKeyId: record.signingKeyId,
        signingAlg: record.signingAlg,
        createdAt: record.createdAt,
        holder: record.holder,
        email: record.email,
        matricNumber: record.matric,
        program: record.program,
        graduationYear: record.graduationYear,
      },
      public: toPublicCredential(record),
      verifyPath,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Issue failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
