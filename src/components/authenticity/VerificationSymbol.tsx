"use client";

import { useEffect, useState } from "react";
import {
  EDUCATION_LEVELS,
  GOVERNMENT_SEAL,
  qrPayloadForVerify,
  type EducationLevel,
} from "@/lib/authenticity/symbols";
import {
  QR_ERROR_CORRECTION,
  QR_MAX_CENTER_OVERLAY_RATIO,
  QR_PRINT_RASTER_PX,
  QR_QUIET_ZONE_MODULES,
} from "@/lib/authenticity/print";

/** Uploaded LegitScan trademark artwork (public/brand). */
const EDUCATION_TRADEMARK_SRC = "/brand/education-trademark.jpeg";
const GOVERNMENT_TRADEMARK_SRC = "/brand/government-trademark.jpeg";

type Size = "sm" | "md" | "lg" | "xl";
type RenderMode = "screen" | "print";

const SIZE_PX: Record<Size, number> = {
  sm: 96,
  md: 148,
  lg: 200,
  xl: 280,
};

type EducationProps = {
  family: "EDUCATION";
  level: EducationLevel;
  /** DID, reference, share token, or absolute verify URL — normalised to a scannable /verify link. */
  value: string;
  /** Use share-token URL shape (`/verify?token=`). Default: credential (`/verify?q=`). */
  payloadKind?: "credential" | "share";
  size?: Size;
  /** `print` = quiet zone, smaller overlays, raster QR for photocopiers. */
  mode?: RenderMode;
  className?: string;
  showLegend?: boolean;
};

type GovernmentProps = {
  family: "GOVERNMENT";
  value: string;
  payloadKind?: "credential" | "share";
  size?: Size;
  mode?: RenderMode;
  className?: string;
  showLegend?: boolean;
};

export type VerificationSymbolProps = EducationProps | GovernmentProps;

/** Deterministic pseudo-QR matrix when the qrcode package is unavailable (screen preview only). */
function hashMatrix(seed: string, modules = 21): boolean[][] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const grid: boolean[][] = Array.from({ length: modules }, () =>
    Array.from({ length: modules }, () => false),
  );

  function setFinder(ox: number, oy: number) {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = edge || core;
      }
    }
  }

  setFinder(0, 0);
  setFinder(modules - 7, 0);
  setFinder(0, modules - 7);

  for (let y = 0; y < modules; y++) {
    for (let x = 0; x < modules; x++) {
      if (grid[y][x]) continue;
      if ((x < 8 && y < 8) || (x >= modules - 8 && y < 8) || (x < 8 && y >= modules - 8))
        continue;
      h = Math.imul(h ^ (x * 73856093) ^ (y * 19349663), 2246822519);
      grid[y][x] = (h >>> 0) % 3 !== 0;
    }
  }
  return grid;
}

