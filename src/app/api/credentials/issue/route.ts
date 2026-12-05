import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { issueToLedger, toPublicCredential } from "@/lib/ledger";
import type { EducationLevel } from "@/lib/authenticity/symbols";
import type { LedgerFamily } from "@/lib/ledger/types";
import { requireIssuer } from "@/lib/supabase/server-auth";

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";

export async function POST(req: NextRequest) {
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
    const { record, persistence } = await issueToLedger(
      {
        fullName,
        email: email || `${matricNumber.toLowerCase()}@issuer.local`,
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
      verifyPath: `/verify?q=${encodeURIComponent(record.did)}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Issue failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
