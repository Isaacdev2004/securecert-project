import { NextRequest } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import { createClient } from "@/lib/supabase/server";

export type VehicleActor = {
  id: string;
  email: string;
  name: string;
};

export async function resolveVehicleActor(
  req: NextRequest,
): Promise<VehicleActor | null> {
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (user?.email) {
      const meta = (user.user_metadata || {}) as Record<string, unknown>;
      return {
        id: user.id,
        email: user.email.trim().toLowerCase(),
        name: String(meta.full_name || user.email),
      };
    }
  }

  if (!isDemoAuthAllowedServer()) return null;
  const email = req.headers.get("x-ls-actor-email")?.trim().toLowerCase();
  if (!email || !email.includes("@")) return null;
  return {
    id: req.headers.get("x-ls-actor-id")?.trim() || `demo:${email}`,
    email,
    name: req.headers.get("x-ls-actor-name")?.trim() || email,
  };
}
