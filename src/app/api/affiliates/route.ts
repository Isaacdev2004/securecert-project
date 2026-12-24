import { NextRequest, NextResponse } from "next/server";
import { createAffiliate } from "@/lib/ops/desk-store";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim();
  if (!name || !email) {
    return NextResponse.json(
      { ok: false, error: "Name and email are required." },
      { status: 400 },
    );
  }

  const affiliate = await createAffiliate({
    name,
    email,
    phone: String(body.phone || "").trim() || undefined,
    organization: String(body.organization || "").trim() || undefined,
    channel: String(body.channel || "").trim() || undefined,
  });

  const origin = req.nextUrl.origin;
  return NextResponse.json({
    ok: true,
    affiliate: {
      ...affiliate,
      link: `${origin}/?ref=${affiliate.code}`,
    },
  });
}
