import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { lookupLedger } from "@/lib/ledger";
import { createShareLink } from "@/lib/shares";
import { getAuthedContext } from "@/lib/supabase/server-auth";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const demoAllowed = isDemoAuthAllowedServer();
  const auth = await getAuthedContext();

  if (!auth && !demoAllowed) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 },
    );
  }

  const did = String(body.did || "").trim();
  const credentialId = body.credentialId
    ? String(body.credentialId).trim()
    : null;
  const revealedFields = Array.isArray(body.revealedFields)
    ? body.revealedFields.map((f: unknown) => String(f))
    : [];
  const maxViews = Number(body.maxViews) || 1;
  const expiresInDays =
    body.expiresInDays === null || body.expiresInDays === undefined
      ? 30
      : Number(body.expiresInDays);

  if (!did) {
    return NextResponse.json(
      { ok: false, error: "did is required." },
      { status: 400 },
    );
  }
  if (!revealedFields.length) {
    return NextResponse.json(
      { ok: false, error: "revealedFields must include at least one field." },
      { status: 400 },
    );
  }

  // Prefer ledger credential id when the passport id is not a UUID
  let resolvedCredentialId = credentialId;
  const ledger = await lookupLedger(did);
  if (ledger) {
    resolvedCredentialId = ledger.id;
  }

  try {
    const { record, persistence } = await createShareLink(
      {
        did: ledger?.did || did,
        credentialId: resolvedCredentialId,
        revealedFields,
        maxViews,
        expiresInDays: Number.isFinite(expiresInDays) ? expiresInDays : 30,
      },
      auth ? { supabase: auth.client } : undefined,
    );

    return NextResponse.json({
      ok: true,
      persistence,
      share: {
        id: record.id,
        token: record.token,
        credentialId: record.credentialId,
        did: record.did,
        revealedFields: record.revealedFields,
        expiresAt: record.expiresAt,
        maxViews: record.maxViews,
        viewCount: record.viewCount,
        revokedAt: record.revokedAt,
        createdAt: record.createdAt,
      },
      verifyPath: `/verify?token=${encodeURIComponent(record.token)}&q=${encodeURIComponent(record.did)}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Share create failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
