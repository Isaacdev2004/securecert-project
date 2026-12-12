import { redirect } from "next/navigation";

type Props = { params: Promise<{ code: string }> | { code: string } };

/** Short QR landing — `/v/{code}` → public verify. */
export default async function ShortVerifyPage({ params }: Props) {
  const resolved = await Promise.resolve(params);
  const code = decodeURIComponent(resolved.code || "").trim();
  if (!code) redirect("/verify");
  // Share tokens keep the token param; everything else is a credential ref/DID.
  if (code.startsWith("shr_")) {
    redirect(`/verify?token=${encodeURIComponent(code)}`);
  }
  redirect(`/verify?q=${encodeURIComponent(code)}`);
}
