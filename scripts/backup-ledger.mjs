#!/usr/bin/env node
/**
 * Backup credentials (+ optional tables) from Supabase to .data/backups/
 * Requires: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage: node scripts/backup-ledger.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = path.join(process.cwd(), ".data", "backups");
await mkdir(dir, { recursive: true });

const tables = [
  "tenants",
  "recipients",
  "credentials",
  "verification_events",
  "share_links",
  "webhooks",
  "audit_events",
  "settlements",
];

const dump = { exportedAt: new Date().toISOString(), tables: {} };

for (const table of tables) {
  const { data, error } = await client.from(table).select("*").limit(10000);
  if (error) {
    dump.tables[table] = { error: error.message };
    console.warn(`skip ${table}:`, error.message);
  } else {
    dump.tables[table] = data || [];
    console.log(`${table}: ${(data || []).length} rows`);
  }
}

const out = path.join(dir, `ledger-${stamp}.json`);
await writeFile(out, JSON.stringify(dump, null, 2), "utf8");
console.log("Wrote", out);
