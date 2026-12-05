import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AuditEventInput = {
  actorId?: string | null;
  actorEmail?: string | null;
  tenantId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  detail?: Record<string, unknown>;
};

/**
 * Persist an audit event. Prefer the caller's Supabase client (RLS);
 * fall back to service role when available.
 */
export async function writeAuditEvent(
  input: AuditEventInput,
  client?: SupabaseClient | null,
): Promise<void> {
  const row = {
    actor_id: input.actorId || null,
    actor_email: input.actorEmail || null,
    tenant_id: input.tenantId || null,
    action: input.action,
    resource_type: input.resourceType || null,
    resource_id: input.resourceId || null,
    detail: input.detail || {},
  };

  const tryWrite = async (c: SupabaseClient) => {
    const { error } = await c.from("audit_events").insert(row);
    if (error) {
      console.warn("[audit] write failed", error.message, input.action);
    }
  };

  if (client) {
    await tryWrite(client);
    return;
  }
  const admin = createAdminClient();
  if (admin) await tryWrite(admin);
  else console.info("[audit]", input.action, JSON.stringify(row));
}
