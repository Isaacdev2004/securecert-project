import { randomBytes, randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  findFileShare,
  listFileShares,
  patchFileShare,
  upsertFileShare,
} from "./file-store";
import type {
  CreateShareInput,
  ShareRecord,
  ShareResolveFailure,
} from "./types";

export type { CreateShareInput, ShareRecord, ShareResolveFailure } from "./types";

function makeToken() {
  return `shr_${randomBytes(12).toString("hex")}`;
}

function isUuid(value: string | null | undefined) {
  return Boolean(
    value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
      ),
  );
}

function evaluateShare(
  record: ShareRecord,
): ShareResolveFailure | null {
  if (record.revokedAt) return "REVOKED";
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return "EXPIRED";
  }
  if (record.viewCount >= record.maxViews) return "EXHAUSTED";
  return null;
}

async function writeSupabaseShare(
  client: SupabaseClient,
  record: ShareRecord,
): Promise<boolean> {
  if (!isUuid(record.credentialId)) return false;
  const { error } = await client.from("share_links").upsert(
    {
      id: isUuid(record.id) ? record.id : undefined,
      credential_id: record.credentialId,
      token: record.token,
      revealed_fields: record.revealedFields,
      expires_at: record.expiresAt,
      revoked_at: record.revokedAt,
      max_views: record.maxViews,
      view_count: record.viewCount,
      created_at: record.createdAt,
    },
    { onConflict: "token" },
  );
  if (error) {
    console.warn("[shares] supabase upsert failed", error.message);
    return false;
  }
  return true;
}

async function findSupabaseShare(token: string): Promise<ShareRecord | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("share_links")
    .select(
      "id, token, credential_id, revealed_fields, expires_at, revoked_at, max_views, view_count, created_at, credentials(did)",
    )
    .eq("token", token)
    .maybeSingle();
  if (error || !data) return null;
  const cred = Array.isArray(data.credentials)
    ? data.credentials[0]
    : data.credentials;
  return {
    id: data.id,
    token: data.token,
    credentialId: data.credential_id,
    did: cred?.did || "",
    revealedFields: data.revealed_fields || [],
    expiresAt: data.expires_at,
    revokedAt: data.revoked_at,
    maxViews: data.max_views ?? 1,
    viewCount: data.view_count ?? 0,
    createdAt: data.created_at,
  };
}

async function bumpSupabaseView(id: string, nextCount: number) {
  const admin = createAdminClient();
  if (!admin || !isUuid(id)) return;
  await admin
    .from("share_links")
    .update({ view_count: nextCount })
    .eq("id", id);
}

export async function createShareLink(
  input: CreateShareInput,
  opts?: { supabase?: SupabaseClient },
): Promise<{ record: ShareRecord; persistence: "supabase" | "file" }> {
  const now = new Date();
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(
          now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
        ).toISOString()
      : null;

  const record: ShareRecord = {
    id: randomUUID(),
    token: makeToken(),
    credentialId: input.credentialId || null,
    did: input.did.trim(),
    revealedFields: input.revealedFields.filter(Boolean),
    expiresAt,
    revokedAt: null,
    maxViews: Math.max(1, Number(input.maxViews) || 1),
    viewCount: 0,
    createdAt: now.toISOString(),
  };

  let onSupabase = false;
  if (opts?.supabase) {
    onSupabase = await writeSupabaseShare(opts.supabase, record);
  }
  await upsertFileShare(record);
  return { record, persistence: onSupabase ? "supabase" : "file" };
}

export async function revokeShareLink(
  tokenOrId: string,
  opts?: { supabase?: SupabaseClient },
): Promise<{ record: ShareRecord | null; persistence: "supabase" | "file" | "none" }> {
  const revokedAt = new Date().toISOString();
  let onSupabase = false;

  if (opts?.supabase) {
    const client = opts.supabase;
    const byToken = await client
      .from("share_links")
      .update({ revoked_at: revokedAt })
      .eq("token", tokenOrId);
    if (!byToken.error) onSupabase = true;
    else if (isUuid(tokenOrId)) {
      const byId = await client
        .from("share_links")
        .update({ revoked_at: revokedAt })
        .eq("id", tokenOrId);
      if (!byId.error) onSupabase = true;
    }
  }

  const fileRecord = await patchFileShare(tokenOrId, { revokedAt });
  if (fileRecord) {
    return {
      record: fileRecord,
      persistence: onSupabase ? "supabase" : "file",
    };
  }
  return { record: null, persistence: onSupabase ? "supabase" : "none" };
}

export async function resolveShareLink(token: string): Promise<
  | { ok: true; record: ShareRecord }
  | { ok: false; reason: ShareResolveFailure }
> {
  const raw = token.trim();
  if (!raw) return { ok: false, reason: "NOT_FOUND" };

  let record = await findFileShare(raw);
  if (!record) record = await findSupabaseShare(raw);
  if (!record) return { ok: false, reason: "NOT_FOUND" };

  const fail = evaluateShare(record);
  if (fail) return { ok: false, reason: fail };

  const nextCount = record.viewCount + 1;
  const updated: ShareRecord = { ...record, viewCount: nextCount };
  await upsertFileShare(updated);
  if (isUuid(record.id)) await bumpSupabaseView(record.id, nextCount);

  return { ok: true, record: updated };
}

export async function listShares(): Promise<ShareRecord[]> {
  return listFileShares();
}

/** Apply selective disclosure: only include revealed credential keys. */
export function applyRevealedFields<T extends Record<string, unknown>>(
  credential: T,
  revealedFields: string[] | undefined,
): T {
  if (!revealedFields?.length) return credential;
  const allow = new Set(revealedFields);
  // Always keep verification essentials
  allow.add("status");
  allow.add("family");
  allow.add("educationLevel");
  allow.add("id");
  allow.add("revealedFields");
  allow.add("shareToken");
  allow.add("crypto");
  allow.add("contentHash");
  allow.add("signature");
  allow.add("signingKeyId");
  allow.add("signingAlg");

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(credential)) {
    if (allow.has(key)) out[key] = value;
  }
  // Map passport field names → public credential keys
  if (allow.has("matricNumber") && "matric" in credential) out.matric = credential.matric;
  if (allow.has("issuer") && "issuer" in credential) out.issuer = credential.issuer;
  if (allow.has("title") && "title" in credential) out.title = credential.title;
  if (allow.has("classification") && "classification" in credential) {
    out.classification = credential.classification;
  }
  if (allow.has("did") && "did" in credential) out.did = credential.did;
  if (allow.has("issuedAt") && "issuedAt" in credential) {
    out.issuedAt = credential.issuedAt;
  }
  if (allow.has("holder") && "holder" in credential) out.holder = credential.holder;
  return out as T;
}
