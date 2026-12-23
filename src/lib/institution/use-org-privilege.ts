"use client";

import { useAuth } from "@/lib/auth-context";
import { orgRoleAllows, type RecordAction } from "@/lib/institution/privileges";
import { useInstitutionStore } from "@/lib/institution/store";

/** Organisation role of the signed-in team member. Missing membership keeps owner rights. */
export function useOrgPrivilege(action: RecordAction): boolean {
  const { user } = useAuth();
  const { state } = useInstitutionStore();
  const email = user?.email?.trim().toLowerCase();
  const member = email
    ? state.team.find(
        (m) =>
          m.email.trim().toLowerCase() === email && m.status === "ACTIVE",
      )
    : undefined;
  if (!member) return true;
  return orgRoleAllows(member.role, action);
}
