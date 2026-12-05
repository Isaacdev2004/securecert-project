/**
 * Demo password / RoleSwitcher policy.
 *
 * Production (Vercel production / NODE_ENV=production / LEGITSCAN_ENV=production):
 *   Demo auth is OFF unless BOTH
 *     NEXT_PUBLIC_ALLOW_DEMO_AUTH=true AND LEGITSCAN_ALLOW_DEMO_IN_PROD=true
 *
 * Non-production:
 *   - NEXT_PUBLIC_ALLOW_DEMO_AUTH=true → allow
 *   - NEXT_PUBLIC_ALLOW_DEMO_AUTH=false → deny
 *   - unset → allow only when Supabase is not configured (offline demo)
 *
 * Keep this module free of browser-only imports so middleware can use it.
 */

export function isSupabaseConfiguredEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function isProductionRuntime(): boolean {
  return (
    process.env.LEGITSCAN_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.NODE_ENV === "production"
  );
}

/** True on Vercel / serverless where the filesystem is ephemeral. */
export function isEphemeralRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export function isDemoAuthAllowed(): boolean {
  const flag = process.env.NEXT_PUBLIC_ALLOW_DEMO_AUTH;

  if (isProductionRuntime()) {
    return (
      flag === "true" && process.env.LEGITSCAN_ALLOW_DEMO_IN_PROD === "true"
    );
  }

  if (flag === "true") return true;
  if (flag === "false") return false;
  return !isSupabaseConfiguredEnv();
}

/** Alias for server / middleware call sites. */
export const isDemoAuthAllowedServer = isDemoAuthAllowed;
export const isSupabaseConfiguredServer = isSupabaseConfiguredEnv;

/**
 * CI / local HTTP smoke may issue without a session when the shared secret matches.
 * Never set LEGITSCAN_SMOKE_SECRET in real production deployments.
 */
export function isSmokeIssueAuthorized(
  headerValue: string | null | undefined,
): boolean {
  const secret = process.env.LEGITSCAN_SMOKE_SECRET?.trim();
  if (!secret || !headerValue) return false;
  return headerValue === secret;
}
