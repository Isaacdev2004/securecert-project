import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as nodeSign,
  verify as nodeVerify,
  type KeyObject,
} from "crypto";
import { promises as fs } from "fs";
import path from "path";
import {
  isRemoteHsmConfigured,
  remoteHsmPublicKey,
  remoteHsmSign,
} from "@/lib/crypto/hsm-remote";
import { getUnlockedSession } from "@/lib/crypto/unlock-cache";

export const SIGNING_ALG = "Ed25519" as const;

export type CanonicalCredential = {
  did: string;
  holder: string;
  title: string;
  matric: string;
  family: string;
  educationLevel: string | null;
  classification: string;
  issuedAt: string;
};

export type CryptoCheck =
  | { status: "VALID"; alg: typeof SIGNING_ALG; keyId: string }
  | { status: "INVALID"; alg: typeof SIGNING_ALG; keyId: string; reason: string }
  | { status: "UNSIGNED"; reason: string };

type KeyBundle = {
  privateKey: KeyObject;
  publicKey: KeyObject;
  privatePem: string;
  publicPem: string;
  keyId: string;
  source: "env" | "file" | "ephemeral" | "shamir" | "hsm";
};

const DATA_DIR = path.join(process.cwd(), ".data");
const KEY_PATH = path.join(DATA_DIR, "signing-key.json");

let cached: KeyBundle | null = null;

function keyIdFromPublicPem(publicPem: string) {
  return createHash("sha256")
    .update(publicPem)
    .digest("hex")
    .slice(0, 16);
}

export function bundleFromPrivatePem(
  privatePem: string,
  source: KeyBundle["source"],
): KeyBundle {
  const privateKey = createPrivateKey(privatePem);
  const publicKey = createPublicKey(privateKey);
  const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  return {
    privateKey,
    publicKey,
    privatePem,
    publicPem,
    keyId: keyIdFromPublicPem(publicPem),
    source,
  };
}

function generateBundle(): KeyBundle {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const privatePem = privateKey
    .export({ type: "pkcs8", format: "pem" })
    .toString();
  const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  return {
    privateKey,
    publicKey,
    privatePem,
    publicPem,
    keyId: keyIdFromPublicPem(publicPem),
    source: "ephemeral",
  };
}

async function loadOrCreateDemoKey(): Promise<KeyBundle> {
  try {
    const raw = await fs.readFile(KEY_PATH, "utf8");
    const parsed = JSON.parse(raw) as { privateKeyPem?: string };
    if (parsed.privateKeyPem) {
      return bundleFromPrivatePem(parsed.privateKeyPem, "file");
    }
  } catch {
    /* create below */
  }
  const bundle = generateBundle();
  bundle.source = "file";
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(
    KEY_PATH,
    JSON.stringify(
      {
        alg: SIGNING_ALG,
        keyId: bundle.keyId,
        privateKeyPem: bundle.privatePem,
        publicKeyPem: bundle.publicPem,
        note: "Demo signing key — set LEGITSCAN_SIGNING_PRIVATE_KEY in production",
      },
      null,
      2,
    ),
    "utf8",
  );
  return bundle;
}

function requireShamirOnly() {
  return (
    process.env.LEGITSCAN_REQUIRE_SHAMIR === "true" ||
    process.env.LEGITSCAN_REQUIRE_SHAMIR === "1"
  );
}

/** Load platform signing key (shamir unlock → HSM public → env → file → generate). */
export async function getSigningKeys(): Promise<KeyBundle> {
  const unlocked = getUnlockedSession();
  if (unlocked) {
    return {
      privateKey: unlocked.privateKey,
      publicKey: unlocked.publicKey,
      privatePem: unlocked.privatePem,
      publicPem: unlocked.publicPem,
      keyId: unlocked.keyId,
      source: "shamir",
    };
  }

  if (requireShamirOnly()) {
    throw new Error(
      "Shamir unlock required. Submit threshold shares via /api/crypto/shards/unlock.",
    );
  }

  if (cached) return cached;

  if (isRemoteHsmConfigured()) {
    const pub = remoteHsmPublicKey();
    if (pub) {
      // Private material stays in HSM — local bundle only for verify/public
      cached = {
        privateKey: pub.publicKey, // placeholder; sign path uses remote
        publicKey: pub.publicKey,
        privatePem: "",
        publicPem: pub.publicPem,
        keyId: pub.keyId,
        source: "hsm",
      };
      return cached;
    }
  }

  const envPem = process.env.LEGITSCAN_SIGNING_PRIVATE_KEY?.trim();
  if (envPem) {
    cached = bundleFromPrivatePem(
      envPem.includes("BEGIN")
        ? envPem.replace(/\\n/g, "\n")
        : Buffer.from(envPem, "base64").toString("utf8"),
      "env",
    );
    return cached;
  }
  cached = await loadOrCreateDemoKey();
  return cached;
}

