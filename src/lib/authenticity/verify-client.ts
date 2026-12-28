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
  photoUrl?: string | null;
  imageUrl?: string | null;
  title?: string;
  credentialType?: string;
  issuer?: string;
  issuedAt?: string;
  expiresAt?: string | null;
  validityEnabled?: boolean;
  matric?: string;
  program?: string | null;
  family?:
    | "EDUCATION"
    | "GOVERNMENT"
    | "ID_CARD"
    | "WEDDING"
    | "PRODUCT"
    | string;
  educationLevel?: string | null;
  idCardSector?: "EDUCATION" | "BUSINESS" | null;
  batchCode?: string | null;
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
  /** Organisation mark shown on the public verify header. */
  issuerLogoUrl?: string | null;
};

export type VerifyAccessState = {
  enabled?: boolean;
  required?: boolean;
  unlocked?: boolean;
  purchaseEnabled?: boolean;
  purchaseUrl?: string | null;
  recipientPasscodeAccepted?: boolean;
  recipientPasscodeConfigured?: boolean;
};

export type PublicVerifyResponse = {
  ok?: boolean;
  result?: PublicVerifyStatus | string;
  message?: string;
  error?: string;
  credential?: PublicVerifyCredential | null;
  crypto?: PublicVerifyCrypto;
  access?: VerifyAccessState;
  demo?: boolean;
};

export type StoredVerifySession = {
  result: string;
  message?: string;
  query?: string;
  token?: string | null;
  credential?: PublicVerifyCredential | null;
  crypto?: PublicVerifyCrypto;
  access?: VerifyAccessState;
  checkedAt: string;
};

const ACCESS_CODE_KEY = "legitscan.verifyAccessCode";

export function storeVerifyAccessCode(code: string) {
  try {
    sessionStorage.setItem(ACCESS_CODE_KEY, code);
  } catch {
    /* ignore */
  }
}

export function readVerifyAccessCode(): string | null {
  try {
    return sessionStorage.getItem(ACCESS_CODE_KEY);
  } catch {
    return null;
  }
}

export function clearVerifyAccessCode() {
  try {
    sessionStorage.removeItem(ACCESS_CODE_KEY);
  } catch {
    /* ignore */
  }
}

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
  accessCode?: string | null;
}): Promise<PublicVerifyResponse> {
  const accessCode =
    input.accessCode?.trim() || readVerifyAccessCode() || undefined;
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: input.query || undefined,
      token: input.token || undefined,
      did: input.query || undefined,
      accessCode,
    }),
  });
  return (await res.json()) as PublicVerifyResponse;
}

export async function fetchVerifyAccessConfig(): Promise<VerifyAccessState> {
  const res = await fetch("/api/verify/access");
  const data = (await res.json().catch(() => ({}))) as VerifyAccessState & {
    ok?: boolean;
  };
  return {
    enabled: Boolean(data.enabled),
    purchaseEnabled: Boolean(data.purchaseEnabled ?? true),
    purchaseUrl: data.purchaseUrl ?? "/verify/buy-access",
    required: Boolean(data.enabled),
    unlocked: !data.enabled,
  };
}
