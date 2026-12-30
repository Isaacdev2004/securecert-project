import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pathNeedsTwoFactor } from "@/lib/auth/two-factor-gate";

function afterAuthPath(next: string) {
  const dest = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (!pathNeedsTwoFactor(dest.split("?")[0] || dest)) return dest;
  const verify = dest.startsWith("/cars") ? "/cars/verify" : "/login/verify";
  return `${verify}?next=${encodeURIComponent(dest)}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") || "/";

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(new URL(afterAuthPath(next), origin));
      }
    }
  }

  return NextResponse.redirect(
    new URL(`/login?error=auth_callback&next=${encodeURIComponent(next)}`, origin),
  );
}
