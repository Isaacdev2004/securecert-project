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

console.log("smoke-ops: ok");
