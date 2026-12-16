import { NextRequest, NextResponse } from "next/server";
import {
  credentialRenewalReminderEmail,
  sendEmail,
} from "@/lib/ops/email";
import { notifyCredentialStatusChange } from "@/lib/ops/notify-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdmin } from "@/lib/supabase/server-auth";

/**
 * Daily renewal reminders for credentials with validity + reminder enabled.
 * Auth: Bearer CRON_SECRET / LEGITSCAN_CRON_SECRET, or SUPER_ADMIN / SUPPORT session.
 *
 * Query window: expires within `days` (default 30), not already reminded in last 7 days.
 * Also emails EXPIRED status when past expires_at and not yet reminded after expiry.
 */
async function runRenewalReminders(req: NextRequest) {
  const cronSecret =
    process.env.LEGITSCAN_CRON_SECRET || process.env.CRON_SECRET || "";
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const cronOk = Boolean(cronSecret && bearer && bearer === cronSecret);

  if (!cronOk) {
    const auth = await requireSuperAdmin();
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status },
      );
    }
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Service role required" },
      { status: 503 },
    );
  }

  const days = Math.min(
    90,
    Math.max(
      1,
      Number(req.nextUrl.searchParams.get("days") || "30") || 30,
    ),
  );
  const now = new Date();
  const horizon = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const remindCooldownMs = 7 * 24 * 60 * 60 * 1000;

  const { data: rows, error } = await admin
    .from("credentials")
    .select(
      "id, did, title, status, expires_at, last_reminder_at, renewal_reminder_enabled, payload, recipients(full_name, email), tenants(name)",
    )
    .eq("status", "ISSUED")
    .eq("renewal_reminder_enabled", true)
    .not("expires_at", "is", null)
    .lte("expires_at", horizon.toISOString())
    .limit(200);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

  const sent: { id: string; email: string; kind: string }[] = [];
  const skipped: { id: string; reason: string }[] = [];

  for (const row of rows || []) {
    const recipient = Array.isArray(row.recipients)
      ? row.recipients[0]
      : row.recipients;
    const tenant = Array.isArray(row.tenants) ? row.tenants[0] : row.tenants;
    const email = String(recipient?.email || "").trim();
    if (!email || email.endsWith("@issuer.local") || email.endsWith("@bulk.local")) {
      skipped.push({ id: row.id, reason: "no real email" });
      continue;
    }

    const last = row.last_reminder_at
      ? new Date(row.last_reminder_at).getTime()
      : 0;
    if (last && now.getTime() - last < remindCooldownMs) {
      skipped.push({ id: row.id, reason: "recently reminded" });
      continue;
    }

    const expiresAt = String(row.expires_at);
    const daysLeft = Math.ceil(
      (new Date(expiresAt).getTime() - now.getTime()) / (24 * 60 * 60 * 1000),
    );
    const holder = String(
      recipient?.full_name ||
        (row.payload as { holder?: string } | null)?.holder ||
        "Holder",
    );
    const verifyUrl = `${appUrl.replace(/\/$/, "")}/verify?q=${encodeURIComponent(row.did)}`;

    const result =
      daysLeft <= 0
        ? await notifyCredentialStatusChange({
            email,
            holder,
            title: row.title,
            did: row.did,
            status: "EXPIRED",
            expiresAt,
            issuerName: tenant?.name,
          })
        : await sendEmail({
            to: email,
            ...credentialRenewalReminderEmail({
              holder,
              title: row.title,
              did: row.did,
              expiresAt,
              daysLeft,
              verifyUrl,
              issuerName: tenant?.name,
            }),
          });
    if (!result.ok) {
      skipped.push({ id: row.id, reason: result.error || "email failed" });
      continue;
    }

    await admin
      .from("credentials")
      .update({ last_reminder_at: now.toISOString() })
      .eq("id", row.id);

    sent.push({
      id: row.id,
      email,
      kind: daysLeft <= 0 ? "expired_status" : "renewal_reminder",
    });
  }

  return NextResponse.json({
    ok: true,
    windowDays: days,
    scanned: (rows || []).length,
    sent: sent.length,
    skipped: skipped.length,
    details: { sent, skipped },
  });
}

export async function GET(req: NextRequest) {
  return runRenewalReminders(req);
}

export async function POST(req: NextRequest) {
  return runRenewalReminders(req);
}
