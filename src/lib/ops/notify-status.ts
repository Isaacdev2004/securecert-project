import { credentialValidityStatusEmail, sendEmail } from "@/lib/ops/email";

/** Email the holder when public verification status changes (REVOKED / EXPIRED / …). */
export async function notifyCredentialStatusChange(opts: {
  email?: string | null;
  holder: string;
  title: string;
  did: string;
  status: string;
  expiresAt?: string | null;
  reason?: string | null;
  issuerName?: string | null;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const email = String(opts.email || "").trim();
  if (
    !email ||
    email.endsWith("@issuer.local") ||
    email.endsWith("@bulk.local") ||
    email.endsWith("@legacy.local")
  ) {
    return { ok: true, skipped: true };
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");
  const verifyUrl = `${appUrl.replace(/\/$/, "")}/verify?q=${encodeURIComponent(opts.did)}`;

  const mail = credentialValidityStatusEmail({
    holder: opts.holder,
    title: opts.title,
    did: opts.did,
    status: opts.status,
    expiresAt: opts.expiresAt,
    verifyUrl,
    reason: opts.reason,
    issuerName: opts.issuerName,
  });

  return sendEmail({ to: email, ...mail });
}
