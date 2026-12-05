import { createHmac, randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export type WebhookPayload = {
  id: string;
  type: string;
  createdAt: string;
  data: Record<string, unknown>;
};

function signBody(secret: string, body: string) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export async function deliverWebhook(opts: {
  url: string;
  secret: string;
  payload: WebhookPayload;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; latencyMs: number; error?: string }> {
  const body = JSON.stringify(opts.payload);
  const signature = signBody(opts.secret, body);
  const started = Date.now();
  try {
    const res = await fetch(opts.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LegitScan-Event": opts.payload.type,
        "X-LegitScan-Signature": `sha256=${signature}`,
        "X-LegitScan-Delivery": opts.payload.id,
      },
      body,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    return {
      ok: res.ok,
      status: res.status,
      latencyMs: Date.now() - started,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "delivery failed",
    };
  }
}

/** Fan-out an event to all active webhooks for a tenant that subscribe to it. */
export async function dispatchTenantWebhooks(opts: {
  tenantId: string;
  type: string;
  data: Record<string, unknown>;
  client?: SupabaseClient | null;
}): Promise<number> {
  const client = opts.client || createAdminClient();
  if (!client) {
    console.info("[webhooks] skip dispatch — no supabase client", opts.type);
    return 0;
  }

  const { data: hooks, error } = await client
    .from("webhooks")
    .select("id, url, secret, events, active")
    .eq("tenant_id", opts.tenantId)
    .eq("active", true);

  if (error || !hooks?.length) return 0;

  let delivered = 0;
  for (const hook of hooks) {
    const events = (hook.events as string[]) || [];
    if (events.length && !events.includes(opts.type) && !events.includes("*")) {
      continue;
    }
    const payload: WebhookPayload = {
      id: randomUUID(),
      type: opts.type,
      createdAt: new Date().toISOString(),
      data: opts.data,
    };
    const result = await deliverWebhook({
      url: hook.url,
      secret: hook.secret || "legitscan",
      payload,
    });
    await client.from("webhook_deliveries").insert({
      webhook_id: hook.id,
      event_type: opts.type,
      payload,
      status_code: result.status,
      latency_ms: result.latencyMs,
      ok: result.ok,
      error: result.error || null,
    });
    if (result.ok) delivered += 1;
  }
  return delivered;
}
