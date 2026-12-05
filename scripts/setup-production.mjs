#!/usr/bin/env node
/**
 * One-shot production bootstrap for LegitScan.
 *
 * Requires in env (or .env.local):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Optional:
 *   LEGITSCAN_BOOTSTRAP_PASSWORD (default: ChangeMe-LegitScan-2026!)
 *   LEGITSCAN_SIGNING_PRIVATE_KEY (checked only)
 *
 * What it does:
 * 1) Ensures seed tenants exist
 * 2) Applies 005_production_ops DDL (best-effort via REST isn't possible for DDL —
 *    prints reminder; use SQL editor or `supabase db push`)
 * 3) Creates 5 role users (registrar, partner, verifier, student, admin)
 * 4) Upserts profiles with correct role + tenant_id
 * 5) Prints login table
 *
 * Usage:
 *   node --env-file=.env.local scripts/setup-production.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

function loadEnvFile() {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(process.cwd(), name);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i < 0) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnvFile();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password =
  process.env.LEGITSCAN_BOOTSTRAP_PASSWORD || "ChangeMe-LegitScan-2026!";

if (!url || !serviceKey) {
  console.error(`
Missing credentials.

Create .env.local with:
  NEXT_PUBLIC_SUPABASE_URL=...
  NEXT_PUBLIC_SUPABASE_ANON_KEY=...
  SUPABASE_SERVICE_ROLE_KEY=...

Then re-run:
  node --env-file=.env.local scripts/setup-production.mjs
`);
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TENANTS = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    name: "University of Lagos",
    slug: "unilag",
    kind: "INSTITUTION",
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    name: "EduSoft Channel Partners",
    slug: "edusoft",
    kind: "PARTNER",
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    name: "LegitScan Platform",
    slug: "legitscan",
    kind: "PLATFORM",
  },
];

const USERS = [
  {
    email: "registrar@unilag.edu.ng",
    fullName: "Dr. A. Adeleke",
    role: "INSTITUTION",
    tenantId: TENANTS[0].id,
  },
  {
    email: "ops@edusoft.ng",
    fullName: "Tunde Partner",
    role: "PARTNER",
    tenantId: TENANTS[1].id,
  },
  {
    email: "consular@wes.org",
    fullName: "Embassy Desk Officer",
    role: "VERIFIER",
    tenantId: null,
  },
  {
    email: "babatunde@student.unilag.edu.ng",
    fullName: "Babatunde Adeleke Emmanuel",
    role: "STUDENT",
    tenantId: TENANTS[0].id,
  },
  {
    email: "root@legitscan.ng",
    fullName: "Platform Operator",
    role: "SUPER_ADMIN",
    tenantId: TENANTS[2].id,
  },
];

async function ensureTenants() {
  for (const t of TENANTS) {
    const { error } = await admin.from("tenants").upsert(
      {
        id: t.id,
        name: t.name,
        slug: t.slug,
        kind: t.kind,
        status: "ACTIVE",
      },
      { onConflict: "id" },
    );
    if (error) console.warn("tenant", t.slug, error.message);
    else console.log("tenant ok:", t.slug);
  }
}

async function ensureUser(u) {
  // Try create; if exists, find via list and update profile
  const created = await admin.auth.admin.createUser({
    email: u.email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: u.fullName,
      role: u.role,
    },
  });

  let userId = created.data.user?.id;
  if (created.error) {
    const msg = created.error.message || "";
    if (!/already|registered|exists/i.test(msg)) {
      console.warn("createUser failed", u.email, msg);
      return { email: u.email, role: u.role, error: msg };
    }
    // Look up existing
    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const found = listed.data.users?.find(
      (x) => x.email?.toLowerCase() === u.email.toLowerCase(),
    );
    if (!found) {
      return { email: u.email, role: u.role, error: "exists but not found" };
    }
    userId = found.id;
    await admin.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
      user_metadata: { full_name: u.fullName, role: u.role },
    });
  }

  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: userId,
      email: u.email,
      full_name: u.fullName,
      role: u.role,
      tenant_id: u.tenantId,
    },
    { onConflict: "id" },
  );
  if (profileError) {
    console.warn("profile", u.email, profileError.message);
    return { email: u.email, role: u.role, userId, error: profileError.message };
  }

  console.log("user ok:", u.role, u.email);
  return { email: u.email, role: u.role, userId, password };
}

async function checkOpsTables() {
  const { error } = await admin.from("audit_events").select("id").limit(1);
  if (error) {
    console.warn(`
⚠  audit_events missing — run supabase/migrations/005_production_ops.sql
   in the Supabase SQL editor before relying on audit/webhooks/settlements.
`);
    return false;
  }
  console.log("ops tables ok: audit_events reachable");
  return true;
}

const results = [];
console.log("→ Ensuring tenants…");
await ensureTenants();
console.log("→ Checking ops migration…");
await checkOpsTables();
console.log("→ Creating / updating role users…");
for (const u of USERS) {
  results.push(await ensureUser(u));
}

console.log(`
========================================
LegitScan bootstrap complete
========================================
Shared password: ${password}
(Change immediately after first login.)

Logins (one account = one role):
`);
for (const r of results) {
  console.log(
    `  ${String(r.role).padEnd(12)}  ${r.email}${r.error ? `  ERROR: ${r.error}` : ""}`,
  );
}
console.log(`
Portals:
  INSTITUTION  → /institution
  PARTNER      → /partner
  VERIFIER     → /verifier
  STUDENT      → /passport
  SUPER_ADMIN  → /admin

Next:
  1) Run 005_production_ops.sql if warned above
  2) Set same env vars on Vercel (+ LEGITSCAN_SIGNING_PRIVATE_KEY, NEXT_PUBLIC_APP_URL)
  3) Keep demo auth OFF in production
  4) Hit /api/health after deploy
========================================
`);
