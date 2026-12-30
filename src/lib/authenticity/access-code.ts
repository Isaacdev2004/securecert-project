/**
 * Verify-page access codes (sold / issued private keys).
 *
 * Enable with LEGITSCAN_VERIFY_ACCESS_ENABLED=true
 * Static codes: LEGITSCAN_VERIFY_ACCESS_CODES=code1,code2
 * Sold codes live in verify_access_codes (Paystack checkout).
 */

import { createHash, randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export function isVerifyAccessGateEnabled(): boolean {
  const flag = process.env.LEGITSCAN_VERIFY_ACCESS_ENABLED?.trim().toLowerCase();
  return flag === "true" || flag === "1" || flag === "yes";
}

export function verifyAccessPriceNgn(): number {
  const raw = Number(process.env.LEGITSCAN_VERIFY_ACCESS_PRICE_NGN || "500");
  if (!Number.isFinite(raw) || raw < 100) return 500;
  return Math.round(raw);
}

export function verifyAccessPurchasePath() {
  return "/verify/buy-access";
}

function configuredCodes(): string[] {
  const raw = process.env.LEGITSCAN_VERIFY_ACCESS_CODES || "";
  return raw
    .split(/[,;\n]/)
    .map((c) => c.trim())
    .filter(Boolean);
}

export function hashAccessCode(code: string) {
  return createHash("sha256").update(code.trim(), "utf8").digest("hex");
}

export function generateAccessCodePlain(): string {
  // LS-XXXX-XXXX-XXXX — printable, no ambiguous chars
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(12);
  let body = "";
  for (let i = 0; i < 12; i++) {
    body += alphabet[bytes[i]! % alphabet.length];
  }
  return `LS-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

function validateEnvCode(code: string): boolean {
  const allowed = configuredCodes();
  if (allowed.length === 0) return false;
  return allowed.some((c) => c === code);
}

/** Sync env-only check (tests / fallback). Prefer validateVerifyAccessCode. */
export function validateVerifyAccessCodeSync(
  code: string | null | undefined,
): boolean {
  if (!isVerifyAccessGateEnabled()) return true;
  const normalized = String(code || "").trim();
  if (!normalized) return false;
  return validateEnvCode(normalized);
}

async function findDbAccessCode(code: string) {
  const admin = createAdminClient();
  if (!admin) return { admin: null, row: null as null };
  const hash = hashAccessCode(code);
  const { data } = await admin
    .from("verify_access_codes")
    .select("id, status, max_uses, use_count, expires_at")
    .eq("code_hash", hash)
    .maybeSingle();
  return { admin, row: data };
}

function rowIsUsable(row: {
  status: string;
  max_uses: number | null;
  use_count: number;
  expires_at: string | null;
}) {
  if (row.status !== "ACTIVE") return false;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return false;
  }
  if (
    typeof row.max_uses === "number" &&
    row.max_uses > 0 &&
    row.use_count >= row.max_uses
  ) {
    return false;
  }
  return true;
}

/** Vehicle lookup always requires a code, even if the verify gate flag is off. */
export async function validateVehicleViewAccessCode(
  code: string | null | undefined,
): Promise<boolean> {
  const normalized = String(code || "").trim();
  if (!normalized) return false;
  if (validateEnvCode(normalized)) return true;
  const { row } = await findDbAccessCode(normalized);
  return Boolean(row && rowIsUsable(row));
}

/** Check code without burning a use (verify page). */
export async function validateVerifyAccessCode(
  code: string | null | undefined,
): Promise<boolean> {
  if (!isVerifyAccessGateEnabled()) return true;
  const normalized = String(code || "").trim();
  if (!normalized) return false;
  if (validateEnvCode(normalized)) return true;

  const { admin, row } = await findDbAccessCode(normalized);
  if (!row) return false;
  if (!rowIsUsable(row)) {
    if (
      row.expires_at &&
      new Date(row.expires_at).getTime() < Date.now() &&
      admin
    ) {
      await admin
        .from("verify_access_codes")
        .update({ status: "EXPIRED" })
        .eq("id", row.id);
    }
    return false;
  }
  return true;
}

/** Unlock endpoint — validate and record a use. */
export async function redeemVerifyAccessCode(
  code: string | null | undefined,
): Promise<boolean> {
  if (!isVerifyAccessGateEnabled()) return true;
  const normalized = String(code || "").trim();
  if (!normalized) return false;
  if (validateEnvCode(normalized)) return true;

  const { admin, row } = await findDbAccessCode(normalized);
  if (!admin || !row || !rowIsUsable(row)) return false;

  await admin
    .from("verify_access_codes")
    .update({
      use_count: (row.use_count || 0) + 1,
      last_used_at: new Date().toISOString(),
    })
    .eq("id", row.id);

  return true;
}

export async function mintSoldAccessCode(opts: {
  orderId: string;
  buyerEmail: string;
  expiresInDays?: number;
}): Promise<
  | { ok: true; code: string; codeId: string }
  | { ok: false; error: string }
> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Database unavailable" };

  const plain = generateAccessCodePlain();
  const hash = hashAccessCode(plain);
  const days = opts.expiresInDays ?? 90;
  const expiresAt = new Date(
    Date.now() + days * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data, error } = await admin
    .from("verify_access_codes")
    .insert({
      code_hash: hash,
      code_prefix: plain.slice(0, 7),
      label: "Paystack purchase",
      source: "paystack",
      status: "ACTIVE",
      buyer_email: opts.buyerEmail,
      order_id: opts.orderId,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message || "Could not mint access code" };
  }

  await admin
    .from("verify_access_orders")
    .update({ access_code_id: data.id })
    .eq("id", opts.orderId);

  return { ok: true, code: plain, codeId: data.id };
}

/** Issuer-minted codes sold / given to certificate owners. */
export async function mintManualAccessCode(opts: {
  label?: string;
  buyerEmail?: string | null;
  tenantId?: string | null;
  maxUses?: number | null;
  expiresInDays?: number | null;
  quantity?: number;
}): Promise<
  | { ok: true; codes: { code: string; codeId: string; prefix: string }[] }
  | { ok: false; error: string }
> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Database unavailable" };

  const qty = Math.min(Math.max(1, opts.quantity ?? 1), 50);
  const days = opts.expiresInDays ?? 180;
  const expiresAt =
    days > 0
      ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
      : null;
  const minted: { code: string; codeId: string; prefix: string }[] = [];

  for (let i = 0; i < qty; i++) {
    const plain = generateAccessCodePlain();
    const hash = hashAccessCode(plain);
    const row: Record<string, unknown> = {
      code_hash: hash,
      code_prefix: plain.slice(0, 7),
      label: opts.label?.trim() || "Issuer mint · certificate owner",
      source: "manual",
      status: "ACTIVE",
      buyer_email: opts.buyerEmail?.trim() || null,
      max_uses: opts.maxUses && opts.maxUses > 0 ? opts.maxUses : null,
      expires_at: expiresAt,
    };
    if (opts.tenantId) row.tenant_id = opts.tenantId;

    const { data, error } = await admin
      .from("verify_access_codes")
      .insert(row)
      .select("id")
      .single();

    if (error || !data) {
      // Retry without tenant_id if column not migrated yet
      if (opts.tenantId && error?.message?.includes("tenant_id")) {
        delete row.tenant_id;
        const retry = await admin
          .from("verify_access_codes")
          .insert(row)
          .select("id")
          .single();
        if (retry.error || !retry.data) {
          return {
            ok: false,
            error: retry.error?.message || error.message || "Mint failed",
          };
        }
        minted.push({
          code: plain,
          codeId: retry.data.id,
          prefix: plain.slice(0, 7),
        });
        continue;
      }
      return { ok: false, error: error?.message || "Could not mint access code" };
    }
    minted.push({ code: plain, codeId: data.id, prefix: plain.slice(0, 7) });
  }

  return { ok: true, codes: minted };
}

export async function listAccessCodesForTenant(tenantId: string | null) {
  const admin = createAdminClient();
  if (!admin) return [];

  const selectWithTenant =
    "id, code_prefix, label, source, status, buyer_email, max_uses, use_count, expires_at, created_at, tenant_id";
  const selectBasic =
    "id, code_prefix, label, source, status, buyer_email, max_uses, use_count, expires_at, created_at";

  let query = admin
    .from("verify_access_codes")
    .select(selectWithTenant)
    .order("created_at", { ascending: false })
    .limit(100);

  if (tenantId) {
    query = query.or(
      `tenant_id.eq.${tenantId},and(source.eq.manual,label.ilike.%certificate owner%)`,
    );
  } else {
    query = query.in("source", ["manual", "paystack"]);
  }

  const { data, error } = await query;
  if (!error) return data || [];

  // Column tenant_id may be missing before fix_010
  const fallback = await admin
    .from("verify_access_codes")
    .select(selectBasic)
    .eq("source", "manual")
    .order("created_at", { ascending: false })
    .limit(100);
  return fallback.data || [];
}

export function verifyAccessPublicConfig() {
  const purchaseUrl =
    process.env.LEGITSCAN_VERIFY_ACCESS_PURCHASE_URL?.trim() ||
    verifyAccessPurchasePath();
  return {
    enabled: isVerifyAccessGateEnabled(),
    purchaseEnabled: true,
    purchaseUrl,
    priceNgn: verifyAccessPriceNgn(),
  };
}
