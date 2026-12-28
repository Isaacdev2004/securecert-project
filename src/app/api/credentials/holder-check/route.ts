import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import {
  describeHolderConflict,
  findHolderConflict,
} from "@/lib/ledger";
import type { LedgerFamily } from "@/lib/ledger/types";
import { requireIssuer } from "@/lib/supabase/server-auth";

const DEFAULT_TENANT_ID = "11111111-1111-1111-1111-111111111111";

const FAMILIES: LedgerFamily[] = [
  "EDUCATION",
  "GOVERNMENT",
  "ID_CARD",
  "MEDICAL",
  "WEDDING",
  "PRODUCT",
];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim();
  const matricNumber = String(body.matricNumber || "").trim();
  const familyRaw = String(body.family || body.rail || "EDUCATION")
    .toUpperCase()
    .trim();
  const family = (
    familyRaw === "WEDDING"
      ? "MEDICAL"
      : FAMILIES.includes(familyRaw as LedgerFamily)
        ? familyRaw
        : "EDUCATION"
  ) as LedgerFamily;

  if (!email) {
    return NextResponse.json(
      { ok: false, error: "email is required." },
      { status: 400 },
    );
  }

  const session = await requireIssuer();
  const demoAllowed = isDemoAuthAllowedServer();
  if (!session.ok && !demoAllowed) {
    return NextResponse.json(
      { ok: false, error: session.error },
      { status: session.status },
    );
  }

  const tenantId =
    session.ok && session.ctx.profile.tenantId
      ? session.ctx.profile.tenantId
      : DEFAULT_TENANT_ID;

  const conflict = await findHolderConflict({
    tenantId,
    email,
    family,
    matricNumber: matricNumber || "pending",
    client: session.ok ? session.ctx.client : null,
  });

  if (!conflict) {
    return NextResponse.json({ ok: true, conflict: false });
  }

  return NextResponse.json({
    ok: true,
    conflict: true,
    code: conflict.kind === "DID" ? "DUPLICATE_REFERENCE" : "DUPLICATE_EMAIL",
    error: describeHolderConflict(conflict, email),
  });
}
