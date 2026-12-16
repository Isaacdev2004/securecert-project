import {
  isEphemeralRuntime,
  isSupabaseConfiguredEnv,
} from "@/lib/auth-mode";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createAnonServerClient } from "@/lib/supabase/server";
import { listFileLedger } from "./file-store";
import type { LedgerFamily, LedgerRecord } from "./types";

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";
const DEFAULT_TENANT_NAME = "LegitScan Issuer";

type SupabaseCredRow = {
  id: string;
  did: string;
  status: string;
  title: string;
  issued_at: string | null;
  expires_at?: string | null;
  renewal_reminder_enabled?: boolean | null;
  last_reminder_at?: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  credential_type: string;
  merkle_root: string | null;
  signature: string | null;
  created_at: string;
  payload: Record<string, unknown> | null;
  recipients:
    | {
        full_name?: string;
        email?: string;
        matric_number?: string;
        program?: string;
        graduation_year?: number;
      }
    | Array<{
        full_name?: string;
        email?: string;
        matric_number?: string;
        program?: string;
        graduation_year?: number;
      }>
    | null;
  tenants:
    | { id?: string; name?: string }
    | Array<{ id?: string; name?: string }>
    | null;
};

function rowToLedgerRecord(row: SupabaseCredRow): LedgerRecord {
  const recipient = Array.isArray(row.recipients)
    ? row.recipients[0]
    : row.recipients;
  const tenant = Array.isArray(row.tenants) ? row.tenants[0] : row.tenants;
  const payload =
    row.payload && typeof row.payload === "object" ? row.payload : {};
  return {
    id: row.id,
    tenantId: tenant?.id || DEFAULT_TENANT_ID,
    tenantName: tenant?.name || DEFAULT_TENANT_NAME,
    recipientId: recipient?.matric_number || row.id,
    holder: recipient?.full_name || String(payload.holder || "Unknown"),
    email: recipient?.email || "",
    matric: recipient?.matric_number || String(payload.matric || ""),
    program: recipient?.program || String(payload.program || ""),
    graduationYear: Number(
      recipient?.graduation_year || payload.graduationYear || 0,
    ),
    did: row.did,
    status: row.status as LedgerRecord["status"],
    family: (payload.family as LedgerFamily) || "EDUCATION",
    educationLevel:
      (payload.educationLevel as LedgerRecord["educationLevel"]) ?? null,
    credentialType: row.credential_type,
    title: row.title,
    classification: String(payload.classification || ""),
    photoUrl: payload.photoUrl ? String(payload.photoUrl) : null,
    imageUrl: payload.imageUrl ? String(payload.imageUrl) : null,
    idCardSector:
      payload.idCardSector === "BUSINESS" || payload.idCardSector === "EDUCATION"
        ? payload.idCardSector
        : null,
    batchCode: payload.batchCode ? String(payload.batchCode) : null,
    merkleRoot: row.merkle_root || "",
    signature: row.signature || null,
    signingKeyId: payload.signingKeyId ? String(payload.signingKeyId) : null,
    signingAlg: payload.signingAlg === "Ed25519" ? "Ed25519" : null,
    issuedAt: payload.issuedAt
      ? String(payload.issuedAt)
      : row.issued_at
        ? new Date(row.issued_at).toISOString()
        : null,
    expiresAt: payload.expiresAt
      ? String(payload.expiresAt)
      : row.expires_at
        ? new Date(row.expires_at).toISOString()
        : null,
    renewalReminderEnabled: Boolean(
      payload.renewalReminderEnabled ?? row.renewal_reminder_enabled,
    ),
    lastReminderAt: row.last_reminder_at
      ? new Date(row.last_reminder_at).toISOString()
      : null,
    revokedAt: row.revoked_at,
    revokeReason: row.revoke_reason,
    createdAt: row.created_at,
    recipientPasscodeHash: payload.recipientPasscodeHash
      ? String(payload.recipientPasscodeHash)
      : null,
  };
}

