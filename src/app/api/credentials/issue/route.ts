import { NextRequest, NextResponse } from "next/server";
import {
  isDemoAuthAllowedServer,
  isSmokeIssueAuthorized,
} from "@/lib/auth-mode";
import type { EducationLevel } from "@/lib/authenticity/symbols";
import {
  describeHolderConflict,
  findHolderConflict,
  issueToLedger,
  toPublicCredential,
} from "@/lib/ledger";
import type { LedgerFamily } from "@/lib/ledger/types";
import { writeAuditEvent } from "@/lib/ops/audit";
import { credentialIssuedEmail, sendEmail } from "@/lib/ops/email";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { dispatchTenantWebhooks } from "@/lib/ops/webhooks";
import { requireOrgPrivilege } from "@/lib/institution/privileges";
import { requireMachineIssuer, machineActor } from "@/lib/supabase/machine-auth";
import { requireIssuer } from "@/lib/supabase/server-auth";

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "credentials:issue"), 30);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const demoAllowed = isDemoAuthAllowedServer();
  const smokeAllowed = isSmokeIssueAuthorized(
    req.headers.get("x-legitscan-smoke"),
  );
  const machine = await requireMachineIssuer(req, "credential:issue");
  const sessionAuth = machine.ok ? null : await requireIssuer();

  if (sessionAuth?.ok) {
    const privilege = await requireOrgPrivilege(sessionAuth.ctx, "issue");
    if (!privilege.ok) {
      return NextResponse.json(
        { ok: false, error: privilege.error },
        { status: privilege.status },
      );
    }
  }

  if (
    !machine.ok &&
    (!sessionAuth || !sessionAuth.ok) &&
    !demoAllowed &&
    !smokeAllowed
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          (!sessionAuth || !sessionAuth.ok ? sessionAuth?.error : null) ||
          machine.error ||
          "Unauthorized",
      },
      {
        status:
          !sessionAuth || !sessionAuth.ok
            ? sessionAuth?.status || machine.status
            : machine.status,
      },
    );
  }

  const db = machine.ok
    ? machine.db
    : sessionAuth && sessionAuth.ok
      ? sessionAuth.ctx.client
      : null;
  const authed = machine.ok || Boolean(sessionAuth && sessionAuth.ok);

  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim();
  const matricNumber = String(body.matricNumber || body.matric || "").trim();
  const program = String(body.program || body.title || "").trim();
  const title = String(body.title || program).trim();
  const classification = String(body.classification || "").trim();
  const graduationYear = Number(body.graduationYear) || new Date().getFullYear();
  const familyRaw = String(body.family || body.rail || "EDUCATION")
    .toUpperCase()
    .trim();
  const allowedFamilies: LedgerFamily[] = [
    "EDUCATION",
    "GOVERNMENT",
    "ID_CARD",
    "MEDICAL",
    "WEDDING",
    "PRODUCT",
  ];
  const family = (
    familyRaw === "WEDDING"
      ? "MEDICAL"
      : allowedFamilies.includes(familyRaw as LedgerFamily)
        ? familyRaw
        : "EDUCATION"
  ) as LedgerFamily;
  const educationLevelRaw = body.educationLevel
    ? String(body.educationLevel).toUpperCase()
    : null;
  const idCardSectorRaw = body.idCardSector
    ? String(body.idCardSector).toUpperCase()
    : null;
  const idCardSector =
    family === "ID_CARD"
      ? idCardSectorRaw === "BUSINESS"
        ? ("BUSINESS" as const)
        : ("EDUCATION" as const)
      : null;
  const validLevels = ["PRIMARY", "SECONDARY", "UNIVERSITY", "PROFESSIONAL"];
  const levelFromBody =
    educationLevelRaw && validLevels.includes(educationLevelRaw)
      ? (educationLevelRaw as EducationLevel)
      : null;
  // ID cards carry a seal level so the card seal matches the issuer's certificate seal.
  const educationLevel =
    family === "EDUCATION"
      ? levelFromBody || "UNIVERSITY"
      : family === "ID_CARD"
        ? levelFromBody || (idCardSector === "EDUCATION" ? "UNIVERSITY" : null)
        : null;
  const photoUrl = body.photoUrl ? String(body.photoUrl).trim() : null;
  const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
  const batchCode = body.batchCode
    ? String(body.batchCode).trim()
    : family === "PRODUCT"
      ? matricNumber
      : null;
  const { normalizeExpiresAt } = await import("@/lib/ledger/validity");
  const validityOn = body.validityEnabled !== false && body.validityEnabled !== "false";
  const expiresAt = normalizeExpiresAt(
    body.expiresAt ? String(body.expiresAt) : null,
    validityOn,
  );
  const renewalReminderEnabled = Boolean(
    expiresAt && body.renewalReminderEnabled !== false && body.renewalReminderEnabled !== "false",
  );
  const recipientPasscode = body.recipientPasscode
    ? String(body.recipientPasscode).trim()
    : body.passcode
      ? String(body.passcode).trim()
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

  // Tenant from session/M2M — body tenantId only for SUPER_ADMIN.
  let tenantId = DEFAULT_TENANT_ID;
  let tenantName = body.tenantName
    ? String(body.tenantName)
    : "Lagos Authenticity Hub";

  if (machine.ok) {
    tenantId = machine.ctx.tenantId || DEFAULT_TENANT_ID;
    if (body.tenantId && machine.ctx.profile?.role === "SUPER_ADMIN") {
      tenantId = String(body.tenantId);
    }
  } else if (sessionAuth && sessionAuth.ok) {
    if (sessionAuth.ctx.profile.role === "SUPER_ADMIN") {
      tenantId = body.tenantId
        ? String(body.tenantId)
        : sessionAuth.ctx.profile.tenantId || DEFAULT_TENANT_ID;
    } else {
      tenantId = sessionAuth.ctx.profile.tenantId!;
    }
  }

  if (db) {
    const { data: tenant } = await db
      .from("tenants")
      .select("name")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenant?.name) tenantName = tenant.name;
  }

  try {
    const holderEmail = email || `${matricNumber.toLowerCase()}@issuer.local`;

    // One ID card and one certificate per email (per issuer).
    const conflict = await findHolderConflict({
      tenantId,
      email: holderEmail,
      family,
      matricNumber,
      client: db,
    });
    if (conflict) {
      return NextResponse.json(
        {
          ok: false,
          code:
            conflict.kind === "DID" ? "DUPLICATE_REFERENCE" : "DUPLICATE_EMAIL",
          error: describeHolderConflict(conflict, holderEmail),
          existingDid: conflict.did || undefined,
        },
        { status: 409 },
      );
    }

    const { record, persistence, recipientPasscode: issuedPasscode } =
      await issueToLedger(
        {
          fullName,
          email: holderEmail,
          matricNumber,
          program: program || title,
          graduationYear,
          title,
          classification: classification || "Issued",
          family,
          educationLevel,
          photoUrl,
          imageUrl,
          idCardSector,
          batchCode,
          expiresAt,
          renewalReminderEnabled,
          recipientPasscode,
          tenantId,
          tenantName,
        },
        db ? { supabase: db } : undefined,
      );

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000");
    const verifyPath = `/verify?q=${encodeURIComponent(record.did)}`;
    const verifyUrl = `${appUrl.replace(/\/$/, "")}${verifyPath}`;

    // Email the holder their private passcode. Awaited so serverless hosts do not
    // drop the request after the response is sent.
    let emailStatus: "sent" | "skipped" | "failed" | "none" = "none";
    let emailError: string | undefined;
    if (email) {
      const mail = credentialIssuedEmail({
        holder: fullName,
        title,
        did: record.did,
        verifyUrl,
        expiresAt: record.expiresAt,
        renewalReminderEnabled: record.renewalReminderEnabled,
        recipientPasscode: issuedPasscode,
        kind: family === "ID_CARD" ? "ID card" : "credential",
      });
      const sent = await sendEmail({ to: email, ...mail });
      emailStatus = sent.skipped ? "skipped" : sent.ok ? "sent" : "failed";
      if (!sent.ok) emailError = sent.error;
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
      client: db,
    });

    if (authed) {
      const actor = machine.ok
        ? machineActor(machine.ctx)
        : sessionAuth && sessionAuth.ok
          ? {
              actorId: sessionAuth.ctx.profile.id,
              actorEmail: sessionAuth.ctx.profile.email,
            }
          : { actorId: null, actorEmail: "demo" };
      void writeAuditEvent(
        {
          actorId: actor.actorId,
          actorEmail: actor.actorEmail,
          tenantId,
          action: "credential.issue",
          resourceType: "credential",
          resourceId: record.id,
          detail: {
            did: record.did,
            persistence,
            authMode: machine.ok ? machine.ctx.mode : "session",
          },
        },
        db,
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
        photoUrl: record.photoUrl,
        imageUrl: record.imageUrl,
        idCardSector: record.idCardSector,
        batchCode: record.batchCode,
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
      /** Shown once — give this PIN to the recipient; it is not in the QR. */
      recipientPasscode: issuedPasscode,
      /** Whether the passcode email reached the mail provider. */
      emailStatus,
      emailError,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Issue failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
