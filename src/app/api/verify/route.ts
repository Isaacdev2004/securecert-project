import { NextRequest, NextResponse } from "next/server";
import {
  evaluateRecordCrypto,
  lookupLedger,
  toPublicCredential,
} from "@/lib/ledger";
import { maskRecipientName } from "@/lib/authenticity/verify-status";
import { applyRevealedFields, resolveShareLink } from "@/lib/shares";
import { createClient } from "@/lib/supabase/server";

function mapLedgerResult(
  recordStatus: string,
  cryptoStatus: string,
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

/** Public payload: verification essentials only; recipient masked unless share reveals holder. */
function toSafePublicPayload(
  publicCred: ReturnType<typeof toPublicCredential>,
  opts: {
    revealedFields?: string[];
    shareToken?: string;
    crypto: Awaited<ReturnType<typeof evaluateRecordCrypto>>;
    result: string;
    message?: string;
  },
) {
  const revealHolder = Boolean(
    opts.revealedFields?.includes("holder") ||
      opts.revealedFields?.includes("fullName"),
  );

  const base = {
    ...publicCred,
    holder: revealHolder
      ? publicCred.holder
      : maskRecipientName(publicCred.holder),
    holderMasked: !revealHolder,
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
      "result",
      "message",
      "issuer",
      "title",
      "matric",
      "issuedAt",
      "status",
      "did",
    ]);
  }

  // Default public disclosure — no email, no raw seal material on the face of the page
  return {
    did: base.did,
    status: base.status,
    result: base.result,
    message: base.message,
    holder: base.holder,
    holderMasked: true,
    title: base.title,
    credentialType: base.credentialType,
    issuer: base.issuer,
    issuedAt: base.issuedAt,
    matric: base.matric,
    family: base.family,
    educationLevel: base.educationLevel,
    classification: base.classification,
    id: base.id,
    crypto: {
      status: opts.crypto.status,
      alg: "alg" in opts.crypto ? opts.crypto.alg : undefined,
      keyId: "keyId" in opts.crypto ? opts.crypto.keyId : undefined,
    },
  };
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  const query = String(body.query || body.did || body.nonce || "").trim();

  if (!query && !token) {
    return NextResponse.json(
      {
        ok: false,
        result: "NOT_FOUND",
        error: "Provide a DID, matric number, share token, or reference.",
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
    });
  }

  const crypto = await evaluateRecordCrypto(record);
  const mapped = mapLedgerResult(record.status, crypto.status);
  const publicCred = toPublicCredential(record);
  const disclosed = toSafePublicPayload(publicCred, {
    revealedFields,
    shareToken: token || undefined,
    crypto,
    result: mapped.result,
    message: mapped.message,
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
    persistence: "ledger",
  });
}
