import { NextRequest, NextResponse } from "next/server";
import {
  evaluateRecordCrypto,
  lookupLedger,
  toPublicCredential,
} from "@/lib/ledger";
import { applyRevealedFields, resolveShareLink } from "@/lib/shares";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  const query = String(body.query || body.did || body.nonce || "").trim();

  if (!query && !token) {
    return NextResponse.json(
      { ok: false, error: "Provide a DID, matric number, share token, or nonce." },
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
      return NextResponse.json({
        ok: true,
        result: share.reason,
        message: messages[share.reason] || "Share link unavailable.",
        shareToken: token,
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
      message: "No anchored credential matched that identifier.",
    });
  }

  const crypto = await evaluateRecordCrypto(record);

  // Status first, then signature. Tampered signatures fail closed.
  let result: string;
  let message: string | undefined;
  if (record.status === "REVOKED") {
    result = "REVOKED";
  } else if (record.status !== "ISSUED") {
    result = "INVALID";
    message = `Credential status is ${record.status}.`;
  } else if (crypto.status === "INVALID") {
    result = "INVALID";
    message = crypto.reason;
  } else if (crypto.status === "UNSIGNED") {
    // Legacy/seed rows: status matches but no seal yet.
    result = "VALID";
    message = crypto.reason;
  } else {
    result = "VALID";
  }

  const publicCred = toPublicCredential(record);
  const disclosed = applyRevealedFields(
    {
      ...publicCred,
      revealedFields,
      shareToken: token || undefined,
      crypto,
    } as Record<string, unknown>,
    revealedFields,
  );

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
        result,
        metadata: {
          source: "api/verify",
          token: token || null,
          crypto: crypto.status,
        },
      });
    } catch {
      /* ignore audit failures in demo */
    }
  }

  return NextResponse.json({
    ok: true,
    result,
    message,
    credential: disclosed,
    crypto,
    persistence: "ledger",
  });
}
