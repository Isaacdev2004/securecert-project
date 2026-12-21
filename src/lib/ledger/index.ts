import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  signCredential,
  toCanonicalFromRecord,
  verifyCredentialSignature,
  type CryptoCheck,
} from "@/lib/crypto/signing";
import {
  isEphemeralRuntime,
  isProductionRuntime,
  isSupabaseConfiguredEnv,
} from "@/lib/auth-mode";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createAnonServerClient } from "@/lib/supabase/server";
import {
  listFileLedger,
  matchLedgerRecord,
  patchFileLedger,
  upsertFileLedger,
} from "./file-store";
import { DEMO_SHARE_TOKENS, SEED_LEDGER } from "./seed";
import type { IssueLedgerInput, LedgerFamily, LedgerRecord } from "./types";
import { isCredentialExpired } from "./validity";

function requireDurableBackend() {
  if (isEphemeralRuntime() && !isSupabaseConfiguredEnv()) {
    throw new Error(
      "Supabase is required on Vercel/ephemeral hosts — file ledger is not durable.",
    );
  }
}

export type { IssueLedgerInput, LedgerRecord } from "./types";
export { DEMO_SHARE_TOKENS, SEED_LEDGER };

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";
const DEFAULT_TENANT_NAME = "LegitScan Issuer";

function credentialTypeFor(
  family: LedgerFamily,
  educationLevel: IssueLedgerInput["educationLevel"],
  idCardSector?: IssueLedgerInput["idCardSector"],
) {
  if (family === "GOVERNMENT") return "GovernmentRecordCredential";
  if (family === "ID_CARD") {
    return idCardSector === "BUSINESS"
      ? "BusinessIdentityCard"
      : "EducationIdentityCard";
  }
  if (family === "MEDICAL" || family === "WEDDING")
    return "MedicalReportCredential";
  if (family === "PRODUCT") return "ManufacturingBatchCredential";
  if (educationLevel === "PRIMARY") return "PrimarySchoolCertificate";
  if (educationLevel === "SECONDARY") return "SecondarySchoolCertificate";
  if (educationLevel === "PROFESSIONAL")
    return "ProfessionalQualificationCredential";
  return "UniversityDegreeCredential";
}

function makeDid(family: LedgerFamily, matric: string) {
  const slug = matric.replace(/[^a-zA-Z0-9]+/g, "").toLowerCase() || "unknown";
  if (family === "GOVERNMENT") return `did:legitscan:gov:${slug}`;
  if (family === "ID_CARD") return `did:legitscan:id:${slug}`;
  if (family === "MEDICAL" || family === "WEDDING")
    return `did:legitscan:medical:${slug}`;
  if (family === "PRODUCT") return `did:legitscan:batch:${slug}`;
  return `did:legitscan:issuer:${slug}`;
}

