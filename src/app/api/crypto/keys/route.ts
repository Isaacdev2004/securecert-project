import { NextResponse } from "next/server";
import { getPublicKeyInfo } from "@/lib/crypto/signing";
import { writeAuditEvent } from "@/lib/ops/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin, requireUser } from "@/lib/supabase/server-auth";

/** List registered signing keys + live env signer status. */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let live = null;
  try {
    live = await getPublicKeyInfo();
  } catch {
    live = null;
  }

  const { data: registered } = await auth.ctx.client
    .from("signing_keys")
    .select("id, alg, source, status, provider_ref, created_at, retired_at, public_key_pem")
    .order("created_at", { ascending: false });

  return NextResponse.json({
    ok: true,
    live,
    hardwareHsmProvisioned: false,
    note: "Platform seals with software Ed25519. Hardware HSM/KMS is not provisioned; register public kids here after env rotation.",
    keys: registered || [],
  });
}

/** Register (or refresh) the currently loaded public signer in the registry. */
export async function POST() {
  const auth = await requireSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let live;
  try {
    live = await getPublicKeyInfo();
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Signing key unavailable",
      },
      { status: 500 },
    );
  }

  const admin = createAdminClient() || auth.ctx.client;
  // Retire other ACTIVE keys when registering a new active kid
  await admin
    .from("signing_keys")
    .update({ status: "RETIRED", retired_at: new Date().toISOString() })
    .eq("status", "ACTIVE")
    .neq("id", live.keyId);

  const { data, error } = await admin
    .from("signing_keys")
    .upsert(
      {
        id: live.keyId,
        alg: live.alg,
        public_key_pem: live.publicKeyPem,
        source: live.source === "ephemeral" ? "ephemeral" : live.source,
        status: "ACTIVE",
        provider_ref: null,
        retired_at: null,
      },
      { onConflict: "id" },
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      tenantId: auth.ctx.profile.tenantId,
      action: "signing_key.register",
      resourceType: "signing_key",
      resourceId: live.keyId,
      detail: { source: live.source, alg: live.alg },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    key: data,
    hardwareHsmProvisioned: false,
  });
}
