/**
 * Unit smoke for production ops helpers (no network).
 */
import assert from "node:assert/strict";
import { rateLimit } from "../src/lib/ops/rate-limit";
import {
  isDemoAuthAllowed,
  isProductionRuntime,
} from "../src/lib/auth-mode";
import { deliverWebhook } from "../src/lib/ops/webhooks";
import {
  combineShares,
  fingerprintShare,
  splitSecret,
} from "../src/lib/crypto/shamir";
import { signAccessToken, verifyAccessToken } from "../src/lib/ops/oauth";

const a = rateLimit("test:ops", 2, 60_000);
assert.equal(a.ok, true);
const b = rateLimit("test:ops", 2, 60_000);
assert.equal(b.ok, true);
const c = rateLimit("test:ops", 2, 60_000);
assert.equal(c.ok, false);

assert.equal(typeof isDemoAuthAllowed(), "boolean");
assert.equal(typeof isProductionRuntime(), "boolean");

const delivery = await deliverWebhook({
  url: "http://127.0.0.1:9/nope",
  secret: "test",
  payload: {
    id: "d1",
    type: "webhook.test",
    createdAt: new Date().toISOString(),
    data: {},
  },
  timeoutMs: 500,
});
assert.equal(delivery.ok, false);
assert.ok(delivery.latencyMs >= 0);

const secret = Buffer.from("-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n");
const shares = splitSecret(secret, 5, 3);
assert.equal(shares.length, 5);
const rebuilt = combineShares(shares.slice(0, 3));
assert.equal(Buffer.compare(secret, rebuilt), 0);
assert.equal(fingerprintShare(shares[0]).length, 16);

const minted = signAccessToken({
  sub: "c1",
  tenantId: "t1",
  clientId: "lsapp_test",
  scopes: ["credential:issue"],
});
const claims = verifyAccessToken(minted.token);
assert.equal(claims?.clientId, "lsapp_test");

console.log("smoke-ops: ok");
