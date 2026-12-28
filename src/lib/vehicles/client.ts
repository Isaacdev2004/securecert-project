import type { SessionUser } from "@/lib/types";

export function vehicleActorHeaders(user: SessionUser): HeadersInit {
  return {
    "Content-Type": "application/json",
    "x-ls-actor-email": user.email,
    "x-ls-actor-name": user.fullName,
    "x-ls-actor-id": user.id,
  };
}