async function buildRecord(
  input: IssueLedgerInput,
): Promise<{ record: LedgerRecord; recipientPasscodePlain: string }> {
  const now = new Date().toISOString();
  const family = input.family ?? "EDUCATION";
  const idCardSector =
    family === "ID_CARD" ? (input.idCardSector ?? "EDUCATION") : null;
  // ID cards keep a seal level so their seal matches the issuer's certificate seal.
  const educationLevel =
    family === "EDUCATION"
      ? (input.educationLevel ?? "UNIVERSITY")
      : family === "ID_CARD"
        ? (input.educationLevel ??
          (idCardSector === "EDUCATION" ? "UNIVERSITY" : null))
        : null;
  const id = randomUUID();
  const recipientId = randomUUID();
  const {
    generateRecipientPasscode,
    hashRecipientPasscode,
    normalizeRecipientPasscode,
  } = await import("@/lib/authenticity/recipient-passcode");
  const recipientPasscodePlain =
    normalizeRecipientPasscode(input.recipientPasscode) ||
    generateRecipientPasscode();
  const draft: LedgerRecord = {
    id,
    tenantId: input.tenantId || DEFAULT_TENANT_ID,
    tenantName: input.tenantName || DEFAULT_TENANT_NAME,
    recipientId,
    holder: input.fullName.trim(),
    email: input.email.trim(),
    matric: input.matricNumber.trim(),
    program: input.program.trim(),
    graduationYear: input.graduationYear,
    did: makeDid(family, input.matricNumber),
    status: "ISSUED",
    family,
    educationLevel,
    credentialType: credentialTypeFor(family, educationLevel, idCardSector),
    title: input.title.trim(),
    classification: input.classification.trim(),
    photoUrl: input.photoUrl?.trim() || null,
    imageUrl: input.imageUrl?.trim() || null,
    idCardSector,
    batchCode:
      family === "PRODUCT"
        ? input.batchCode?.trim() || input.matricNumber.trim()
        : null,
    merkleRoot: "",
    signature: null,
    signingKeyId: null,
    signingAlg: null,
    issuedAt: now,
    expiresAt: input.expiresAt?.trim() || null,
    renewalReminderEnabled: Boolean(
      input.expiresAt?.trim() && (input.renewalReminderEnabled ?? true),
    ),
    lastReminderAt: null,
    revokedAt: null,
    revokeReason: null,
    createdAt: now,
    recipientPasscodeHash: hashRecipientPasscode(recipientPasscodePlain),
  };
  const sealed = await signCredential(toCanonicalFromRecord(draft));
  return {
    record: {
      ...draft,
      merkleRoot: sealed.contentHash,
      signature: sealed.signature,
      signingKeyId: sealed.keyId,
      signingAlg: sealed.alg,
    },
    recipientPasscodePlain,
  };
}

async function ensureTenantExists(
  client: SupabaseClient,
  tenantId: string,
  tenantName: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: existing, error: readErr } = await client
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .maybeSingle();
  if (readErr) {
    return { ok: false, error: `tenant lookup: ${readErr.message}` };
  }
  if (existing?.id) return { ok: true };

  const slug =
    tenantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || `tenant-${tenantId.slice(0, 8)}`;
  const { error } = await client.from("tenants").upsert(
    {
      id: tenantId,
      name: tenantName || "LegitScan Tenant",
      slug: `${slug}-${tenantId.slice(0, 8)}`,
      kind: "INSTITUTION",
      status: "ACTIVE",
    },
    { onConflict: "id" },
  );
  if (error) return { ok: false, error: `tenant upsert: ${error.message}` };
  return { ok: true };
}

