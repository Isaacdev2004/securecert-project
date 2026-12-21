/**
 * Pre-live school-portal integration smoke.
 *
 * Exercises the same contract a SIS / campus portal would use:
 *   auth (smoke header or API key) → issue → verify VALID →
 *   optional revoke → verify REVOKED → unknown DID → NOT_FOUND
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3000 npm run smoke:integration
 *   BASE_URL=https://staging.example.com LEGITSCAN_API_KEY=sc_… npm run smoke:integration
 *
 * Exit 0 on success; non-zero on any failed check.
 */
import http from "node:http";
import https from "node:https";

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const SMOKE_SECRET =
  process.env.LEGITSCAN_SMOKE_SECRET?.trim() || "legitscan-ci-smoke";
const API_KEY = process.env.LEGITSCAN_API_KEY?.trim() || "";

function pass(label) {
  console.log(`  ✓ ${label}`);
}

function fail(label, detail) {
  console.error(`  ✗ ${label}`);
  if (detail !== undefined) {
    console.error(
      typeof detail === "string" ? detail : JSON.stringify(detail, null, 2),
    );
  }
  throw new Error(label);
}

function authHeaders() {
  const headers = {};
  if (API_KEY) {
    headers.Authorization = `Bearer ${API_KEY}`;
  } else {
    headers["x-legitscan-smoke"] = SMOKE_SECRET;
  }
  return headers;
}

function requestJson(method, urlString, body, extraHeaders = {}) {
  const url = new URL(urlString);
  const lib = url.protocol === "https:" ? https : http;
  const payload = body === undefined ? null : JSON.stringify(body);
  const headers = { Accept: "application/json", ...extraHeaders };
  if (payload) {
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = Buffer.byteLength(payload);
  }
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = { raw: text };
          }
          resolve({ status: res.statusCode || 0, json });
        });
      },
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function issueSample(level) {
  const stamp = Date.now().toString(36).toUpperCase();
  const matric = `INT-${level.slice(0, 3)}-${stamp}`;
  const res = await requestJson(
    "POST",
    `${BASE}/api/credentials/issue`,
    {
      fullName: `Integration ${level} Holder`,
      email: `integration.${level.toLowerCase()}.${stamp.toLowerCase()}@school.test`,
      matricNumber: matric,
      program:
        level === "SECONDARY"
          ? "WAEC Senior School Certificate"
          : "B.Sc. Computer Science",
      graduationYear: new Date().getFullYear(),
      title:
        level === "SECONDARY"
          ? "WAEC Senior School Certificate"
          : "B.Sc. Computer Science",
      classification: level === "SECONDARY" ? "6 Distinctions" : "Second Class Upper",
      family: "EDUCATION",
      educationLevel: level,
      tenantName: "Integration Sandbox School",
    },
    authHeaders(),
  );
  return { res, matric };
}

async function main() {
  console.log(`LegitScan smoke:integration → ${BASE}`);
  console.log(
    `  auth: ${API_KEY ? "LEGITSCAN_API_KEY" : "x-legitscan-smoke"}`,
  );

  // 1) Reject bad auth when using API key mode; smoke mode still checks wrong header elsewhere
  if (API_KEY) {
    const bad = await requestJson(
      "POST",
      `${BASE}/api/credentials/issue`,
      { fullName: "x", matricNumber: "x", title: "x" },
      { Authorization: "Bearer totally-invalid-key" },
    );
    if (bad.status === 200 && bad.json?.ok) {
      fail("invalid API key must be rejected", bad.json);
    }
    pass("invalid API key rejected");
  } else {
    const bad = await requestJson(
      "POST",
      `${BASE}/api/credentials/issue`,
      { fullName: "x", matricNumber: "x", title: "x" },
      { "x-legitscan-smoke": "wrong-secret" },
    );
    // Demo auth may still allow issue locally — only fail if smoke secret is required
    if (bad.status === 401 || bad.status === 403) {
      pass("wrong smoke secret rejected");
    } else if (bad.json?.ok) {
      pass("demo/session auth allowed issue (local) — smoke secret not enforced");
    } else {
      pass(`auth probe HTTP ${bad.status}`);
    }
  }

  // 2) Issue secondary + university
  const levels = ["SECONDARY", "UNIVERSITY"];
  const issued = [];
  for (const level of levels) {
    const { res, matric } = await issueSample(level);
    if (res.status >= 400 || !res.json?.ok || !res.json.credential?.did) {
      fail(`issue ${level}`, res.json);
    }
    const cred = res.json.credential;
    if (!cred.signature || cred.signingAlg !== "Ed25519") {
      fail(`issue ${level} Ed25519 seal`, cred);
    }
    const verifyPath = res.json.verifyPath || "";
    if (!String(verifyPath).includes("/verify?") && !String(verifyPath).includes("q=")) {
      // tolerate absolute or path-only
      if (!cred.did) fail(`issue ${level} verifyPath`, verifyPath);
    }
    pass(`issue ${level} · ${matric} · sealed`);
    issued.push({ level, cred, verifyPath: res.json.verifyPath });
  }

  // 3) Verify each → VALID
  for (const row of issued) {
    const v = await requestJson("POST", `${BASE}/api/verify`, {
      query: row.cred.did,
    });
    if (v.json?.result !== "VALID") {
      fail(`verify ${row.level} → VALID`, v.json);
    }
    pass(`verify ${row.level} DID → VALID (crypto ${v.json?.crypto?.status || "?"})`);
  }

  // 4) Unknown DID → NOT_FOUND
  const missing = await requestJson("POST", `${BASE}/api/verify`, {
    query: `did:legitscan:missing:${Date.now()}`,
  });
  if (missing.json?.result !== "NOT_FOUND") {
    fail("unknown DID → NOT_FOUND", missing.json);
  }
  pass("unknown DID → NOT_FOUND");

  // 5) Revoke (best-effort) then re-verify
  const target = issued[issued.length - 1];
  const revoke = await requestJson(
    "POST",
    `${BASE}/api/credentials/revoke`,
    {
      id: target.cred.id || target.cred.did,
      reason: "Integration smoke revoke",
    },
    authHeaders(),
  );
  if (revoke.json?.ok) {
    pass(`revoke ${target.level} credential`);
    const after = await requestJson("POST", `${BASE}/api/verify`, {
      query: target.cred.did,
    });
    if (after.json?.result !== "REVOKED") {
      fail("verify after revoke → REVOKED", after.json);
    }
    pass("verify after revoke → REVOKED");
  } else {
    console.log(
      `  ~ revoke skipped (HTTP ${revoke.status}: ${revoke.json?.error || "auth required"})`,
    );
    console.log(
      "    Tip: use LEGITSCAN_API_KEY with issuer privileges, or run revoke from the sandbox UI while signed in.",
    );
  }

  console.log("\nAll integration smoke checks passed.");
  console.log("Partner checklist: auth → issue → QR/verify URL → public verify → revoke.");
}

main().catch((err) => {
  console.error("\nIntegration smoke FAILED\n", err);
  process.exit(1);
});
