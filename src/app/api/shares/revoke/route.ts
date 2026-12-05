import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { revokeShareLink } from "@/lib/shares";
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

  const id = String(body.id || body.token || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "id or token is required." },
      { status: 400 },
    );
  }

  try {
    const { record, persistence } = await revokeShareLink(
      id,
      auth ? { supabase: auth.client } : undefined,
    );
    if (!record) {
      return NextResponse.json(
        { ok: false, error: "Share link not found." },
        { status: 404 },
      );
    }
    return NextResponse.json({
      ok: true,
      persistence,
      share: {
        id: record.id,
        token: record.token,
        revokedAt: record.revokedAt,
        status: "REVOKED",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Share revoke failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