async function writeSupabaseWithClient(
  client: SupabaseClient,
  record: LedgerRecord,
): Promise<{ ok: boolean; error?: string }> {
  const tenantOk = await ensureTenantExists(
    client,
    record.tenantId,
    record.tenantName,
  );
  if (!tenantOk.ok) {
    console.warn("[ledger] supabase tenant ensure failed", tenantOk.error);
    return { ok: false, error: tenantOk.error };
  }

  const { error: recipientError } = await client.from("recipients").upsert(
    {
      id: record.recipientId,
      tenant_id: record.tenantId,
      matric_number: record.matric,
      full_name: record.holder,
      email: record.email,
      program: record.program,
      graduation_year: record.graduationYear,
      metadata: { source: "legitscan-ledger" },
    },
    { onConflict: "id" },
  );
  if (recipientError) {
    console.warn(
      "[ledger] supabase recipient upsert failed",
      recipientError.message,
    );
    return {
      ok: false,
      error: `recipient upsert: ${recipientError.message}`,
    };
  }

  const { error: credError } = await client.from("credentials").upsert(
    {
      id: record.id,
      tenant_id: record.tenantId,
      recipient_id: record.recipientId,
      did: record.did,
      status: record.status,
      credential_type: record.credentialType,
      title: record.title,
      family: record.family,
      education_level: record.educationLevel,
      classification: record.classification,
      merkle_root: record.merkleRoot,
      signature: record.signature,
      issued_at: record.issuedAt,
      expires_at: record.expiresAt,
      renewal_reminder_enabled: record.renewalReminderEnabled,
      last_reminder_at: record.lastReminderAt,
      revoked_at: record.revokedAt,
      revoke_reason: record.revokeReason,
      created_at: record.createdAt,
      payload: {
        family: record.family,
        educationLevel: record.educationLevel,
        classification: record.classification,
        matric: record.matric,
        holder: record.holder,
        program: record.program,
        graduationYear: record.graduationYear,
        photoUrl: record.photoUrl,
        imageUrl: record.imageUrl,
        idCardSector: record.idCardSector,
        batchCode: record.batchCode,
        // Exact sealed timestamp — DB timestamptz reformatting must not break Ed25519
        issuedAt: record.issuedAt,
        expiresAt: record.expiresAt,
        renewalReminderEnabled: record.renewalReminderEnabled,
        signingKeyId: record.signingKeyId,
        signingAlg: record.signingAlg,
        // Hash only — never store the plain passcode
        recipientPasscodeHash: record.recipientPasscodeHash,
      },
    },
    { onConflict: "id" },
  );
  if (credError) {
    console.warn(
      "[ledger] supabase credential upsert failed",
      credError.message,
    );
    return { ok: false, error: `credential upsert: ${credError.message}` };
  }
  return { ok: true };
}

async function revokeSupabaseWithClient(
  client: SupabaseClient,
  id: string,
  reason: string,
  revokedAt: string,
): Promise<boolean> {
  const patch = {
    status: "REVOKED" as const,
    revoked_at: revokedAt,
    revoke_reason: reason,
  };
  const byId = await client.from("credentials").update(patch).eq("id", id);
  if (!byId.error) {
    const byDid = await client.from("credentials").update(patch).eq("did", id);
    if (byDid.error) {
      console.warn("[ledger] supabase revoke failed", byDid.error.message);
      return false;
    }
    return true;
  }
  console.warn("[ledger] supabase revoke failed", byId.error.message);
  return false;
}

export async function issueToLedger(
  input: IssueLedgerInput,
  opts?: { supabase?: SupabaseClient },
): Promise<{
  record: LedgerRecord;
  persistence: "supabase" | "file";
  recipientPasscode: string;
}> {
  requireDurableBackend();
  const built = await buildRecord(input);
  const record = built.record;
  let onSupabase = false;
  const writeErrors: string[] = [];

  const sessionClient = opts?.supabase;
  const admin = createAdminClient();

  // On Vercel prefer service-role first (bypasses RLS). Session client often
  // fails when profile/tenant RLS doesn't match the issuer path.
  const writers: Array<{ label: string; client: SupabaseClient }> = [];
  if (isEphemeralRuntime()) {
    if (admin) writers.push({ label: "service_role", client: admin });
    if (sessionClient) writers.push({ label: "session", client: sessionClient });
  } else {
    if (sessionClient) writers.push({ label: "session", client: sessionClient });
    if (admin) writers.push({ label: "service_role", client: admin });
  }

  for (const w of writers) {
    const result = await writeSupabaseWithClient(w.client, record);
    if (result.ok) {
      onSupabase = true;
      break;
    }
    writeErrors.push(`${w.label}: ${result.error || "unknown"}`);
  }

  // Ephemeral hosts (Vercel) must land on Supabase. Local/CI may use file ledger
  // even when NEXT_PUBLIC_SUPABASE_* was baked at build time but service role is absent.
  if (!onSupabase && isEphemeralRuntime()) {
    const detail = writeErrors.length
      ? writeErrors.join(" | ")
      : "No Supabase client available (set SUPABASE_SERVICE_ROLE_KEY on Vercel).";
    throw new Error(`Failed to persist credential to Supabase ledger. ${detail}`);
  }

  if (!isEphemeralRuntime()) {
    await upsertFileLedger(record);
  }

  return {
    record,
    persistence: onSupabase ? "supabase" : "file",
    recipientPasscode: built.recipientPasscodePlain,
  };
}

