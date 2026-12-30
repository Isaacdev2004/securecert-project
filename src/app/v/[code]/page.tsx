import { redirect } from "next/navigation";
import { extractVinFromScanInput } from "@/lib/vehicles/pricing";

type Props = { params: Promise<{ code: string }> | { code: string } };

/** Short QR landing — `/v/{code}` → public verify (or VIN lookup). */
export default async function ShortVerifyPage({ params }: Props) {
  const resolved = await Promise.resolve(params);
  const code = decodeURIComponent(resolved.code || "").trim();
  if (!code) redirect("/verify");
  const vin = extractVinFromScanInput(code);
  if (vin.length >= 8 && /did:legitscan:vin:/i.test(code)) {
    redirect(`/cars/lookup?vin=${encodeURIComponent(vin)}`);
  }
  // Share tokens keep the token param; everything else is a credential ref/DID.
  if (code.startsWith("shr_")) {
    redirect(`/verify?token=${encodeURIComponent(code)}`);
  }
  redirect(`/verify?q=${encodeURIComponent(code)}`);
}
