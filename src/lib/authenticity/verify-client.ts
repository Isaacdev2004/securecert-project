import type { PublicVerifyStatus } from "@/lib/authenticity/verify-status";

export type PublicVerifyCrypto = {
  status?: "VALID" | "INVALID" | "UNSIGNED" | string;
  alg?: string;
  keyId?: string;
  reason?: string;
};

export type PublicVerifyCredential = {
  did?: string;
  holder?: string;
  holderMasked?: boolean;
  title?: string;
  credentialType?: string;
  issuer?: string;
  issuedAt?: string;
  matric?: string;
  family?: "EDUCATION" | "GOVERNMENT" | string;
  educationLevel?: string | null;
  classification?: string | null;
  contentHash?: string | null;
  signature?: string | null;
  signingKeyId?: string | null;
  signingAlg?: string | null;
  revealedFields?: string[];
  shareToken?: string;
  result?: string;
  message?: string;
  status?: string;
  crypto?: PublicVerifyCrypto;
};

export type PublicVerifyResponse = {
  ok?: boolean;
  result?: PublicVerifyStatus | string;
  message?: string;
  error?: string;
  credential?: PublicVerifyCredential | null;
  crypto?: PublicVerifyCrypto;
  demo?: boolean;
};

export type StoredVerifySession = {
  result: string;
  message?: string;
  query?: string;
  credential?: PublicVerifyCredential | null;
  crypto?: PublicVerifyCrypto;
  checkedAt: string;
};

const LAST_VERIFY_KEY = "legitscan.lastVerifySession";

export function storeLastVerify(session: StoredVerifySession) {
  try {
    sessionStorage.setItem(LAST_VERIFY_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
}

export function readLastVerify(): StoredVerifySession | null {
  try {
    const raw = sessionStorage.getItem(LAST_VERIFY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredVerifySession | PublicVerifyCredential;
    // Back-compat: older clients stored the credential object directly
    if (parsed && "result" in parsed && ("checkedAt" in parsed || "credential" in parsed)) {
      return parsed as StoredVerifySession;
    }
    if (parsed && ("did" in parsed || "title" in parsed)) {
      const cred = parsed as PublicVerifyCredential;
      return {
        result: cred.result || "VALID",
        message: cred.message,
        credential: cred,
        crypto: cred.crypto,
        checkedAt: new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Resolve identifier from /verify query string (scan deep-link). */
export function parseVerifySearchParams(params: URLSearchParams): {
  query: string;
  token: string | null;
} {
  const token = params.get("token")?.trim() || null;
  const query =
    params.get("q")?.trim() ||
    params.get("did")?.trim() ||
    params.get("ref")?.trim() ||
    token ||
    "";
  return { query, token };
}

export async function runPublicVerify(input: {
  query?: string;
  token?: string | null;
}): Promise<PublicVerifyResponse> {
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: input.query || undefined,
      token: input.token || undefined,
      did: input.query || undefined,
    }),
  });
  return (await res.json()) as PublicVerifyResponse;
}
