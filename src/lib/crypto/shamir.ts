/**
 * GF(256) Shamir secret sharing for key-ceremony shards.
 * Share format: `v1.<index>.<base64url(x||y...)>` where payload is
 * index byte + share bytes (same length as secret).
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";

const PRIMITIVE = 0x11b; // AES field

function gfMul(a: number, b: number) {
  let p = 0;
  let aa = a & 0xff;
  let bb = b & 0xff;
  for (let i = 0; i < 8; i++) {
    if (bb & 1) p ^= aa;
    const hi = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (hi) aa ^= PRIMITIVE & 0xff;
    bb >>= 1;
  }
  return p;
}

function gfInv(a: number) {
  if (a === 0) throw new Error("GF inverse of 0");
  let t = a;
  for (let i = 0; i < 6; i++) {
    t = gfMul(t, t);
    t = gfMul(t, a);
  }
  t = gfMul(t, t);
  return t;
}

function evalPoly(coeffs: number[], x: number) {
  let y = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    y = gfMul(y, x) ^ coeffs[i];
  }
  return y;
}

export function splitSecret(
  secret: Buffer,
  totalShares: number,
  threshold: number,
): string[] {
  if (threshold < 2) throw new Error("threshold must be >= 2");
  if (totalShares < threshold) throw new Error("totalShares < threshold");
  if (totalShares > 255) throw new Error("totalShares max 255");

  const shares: Buffer[] = Array.from({ length: totalShares }, () =>
    Buffer.alloc(secret.length + 1),
  );

  for (let i = 0; i < totalShares; i++) {
    shares[i][0] = i + 1; // x coordinate 1..n
  }

  for (let bi = 0; bi < secret.length; bi++) {
    const coeffs = [secret[bi], ...Array.from(randomBytes(threshold - 1))];
    for (let i = 0; i < totalShares; i++) {
      const x = i + 1;
      shares[i][bi + 1] = evalPoly(coeffs, x);
    }
  }

  return shares.map((buf) => `v1.${buf[0]}.${buf.toString("base64url")}`);
}

export function combineShares(shareStrings: string[]): Buffer {
  const parsed = shareStrings.map(parseShare);
  if (parsed.length < 2) throw new Error("Need at least 2 shares");
  const len = parsed[0].y.length;
  if (parsed.some((p) => p.y.length !== len)) {
    throw new Error("Share length mismatch");
  }

  const xs = parsed.map((p) => p.x);
  const unique = new Set(xs);
  if (unique.size !== xs.length) throw new Error("Duplicate share index");

  const secret = Buffer.alloc(len);
  for (let bi = 0; bi < len; bi++) {
    let acc = 0;
    for (let i = 0; i < parsed.length; i++) {
      const xi = parsed[i].x;
      const yi = parsed[i].y[bi];
      let num = 1;
      let den = 1;
      for (let j = 0; j < parsed.length; j++) {
        if (i === j) continue;
        const xj = parsed[j].x;
        num = gfMul(num, xj);
        den = gfMul(den, xi ^ xj);
      }
      const li = gfMul(num, gfInv(den));
      acc ^= gfMul(yi, li);
    }
    secret[bi] = acc;
  }
  return secret;
}

function parseShare(s: string): { x: number; y: Buffer } {
  const parts = s.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid share format");
  }
  const raw = Buffer.from(parts[2], "base64url");
  if (raw.length < 2) throw new Error("Share too short");
  const x = raw[0];
  if (String(x) !== parts[1]) throw new Error("Share index mismatch");
  return { x, y: raw.subarray(1) };
}

export function fingerprintShare(share: string) {
  return createHash("sha256").update(share, "utf8").digest("hex").slice(0, 16);
}

export function safeEqualHex(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
