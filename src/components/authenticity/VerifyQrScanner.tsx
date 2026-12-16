"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/marketing/Icon";

type Props = {
  onDecoded: (raw: string) => void;
  disabled?: boolean;
};

function extractVerifyPayload(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  try {
    const u = new URL(text, "https://local.invalid");
    const q = u.searchParams.get("q") || u.searchParams.get("token");
    if (q) return q;
    const path = u.pathname || "";
    const short = path.match(/\/v\/([^/?#]+)/i);
    if (short?.[1]) return decodeURIComponent(short[1]);
  } catch {
    /* bare DID / ref */
  }
  return text;
}

export function VerifyQrScanner({ onDecoded, disabled }: Props) {
  const regionId = useId().replace(/:/g, "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setError(null);
    setStarting(true);

    let cancelled = false;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (handledRef.current || cancelled) return;
            const payload = extractVerifyPayload(decoded);
            if (!payload) return;
            handledRef.current = true;
            void scanner
              .stop()
              .catch(() => undefined)
              .finally(() => {
                scannerRef.current = null;
                setOpen(false);
                onDecoded(payload);
              });
          },
          () => undefined,
        );
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (cancelled) return;
        setStarting(false);
        const msg =
          err instanceof Error ? err.message : "Camera could not start";
        setError(
          /permission|NotAllowed|denied/i.test(msg)
            ? "Camera permission denied. Allow camera access, or enter the reference manually."
            : "Camera unavailable on this device. Enter the credential reference instead.",
        );
      }
    })();

    return () => {
      cancelled = true;
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        void s.stop().catch(() => undefined);
      }
    };
  }, [open, onDecoded, regionId]);

  function close() {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) void s.stop().catch(() => undefined);
    setOpen(false);
    setError(null);
  }

  return (
    <div className="space-y-3">
      {!open ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className="w-full h-12 rounded-xl border-2 border-[#0f766e]/30 bg-[#f0fdfa] text-[#0f766e] text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[#e6fffa] disabled:opacity-50"
        >
          <Icon name="qr_code_scanner" size={22} />
          Scan QR with camera
        </button>
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-black/5 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 bg-white border-b border-gray-100">
            <p className="text-[12px] font-bold text-gray-800">
              Point at the certificate QR
            </p>
            <button
              type="button"
              onClick={close}
              className="text-[12px] font-semibold text-gray-600 hover:text-gray-900"
            >
              Close
            </button>
          </div>
          <div className="p-3">
            <div
              id={regionId}
              className="overflow-hidden rounded-xl bg-black min-h-[240px]"
            />
            {starting && (
              <p className="mt-2 text-center text-[12px] text-gray-500">
                Starting camera…
              </p>
            )}
            {error && (
              <p className="mt-2 text-[13px] text-red-600" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
