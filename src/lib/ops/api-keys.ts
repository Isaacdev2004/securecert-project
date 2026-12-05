import { createHash, randomBytes } from "crypto";

export function hashSecret(secret: string) {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function mintApiKeySecret(env: "live" | "test" = "live") {
  const prefix = `ls_${env}_${randomBytes(3).toString("hex")}`;
  const body = randomBytes(24).toString("base64url");
  const secret = `${prefix}_${body}`;
  return { secret, prefix, keyHash: hashSecret(secret) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function mintInviteToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, tokenHash: hashInviteToken(token) };
}
