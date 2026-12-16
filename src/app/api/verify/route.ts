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
  applyVerifyPublicFieldPrefs,
  normalizeVerifyPublicFields,
  type VerifyPublicFieldPrefs,
} from "@/lib/authenticity/verify-public-fields";
import { maskRecipientName } from "@/lib/authenticity/verify-status";
import { applyRevealedFields, resolveShareLink } from "@/lib/shares";
import { isCredentialExpired } from "@/lib/ledger/validity";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

async function loadTenantVerifyPrefs(
  tenantId: string | null | undefined,
): Promise<VerifyPublicFieldPrefs | null> {
  if (!tenantId) return null;
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("tenants")
    .select("branding")
    .eq("id", tenantId)
    .maybeSingle();
  const branding = (data?.branding as Record<string, unknown>) || {};
  return normalizeVerifyPublicFields(branding.verifyPublicFields);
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

/** Public payload: verification essentials only; full recipient needs share reveal or access code. */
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
  },
) {
  const revealHolder = Boolean(
    opts.accessUnlocked ||
      opts.revealedFields?.includes("holder") ||
      opts.revealedFields?.includes("fullName"),
  );

  const revealMedia = Boolean(
    opts.accessUnlocked ||
      opts.revealedFields?.includes("photoUrl") ||
      opts.revealedFields?.includes("imageUrl"),
  );

  const base = {
    ...publicCred,
    holder: revealHolder
      ? publicCred.holder
      : maskRecipientName(publicCred.holder),
    holderMasked: !revealHolder,
    photoUrl: revealMedia ? publicCred.photoUrl || null : null,
    imageUrl: revealMedia ? publicCred.imageUrl || null : null,
    revealedFields: opts.revealedFields,
    shareToken: opts.shareToken,
    crypto: opts.crypto,
    result: opts.result,
    message: opts.message,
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
      "title",
      "matric",
      "issuedAt",
      "status",
      "did",
      "family",
    ]);
  }

  // Default public disclosure — no email, no raw seal material on the face of the page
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
    idCardSector: base.idCardSector,
    batchCode: base.batchCode,
    classification: base.classification,
    id: base.id,
    crypto: {
      status: opts.crypto.status,
      alg: "alg" in opts.crypto ? opts.crypto.alg : undefined,
      keyId: "keyId" in opts.crypto ? opts.crypto.keyId : undefined,
    },
  };

  return applyVerifyPublicFieldPrefs(
    disclosed as Record<string, unknown>,
    opts.fieldPrefs,
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  const query = String(body.query || body.did || body.nonce || "").trim();
  const accessCode = String(
    body.accessCode || body.access_code || body.password || "",
  ).trim();
  const accessUnlocked = await validateVerifyAccessCode(accessCode || null);
  const access = verifyAccessPublicConfig();

  if (!query && !token) {
    return NextResponse.json(
      {
        ok: false,
        result: "NOT_FOUND",
        error: "Provide a DID, matric number, share token, or reference.",
        access,
      },
      { status: 400 },
    );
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
          unlocked: accessUnlocked,
          required: isVerifyAccessGateEnabled() && !accessUnlocked,
        },
      });
    }
    resolvedQuery = share.record.did;
    revealedFields = share.record.revealedFields;
  }

  const record = await lookupLedger(resolvedQuery || token);
  if (!record) {
    return NextResponse.json({
      ok: true,
      result: "NOT_FOUND",
      message: "No matching record exists.",
      credential: null,
      access: {
        ...access,
        unlocked: accessUnlocked,
        required: isVerifyAccessGateEnabled() && !accessUnlocked,
      },
    });
  }

  const crypto = await evaluateRecordCrypto(record);
  const mapped = mapLedgerResult(
    record.status,
    crypto.status,
    record.expiresAt,
  );
  const publicCred = toPublicCredential(record);
  const fieldPrefs = await loadTenantVerifyPrefs(record.tenantId);
  const disclosed = toSafePublicPayload(publicCred, {
    revealedFields,
    shareToken: token || undefined,
    crypto,
    result: mapped.result,
    message: mapped.message,
    accessUnlocked,
    fieldPrefs,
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
          accessUnlocked,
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
      unlocked: accessUnlocked || !isVerifyAccessGateEnabled(),
      required: isVerifyAccessGateEnabled() && !accessUnlocked,
    },
    persistence: "ledger",
  });
}
