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
  source: "env" | "file" | "ephemeral";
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

function bundleFromPrivatePem(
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

/** Load platform signing key (env → persisted demo file → generate). */
export async function getSigningKeys(): Promise<KeyBundle> {
  if (cached) return cached;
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

export function canonicalizeCredential(payload: CanonicalCredential): string {
  // Status/revocation lives on the ledger — not inside the sealed payload.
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
  const keys = await getSigningKeys();
  const bytes = Buffer.from(canonicalizeCredential(payload), "utf8");
  const signature = nodeSign(null, bytes, keys.privateKey).toString("base64url");
  return {
    signature,
    keyId: keys.keyId,
    contentHash: contentDigest(payload),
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
  const keys = await getSigningKeys();
  return {
    alg: SIGNING_ALG,
    keyId: keys.keyId,
    publicKeyPem: keys.publicPem,
    source: keys.source,
  };
}
