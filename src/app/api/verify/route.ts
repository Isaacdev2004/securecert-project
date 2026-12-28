import { NextRequest, NextResponse } from "next/server";
import {
  evaluateRecordCrypto,
  lookupLedger,
  toPublicCredential,
} from "@/lib/ledger";
import {
  isVerifyAccessGateEnabled,
  validateVerifyAccessCode,
  verifyAccessPublicConfig,
} from "@/lib/authenticity/access-code";
import {
  maskReference,
  verifyRecipientPasscodeHash,
} from "@/lib/authenticity/recipient-passcode";
import {
  applyVerifyPublicFieldPrefs,
  verifyKindForFamily,
  verifyPrefsFromBranding,
  type VerifyPublicFieldPrefs,
  type VerifyTemplateKind,
} from "@/lib/authenticity/verify-public-fields";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { maskRecipientName } from "@/lib/authenticity/verify-status";
import { applyRevealedFields, resolveShareLink } from "@/lib/shares";
import { isCredentialExpired } from "@/lib/ledger/validity";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  logoUrlFromBranding,
  readFileBranding,
} from "@/lib/ops/tenant-branding";

async function loadTenantVerifyBranding(
  tenantId: string | null | undefined,
  kind: VerifyTemplateKind,
): Promise<{
  prefs: VerifyPublicFieldPrefs | null;
  logoUrl: string | null;
}> {
  if (!tenantId) return { prefs: null, logoUrl: null };
  const admin = createAdminClient();
  let branding: Record<string, unknown> = {};
  if (admin) {
    const { data } = await admin
      .from("tenants")
      .select("branding")
      .eq("id", tenantId)
      .maybeSingle();
    branding = (data?.branding as Record<string, unknown>) || {};
  }
  if (!logoUrlFromBranding(branding)) {
    branding = { ...branding, ...(await readFileBranding(tenantId)) };
  }
  return {
    prefs: verifyPrefsFromBranding(branding, kind),
    logoUrl: logoUrlFromBranding(branding),
  };
}

function mapLedgerResult(
  recordStatus: string,
  cryptoStatus: string,
  expiresAt?: string | null,
): { result: string; message?: string } {
  if (recordStatus === "REVOKED") {
    return { result: "REVOKED" };
  }
  if (recordStatus === "PENDING_SIGNATURE" || recordStatus === "DRAFT") {
    return {
      result: "PENDING",
      message: "Verification is awaiting completion by the issuer.",
    };
  }
  if (recordStatus === "SUSPENDED") {
    return {
      result: "PENDING",
      message: "This credential is suspended pending issuer review.",
    };
  }
  if (recordStatus !== "ISSUED") {
    return {
      result: "INVALID",
      message: `Credential status is ${recordStatus}.`,
    };
  }
  if (isCredentialExpired(expiresAt)) {
    return {
      result: "EXPIRED",
      message:
        "This credential’s validity period has ended. Contact the issuer for renewal.",
    };
  }
  if (cryptoStatus === "INVALID") {
    return {
      result: "INVALID",
      message: "The cryptographic seal could not be confirmed.",
    };
  }
  if (cryptoStatus === "UNSIGNED") {
    return {
      result: "VALID",
      message: "Matched on the ledger (legacy unsigned seed).",
    };
  }
  return { result: "VALID" };
}

/**
 * Public payload before unlock: authenticity proof only.
 * Full recipient details need recipient passcode, verifier access code, or share reveal.
 */
