import { createPrivateKey } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { clearSigningKeyCache, bundleFromPrivatePem } from "@/lib/crypto/signing";
import { combineShares, fingerprintShare } from "@/lib/crypto/shamir";
import {
  clearUnlockedSession,
  setUnlockedSession,
} from "@/lib/crypto/unlock-cache";
import { writeAuditEvent } from "@/lib/ops/audit";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "shards:unlock"), 10);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const auth = await requireSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const ceremonyId = String(body.ceremonyId || "").trim();
  const shares: string[] = Array.isArray(body.shares)
    ? body.shares.map(String)
    : [];
  const ttlMinutes = Math.min(240, Math.max(5, Number(body.ttlMinutes) || 60));

  if (!ceremonyId || shares.length < 2) {
    return NextResponse.json(
      { ok: false, error: "ceremonyId and >=2 shares required" },
      { status: 400 },
    );
  }

  const { data: ceremony } = await auth.ctx.client
    .from("key_ceremonies")
    .select("*, key_shard_receipts(share_index, share_fingerprint)")
    .eq("id", ceremonyId)
    .maybeSingle();

  if (!ceremony) {
    return NextResponse.json({ ok: false, error: "Ceremony not found" }, { status: 404 });
  }
  if (shares.length < ceremony.threshold) {
    return NextResponse.json(
      { ok: false, error: `Need ${ceremony.threshold} shares` },
      { status: 400 },
    );
  }

  const receipts = (ceremony.key_shard_receipts || []) as {
    share_index: number;
    share_fingerprint: string;
  }[];
  const fpSet = new Set(receipts.map((r) => r.share_fingerprint));
  for (const s of shares) {
    if (!fpSet.has(fingerprintShare(s))) {
      return NextResponse.json(
        { ok: false, error: "Share fingerprint not recognized for this ceremony" },
        { status: 400 },
      );
    }
  }

  let pem: string;
  try {
    pem = combineShares(shares).toString("utf8");
    createPrivateKey(pem); // validate
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Reconstruct failed",
      },
      { status: 400 },
    );
  }

  const bundle = bundleFromPrivatePem(pem, "shamir");
  if (bundle.keyId !== ceremony.signing_key_id) {
    return NextResponse.json(
      { ok: false, error: "Reconstructed key does not match ceremony key id" },
      { status: 400 },
    );
  }

  const expiresAt = Date.now() + ttlMinutes * 60_000;
  setUnlockedSession({
    ceremonyId,
    keyId: bundle.keyId,
    privateKey: bundle.privateKey,
    publicKey: bundle.publicKey,
    privatePem: bundle.privatePem,
    publicPem: bundle.publicPem,
    expiresAt,
  });
  clearSigningKeyCache();

  await auth.ctx.client
    .from("key_ceremonies")
    .update({
      status: "UNLOCKED",
      unlocked_at: new Date().toISOString(),
      unlock_expires_at: new Date(expiresAt).toISOString(),
    })
    .eq("id", ceremonyId);

  await writeAuditEvent(
    {
      actorId: auth.ctx.profile.id,
      actorEmail: auth.ctx.profile.email,
      action: "key_ceremony.unlock",
      resourceType: "key_ceremony",
      resourceId: ceremonyId,
      detail: { ttlMinutes, keyId: bundle.keyId },
    },
    auth.ctx.client,
  );

  return NextResponse.json({
    ok: true,
    keyId: bundle.keyId,
    expiresAt: new Date(expiresAt).toISOString(),
  });
}

export async function DELETE() {
  const auth = await requireSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  clearUnlockedSession();
  clearSigningKeyCache();
  return NextResponse.json({ ok: true, locked: true });
}
