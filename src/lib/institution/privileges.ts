import type { TeamRole } from "@/lib/institution/types";
import type { AuthedContext } from "@/lib/supabase/server-auth";

export type RecordAction =
  | "issue"
  | "modify_record"
  | "edit_recipient"
  | "manage_settings";

const ROLE_ACTIONS: Record<string, RecordAction[]> = {
  OWNER: ["issue", "modify_record", "edit_recipient", "manage_settings"],
  ADMIN: ["issue", "modify_record", "edit_recipient", "manage_settings"],
  REGISTRAR: ["issue", "modify_record", "edit_recipient", "manage_settings"],
  OPERATOR: ["issue", "edit_recipient"],
  AUDITOR: [],
};

export function normalizeOrgRole(role: string | null | undefined): string {
  return String(role || "").trim().toUpperCase();
}

export function orgRoleAllows(
  role: string | null | undefined,
  action: RecordAction,
): boolean {
  const key = normalizeOrgRole(role);
  return (ROLE_ACTIONS[key] || []).includes(action);
}

export function privilegeMessage(action: RecordAction): string {
  if (action === "modify_record") {
    return "Only an owner or registrar can revoke, suspend, restore, or renew a record.";
  }
  if (action === "issue") {
    return "Your team role cannot issue records.";
  }
  if (action === "edit_recipient") {
    return "Your team role cannot change recipient records.";
  }
  return "Only an owner or registrar can change verification settings.";
}

/**
 * Resolve the signed-in person's organisation role.
 * Accounts created before team memberships keep owner rights so the
 * existing registrar login is not locked out.
 */
export async function resolveOrgRole(
  ctx: AuthedContext,
): Promise<string> {
  if (ctx.profile.role === "SUPER_ADMIN") return "OWNER";
  const tenantId = ctx.profile.tenantId;
  if (!tenantId) return "AUDITOR";

  const { data, error } = await ctx.client
    .from("tenant_memberships")
    .select("org_role, status")
    .eq("tenant_id", tenantId)
    .eq("user_id", ctx.profile.id)
    .maybeSingle();

  if (error || !data) {
    return ctx.profile.role === "INSTITUTION" || ctx.profile.role === "PARTNER"
      ? "OWNER"
      : "AUDITOR";
  }
  if (String(data.status || "ACTIVE").toUpperCase() !== "ACTIVE") {
    return "AUDITOR";
  }
  return normalizeOrgRole(data.org_role) || "OPERATOR";
}

export async function requireOrgPrivilege(
  ctx: AuthedContext,
  action: RecordAction,
): Promise<{ ok: true; role: string } | { ok: false; status: number; error: string }> {
  const role = await resolveOrgRole(ctx);
  if (!orgRoleAllows(role, action)) {
    return { ok: false, status: 403, error: privilegeMessage(action) };
  }
  return { ok: true, role };
}

export function teamRoleCanModify(role: TeamRole | string | null | undefined) {
  return orgRoleAllows(role, "modify_record");
}
