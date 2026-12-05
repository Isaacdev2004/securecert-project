import { NextResponse } from "next/server";
import {
  isDemoAuthAllowed,
  isEphemeralRuntime,
  isProductionRuntime,
  isSupabaseConfiguredEnv,
} from "@/lib/auth-mode";
import { createAdminClient } from "@/lib/supabase/admin";
import { isRemoteHsmConfigured } from "@/lib/crypto/hsm-remote";
import { getPublicKeyInfo } from "@/lib/crypto/signing";
import { isPaystackConfigured } from "@/lib/ops/paystack";

export async function GET() {
  const supabaseConfigured = isSupabaseConfiguredEnv();
  const admin = createAdminClient();
  let supabaseReachable = false;
  if (admin) {
    const { error } = await admin.from("tenants").select("id").limit(1);
    supabaseReachable = !error;
  }

  let signing: {
    keyId: string;
    alg: string;
    source?: string;
  } | null = null;
  try {
    const info = await getPublicKeyInfo();
    signing = {
      keyId: info.keyId,
      alg: info.alg,
      source: info.source,
    };
  } catch {
    signing = null;
  }

  const durableOk =
    supabaseConfigured && (supabaseReachable || !isEphemeralRuntime());

  return NextResponse.json({
    ok: durableOk || (!isEphemeralRuntime() && Boolean(signing)),
    env: {
      production: isProductionRuntime(),
      ephemeral: isEphemeralRuntime(),
      demoAuthAllowed: isDemoAuthAllowed(),
      supabaseConfigured,
      supabaseReachable,
      serviceRoleConfigured: Boolean(admin),
      signingKeyConfigured: Boolean(signing),
      signing,
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
      paystackConfigured: isPaystackConfigured(),
      remoteHsmConfigured: isRemoteHsmConfigured(),
      shamirRequired:
        process.env.LEGITSCAN_REQUIRE_SHAMIR === "true" ||
        process.env.LEGITSCAN_REQUIRE_SHAMIR === "1",
    },
  });
}