const CRED_SELECT =
  "id, did, status, title, issued_at, expires_at, renewal_reminder_enabled, last_reminder_at, revoked_at, revoke_reason, credential_type, merkle_root, signature, created_at, payload, recipients(full_name, email, matric_number, program, graduation_year), tenants(id, name)";

async function listSupabaseLedger(): Promise<LedgerRecord[]> {
  const admin = createAdminClient();
  const anon = admin ? null : await createAnonServerClient();
  const client = admin || anon;
  if (!client) return [];
  const { data, error } = await client
    .from("credentials")
    .select(CRED_SELECT)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error || !data) {
    if (error) console.warn("[ledger] list supabase failed", error.message);
    return [];
  }
  return (data as SupabaseCredRow[]).map(rowToLedgerRecord);
}

function mergeLedgerRecords(
  primary: LedgerRecord[],
  secondary: LedgerRecord[],
): LedgerRecord[] {
  const byDid = new Map<string, LedgerRecord>();
  for (const r of [...secondary, ...primary]) {
    const key = r.did.toLowerCase();
    const prev = byDid.get(key);
    if (!prev) {
      byDid.set(key, r);
      continue;
    }
    const prevScore =
      (prev.signature ? 2 : 0) + new Date(prev.createdAt || 0).getTime() / 1e15;
    const nextScore =
      (r.signature ? 2 : 0) + new Date(r.createdAt || 0).getTime() / 1e15;
    if (nextScore >= prevScore) byDid.set(key, r);
  }
  return [...byDid.values()].sort(
    (a, b) =>
      new Date(b.createdAt || b.issuedAt || 0).getTime() -
      new Date(a.createdAt || a.issuedAt || 0).getTime(),
  );
}

export type LedgerStats = {
  total: number;
  issued: number;
  revoked: number;
  signed: number;
  unsigned: number;
  education: number;
  government: number;
  idCards: number;
  weddings: number;
  products: number;
  verifyEvents: number;
  persistence: "supabase" | "file" | "hybrid";
};

/** List ledger records — Supabase is sole durable source when configured. */
export async function listLedgerRecords(opts?: {
  tenantId?: string | null;
}): Promise<{ records: LedgerRecord[]; stats: LedgerStats }> {
  const supabaseRecords = await listSupabaseLedger();
  const fileRecords =
    !isEphemeralRuntime() && !isSupabaseConfiguredEnv()
      ? await listFileLedger()
      : !isEphemeralRuntime() && supabaseRecords.length === 0
        ? await listFileLedger()
        : [];

  let records = isSupabaseConfiguredEnv()
    ? mergeLedgerRecords(supabaseRecords, fileRecords)
    : mergeLedgerRecords(fileRecords, supabaseRecords);

  if (opts?.tenantId) {
    records = records.filter((r) => r.tenantId === opts.tenantId);
  }

  let verifyEvents = 0;
  const admin = createAdminClient();
  const anon = admin ? null : await createAnonServerClient();
  const client = admin || anon;
  if (client) {
    const { count } = await client
      .from("verification_events")
      .select("id", { count: "exact", head: true });
    verifyEvents = count ?? 0;
  }

  const issued = records.filter((r) => r.status === "ISSUED").length;
  const revoked = records.filter((r) => r.status === "REVOKED").length;
  const signed = records.filter((r) => Boolean(r.signature)).length;
  const stats: LedgerStats = {
    total: records.length,
    issued,
    revoked,
    signed,
    unsigned: records.length - signed,
    education: records.filter((r) => r.family === "EDUCATION").length,
    government: records.filter((r) => r.family === "GOVERNMENT").length,
    idCards: records.filter((r) => r.family === "ID_CARD").length,
    weddings: records.filter((r) => r.family === "WEDDING").length,
    products: records.filter((r) => r.family === "PRODUCT").length,
    verifyEvents,
    persistence: isSupabaseConfiguredEnv()
      ? supabaseRecords.length || !fileRecords.length
        ? "supabase"
        : "hybrid"
      : fileRecords.length
        ? "file"
        : "supabase",
  };

  return { records, stats };
}
