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
    origin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "https://legitscan.ng");
  return `${base.replace(/\/$/, "")}/cars/lookup?vin=${encodeURIComponent(vin)}`;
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
