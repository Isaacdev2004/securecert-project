"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { VerificationSymbol } from "@/components/authenticity/VerificationSymbol";
import { vehicleQrLookupUrl } from "@/lib/vehicles/pricing";
import type { VehicleRecord } from "@/lib/vehicles/types";

export function VehicleQrCard({
  record,
  origin,
}: {
  record: VehicleRecord;
  origin?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState(() =>
    vehicleQrLookupUrl(record.vin, origin),
  );

  useEffect(() => {
    setLookup(vehicleQrLookupUrl(record.vin, origin));
  }, [record.vin, origin]);

  async function download() {
    setBusy(true);
    try {
      const dataUrl = await QRCode.toDataURL(lookup, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: "H",
        color: { dark: "#0b1c30", light: "#ffffff" },
      });
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0b1c30";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LegitScan private VIN QR", 360, 48);
      ctx.font = "16px sans-serif";
      ctx.fillStyle = "#0f766e";
      ctx.fillText("Subscription registry · not a licence QR", 360, 78);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("qr"));
        img.src = dataUrl;
      });
      ctx.drawImage(img, 80, 110, 560, 560);
      ctx.fillStyle = "#0b1c30";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(record.plate || record.registrationNumber || record.vin, 360, 720);
      ctx.font = "16px sans-serif";
      ctx.fillText(`VIN ${record.vin}`, 360, 754);
      ctx.fillStyle = "#64748b";
      ctx.font = "13px sans-serif";
      ctx.fillText("Private check — not a government vehicle licence.", 360, 792);
      ctx.fillText(record.did, 360, 820);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `legitscan-${record.vin}.png`;
      a.click();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm text-center">
      <VerificationSymbol family="VEHICLE" value={lookup} size="xl" showLegend />
      <p className="mt-4 text-[13px] font-bold text-gray-950">
        {record.make} {record.model}
      </p>
      <p className="text-[12px] text-gray-500 break-all">{record.vin}</p>
      <button
        type="button"
        onClick={() => void download()}
        disabled={busy || record.status !== "ACTIVE"}
        className="mt-4 inline-flex h-11 items-center rounded-full px-5 text-[14px] font-semibold bg-[#0f766e] text-white disabled:opacity-50"
      >
        {busy ? "Preparing…" : "Download QR PNG"}
      </button>
    </div>
  );
}
