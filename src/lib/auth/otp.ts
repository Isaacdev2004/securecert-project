import { createHash, randomInt, timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { TWO_FACTOR_COOKIE } from "@/lib/auth/two-factor-gate";

export {
  pathNeedsTwoFactor,
  twoFactorCookieFrom,
  twoFactorCookieNames,
} from "@/lib/auth/two-factor-gate";

const TTL_MS = 10 * 60 * 1000;

function pepper() {
  return (
    process.env.LEGITSCAN_PASSCODE_PEPPER ||
    process.env.RESEND_API_KEY ||
    "legitscan-otp"
  );
}

function hashCode(email: string, code: string) {
  return createHash("sha256")
    .update(`${pepper()}:${email}:${code}`)
    .digest("hex");
}

function cookieValue(userId: string, email: string) {
  return createHash("sha256")
    .update(`${pepper()}:2fa:${userId}:${email}`)
    .digest("hex");
}

type OtpRow = {
  email: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
  code_plain?: string | null;
};

const mem = new Map<string, OtpRow>();

export function twoFactorCookieName() {
  return TWO_FACTOR_COOKIE;
}

export function twoFactorCookiePayload(userId: string, email: string) {
  return cookieValue(userId, email.trim().toLowerCase());
}

export function twoFactorCookieMatches(
  raw: string | undefined,
  userId: string,
  email: string,
) {
  if (!raw) return false;
  const expected = twoFactorCookiePayload(userId, email);
  try {
    const a = Buffer.from(raw);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function generateOtp() {
  return String(randomInt(100000, 1000000));
}

function isLive(row: OtpRow) {
  return (
    new Date(row.expires_at).getTime() > Date.now() && (row.attempts || 0) < 5
  );
}

export async function saveOtp(email: string, code: string) {
  const row: OtpRow = {
    email,
    code_hash: hashCode(email, code),
    expires_at: new Date(Date.now() + TTL_MS).toISOString(),
    attempts: 0,
    code_plain: code,
  };
  mem.set(email, row);
  const admin = createAdminClient();
  if (!admin) return;
  const payload = {
    email,
    code_hash: row.code_hash,
    expires_at: row.expires_at,
    attempts: 0,
    code_plain: code,
  };
  const first = await admin.from("auth_email_otps").upsert(payload);
  if (first.error) {
    const { code_plain: _drop, ...withoutPlain } = payload;
    await admin.from("auth_email_otps").upsert(withoutPlain);
  }
}

async function readOtp(email: string): Promise<OtpRow | null> {
  const admin = createAdminClient();
  if (admin) {
    const { data } = await admin
      .from("auth_email_otps")
      .select("email, code_hash, expires_at, attempts, code_plain")
      .eq("email", email)
      .maybeSingle();
    if (data) {
      const row = data as OtpRow;
      mem.set(email, row);
      return row;
    }
    const { data: fallback } = await admin
      .from("auth_email_otps")
      .select("email, code_hash, expires_at, attempts")
      .eq("email", email)
      .maybeSingle();
    if (fallback) return fallback as OtpRow;
  }
  return mem.get(email) || null;
}

/** Reuse a live code so a second email does not invalidate the first. */
export async function issueOtp(email: string, rotate: boolean) {
  const existing = await readOtp(email);
  if (!rotate && existing && isLive(existing) && existing.code_plain) {
    return { code: existing.code_plain, reused: true };
  }
  if (!rotate && existing && isLive(existing) && !existing.code_plain) {
    return { code: null, reused: true };
  }
  const code = generateOtp();
  await saveOtp(email, code);
  return { code, reused: false };
}

export async function verifyOtp(email: string, code: string) {
  const row = await readOtp(email);
  if (!row) return { ok: false as const, error: "No code was sent. Request a new one." };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false as const, error: "That code has expired. Request a new one." };
  }
  if (row.attempts >= 5) {
    return { ok: false as const, error: "Too many tries. Request a new code." };
  }
  const expected = hashCode(email, code.replace(/\s/g, ""));
  const match =
    expected.length === row.code_hash.length &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(row.code_hash));
  const attempts = row.attempts + 1;
  mem.set(email, { ...row, attempts });
  const admin = createAdminClient();
  if (admin) {
    await admin.from("auth_email_otps").update({ attempts }).eq("email", email);
  }
  if (!match) return { ok: false as const, error: "That code is not correct." };
  mem.delete(email);
  if (admin) await admin.from("auth_email_otps").delete().eq("email", email);
  return { ok: true as const };
}

export function otpEmail(code: string) {
  return {
    subject: "Your LegitScan verification code — step 2 of 2",
    html: `<p>Step 2 of 2: enter this code to open your LegitScan portal.</p>
<p style="font-size:28px;letter-spacing:0.2em;font-weight:700">${code}</p>
<p>This code expires in 10 minutes. If you did not try to sign in, ignore this email.</p>
<p>LegitScan · The Seal of Trust</p>`,
    text: `Step 2 of 2: your LegitScan verification code is ${code}. It expires in 10 minutes.`,
  };
}
