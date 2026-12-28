"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/marketing/Icon";

type Props = {
  onDecoded: (raw: string) => void;
  disabled?: boolean;
};

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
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

function makeDetector(): BarcodeDetectorLike | null {
  const Ctor = (
    globalThis as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
    }
  ).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

async function detectInBitmap(
  detector: BarcodeDetectorLike,
  source: ImageBitmapSource,
): Promise<string | null> {
  try {
    const codes = await detector.detect(source);
    const raw = codes[0]?.rawValue?.trim();
    return raw ? extractVerifyPayload(raw) : null;
  } catch {
    return null;
  }
}

function invertCanvas(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  ctx.putImageData(img, 0, 0);
}

const CAMERA_TRIES: MediaStreamConstraints[] = [
  {
    audio: false,
    video: {
      facingMode: { exact: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  },
  {
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  },
  { audio: false, video: true },
];

export function VerifyQrScanner({ onDecoded, disabled }: Props) {
  const regionId = useId().replace(/:/g, "");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const html5Ref = useRef<{ stop: () => Promise<void> } | null>(null);
  const handledRef = useRef(false);
  const rafRef = useRef(0);
  const frameRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [zoom, setZoom] = useState<{ min: number; max: number; value: number } | null>(
    null,
  );
  const [hint, setHint] = useState("Fill the frame with the QR. Hold still.");
  const [nativeEngine, setNativeEngine] = useState(true);

  const finish = useCallback(
    (payload: string) => {
      if (handledRef.current || !payload) return;
      handledRef.current = true;
      try {
        navigator.vibrate?.(40);
      } catch {
        /* ignore */
      }
      void stopAll();
      setOpen(false);
      onDecoded(payload);
    },
    [onDecoded],
  );

  async function stopAll() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    const html5 = html5Ref.current;
    html5Ref.current = null;
    if (html5) await html5.stop().catch(() => undefined);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorchOn(false);
    setTorchAvailable(false);
    setZoom(null);
  }

  function applyTrackFeatures(track: MediaStreamTrack) {
    const caps = (
      track.getCapabilities?.() as
        | { torch?: boolean; zoom?: { min: number; max: number } }
        | undefined
    ) ?? {};
    setTorchAvailable(Boolean(caps.torch));
    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
      const mid = Math.min(caps.zoom.max, Math.max(caps.zoom.min, caps.zoom.min + 0.6));
      setZoom({ min: caps.zoom.min, max: caps.zoom.max, value: mid });
      void track.applyConstraints({ advanced: [{ zoom: mid } as MediaTrackConstraintSet] });
    }
    const focus = { advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] };
    void track.applyConstraints(focus).catch(() => undefined);
  }

  async function openStream(): Promise<MediaStream> {
    let last: unknown;
    for (const constraints of CAMERA_TRIES) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        last = err;
      }
    }
    throw last instanceof Error ? last : new Error("Camera could not start");
  }

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setError(null);
    setStarting(true);
    setHint("Fill the frame with the QR. Hold still.");
    let cancelled = false;

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("no-camera");
        }
        const detector = makeDetector();

        if (detector && videoRef.current) {
          setNativeEngine(true);
          const stream = await openStream();
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          const track = stream.getVideoTracks()[0];
          if (track) applyTrackFeatures(track);

          const video = videoRef.current;
          video.srcObject = stream;
          video.setAttribute("playsinline", "true");
          video.muted = true;
          await video.play();
          if (cancelled) return;
          setStarting(false);

          const canvas = canvasRef.current ?? document.createElement("canvas");
          canvasRef.current = canvas;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) throw new Error("canvas");

          const tick = async () => {
            if (cancelled || handledRef.current) return;
            if (video.readyState >= 2 && video.videoWidth > 0) {
              const w = video.videoWidth;
              const h = video.videoHeight;
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);
              let payload = await detectInBitmap(detector, canvas);
              frameRef.current += 1;
              if (!payload && frameRef.current % 4 === 0) {
                invertCanvas(ctx, w, h);
                payload = await detectInBitmap(detector, canvas);
              }
              if (payload) {
                finish(payload);
                return;
              }
            }
            rafRef.current = requestAnimationFrame(() => {
              void tick();
            });
          };
          void tick();
          return;
        }

        setNativeEngine(false);
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(regionId, {
          verbose: false,
          useBarCodeDetectorIfSupported: true,
        });
        html5Ref.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 20,
            qrbox: (vw: number, vh: number) => {
              const edge = Math.floor(Math.min(vw, vh) * 0.82);
              return { width: edge, height: edge };
            },
            aspectRatio: 1.777,
            disableFlip: false,
            videoConstraints: {
              facingMode: { ideal: "environment" },
              width: { min: 640, ideal: 1920 },
              height: { min: 480, ideal: 1080 },
            },
          },
          (decoded) => {
            const payload = extractVerifyPayload(decoded);
            if (payload) finish(payload);
          },
          () => undefined,
        );
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (cancelled) return;
        setStarting(false);
        const msg = err instanceof Error ? err.message : "Camera could not start";
        setError(
          /permission|NotAllowed|denied/i.test(msg)
            ? "Camera permission denied. Allow camera, or scan a photo instead."
            : "This camera could not lock onto the QR. Scan a photo from your gallery instead.",
        );
      }
    })();

    return () => {
      cancelled = true;
      void stopAll();
    };
    // finish/stopAll are stable enough for this open session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, regionId, finish]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setHint("Torch is not available on this camera.");
    }
  }

  async function onZoom(value: number) {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !zoom) return;
    setZoom({ ...zoom, value });
    try {
      await track.applyConstraints({
        advanced: [{ zoom: value } as MediaTrackConstraintSet],
      });
    } catch {
      /* some browsers advertise zoom but reject it */
    }
  }

  async function scanFile(file: File) {
    setError(null);
    setHint("Reading photo…");
    try {
      const detector = makeDetector();
      if (detector) {
        const bmp = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bmp, 0, 0);
          let payload = await detectInBitmap(detector, canvas);
          if (!payload) {
            invertCanvas(ctx, canvas.width, canvas.height);
            payload = await detectInBitmap(detector, canvas);
          }
          bmp.close();
          if (payload) {
            finish(payload);
            return;
          }
        }
      }
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(`file-${regionId}`);
      const decoded = await scanner.scanFile(file, false);
      try {
        scanner.clear();
      } catch {
        /* file scanner has no persistent UI */
      }
      const payload = extractVerifyPayload(decoded);
      if (payload) {
        finish(payload);
        return;
      }
      setError("No QR found in that photo. Fill the frame with the seal and try again.");
    } catch {
      setError("Could not read a QR from that photo. Try a sharper, closer shot.");
    }
  }

  function close() {
    void stopAll();
    setOpen(false);
    setError(null);
  }

  return (
    <div className="space-y-3">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void scanFile(file);
        }}
      />
      <div id={`file-${regionId}`} className="hidden" />

      {!open ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpen(true)}
            className="h-12 rounded-xl border-2 border-[#0f766e]/30 bg-[#f0fdfa] text-[#0f766e] text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[#e6fffa] disabled:opacity-50"
          >
            <Icon name="qr_code_scanner" size={22} />
            Scan with camera
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileRef.current?.click()}
            className="h-12 rounded-xl border-2 border-gray-200 bg-white text-gray-800 text-[14px] font-bold inline-flex items-center justify-center gap-2 hover:border-[#0f766e]/40 disabled:opacity-50"
          >
            <Icon name="photo_camera" size={22} />
            Scan from photo
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-gray-200 overflow-hidden bg-black">
          <div className="flex items-center justify-between px-3 py-2 bg-[#0b1c30] text-white">
            <p className="text-[12px] font-bold">Point at the QR — fill the square</p>
            <button
              type="button"
              onClick={close}
              className="text-[12px] font-semibold text-white/80 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="relative">
            <video
              ref={videoRef}
              className={`w-full aspect-[3/4] max-h-[70vh] object-cover bg-black ${
                nativeEngine ? "" : "hidden"
              }`}
              playsInline
              muted
              autoPlay
            />
            <div
              id={regionId}
              className={nativeEngine ? "hidden" : "[&_video]:w-full [&_video]:min-h-[280px]"}
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[72%] max-w-[280px] aspect-square rounded-2xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            {starting && (
              <p className="absolute bottom-3 inset-x-0 text-center text-[12px] text-white/80">
                Starting camera…
              </p>
            )}
          </div>
          <div className="px-3 py-3 bg-[#0b1c30] space-y-3">
            <p className="text-[12px] text-white/75 text-center">{hint}</p>
            <div className="flex items-center justify-center gap-2">
              {torchAvailable ? (
                <button
                  type="button"
                  onClick={() => void toggleTorch()}
                  className={`h-10 px-4 rounded-full text-[13px] font-bold inline-flex items-center gap-1.5 ${
                    torchOn ? "bg-amber-400 text-amber-950" : "bg-white/10 text-white"
                  }`}
                >
                  <Icon name="flashlight_on" size={18} />
                  Torch
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-10 px-4 rounded-full bg-white/10 text-white text-[13px] font-bold inline-flex items-center gap-1.5"
              >
                <Icon name="image" size={18} />
                Photo
              </button>
            </div>
            {zoom ? (
              <label className="block">
                <span className="text-[11px] font-bold uppercase tracking-wide text-white/50">
                  Zoom
                </span>
                <input
                  type="range"
                  min={zoom.min}
                  max={zoom.max}
                  step={(zoom.max - zoom.min) / 40}
                  value={zoom.value}
                  onChange={(e) => void onZoom(Number(e.target.value))}
                  className="mt-1 w-full"
                />
              </label>
            ) : null}
            {error ? (
              <p className="text-[13px] text-red-300" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      )}
      <p className="text-[12px] text-gray-500 leading-relaxed">
        Phone cameras often miss dense seal QRs. Use <strong>Scan from photo</strong>{" "}
        or zoom until the QR fills the square — the same trick dedicated scanner
        apps use when live focus hunts.
      </p>
    </div>
  );
}
