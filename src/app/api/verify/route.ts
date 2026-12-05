import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_SHARE_TOKENS,
  lookupLedger,
  toPublicCredential,
} from "@/lib/ledger";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "").trim();
  const query = String(body.query || body.did || body.nonce || token || "").trim();

  if (!query && !token) {
    return NextResponse.json(
      { ok: false, error: "Provide a DID, matric number, share token, or nonce." },
      { status: 400 },
    );
  }

  // Share-token → DID resolution (seed + optional supabase share_links later)
  let resolvedQuery = query;
  let revealedFields: string[] | undefined;
  if (token) {
    const demoShare =
      DEMO_SHARE_TOKENS[token] || DEMO_SHARE_TOKENS[token.toLowerCase()];
    if (demoShare) {
      resolvedQuery = demoShare.did;
      revealedFields = demoShare.revealedFields;
    }
  }

  const record = await lookupLedger(resolvedQuery || token);
  if (!record) {
    return NextResponse.json({
      ok: true,
      result: "NOT_FOUND",
      message: "No anchored credential matched that identifier.",
    });
  }

  const publicCred = toPublicCredential(record);
  const result =
    record.status === "ISSUED"
      ? "VALID"
      : record.status === "REVOKED"
        ? "REVOKED"
        : "INVALID";

  // Best-effort audit log when Supabase is configured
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
        metadata: { source: "api/verify", token: token || null },
      });
    } catch {
      /* ignore audit failures in demo */
    }
  }

  return NextResponse.json({
    ok: true,
    result,
    credential: {
      ...publicCred,
      revealedFields,
      shareToken: token || undefined,
    },
    persistence: "ledger",
  });
}
