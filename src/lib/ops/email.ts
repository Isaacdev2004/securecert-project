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
  expiresAt?: string | null;
  renewalReminderEnabled?: boolean;
  recipientPasscode?: string | null;
  /** Wording for the email, e.g. "ID card" or "credential". */
  kind?: string;
}) {
  const noun = opts.kind || "credential";
  const validity = opts.expiresAt
    ? `<p>Valid until <strong>${opts.expiresAt.slice(0, 10)}</strong>${
        opts.renewalReminderEnabled
          ? " — we will email a renewal reminder before this date."
          : ""
      }</p>`
    : `<p>This credential has <strong>no fixed renewal term</strong> (validity period disabled).</p>`;
  const passcodeBlock = opts.recipientPasscode
    ? `<p><strong>Your private verify passcode:</strong> <code style="font-size:18px;letter-spacing:0.08em">${opts.recipientPasscode}</code></p>
<p>Anyone can scan your QR to confirm the ${noun} is genuine. They need this passcode (or a purchased verifier access code) to see your full personal details. Keep it private and do not print it on the ${noun}.</p>`
    : "";
  const passcodeText = opts.recipientPasscode
    ? `\nPrivate verify passcode: ${opts.recipientPasscode}\n(Keep this private — it is not in the QR.)\n`
    : "";
  return {
    subject: `Your LegitScan ${noun}: ${opts.title}`,
    html: `<p>Hi ${opts.holder},</p>
<p>Your ${noun} <strong>${opts.title}</strong> has been sealed on LegitScan.</p>
<p>DID: <code>${opts.did}</code></p>
${validity}
${passcodeBlock}
<p><a href="${opts.verifyUrl}">Verify online</a></p>`,
    text: `Hi ${opts.holder},\nYour ${noun} ${opts.title} was sealed.\nDID: ${opts.did}\n${
      opts.expiresAt
        ? `Valid until ${opts.expiresAt.slice(0, 10)}\n`
        : "No fixed renewal term.\n"
    }${passcodeText}Verify: ${opts.verifyUrl}`,
  };
}

export function credentialRenewalReminderEmail(opts: {
  holder: string;
  title: string;
  did: string;
  expiresAt: string;
  daysLeft: number;
  verifyUrl: string;
  issuerName?: string;
}) {
  const when =
    opts.daysLeft <= 0
      ? "has expired or expires today"
      : `expires in ${opts.daysLeft} day${opts.daysLeft === 1 ? "" : "s"}`;
  const issuer = opts.issuerName ? ` (${opts.issuerName})` : "";
  return {
    subject: `Renewal reminder: ${opts.title} ${when}`,
    html: `<p>Hi ${opts.holder},</p>
<p>Your LegitScan credential <strong>${opts.title}</strong>${issuer} ${when}.</p>
<p>Valid until: <strong>${opts.expiresAt.slice(0, 10)}</strong></p>
<p>DID: <code>${opts.did}</code></p>
<p>Please contact the issuing organisation to renew before the QR validity ends.</p>
<p><a href="${opts.verifyUrl}">Check verification status</a></p>`,
    text: `Hi ${opts.holder},\n${opts.title} ${when}.\nValid until ${opts.expiresAt.slice(0, 10)}\nDID: ${opts.did}\nVerify: ${opts.verifyUrl}`,
  };
}

export function credentialValidityStatusEmail(opts: {
  holder: string;
  title: string;
  did: string;
  status: string;
  expiresAt?: string | null;
  verifyUrl: string;
  reason?: string | null;
  issuerName?: string | null;
}) {
  const reason = opts.reason?.trim()
    ? `<p>Reason: ${opts.reason.trim()}</p>`
    : "";
  const issuer = opts.issuerName ? ` (${opts.issuerName})` : "";
  const statusHint =
    opts.status === "REVOKED"
      ? "This credential is no longer valid for verification."
      : opts.status === "EXPIRED"
        ? "The validity period has ended. Contact the issuer to renew if needed."
        : opts.status === "SUSPENDED"
          ? "Verification is paused pending issuer review."
          : opts.status === "VALID"
            ? "The issuer restored this credential. Public verify should now report VALID (unless a validity period has ended)."
            : "You can confirm the latest status on LegitScan.";
  return {
    subject: `Credential status update: ${opts.title} · ${opts.status}`,
    html: `<p>Hi ${opts.holder},</p>
<p>The verification status for <strong>${opts.title}</strong>${issuer} is now <strong>${opts.status}</strong>.</p>
<p>${statusHint}</p>
${opts.expiresAt ? `<p>Validity end: ${opts.expiresAt.slice(0, 10)}</p>` : ""}
${reason}
<p>DID: <code>${opts.did}</code></p>
<p><a href="${opts.verifyUrl}">View on LegitScan</a></p>`,
    text: `Hi ${opts.holder},\n${opts.title} status: ${opts.status}${
      opts.issuerName ? ` (${opts.issuerName})` : ""
    }\n${statusHint}\n${
      opts.reason ? `Reason: ${opts.reason}\n` : ""
    }DID: ${opts.did}\nVerify: ${opts.verifyUrl}`,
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

export function partnerLeadNotifyEmail(opts: {
  id: string;
  organization: string;
  name: string;
  email: string;
  notes?: string | null;
}) {
  const notes = opts.notes
    ? `<pre style="white-space:pre-wrap;font-family:inherit">${opts.notes}</pre>`
    : "";
  return {
    subject: `Partner interest · ${opts.organization}`,
    html: `<p>New channel partner enquiry.</p>
<p>Ref: <code>${opts.id}</code></p>
<p><strong>${opts.name}</strong> · ${opts.email}<br/>${opts.organization}</p>
${notes}`,
    text: `Partner interest ${opts.id}\n${opts.name} <${opts.email}>\n${opts.organization}\n${opts.notes || ""}`,
  };
}

export function partnerLeadConfirmEmail(opts: { name: string; id: string }) {
  const who = opts.name ? ` ${opts.name}` : "";
  return {
    subject: "We received your LegitScan partner interest",
    html: `<p>Hello${who},</p>
<p>Thanks for applying to partner with LegitScan. Reference <strong>${opts.id}</strong>.</p>
<p>We will email you shortly to discuss introducing unique QR authenticity to the schools or issuers in your network.</p>`,
    text: `Thanks for applying to partner with LegitScan. Reference ${opts.id}. We will follow up by email.`,
  };
}