function toSafePublicPayload(
  publicCred: ReturnType<typeof toPublicCredential>,
  opts: {
    revealedFields?: string[];
    shareToken?: string;
    crypto: Awaited<ReturnType<typeof evaluateRecordCrypto>>;
    result: string;
    message?: string;
    accessUnlocked?: boolean;
    fieldPrefs?: VerifyPublicFieldPrefs | null;
    passcodeConfigured?: boolean;
    issuerLogoUrl?: string | null;
  },
) {
  const unlocked = Boolean(opts.accessUnlocked);

  const revealHolder = Boolean(
    unlocked ||
      opts.revealedFields?.includes("holder") ||
      opts.revealedFields?.includes("fullName"),
  );

  const revealMedia = Boolean(
    unlocked ||
      opts.revealedFields?.includes("photoUrl") ||
      opts.revealedFields?.includes("imageUrl"),
  );

  const revealPrivate = unlocked || Boolean(opts.revealedFields?.length);

  const base = {
    ...publicCred,
    holder: revealHolder
      ? publicCred.holder
      : maskRecipientName(publicCred.holder),
    holderMasked: !revealHolder,
    photoUrl: revealMedia ? publicCred.photoUrl || null : null,
    imageUrl: revealMedia ? publicCred.imageUrl || null : null,
    matric: revealPrivate
      ? publicCred.matric
      : maskReference(publicCred.matric),
    classification: revealPrivate ? publicCred.classification : null,
    program: revealPrivate ? publicCred.program : null,
    batchCode: revealPrivate
      ? publicCred.batchCode
      : publicCred.batchCode
        ? maskReference(publicCred.batchCode)
        : null,
    revealedFields: opts.revealedFields,
    shareToken: opts.shareToken,
    crypto: opts.crypto,
    result: opts.result,
    message: opts.message,
    issuerLogoUrl: opts.issuerLogoUrl || null,
  };

  if (opts.revealedFields?.length) {
    return applyRevealedFields(base as Record<string, unknown>, [
      ...opts.revealedFields,
      "credentialType",
      "holderMasked",
      "photoUrl",
      "imageUrl",
      "idCardSector",
      "batchCode",
      "result",
      "message",
      "issuer",
      "issuerLogoUrl",
      "title",
      "matric",
      "issuedAt",
      "status",
      "did",
      "family",
    ]);
  }

  // Pre-unlock: authenticity essentials. Post-unlock: full private set.
  const disclosed = {
    did: base.did,
    status: base.status,
    result: base.result,
    message: base.message,
    holder: base.holder,
    holderMasked: base.holderMasked,
    photoUrl: base.photoUrl,
    imageUrl: base.imageUrl,
    title: base.title,
    credentialType: base.credentialType,
    issuer: base.issuer,
    issuedAt: base.issuedAt,
    expiresAt: base.expiresAt,
    validityEnabled: base.validityEnabled,
    matric: base.matric,
    family: base.family,
    educationLevel: base.educationLevel,
    idCardSector: revealPrivate ? base.idCardSector : null,
    batchCode: base.batchCode,
    classification: base.classification,
    program: base.program,
    issuerLogoUrl: base.issuerLogoUrl,
    id: revealPrivate ? base.id : undefined,
    passcodeRequired: Boolean(opts.passcodeConfigured) && !unlocked,
    crypto: {
      status: opts.crypto.status,
      alg: "alg" in opts.crypto ? opts.crypto.alg : undefined,
      keyId: "keyId" in opts.crypto ? opts.crypto.keyId : undefined,
    },
  };

  return applyVerifyPublicFieldPrefs(
    disclosed as Record<string, unknown>,
    opts.fieldPrefs,
    verifyKindForFamily(base.family),
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  const query = String(body.query || body.did || body.nonce || "").trim();
  const unlockSecret = String(
    body.accessCode ||
      body.access_code ||
      body.passcode ||
      body.password ||
      "",
  ).trim();
  const access = verifyAccessPublicConfig();

  if (!query && !token) {
    return NextResponse.json(
      {
        ok: false,
        result: "NOT_FOUND",
        error: "Provide a DID, matric number, share token, or reference.",
        access: {
          ...access,
          unlocked: false,
          required: true,
          recipientPasscodeAccepted: true,
        },
      },
      { status: 400 },
    );
  }

  // Short numeric PINs must not be guessable online: cap unlock attempts.
  if (unlockSecret) {
    const attempts = rateLimit(
      clientKey(req, `verify:unlock:${(query || token).toLowerCase()}`),
      10,
      10 * 60_000,
    );
    if (!attempts.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Too many passcode attempts. Please wait a few minutes and try again.",
          access: { ...access, unlocked: false, required: true },
        },
        { status: 429 },
      );
    }
  }

  let resolvedQuery = query;
  let revealedFields: string[] | undefined;

  if (token) {
    const share = await resolveShareLink(token);
    if (!share.ok) {
      const messages: Record<string, string> = {
        NOT_FOUND: "No share link matched that token.",
        REVOKED: "This share link has been revoked by the holder.",
        EXPIRED: "This share link has expired.",
        EXHAUSTED: "This share link has reached its maximum view count.",
      };
      const result =
        share.reason === "EXHAUSTED" ? "EXPIRED" : share.reason;
      return NextResponse.json({
        ok: true,
        result,
        message: messages[share.reason] || "Share link unavailable.",
        shareToken: token,
        credential: null,
        access: {
          ...access,
          unlocked: false,
          required: true,
          recipientPasscodeAccepted: true,
        },
      });
    }
    resolvedQuery = share.record.did;
    revealedFields = share.record.revealedFields;
  }

  const record = await lookupLedger(resolvedQuery || token);
  if (!record) {
    const { getVehicleByVin } = await import("@/lib/vehicles/store");
    const { normalizeVin, maskOwnerName } = await import(
      "@/lib/vehicles/pricing"
    );
    const vin = normalizeVin(
      (resolvedQuery || "").replace(/^did:legitscan:vin:/i, ""),
    );
    const vehicle = vin.length >= 8 ? await getVehicleByVin(vin) : null;
    if (vehicle) {
      const stolen = vehicle.status === "STOLEN";
      const valid = vehicle.status === "ACTIVE";
      return NextResponse.json({
        ok: true,
        result: stolen ? "REVOKED" : valid ? "VALID" : "PENDING",
        message: stolen
          ? "FLAGGED STOLEN. Do not buy this vehicle."
          : valid
            ? "This chassis is registered on LegitScan Cars."
            : "Vehicle QR is not active yet.",
        credential: {
          did: vehicle.did,
          family: "GOVERNMENT",
          title: "Vehicle proof of ownership",
          holder: maskOwnerName(vehicle.ownerName),
          holderMasked: true,
          matric: vehicle.vin,
          classification: [vehicle.make, vehicle.model, vehicle.plate]
            .filter(Boolean)
            .join(" · "),
          status: vehicle.status,
          issuer: "LegitScan Cars",
        },
        access: {
          ...access,
          unlocked: false,
          required: false,
          recipientPasscodeAccepted: true,
        },
      });
    }
    return NextResponse.json({
      ok: true,
      result: "NOT_FOUND",
      message: "No matching record exists.",
      credential: null,
      access: {
        ...access,
        unlocked: false,
        required: true,
        recipientPasscodeAccepted: true,
      },
    });
  }

  const passcodeConfigured = Boolean(record.recipientPasscodeHash);
  const passcodeOk = verifyRecipientPasscodeHash(
    unlockSecret,
    record.recipientPasscodeHash,
  );
  const accessCodeOk = await validateVerifyAccessCode(unlockSecret || null);
  const verifierCodeOk = isVerifyAccessGateEnabled() && accessCodeOk;
  const unlocked =
    passcodeOk || verifierCodeOk || Boolean(revealedFields?.length);

  const crypto = await evaluateRecordCrypto(record);
  const mapped = mapLedgerResult(
    record.status,
    crypto.status,
    record.expiresAt,
  );
  const publicCred = toPublicCredential(record);
  const branding = await loadTenantVerifyBranding(
    record.tenantId,
    verifyKindForFamily(record.family),
  );
  const disclosed = toSafePublicPayload(publicCred, {
    revealedFields,
    shareToken: token || undefined,
    crypto,
    result: mapped.result,
    message: mapped.message,
    accessUnlocked: unlocked,
    fieldPrefs: branding.prefs,
    passcodeConfigured,
    issuerLogoUrl: branding.logoUrl,
  });

  const supabase = await createClient();
  if (supabase) {
    try {
      await supabase.from("verification_events").insert({
        credential_id: record.id.match(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        )
          ? record.id
          : null,
        did_or_nonce: resolvedQuery || token,
        verifier_label: "public-verify",
        result: mapped.result,
        metadata: {
          source: "api/verify",
          token: token || null,
          crypto: crypto.status,
          unlocked,
          unlockVia: passcodeOk
            ? "recipient_passcode"
            : verifierCodeOk
              ? "access_code"
              : revealedFields?.length
                ? "share"
                : null,
        },
      });
    } catch {
      /* ignore audit failures */
    }
  }

  return NextResponse.json({
    ok: true,
    result: mapped.result,
    message: mapped.message,
    credential: disclosed,
    crypto: {
      status: crypto.status,
      alg: "alg" in crypto ? crypto.alg : undefined,
      keyId: "keyId" in crypto ? crypto.keyId : undefined,
    },
    access: {
      ...access,
      unlocked,
      required: !unlocked,
      recipientPasscodeAccepted: true,
      recipientPasscodeConfigured: passcodeConfigured,
    },
    persistence: "ledger",
  });
}
