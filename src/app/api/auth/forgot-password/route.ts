import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { createClient } from "@/lib/supabase/server";

function appUrl(req: NextRequest) {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin ||
    "http://localhost:3000"
  );
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "auth:forgot"), 8);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, error: "email required" }, { status: 400 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Auth service not configured" },
      { status: 503 },
    );
  }

  const redirectTo = `${appUrl(req).replace(/\/$/, "")}/login/reset`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  });

  // Always return ok to avoid email enumeration
  if (error) {
    console.warn("[forgot-password]", error.message);
  }

  return NextResponse.json({
    ok: true,
    message:
      "If that account exists, we sent a LegitScan email. Open it and tap Set a new password, then sign in.",
  });
}
