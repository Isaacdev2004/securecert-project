import { NextRequest, NextResponse } from "next/server";
import { getSigningKeys } from "@/lib/crypto/signing";
import { fingerprintShare, splitSecret } from "@/lib/crypto/shamir";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

/** Split the active software private key into Shamir shares (returned once). */
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "shards:split"), 5);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const threshold = Math.max(2, Number(body.threshold) || 3);
  const totalShares = Math.max(threshold, Number(body.totalShares) || 5);
  const custodians: string[] = Array.isArray(body.custodians)
    ? body.custodians.map(String)
    : [];
  const note = body.note ? String(body.note) : null;

  let keys;
  try {
    keys = await getSigningKeys();
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "No signing key" },
      { status: 500 },
    );
  }

  if (!keys.privatePem || keys.source === "hsm") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Cannot shard a remote HSM key. Use env/software key for Shamir ceremonies, or keep sealing on HSM.",
      },
      { status: 400 },
    );
  }

  const shares = splitSecret(
    Buffer.from(keys.privatePem, "utf8"),
    totalShares,
    threshold,
  );

  const { data: ceremony, error } = await auth.ctx.client
    .from("key_ceremonies")
    .insert({
      signing_key_id: keys.keyId,
      threshold,
      total_shares: totalShares,
      status: "DISTRIBUTED",
      note,
      created_by: auth.ctx.profile.id,
    })
    .select("*")
    .single();

  if (error || !ceremony) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Ceremony insert failed" },
      { status: 500 },
    );
  }

  const receipts = shares.map((share, i) => ({
    ceremony_id: ceremony.id,
    share_index: i + 1,
    share_fingerprint: fingerprintShare(share),
    custodian_label: custodians[i] || `Custodian ${i + 1}`,
  }));

  await auth.ctx.client.from("key_shard_receipts").insert(receipts);

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      action: "key_ceremony.split",
      resourceType: "key_ceremony",
      resourceId: ceremony.id,
      detail: { threshold, totalShares, keyId: keys.keyId },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    ceremony,
    shares,
    warning:
      "Copy and distribute shares now. They are not stored on the server — only fingerprints.",
  });
}
