import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/types";

export type AuthProfile = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  tenantId: string | null;
};

export type AuthedContext = {
  user: User;
  profile: AuthProfile;
  client: NonNullable<Awaited<ReturnType<typeof createClient>>>;
};

const ISSUER_ROLES: AppRole[] = ["INSTITUTION", "PARTNER", "SUPER_ADMIN"];

export async function getAuthedContext(): Promise<AuthedContext | null> {
  const client = await createClient();
  if (!client) return null;

  const { data: authData, error } = await client.auth.getUser();
  if (error || !authData.user) return null;

  const { data: profile } = await client
    .from("profiles")
    .select("full_name, role, tenant_id, email")
    .eq("id", authData.user.id)
    .maybeSingle();

  return {
    user: authData.user,
    client,
    profile: {
      id: authData.user.id,
      email: profile?.email ?? authData.user.email ?? "",
      fullName:
        profile?.full_name ??
        authData.user.user_metadata?.full_name ??
        "User",
      role: (profile?.role as AppRole) ?? "STUDENT",
      tenantId: profile?.tenant_id ?? null,
    },
  };
}

export async function requireUser(): Promise<
  { ok: true; ctx: AuthedContext } | { ok: false; status: number; error: string }
> {
  const ctx = await getAuthedContext();
  if (!ctx) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  return { ok: true, ctx };
}

export async function requireIssuer(): Promise<
  { ok: true; ctx: AuthedContext } | { ok: false; status: number; error: string }
> {
  const base = await requireUser();
  if (!base.ok) return base;
  if (!ISSUER_ROLES.includes(base.ctx.profile.role)) {
    return {
      ok: false,
      status: 403,
      error: "Issuer role required (INSTITUTION, PARTNER, or SUPER_ADMIN).",
    };
  }
  if (
    base.ctx.profile.role !== "SUPER_ADMIN" &&
    !base.ctx.profile.tenantId
  ) {
    return {
      ok: false,
      status: 403,
      error: "No tenant assigned to this account. Contact a platform admin.",
    };
  }
  return base;
}

export async function requireSuperAdmin(): Promise<
  { ok: true; ctx: AuthedContext } | { ok: false; status: number; error: string }
> {
  const base = await requireUser();
  if (!base.ok) return base;
  if (
    base.ctx.profile.role !== "SUPER_ADMIN" &&
    base.ctx.profile.role !== "SUPPORT"
  ) {
    return {
      ok: false,
      status: 403,
      error: "Platform staff required (SUPER_ADMIN or SUPPORT).",
    };
  }
  return base;
}

/** Alias — support desk uses the same admin APIs for tenant assistance. */
export const requirePlatformStaff = requireSuperAdmin;
