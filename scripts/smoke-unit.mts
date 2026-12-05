/**
 * Offline smoke (no HTTP server): crypto seal, QR payload shape, education mark colours.
 * Run: npx tsx --tsconfig tsconfig.json scripts/smoke-unit.mts
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  EDUCATION_LEVELS,
  GOVERNMENT_SEAL,
  qrPayloadForVerify,
  verifyCredentialUrl,
  verifyShareUrl,
} from "../src/lib/authenticity/symbols";
import {
  QR_ERROR_CORRECTION,
  QR_MAX_CENTER_OVERLAY_RATIO,
  QR_QUIET_ZONE_MODULES,
} from "../src/lib/authenticity/print";
import {
  signCredential,
  toCanonicalFromRecord,
  verifyCredentialSignature,
} from "../src/lib/crypto/signing";
import {
  evaluateRecordCrypto,
  issueToLedger,
  lookupLedger,
} from "../src/lib/ledger";

function pass(label: string) {
  console.log(`  ✓ ${label}`);
}

async function smokeSymbols() {
  console.log("symbols / QR payload");
  assert.equal(EDUCATION_LEVELS.PRIMARY.markColor, "#f97316");
  assert.equal(EDUCATION_LEVELS.SECONDARY.markColor, "#2563eb");
  assert.equal(EDUCATION_LEVELS.UNIVERSITY.markColor, "#16a34a");
  assert.equal(EDUCATION_LEVELS.PROFESSIONAL.markColor, "#7c3aed");
  pass("education mark colours (orange / blue / green / violet)");

  assert.ok(GOVERNMENT_SEAL.ringBottom.includes("GOVERNMENT"));
  pass("government seal copy present");

  assert.equal(QR_ERROR_CORRECTION, "H");
  assert.ok(QR_MAX_CENTER_OVERLAY_RATIO <= 0.14);
  assert.ok(QR_QUIET_ZONE_MODULES >= 4);
  pass("print budgets: ECL-H, overlay ≤14%, quiet zone ≥4");

  process.env.NEXT_PUBLIC_APP_URL = "https://verify.example.test";
  const did = "did:legitscan:issuer:smokeunit001";
  const credUrl = verifyCredentialUrl(did);
  assert.equal(
    credUrl,
    `https://verify.example.test/verify?q=${encodeURIComponent(did)}`,
  );
  assert.equal(qrPayloadForVerify(did), credUrl);
  pass("credential QR encodes absolute /verify?q=");

  const token = "shr_smokeunitabcdef";
  const shareUrl = verifyShareUrl(token, did);
  assert.ok(shareUrl.includes("token=shr_smokeunitabcdef"));
  assert.ok(shareUrl.includes(`q=${encodeURIComponent(did)}`) || shareUrl.includes("q=did"));
  assert.equal(qrPayloadForVerify(token, "share"), verifyShareUrl(token));
  pass("share QR encodes absolute /verify?token=");
}

async function smokeCrypto() {
  console.log("Ed25519 seal");
  const payload = {
    did: "did:legitscan:issuer:cryptosmoke",
    holder: "Crypto Smoke",
    title: "B.Sc. Smoke",
    matric: "SMOKE-CRYPTO-1",
    family: "EDUCATION",
    educationLevel: "UNIVERSITY",
    classification: "Pass",
    issuedAt: "2026-01-01T00:00:00.000Z",
  };
  const sealed = await signCredential(payload);
  assert.equal(sealed.alg, "Ed25519");
  assert.ok(sealed.signature.length > 20);
  assert.ok(sealed.contentHash.startsWith("sha256:"));
  const ok = await verifyCredentialSignature(payload, sealed.signature);
  assert.equal(ok.status, "VALID");
  pass("sign → verify VALID");

  const bad = await verifyCredentialSignature(
    { ...payload, holder: "Tampered" },
    sealed.signature,
  );
  assert.equal(bad.status, "INVALID");
  pass("tampered payload → INVALID");
}

async function smokeLedger() {
  console.log("file ledger issue → lookup → crypto");
  const matric = `SMOKE-${Date.now().toString(36).toUpperCase()}`;
  const { record, persistence } = await issueToLedger({
    fullName: "Ledger Smoke Holder",
    email: "smoke@legitscan.test",
    matricNumber: matric,
    program: "Computer Science",
    graduationYear: 2026,
    title: "B.Sc. Computer Science",
    classification: "Second Class Upper",
    family: "EDUCATION",
    educationLevel: "UNIVERSITY",
    tenantName: "Smoke Tenant",
  });
  assert.ok(persistence === "file" || persistence === "supabase");
  assert.ok(record.signature);
  assert.equal(record.signingAlg, "Ed25519");
  assert.ok(record.merkleRoot.startsWith("sha256:"));
  pass(`issued to ${persistence} with Ed25519 seal`);

  const found = await lookupLedger(record.did);
  assert.ok(found);
  assert.equal(found!.did, record.did);
  const crypto = await evaluateRecordCrypto(found!);
  assert.equal(crypto.status, "VALID");
  pass("lookup + evaluateRecordCrypto VALID");

  const ledgerPath = path.join(process.cwd(), ".data", "ledger.json");
  const raw = JSON.parse(readFileSync(ledgerPath, "utf8")) as {
    records: Array<{ did: string; holder: string }>;
  };
  const row = raw.records.find((r) => r.did === record.did);
  assert.ok(row);
  row!.holder = "Tampered Name";
  writeFileSync(ledgerPath, JSON.stringify(raw, null, 2));

  const tampered = await lookupLedger(record.did);
  assert.ok(tampered);
  const badCrypto = await evaluateRecordCrypto(tampered!);
  assert.equal(badCrypto.status, "INVALID");
  pass("ledger tamper → crypto INVALID");

  // Restore holder so leftover smoke rows stay coherent for manual demos.
  row!.holder = record.holder;
  writeFileSync(ledgerPath, JSON.stringify(raw, null, 2));
  const restored = await verifyCredentialSignature(
    toCanonicalFromRecord(record),
    record.signature,
  );
  assert.equal(restored.status, "VALID");
  pass("restored holder verifies again");
}

async function main() {
  console.log("LegitScan smoke:unit");
  await smokeSymbols();
  await smokeCrypto();
  await smokeLedger();
  console.log("All unit smoke checks passed.");
}

main().catch((err) => {
  console.error("\nUnit smoke FAILED\n", err);
  process.exit(1);
});
