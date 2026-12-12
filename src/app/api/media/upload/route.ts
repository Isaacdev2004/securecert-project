import { NextRequest, NextResponse } from "next/server";
import { isDemoAuthAllowedServer } from "@/lib/auth-mode";
import {
  MAX_MEDIA_BYTES,
  uploadCredentialMedia,
  type MediaKind,
} from "@/lib/media/upload";
import { clientKey, rateLimit } from "@/lib/ops/rate-limit";
import { requireIssuer } from "@/lib/supabase/server-auth";

const KINDS = new Set<MediaKind>(["photo", "wedding", "product", "other"]);

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "media:upload"), 40);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const session = await requireIssuer();
  const demoAllowed = isDemoAuthAllowedServer();
  if ((!session || !session.ok) && !demoAllowed) {
    return NextResponse.json(
      { ok: false, error: session?.error || "Unauthorized" },
      { status: session?.status || 401 },
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json(
      { ok: false, error: "Expected multipart form data." },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "file is required." },
      { status: 400 },
    );
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Image must be 5 MB or smaller." },
      { status: 400 },
    );
  }

  const kindRaw = String(form.get("kind") || "other").toLowerCase();
  const kind = (KINDS.has(kindRaw as MediaKind) ? kindRaw : "other") as MediaKind;
  const tenantId =
    session && session.ok
      ? session.ctx.profile.tenantId
      : String(form.get("tenantId") || "demo");

  const bytes = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadCredentialMedia({
    bytes,
    contentType: file.type || "image/jpeg",
    kind,
    tenantId,
    fileName: file.name,
  });

  if (!uploaded.ok) {
    return NextResponse.json(
      { ok: false, error: uploaded.error },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    url: uploaded.url,
    path: uploaded.path,
    kind,
  });
}