function QrModules({
  value,
  color,
  light = "#ffffff",
  modules = 25,
  mode = "screen",
  /** Smaller quiet zone when compositing into trademark artwork. */
  quietZone,
}: {
  value: string;
  color: string;
  light?: string;
  modules?: number;
  mode?: RenderMode;
  quietZone?: number;
}) {
  const [realModules, setRealModules] = useState<boolean[][] | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const qz = quietZone ?? QR_QUIET_ZONE_MODULES;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QR = (await import("qrcode")).default;
        if (mode === "print") {
          const url = await QR.toDataURL(value, {
            errorCorrectionLevel: QR_ERROR_CORRECTION,
            margin: qz,
            width: QR_PRINT_RASTER_PX,
            color: { dark: color, light },
          });
          if (!cancelled) {
            setDataUrl(url);
            setRealModules(null);
          }
          return;
        }

        const raw = await QR.create(value, {
          errorCorrectionLevel: QR_ERROR_CORRECTION,
        });
        const size = raw.modules.size;
        const data = raw.modules.data;
        const grid: boolean[][] = [];
        for (let y = 0; y < size; y++) {
          const row: boolean[] = [];
          for (let x = 0; x < size; x++) {
            row.push(Boolean(data[y * size + x]));
          }
          grid.push(row);
        }
        if (!cancelled) {
          setDataUrl(null);
          setRealModules(grid);
        }
      } catch {
        if (!cancelled) {
          setDataUrl(null);
          setRealModules(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [value, color, light, mode, qz]);

  if (mode === "print" && dataUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={dataUrl}
        alt=""
        className="h-full w-full object-contain"
        style={{ background: light }}
        draggable={false}
      />
    );
  }

  // Print mode must not fall back to the fake hash matrix — wait for real QR.
  if (mode === "print" && !dataUrl) {
    return (
      <div
        className="h-full w-full flex items-center justify-center"
        style={{ background: light }}
      >
        <span className="text-[10px] text-gray-400">Preparing QR…</span>
      </div>
    );
  }

  const grid = realModules ?? hashMatrix(value, modules);
  const n = grid.length;
  const total = n + qz * 2;
  const cell = 100 / total;

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <rect width="100" height="100" fill={light} />
      {grid.map((row, y) =>
        row.map((on, x) =>
          on ? (
            <rect
              key={`${x}-${y}`}
              x={(x + qz) * cell}
              y={(y + qz) * cell}
              width={cell}
              height={cell}
              fill={color}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

/** Trademark green check from school artwork (not level-coloured). */
const EDUCATION_TRADEMARK_GREEN = "#16a34a";

function EducationTrademarkCheck() {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
      <circle
        cx="24"
        cy="24"
        r="22"
        fill={EDUCATION_TRADEMARK_GREEN}
        stroke="#ffffff"
        strokeWidth="3.5"
      />
      <path
        d="M13 24.5 L20.5 32 L35 15.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EducationShieldSymbol({
  level,
  value,
  px,
  mode,
  showLegend,
  className,
}: {
  level: EducationLevel;
  value: string;
  px: number;
  mode: RenderMode;
  showLegend?: boolean;
  className?: string;
}) {
  const meta = EDUCATION_LEVELS[level];
  const navy = "#0b1c3a";
  // Cover the artwork green check fully so no colour bleed shows through.
  const markSize = px * 0.28;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height: px }} className="relative overflow-hidden">
        {/* Exact uploaded school trademark artwork (shield frame) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={EDUCATION_TRADEMARK_SRC}
          alt=""
          className="absolute inset-0 h-full w-full object-contain select-none pointer-events-none"
          draggable={false}
        />
        {/*
          Live QR sits on the artwork QR plate.
          Bottom-right is left open via clip so the trademark green check layer owns that corner.
        */}
        <div
          className="absolute bg-white"
          style={{
            left: "17.8%",
            top: "14.2%",
            width: "64.4%",
            height: "61.5%",
            clipPath:
              "polygon(0 0, 100% 0, 100% 58%, 62% 58%, 62% 100%, 0 100%)",
          }}
        >
          <QrModules
            value={value}
            color={navy}
            mode={mode}
            quietZone={1}
          />
        </div>
        {/* Trademark green check — always brand green, matches uploaded art */}
        <div
          className="absolute flex items-center justify-center"
          style={{
            width: markSize,
            height: markSize,
            right: "12.5%",
            bottom: "16.5%",
          }}
          aria-hidden
        >
          <EducationTrademarkCheck />
        </div>
      </div>
      {showLegend && (
        <figcaption className="text-center">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            {meta.shortLabel} certificate
          </p>
          <p className="text-[11px] text-gray-500">
            LegitScan trademark ·{" "}
            <span style={{ color: meta.markColor }} className="font-semibold">
              {meta.shortLabel.toLowerCase()}
            </span>
          </p>
        </figcaption>
      )}
    </figure>
  );
}

function GovernmentSealSymbol({
  value,
  px,
  mode,
  showLegend,
  className,
}: {
  value: string;
  px: number;
  mode: RenderMode;
  showLegend?: boolean;
  className?: string;
}) {
  const { navy, gold } = GOVERNMENT_SEAL;
  const print = mode === "print";
  const overlayRatio = print ? QR_MAX_CENTER_OVERLAY_RATIO : 0.18;
  const overlayPx = px * overlayRatio;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div
        style={{
          width: px,
          height: px,
          filter: print ? undefined : "drop-shadow(0 6px 14px rgba(11,28,58,0.28))",
        }}
        className="relative"
      >
        {/* Exact uploaded government trademark artwork */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={GOVERNMENT_TRADEMARK_SRC}
          alt=""
          className="absolute inset-0 h-full w-full object-contain select-none"
          draggable={false}
        />
        {/* Live QR over medallion plate; shield check sits on top */}
        <div
          className="absolute overflow-hidden rounded-[3px]"
          style={{
            left: "30.5%",
            top: "30.5%",
            width: "39%",
            height: "39%",
            background: "#fff8e1",
          }}
        >
          <QrModules
            value={value}
            color={navy}
            light="#fff8e1"
            modules={21}
            mode={mode}
            quietZone={1}
          />
        </div>
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ width: overlayPx, height: overlayPx * 1.18 }}
          aria-hidden
        >
          <svg viewBox="0 0 40 48" className="h-full w-full">
            <path
              d="M20 2 L36 10 L36 28 C 36 38, 28 44, 20 46 C 12 44, 4 38, 4 28 L 4 10 Z"
              fill={navy}
              stroke={gold}
              strokeWidth="2.2"
            />
            <path
              d="M12 24 L18 30 L28 16"
              fill="none"
              stroke={gold}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      {showLegend && (
        <figcaption className="text-center">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            Government approved seal
          </p>
          <p className="text-[11px] text-gray-500">
            LegitScan medallion · unique QR
          </p>
        </figcaption>
      )}
    </figure>
  );
}

