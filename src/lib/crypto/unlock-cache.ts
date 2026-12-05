import type { KeyObject } from "crypto";

export type UnlockedSession = {
  ceremonyId: string;
  keyId: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
  privatePem: string;
  publicPem: string;
  expiresAt: number;
};

let session: UnlockedSession | null = null;

export function setUnlockedSession(next: UnlockedSession | null) {
  session = next;
}

export function getUnlockedSession(): UnlockedSession | null {
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    session = null;
    return null;
  }
  return session;
}

export function clearUnlockedSession() {
  session = null;
}