/** Clear in-process env/file cache (does not clear shamir unlock session). */
export function clearSigningKeyCache() {
  cached = null;
}

export function canonicalizeCredential(payload: CanonicalCredential): string {
  const ordered: Record<string, string | null> = {
    classification: payload.classification,
    did: payload.did,
    educationLevel: payload.educationLevel,
    family: payload.family,
    holder: payload.holder,
    issuedAt: payload.issuedAt,
    matric: payload.matric,
    title: payload.title,
  };
  return JSON.stringify(ordered);
}

export function contentDigest(payload: CanonicalCredential): string {
  const hash = createHash("sha256")
    .update(canonicalizeCredential(payload), "utf8")
    .digest("hex");
  return `sha256:${hash}`;
}

export function toCanonicalFromRecord(record: {
  did: string;
  holder: string;
  title: string;
  matric: string;
  family: string;
  educationLevel: string | null;
  classification: string;
  issuedAt: string | null;
}): CanonicalCredential {
  return {
    did: record.did,
    holder: record.holder,
    title: record.title,
    matric: record.matric,
    family: record.family,
    educationLevel: record.educationLevel,
    classification: record.classification,
    issuedAt: record.issuedAt || "",
  };
}

export async function signCredential(
  payload: CanonicalCredential,
): Promise<{ signature: string; keyId: string; contentHash: string; alg: typeof SIGNING_ALG }> {
  const bytes = Buffer.from(canonicalizeCredential(payload), "utf8");
  const contentHash = contentDigest(payload);

  if (isRemoteHsmConfigured() && !getUnlockedSession()) {
    const remote = await remoteHsmSign(bytes);
    return {
      signature: remote.signature,
      keyId: remote.keyId,
      contentHash,
      alg: SIGNING_ALG,
    };
  }

  const keys = await getSigningKeys();
  if (keys.source === "hsm" || !keys.privatePem) {
    throw new Error(
      "Remote HSM configured but sign failed — set LEGITSCAN_HSM_SIGN_URL correctly.",
    );
  }
  const signature = nodeSign(null, bytes, keys.privateKey).toString("base64url");
  return {
    signature,
    keyId: keys.keyId,
    contentHash,
    alg: SIGNING_ALG,
  };
}

export async function verifyCredentialSignature(
  payload: CanonicalCredential,
  signature: string | null | undefined,
): Promise<CryptoCheck> {
  if (!signature) {
    return {
      status: "UNSIGNED",
      reason: "No Ed25519 signature on this record (legacy / seed).",
    };
  }
  const keys = await getSigningKeys();
  try {
    const bytes = Buffer.from(canonicalizeCredential(payload), "utf8");
    const sig = Buffer.from(signature, "base64url");
    const ok = nodeVerify(null, bytes, keys.publicKey, sig);
    if (!ok) {
      return {
        status: "INVALID",
        alg: SIGNING_ALG,
        keyId: keys.keyId,
        reason: "Ed25519 signature did not match canonical credential payload.",
      };
    }
    return { status: "VALID", alg: SIGNING_ALG, keyId: keys.keyId };
  } catch (err) {
    return {
      status: "INVALID",
      alg: SIGNING_ALG,
      keyId: keys.keyId,
      reason: err instanceof Error ? err.message : "Signature verification failed.",
    };
  }
}

export async function getPublicKeyInfo() {
  try {
    const keys = await getSigningKeys();
    return {
      alg: SIGNING_ALG,
      keyId: keys.keyId,
      publicKeyPem: keys.publicPem,
      source: keys.source,
      shamirUnlocked: Boolean(getUnlockedSession()),
      remoteHsm: isRemoteHsmConfigured(),
      requireShamir: requireShamirOnly(),
    };
  } catch (err) {
    return {
      alg: SIGNING_ALG,
      keyId: "locked",
      publicKeyPem: "",
      source: "shamir" as const,
      shamirUnlocked: false,
      remoteHsm: isRemoteHsmConfigured(),
      requireShamir: requireShamirOnly(),
      error: err instanceof Error ? err.message : "Signing locked",
    };
  }
}
