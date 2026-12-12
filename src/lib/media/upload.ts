import { createAdminClient } from "@/lib/supabase/admin";

export const CREDENTIAL_MEDIA_BUCKET = "credential-media";
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export type MediaKind = "photo" | "wedding" | "product" | "other";

function extFor(mime: string) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "jpg";
}

export function publicMediaUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${CREDENTIAL_MEDIA_BUCKET}/${path}`;
}

/** Upload credential media via service role (issuer API). Returns public URL. */
export async function uploadCredentialMedia(opts: {
  bytes: ArrayBuffer | Buffer | Uint8Array;
  contentType: string;
  kind: MediaKind;
  tenantId?: string | null;
  fileName?: string | null;
}): Promise<{ ok: true; url: string; path: string } | { ok: false; error: string }> {
  const mime = opts.contentType.split(";")[0]!.trim().toLowerCase();
  if (!ALLOWED.has(mime)) {
    return { ok: false, error: "Only JPEG, PNG, WebP, or GIF images are allowed." };
  }
  const size =
    opts.bytes instanceof ArrayBuffer
      ? opts.bytes.byteLength
      : opts.bytes.byteLength;
  if (size > MAX_MEDIA_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }

  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "Storage is not configured (missing Supabase service role).",
    };
  }

  const tenant = (opts.tenantId || "public").replace(/[^a-zA-Z0-9_-]/g, "");
  const id = crypto.randomUUID();
  const path = `${tenant}/${opts.kind}/${id}.${extFor(mime)}`;
  const body =
    opts.bytes instanceof Buffer
      ? opts.bytes
      : Buffer.from(opts.bytes as ArrayBuffer);

  const { error } = await admin.storage
    .from(CREDENTIAL_MEDIA_BUCKET)
    .upload(path, body, {
      contentType: mime,
      upsert: false,
      cacheControl: "3600",
    });

  if (error) {
    return { ok: false, error: error.message || "Upload failed." };
  }

  const url = publicMediaUrl(path);
  if (!url) return { ok: false, error: "Could not build public media URL." };
  return { ok: true, url, path };
}
