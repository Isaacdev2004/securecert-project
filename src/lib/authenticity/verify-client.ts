export type PublicVerifyCrypto = {
  status?: "VALID" | "INVALID" | "UNSIGNED" | string;
  alg?: string;
  keyId?: string;
  reason?: string;
};

export type PublicVerifyCredential = {
  did?: string;
  holder?: string;
  title?: string;
  issuer?: string;
  issuedAt?: string;
  matric?: string;
  family?: "EDUCATION" | "GOVERNMENT" | string;
  educationLevel?: string | null;
  contentHash?: string | null;
  signature?: string | null;
  signingKeyId?: string | null;
  signingAlg?: string | null;
  revealedFields?: string[];
  shareToken?: string;
  result?: string;
  crypto?: PublicVerifyCrypto;
};

export type PublicVerifyResponse = {
  ok?: boolean;
  result?: string;
  message?: string;
  error?: string;
  credential?: PublicVerifyCredential;
  crypto?: PublicVerifyCrypto;
  demo?: boolean;
};

const LAST_VERIFY_KEY = "legitscan.lastVerify";

export function storeLastVerify(credential: PublicVerifyCredential) {
  try {
    sessionStorage.setItem(LAST_VERIFY_KEY, JSON.stringify(credential));
  } catch {
    /* ignore */
  }
}

export function readLastVerify(): PublicVerifyCredential | null {
  try {
    const raw = sessionStorage.getItem(LAST_VERIFY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PublicVerifyCredential;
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