const DEMO_DID_BY_LEVEL: Record<EducationLevel, string> = {
  PRIMARY: "did:legitscan:primary:pslc201288421",
  SECONDARY: "did:legitscan:waec:4123456789",
  UNIVERSITY: "did:legitscan:unilag:180407044",
  PROFESSIONAL: "did:legitscan:ican:aca77821",
};

/** Unique verification symbol: education shield (level-coloured mark) or government seal. */
export function VerificationSymbol(props: VerificationSymbolProps) {
  const px = SIZE_PX[props.size ?? "md"];
  const mode = props.mode ?? "screen";
  const kind = props.payloadKind ?? "credential";

  // Resolve absolute verify URL after mount so SSR origin ≠ browser origin does not hydrate-mismatch.
  const [payload, setPayload] = useState(() =>
    mode === "print"
      ? props.value
      : qrPayloadForVerify(props.value, kind),
  );
  useEffect(() => {
    setPayload(qrPayloadForVerify(props.value, kind));
  }, [props.value, kind]);

  if (props.family === "GOVERNMENT") {
    return (
      <GovernmentSealSymbol
        value={payload}
        px={px}
        mode={mode}
        showLegend={props.showLegend}
        className={props.className}
      />
    );
  }
  return (
    <EducationShieldSymbol
      level={props.level}
      value={payload}
      px={px}
      mode={mode}
      showLegend={props.showLegend}
      className={props.className}
    />
  );
}

/** Compact strip showing all education level marks for marketing / designer. */
export function EducationLevelLegend({ className = "" }: { className?: string }) {
  return (
    <div className={`grid grid-cols-2 sm:grid-cols-4 gap-4 ${className}`}>
      {(Object.keys(EDUCATION_LEVELS) as EducationLevel[]).map((level) => {
        const meta = EDUCATION_LEVELS[level];
        return (
          <div
            key={level}
            className="rounded-2xl border border-gray-100 bg-white p-4 text-center shadow-sm"
          >
            <VerificationSymbol
              family="EDUCATION"
              level={level}
              value={DEMO_DID_BY_LEVEL[level]}
              size="sm"
            />
            <p className="mt-3 text-[13px] font-bold text-gray-900">{meta.label}</p>
            <p className="mt-1 text-[11px] text-gray-500">
              Mark colour:{" "}
              <span className="font-semibold" style={{ color: meta.markColor }}>
                {meta.shortLabel.toLowerCase()}
              </span>
            </p>
          </div>
        );
      })}
    </div>
  );
}