export type HolderConflict = {
  kind: "ID_CARD" | "CERTIFICATE" | "DID";
  did: string;
};

/** ID cards and certificates/documents are limited separately; batches are exempt. */
export function holderKindForFamily(
  family: LedgerFamily,
): "ID_CARD" | "CERTIFICATE" | null {
  if (family === "ID_CARD") return "ID_CARD";
  if (family === "PRODUCT") return null;
  return "CERTIFICATE";
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Enforce one ID card and one certificate per holder email within an issuer.
 * Revoked credentials do not count, so a revoked card can be re-issued.
 * Also blocks a second active credential that would reuse the same DID.
 */
export async function findHolderConflict(input: {
  tenantId: string;
  email: string;
  family: LedgerFamily;
  matricNumber: string;
  client?: SupabaseClient | null;
}): Promise<HolderConflict | null> {
  const email = input.email.trim().toLowerCase();
  const kind = holderKindForFamily(input.family);
  const did = makeDid(input.family, input.matricNumber);
  const synthetic = !email || email.endsWith("@issuer.local");

  const matches = (row: {
    status?: string | null;
    did?: string | null;
    family?: string | null;
    email?: string | null;
  }): HolderConflict | null => {
    if (String(row.status || "").toUpperCase() === "REVOKED") return null;
    if (row.did && row.did.toLowerCase() === did.toLowerCase()) {
      return { kind: "DID", did: row.did };
    }
    if (!kind || synthetic) return null;
    const rowKind = holderKindForFamily(
      (row.family as LedgerFamily) || "EDUCATION",
    );
    if (
      rowKind === kind &&
      String(row.email || "").trim().toLowerCase() === email
    ) {
      return { kind, did: row.did || "" };
    }
    return null;
  };

  const client = createAdminClient() || input.client || null;
  if (client) {
    // DIDs are global — a duplicate would make public verification ambiguous.
    const { data: byDid } = await client
      .from("credentials")
      .select("did, status")
      .ilike("did", escapeLike(did))
      .neq("status", "REVOKED")
      .limit(1);
    if (byDid?.length) return { kind: "DID", did: byDid[0].did as string };

    if (kind && !synthetic) {
      const { data: rows } = await client
        .from("credentials")
        .select("did, status, payload, recipients!inner(email)")
        .eq("tenant_id", input.tenantId)
        .neq("status", "REVOKED")
        .ilike("recipients.email", escapeLike(email))
        .limit(50);
      for (const row of rows || []) {
        const payload =
          row.payload && typeof row.payload === "object"
            ? (row.payload as Record<string, unknown>)
            : {};
        const recipient = Array.isArray(row.recipients)
          ? row.recipients[0]
          : row.recipients;
        const hit = matches({
          status: row.status as string,
          did: row.did as string,
          family: String(payload.family || "EDUCATION"),
          email: (recipient as { email?: string } | null)?.email,
        });
        if (hit) return hit;
      }
    }
  }

  if (!isEphemeralRuntime()) {
    for (const rec of await listFileLedger()) {
      if (rec.tenantId !== input.tenantId && rec.did.toLowerCase() !== did.toLowerCase()) {
        continue;
      }
      const hit = matches({
        status: rec.status,
        did: rec.did,
        family: rec.family,
        email: rec.email,
      });
      if (hit) return hit;
    }
  }
  return null;
}

export function describeHolderConflict(
  conflict: HolderConflict,
  email: string,
): string {
  if (conflict.kind === "ID_CARD") {
    return `${email} already has an active ID card with this issuer. Only one ID card is allowed per email — revoke the existing card first or use a different email.`;
  }
  if (conflict.kind === "CERTIFICATE") {
    return `${email} already has an active certificate with this issuer. Only one certificate is allowed per email — revoke the existing one first or use a different email.`;
  }
  return "A credential with this reference number already exists for this issuer. Use a different reference / ID number.";
}

export async function evaluateRecordCrypto(
  record: LedgerRecord,
): Promise<CryptoCheck> {
  return verifyCredentialSignature(
    toCanonicalFromRecord(record),
    record.signature,
  );
}

export async function revokeOnLedger(
  idOrDid: string,
  reason = "Revoked by registrar",
  opts?: { supabase?: SupabaseClient },
): Promise<{
  record: LedgerRecord | null;
  persistence: "supabase" | "file" | "none";
}> {
  requireDurableBackend();
  const revokedAt = new Date().toISOString();
  let onSupabase = false;
  if (opts?.supabase) {
    onSupabase = await revokeSupabaseWithClient(
      opts.supabase,
      idOrDid,
      reason,
      revokedAt,
    );
  }
  if (!onSupabase) {
    const admin = createAdminClient();
    if (admin) {
      onSupabase = await revokeSupabaseWithClient(
        admin,
        idOrDid,
        reason,
        revokedAt,
      );
    }
  }

  let fileRecord: LedgerRecord | null = null;
  if (!isEphemeralRuntime()) {
    fileRecord = await patchFileLedger(idOrDid, {
      status: "REVOKED",
      revokedAt,
      revokeReason: reason,
    });
  }

  if (fileRecord) {
    return {
      record: fileRecord,
      persistence: onSupabase ? "supabase" : "file",
    };
  }
  if (onSupabase) {
    return {
      record: (await lookupLedger(idOrDid)) || null,
      persistence: "supabase",
    };
  }
  return { record: null, persistence: "none" };
}

async function patchSupabaseCredential(
  client: SupabaseClient,
  idOrDid: string,
  patch: Record<string, unknown>,
): Promise<boolean> {
  const byId = await client
    .from("credentials")
    .update(patch)
    .eq("id", idOrDid)
    .select("id");
  if (!byId.error && (byId.data?.length ?? 0) > 0) return true;
  const byDid = await client
    .from("credentials")
    .update(patch)
    .eq("did", idOrDid)
    .select("id");
  if (byDid.error) {
    console.warn("[ledger] supabase status update failed", byDid.error.message);
    return false;
  }
  return (byDid.data?.length ?? 0) > 0;
}

/** Issuer-driven status change: ISSUED (re-validate), REVOKED, or SUSPENDED. */
export async function setCredentialStatusOnLedger(
  idOrDid: string,
  status: "ISSUED" | "REVOKED" | "SUSPENDED",
  opts?: {
    supabase?: SupabaseClient;
    reason?: string | null;
    expiresAt?: string | null;
  },
): Promise<{
  record: LedgerRecord | null;
  persistence: "supabase" | "file" | "none";
}> {
  requireDurableBackend();
  const now = new Date().toISOString();
  const revoked = status === "REVOKED";
  const dbPatch: Record<string, unknown> = {
    status,
    revoked_at: revoked ? now : null,
    revoke_reason: revoked
      ? String(opts?.reason || "Revoked by registrar")
      : null,
  };
  if (opts?.expiresAt !== undefined) {
    dbPatch.expires_at = opts.expiresAt;
  }

  let onSupabase = false;
  const writers: SupabaseClient[] = [];
  if (opts?.supabase) writers.push(opts.supabase);
  const admin = createAdminClient();
  if (admin) writers.push(admin);
  for (const client of writers) {
    if (await patchSupabaseCredential(client, idOrDid, dbPatch)) {
      onSupabase = true;
      if (opts?.expiresAt !== undefined) {
        const { data: row } = await client
          .from("credentials")
          .select("id, payload")
          .or(`id.eq.${idOrDid},did.eq.${idOrDid}`)
          .limit(1)
          .maybeSingle();
        if (row?.id) {
          const payload =
            row.payload && typeof row.payload === "object"
              ? { ...(row.payload as Record<string, unknown>) }
              : {};
          payload.expiresAt = opts.expiresAt;
          payload.renewalReminderEnabled = Boolean(opts.expiresAt);
          await client
            .from("credentials")
            .update({ payload })
            .eq("id", row.id);
        }
      }
      break;
    }
  }

  const filePatch: Partial<LedgerRecord> = {
    status,
    revokedAt: revoked ? now : null,
    revokeReason: revoked
      ? String(opts?.reason || "Revoked by registrar")
      : null,
  };
  if (opts?.expiresAt !== undefined) {
    filePatch.expiresAt = opts.expiresAt;
    filePatch.renewalReminderEnabled = Boolean(opts.expiresAt);
  }

  let fileRecord: LedgerRecord | null = null;
  if (!isEphemeralRuntime()) {
    fileRecord = await patchFileLedger(idOrDid, filePatch);
  }

  if (fileRecord) {
    return { record: fileRecord, persistence: onSupabase ? "supabase" : "file" };
  }
  if (onSupabase) {
    const looked = await lookupLedger(idOrDid);
    if (looked && opts?.expiresAt !== undefined) {
      return {
        record: { ...looked, expiresAt: opts.expiresAt },
        persistence: "supabase",
      };
    }
    return { record: looked, persistence: "supabase" };
  }
  return { record: null, persistence: "none" };
}

export async function lookupLedger(query: string): Promise<LedgerRecord | null> {
  const q = query.trim();
  if (!q) return null;

  // 1) Supabase first when configured (sole durable store in production)
  const admin = createAdminClient();
  const anon = admin ? null : await createAnonServerClient();
  const client = admin || anon;
  if (client) {
    const { data: byDid } = await client
      .from("credentials")
      .select(
        "id, did, status, title, issued_at, expires_at, renewal_reminder_enabled, last_reminder_at, revoked_at, revoke_reason, credential_type, merkle_root, signature, created_at, payload, recipients(full_name, email, matric_number, program, graduation_year), tenants(id, name)",
      )
      .ilike("did", q)
      .limit(1)
      .maybeSingle();

    let row = byDid;
    if (!row) {
      const { data: byMatric } = await client
        .from("credentials")
        .select(
          "id, did, status, title, issued_at, expires_at, renewal_reminder_enabled, last_reminder_at, revoked_at, revoke_reason, credential_type, merkle_root, signature, created_at, payload, recipients(full_name, email, matric_number, program, graduation_year), tenants(id, name)",
        )
        .filter("payload->>matric", "ilike", q)
        .limit(1)
        .maybeSingle();
      row = byMatric;
    }

    if (row) {
      const recipient = Array.isArray(row.recipients)
        ? row.recipients[0]
        : row.recipients;
      const tenant = Array.isArray(row.tenants) ? row.tenants[0] : row.tenants;
      const payload =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {};
      return {
        id: row.id,
        tenantId: tenant?.id || DEFAULT_TENANT_ID,
        tenantName: tenant?.name || DEFAULT_TENANT_NAME,
        recipientId: recipient?.matric_number || row.id,
        holder: recipient?.full_name || String(payload.holder || "Unknown"),
        email: recipient?.email || "",
        matric:
          recipient?.matric_number || String(payload.matric || ""),
        program: recipient?.program || String(payload.program || ""),
        graduationYear: Number(
          recipient?.graduation_year || payload.graduationYear || 0,
        ),
        did: row.did,
        status: row.status,
        family: (payload.family as LedgerFamily) || "EDUCATION",
        educationLevel:
          (payload.educationLevel as LedgerRecord["educationLevel"]) ?? null,
        credentialType: row.credential_type,
        title: row.title,
        classification: String(payload.classification || ""),
        photoUrl: payload.photoUrl ? String(payload.photoUrl) : null,
        imageUrl: payload.imageUrl ? String(payload.imageUrl) : null,
        idCardSector:
          payload.idCardSector === "BUSINESS" ||
          payload.idCardSector === "EDUCATION"
            ? payload.idCardSector
            : null,
        batchCode: payload.batchCode ? String(payload.batchCode) : null,
        merkleRoot: row.merkle_root || "",
        signature: row.signature || null,
        signingKeyId: payload.signingKeyId
          ? String(payload.signingKeyId)
          : null,
        signingAlg:
          payload.signingAlg === "Ed25519" ? "Ed25519" : null,
        // Prefer payload copy used at seal time (avoids timestamptz string drift)
        issuedAt: payload.issuedAt
          ? String(payload.issuedAt)
          : row.issued_at
            ? new Date(row.issued_at).toISOString()
            : null,
        expiresAt: payload.expiresAt
          ? String(payload.expiresAt)
          : row.expires_at
            ? new Date(row.expires_at as string).toISOString()
            : null,
        renewalReminderEnabled: Boolean(
          payload.renewalReminderEnabled ?? row.renewal_reminder_enabled,
        ),
        lastReminderAt: row.last_reminder_at
          ? new Date(row.last_reminder_at as string).toISOString()
          : null,
        revokedAt: row.revoked_at,
        revokeReason: row.revoke_reason,
        createdAt: row.created_at,
        recipientPasscodeHash: payload.recipientPasscodeHash
          ? String(payload.recipientPasscodeHash)
          : null,
      };
    }
  }

  // 2) Local file ledger (dev / non-ephemeral only)
  if (!isEphemeralRuntime()) {
    const fileRecords = await listFileLedger();
    const fromFile = matchLedgerRecord(fileRecords, q);
    if (fromFile) return fromFile;
  }

  // 3) In-memory seed fallback — never in production
  if (isProductionRuntime()) return null;
  return matchLedgerRecord(SEED_LEDGER, q);
}

function publicCredentialType(record: LedgerRecord) {
  if (record.credentialType) return record.credentialType;
  if (record.family === "GOVERNMENT") return "Government document";
  if (record.family === "ID_CARD") {
    return record.idCardSector === "BUSINESS"
      ? "Business identity card"
      : "Education identity card";
  }
  if (record.family === "MEDICAL" || record.family === "WEDDING")
    return "Medical report";
  if (record.family === "PRODUCT") return "Manufacturing batch credential";
  if (record.educationLevel) {
    return `${record.educationLevel.replace(/_/g, " ").toLowerCase()} certificate`;
  }
  return "Education certificate";
}

export function toPublicCredential(record: LedgerRecord) {
  const expired =
    record.status === "ISSUED" && isCredentialExpired(record.expiresAt);
  return {
    did: record.did,
    status: expired
      ? ("EXPIRED" as const)
      : record.status === "ISSUED"
        ? ("VALID" as const)
        : record.status === "REVOKED"
          ? ("REVOKED" as const)
          : record.status === "PENDING_SIGNATURE" || record.status === "DRAFT"
            ? ("PENDING" as const)
            : ("INVALID" as const),
    holder: record.holder,
    title: record.title,
    credentialType: publicCredentialType(record),
    issuer: record.tenantName,
    issuedAt: record.issuedAt?.slice(0, 10) || null,
    expiresAt: record.expiresAt?.slice(0, 10) || null,
    validityEnabled: Boolean(record.expiresAt),
    matric: record.matric,
    program: record.program,
    family: record.family,
    educationLevel: record.educationLevel,
    id: record.id,
    classification: record.classification,
    photoUrl: record.photoUrl,
    imageUrl: record.imageUrl,
    idCardSector: record.idCardSector,
    batchCode: record.batchCode,
    contentHash: record.merkleRoot || null,
    signature: record.signature,
    signingKeyId: record.signingKeyId,
    signingAlg: record.signingAlg,
  };
}

export { listLedgerRecords, type LedgerStats } from "./list";

