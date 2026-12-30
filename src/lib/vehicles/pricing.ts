export function vehicleQrPriceNgn() {
  const n = Number(process.env.LEGITSCAN_VEHICLE_QR_PRICE_NGN || "5000");
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 5000;
}

export function vehicleQrPriceUsd() {
  const n = Number(process.env.LEGITSCAN_VEHICLE_QR_PRICE_USD || "8");
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 8;
}

export function vehicleQrLookupUrl(vin: string, origin?: string) {
  const base =
    (typeof window !== "undefined" ? window.location.origin : "") ||
    origin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";
  const vinNorm = normalizeVin(vin);
  return `${base.replace(/\/$/, "")}/cars/lookup?vin=${encodeURIComponent(vinNorm)}`;
}

/** Pull a VIN out of a scan payload: lookup URL, DID, or raw chassis. */
export function extractVinFromScanInput(raw: string, depth = 0): string {
  const t = String(raw || "").trim();
  if (!t || depth > 4) return "";
  const looksLikeUrl =
    /^https?:\/\//i.test(t) ||
    t.includes("/cars/lookup") ||
    t.includes("/verify") ||
    t.includes("/v/");
  if (looksLikeUrl) {
    try {
      const u = new URL(t, "https://legitscan.local");
      const fromVin = u.searchParams.get("vin");
      if (fromVin) return normalizeVin(fromVin);
      const q = u.searchParams.get("q") || u.searchParams.get("query") || "";
      if (q && q !== t) {
        const nested = extractVinFromScanInput(decodeURIComponent(q), depth + 1);
        if (nested) return nested;
      }
      const path = decodeURIComponent(u.pathname);
      const short = path.match(/\/v\/([^/]+)/i);
      if (short?.[1]) {
        const nested = extractVinFromScanInput(
          decodeURIComponent(short[1]),
          depth + 1,
        );
        if (nested) return nested;
      }
    } catch {
      /* not a URL */
    }
  }
  const did = t.match(/did:legitscan:vin:([A-Za-z0-9]+)/i);
  if (did?.[1]) return normalizeVin(did[1]);
  const vinEq = t.match(/(?:vin|chassis)[=:/]([A-Za-z0-9]{8,20})/i);
  if (vinEq?.[1]) return normalizeVin(vinEq[1]);
  const compact = normalizeVin(t);
  if (compact.length >= 8 && compact.length <= 20) return compact;
  return "";
}

export function vehicleDid(vin: string) {
  return `did:legitscan:vin:${vin}`;
}

export function normalizeVin(raw: string) {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function maskOwnerName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Registered owner";
  const first = parts[0];
  const last = parts[parts.length - 1];
  const initial = last && last !== first ? ` ${last[0]?.toUpperCase()}.` : "";
  return `${first}${initial}`;
}

export function formatVehicleMoney(amount: number, currency: "NGN" | "USD") {
  if (currency === "USD") return `$${Number(amount || 0).toLocaleString()}`;
  return `₦${Number(amount || 0).toLocaleString()}`;
}

export function vehicleInvoiceNumber(id: string, paystackRef?: string | null) {
  if (paystackRef?.trim()) return paystackRef.trim();
  return `LS-VIN-${id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

export function vehicleLineAmount(record: {
  currency?: string | null;
  amountNgn?: number;
  amountUsd?: number;
}) {
  const currency = record.currency === "USD" ? "USD" : "NGN";
  const amount =
    currency === "USD"
      ? Number(record.amountUsd || 0) || vehicleQrPriceUsd()
      : Number(record.amountNgn || 0) || vehicleQrPriceNgn();
  return { currency: currency as "NGN" | "USD", amount };
}
