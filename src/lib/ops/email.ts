/**
 * Transactional email via Resend HTTP API when RESEND_API_KEY is set.
 * No-op (logged) when unset so local/dev never hard-fails.
 */

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export async function sendEmail(
  input: SendEmailInput,
): Promise<{ ok: boolean; id?: string; skipped?: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from =
    process.env.RESEND_FROM_EMAIL || "LegitScan <noreply@legitscan.local>";

  if (!key) {
    console.info(
      "[email] skipped (RESEND_API_KEY unset)",
      input.to,
      input.subject,
    );
    return { ok: true, skipped: true };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.message || `Resend HTTP ${res.status}`,
      };
    }
    return { ok: true, id: data.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "email failed";
    return { ok: false, error: message };
  }
}

export function credentialIssuedEmail(opts: {
  holder: string;
  title: string;
  did: string;
  verifyUrl: string;
}) {
  return {
    subject: `Your LegitScan credential: ${opts.title}`,
    html: `<p>Hi ${opts.holder},</p>
<p>Your credential <strong>${opts.title}</strong> has been sealed on LegitScan.</p>
<p>DID: <code>${opts.did}</code></p>
<p><a href="${opts.verifyUrl}">Verify online</a></p>`,
    text: `Hi ${opts.holder},\nYour credential ${opts.title} was sealed.\nDID: ${opts.did}\nVerify: ${opts.verifyUrl}`,
  };
}

export function inviteEmail(opts: {
  inviteeEmail: string;
  role: string;
  orgName?: string;
  acceptUrl: string;
  inviterName?: string;
}) {
  const who = opts.inviterName || "A LegitScan admin";
  const org = opts.orgName ? ` for <strong>${opts.orgName}</strong>` : "";
  return {
    subject: `You're invited to LegitScan (${opts.role})`,
    html: `<p>Hello,</p>
<p>${who} invited <strong>${opts.inviteeEmail}</strong> as <strong>${opts.role}</strong>${org}.</p>
<p><a href="${opts.acceptUrl}">Accept invite</a></p>
<p>This link expires in 7 days.</p>`,
    text: `You're invited to LegitScan as ${opts.role}. Accept: ${opts.acceptUrl}`,
  };
}

export function settlementPaidEmail(opts: {
  period: string;
  netNgn: number;
  paymentRef?: string;
}) {
  return {
    subject: `Settlement marked paid · ${opts.period}`,
    html: `<p>Settlement for <strong>${opts.period}</strong> was marked paid.</p>
<p>Net: ₦${opts.netNgn.toLocaleString()}${opts.paymentRef ? `<br/>Ref: <code>${opts.paymentRef}</code>` : ""}</p>
<p>Bank payout rails remain external to LegitScan.</p>`,
    text: `Settlement ${opts.period} marked paid. Net ₦${opts.netNgn}. Ref: ${opts.paymentRef || "n/a"}`,
  };
}

export function accessCodePurchasedEmail(opts: {
  code: string;
  expiresAt?: string | null;
  verifyUrl: string;
}) {
  const expiry = opts.expiresAt
    ? `<p>Valid until <strong>${opts.expiresAt.slice(0, 10)}</strong>.</p>`
    : "";
  return {
    subject: "Your LegitScan verification access code",
    html: `<p>Payment received.</p>
<p>Your verification access code (private key):</p>
<p style="font-size:18px;font-family:monospace;font-weight:700;letter-spacing:0.04em">${opts.code}</p>
${expiry}
<p>Use it on the <a href="${opts.verifyUrl}">verify result page</a> to unlock full recipient details.</p>
<p>Keep this code private — anyone with it can unlock masked verify views.</p>`,
    text: `Your LegitScan access code: ${opts.code}\nVerify: ${opts.verifyUrl}`,
  };
}
