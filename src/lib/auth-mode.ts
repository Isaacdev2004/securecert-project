/**
 * Demo password / RoleSwitcher are allowed when:
 * - NEXT_PUBLIC_ALLOW_DEMO_AUTH=true, or
 * - Supabase is not configured (local offline demo)
 *
 * When Supabase is configured and demo auth is not explicitly allowed,
 * only real sessions are accepted.
 *
 * Keep this module free of browser-only imports so middleware can use it.
 */

export function isSupabaseConfiguredEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function isDemoAuthAllowed(): boolean {
  const flag = process.env.NEXT_PUBLIC_ALLOW_DEMO_AUTH;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return !isSupabaseConfiguredEnv();
}

/** Alias for server / middleware call sites. */
export const isDemoAuthAllowedServer = isDemoAuthAllowed;
export const isSupabaseConfiguredServer = isSupabaseConfiguredEnv;
