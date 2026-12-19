import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { listLedgerRecords } from "@/lib/ledger/list";
import { getAuthedContext } from "@/lib/supabase/server-auth";

/**
 * List credentials + live stats from the shared ledger (file + Supabase).
 * Issuers see their tenant; verifiers / super-admins / demo see all.
 */
export async function GET(req: NextRequest) {
  // Read-only: public verify already exposes issued records. Auth only scopes
  // the list to a tenant when an issuer session is present.
  const demoAllowed = isDemoAuthAllowedServer();
  const ctx = await getAuthedContext();
  const role = ctx?.profile.role;

  const scopeAll =
    req.nextUrl.searchParams.get("scope") === "all" ||
    role === "SUPER_ADMIN" ||
    role === "VERIFIER" ||
    !ctx ||
    demoAllowed;

  // Tenant-scoped for signed-in institution/partner issuers only.
  const tenantId =
    !scopeAll &&
    ctx?.profile.tenantId &&
    (role === "INSTITUTION" || role === "PARTNER")
      ? ctx.profile.tenantId
      : null;

  try {
    const { records, stats } = await listLedgerRecords({ tenantId });

    const credentials = records.map((r) => ({
      id: r.id,
      recipientId: r.recipientId,
      did: r.did,
      status: r.status,
      rail: r.family,
      educationLevel: r.educationLevel,
      credentialType: r.credentialType,
      title: r.title,
      classification: r.classification,
      photoUrl: r.photoUrl,
      imageUrl: r.imageUrl,
      idCardSector: r.idCardSector,
      batchCode: r.batchCode,
      issuedAt: r.issuedAt,
      expiresAt: r.expiresAt,
      revokedAt: r.revokedAt,
      revokeReason: r.revokeReason,
      merkleRoot: r.merkleRoot,
      signature: r.signature,
      signingKeyId: r.signingKeyId,
      signingAlg: r.signingAlg,
      createdAt: r.createdAt,
      holder: r.holder,
      email: r.email,
      matricNumber: r.matric,
      program: r.program,
      graduationYear: r.graduationYear,
      tenantId: r.tenantId,
      tenantName: r.tenantName,
    }));

    const recipients = records.map((r) => ({
      id: r.recipientId,
      fullName: r.holder,
      email: r.email,
      matricNumber: r.matric,
      program: r.program,
      graduationYear: r.graduationYear,
    }));

    // Dedupe recipients by id
    const recipientMap = new Map(recipients.map((r) => [r.id, r]));

    return NextResponse.json({
      ok: true,
      persistence: stats.persistence,
      stats,
      credentials,
      recipients: [...recipientMap.values()],
      viewer: ctx
        ? {
            email: ctx.profile.email,
            role: ctx.profile.role,
            tenantId: ctx.profile.tenantId,
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "List failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
