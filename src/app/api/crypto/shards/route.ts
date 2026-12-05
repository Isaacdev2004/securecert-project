import { NextResponse } from "next/server";
import { getUnlockedSession } from "@/lib/crypto/unlock-cache";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

export async function GET() {
  const auth = await requireSuperAdmin();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { data: ceremonies } = await auth.ctx.client
    .from("key_ceremonies")
    .select("*, key_shard_receipts(share_index, share_fingerprint, custodian_label)")
    .order("created_at", { ascending: false })
    .limit(20);

  const unlocked = getUnlockedSession();
  return NextResponse.json({
    ok: true,
    ceremonies: ceremonies || [],
    unlocked: unlocked
      ? {
          ceremonyId: unlocked.ceremonyId,
          keyId: unlocked.keyId,
          expiresAt: new Date(unlocked.expiresAt).toISOString(),
        }
      : null,
    note: "Share material is never stored. Threshold reconstruct unlocks sealing in-memory for a TTL.",
  });
}
