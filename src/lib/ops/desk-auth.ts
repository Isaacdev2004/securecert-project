import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

export async function requireDeskStaff() {
  const auth = await requireSuperAdmin();
  if (auth.ok) return auth;
  if (isDemoAuthAllowedServer()) {
    return { ok: true as const, demo: true as const, ctx: null };
  }
  return auth;
}
