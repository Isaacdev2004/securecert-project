/**
 * HTTP smoke against a running Next server.
 *
 *   BASE_URL=http://127.0.0.1:3000 node scripts/smoke-http.mjs
 *   node scripts/smoke-http.mjs --with-server   # build assumed done; starts `next start`
 */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WITH_SERVER = process.argv.includes("--with-server");
const PORT = Number(process.env.SMOKE_PORT || 3010);
const SMOKE_SECRET =
  process.env.LEGITSCAN_SMOKE_SECRET?.trim() || "legitscan-ci-smoke";
const BASE =
  process.env.BASE_URL?.replace(/\/$/, "") ||
  (WITH_SERVER ? `http://127.0.0.1:${PORT}` : "http://127.0.0.1:3000");

function pass(label) {
  console.log(`  ✓ ${label}`);
}

function fail(label, detail) {
  console.error(`  ✗ ${label}`);
  if (detail) console.error(detail);
  throw new Error(label);
}

/** Small HTTP helper — avoids undici keep-alive teardown crashes on Windows. */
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

async function waitForServer(url, ms = 90_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await requestJson("GET", url);
      if (res.status > 0) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server not ready at ${url} within ${ms}ms`);
}

function startNextServer() {
  const child = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["next", "start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(PORT),
        HOSTNAME: "127.0.0.1",
        // Production `next start` disables demo auth; smoke uses this secret.
        LEGITSCAN_SMOKE_SECRET: SMOKE_SECRET,
        // Keep CI/prod-like auth (no demo bypass) while still allowing smoke header.
        NEXT_PUBLIC_ALLOW_DEMO_AUTH: "false",
        // Prefer file-ledger for tamper test. NEXT_PUBLIC_* may still be baked
        // from a local build; clearing service role forces file persistence.
        SUPABASE_SERVICE_ROLE_KEY: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    },
  );
  let bootLog = "";
  child.stdout.on("data", (d) => {
    bootLog += d.toString();
    process.stdout.write(`[next] ${d}`);
  });
  child.stderr.on("data", (d) => {
    bootLog += d.toString();
    process.stderr.write(`[next] ${d}`);
  });
  child.on("exit", (code, signal) => {
    if (code && code !== 0) {
      console.error(
        `[next] exited early code=${code} signal=${signal}\n${bootLog}`,
      );
    }
  });
  return child;
}

async function runSmoke() {
  console.log(`LegitScan smoke:http → ${BASE}`);

  const matric = `HTTP-${Date.now().toString(36).toUpperCase()}`;
  const issueRes = await requestJson(
    "POST",
    `${BASE}/api/credentials/issue`,
    {
      fullName: "HTTP Smoke Holder",
      email: `http-smoke.${matric.toLowerCase()}@legitscan.test`,
      matricNumber: matric,
      program: "Computer Science",
      graduationYear: 2026,
      title: "B.Sc. Computer Science",
      classification: "Second Class Upper",
      family: "EDUCATION",
      educationLevel: "UNIVERSITY",
      tenantName: "Smoke Tenant",
    },
    { "x-legitscan-smoke": SMOKE_SECRET },
  );
  const issue = issueRes.json;
  if (issueRes.status >= 400 || !issue?.ok || !issue.credential?.did) {
    fail("issue credential", issue);
  }
  if (!issue.credential.signature || issue.credential.signingAlg !== "Ed25519") {
    fail("issue returns Ed25519 signature", issue.credential);
  }
  if (!String(issue.credential.merkleRoot || "").startsWith("sha256:")) {
    fail("issue returns content digest", issue.credential.merkleRoot);
  }
  pass("POST /api/credentials/issue → signed credential");

  const did = issue.credential.did;
  const verifyPath = issue.verifyPath || `/verify?q=${encodeURIComponent(did)}`;
  if (!verifyPath.includes("/verify?") || !verifyPath.includes("q=")) {
    fail("verifyPath is scannable", verifyPath);
  }
  pass(`verifyPath ready for QR scan (${verifyPath})`);

  const verifyRes = await requestJson("POST", `${BASE}/api/verify`, {
    query: did,
  });
  const verify = verifyRes.json;
  if (verify.result !== "VALID" || verify.crypto?.status !== "VALID") {
    fail("verify VALID + crypto VALID", verify);
  }
  pass("POST /api/verify → VALID (Ed25519)");

  const seedRes = await requestJson("POST", `${BASE}/api/verify`, {
    query: "180407044",
  });
  if (seedRes.json?.result !== "VALID") {
    fail("seed matric still verifies", seedRes.json);
  }
  pass("seed reference 180407044 → VALID");

  const ledgerPath = path.join(ROOT, ".data", "ledger.json");
  const raw = JSON.parse(readFileSync(ledgerPath, "utf8"));
  const row = raw.records.find((r) => r.did === did);
  if (!row) fail("issued row present in file ledger");
  const originalHolder = row.holder;
  row.holder = "Tampered Name";
  writeFileSync(ledgerPath, JSON.stringify(raw, null, 2));

  const badRes = await requestJson("POST", `${BASE}/api/verify`, {
    query: did,
  });
  row.holder = originalHolder;
  writeFileSync(ledgerPath, JSON.stringify(raw, null, 2));

  if (badRes.json?.result !== "INVALID" || badRes.json?.crypto?.status !== "INVALID") {
    fail("tampered holder → INVALID", badRes.json);
  }
  pass("tampered holder → INVALID");

  console.log("All HTTP smoke checks passed.");
}

async function main() {
  let child = null;
  try {
    if (WITH_SERVER) {
      child = startNextServer();
      // Fail fast if the port was already taken / next crashed.
      await Promise.race([
        waitForServer(`${BASE}/`),
        new Promise((_, reject) => {
          child.on("exit", (code) => {
            reject(
              new Error(
                `next start exited before ready (code=${code}). Is port ${PORT} free?`,
              ),
            );
          });
        }),
      ]);
      // Prove the smoke secret is wired into this process (not a stale server).
      const probe = await requestJson(
        "POST",
        `${BASE}/api/credentials/issue`,
        { fullName: "probe" },
        { "x-legitscan-smoke": "wrong-secret" },
      );
      if (probe.status === 200 && probe.json?.ok) {
        fail(
          "smoke auth probe",
          "Server accepted issue without valid smoke secret — refusing to continue",
        );
      }
    }
    await runSmoke();
  } catch (err) {
    console.error("\nHTTP smoke FAILED\n", err);
    process.exitCode = 1;
  } finally {
    if (child && !child.killed) {
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      // Windows often needs taskkill for npx trees
      if (process.platform === "win32" && child.pid) {
        try {
          spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
            stdio: "ignore",
            shell: true,
          });
        } catch {
          /* ignore */
        }
      }
    }
  }
  process.exit(process.exitCode || 0);
}

main();
