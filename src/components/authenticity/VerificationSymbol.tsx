"use client";

import { useEffect, useState } from "react";
import {
  EDUCATION_LEVELS,
  GOVERNMENT_SEAL,
  SERVICE_LINE_MARK_SRC,
  qrPayloadCompact,
  qrPayloadForVerify,
  type EducationLevel,
} from "@/lib/authenticity/symbols";
import {
  QR_ERROR_CORRECTION,
  QR_MAX_CENTER_OVERLAY_RATIO,
  QR_PRINT_RASTER_PX,
  QR_QUIET_ZONE_MODULES,
} from "@/lib/authenticity/print";

export { SERVICE_LINE_MARK_SRC };

const GOVERNMENT_TRADEMARK_SRC = "/brand/government-trademark.png";
/** School shield only — QR hole + check area transparent (no baked sample mark). */
const EDUCATION_FRAME_SRC = "/brand/education-trademark-frame.png";
/** Client-provided level marks (open-circle check). One colour per education level. */
const EDUCATION_MARK_SRC: Record<EducationLevel, string> = {
  PRIMARY: "/brand/marks/education-mark-primary.png",
  SECONDARY: "/brand/marks/education-mark-secondary.png",
  UNIVERSITY: "/brand/marks/education-mark-university.png",
  PROFESSIONAL: "/brand/marks/education-mark-professional.png",
};

/** Navy from the approved school trademark. */
const EDUCATION_NAVY = "#122353";

/** Measured from education-trademark.png finder patterns. */
const EDUCATION_LAYOUT = {
  aspect: 1.009934,
  qr: { left: "25.386%", top: "24.481%", width: "49.338%", height: "48.852%" },
  check: { left: "53.753%", top: "51.475%", width: "27.263%", height: "24.262%" },
} as const;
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
  /** Override the education-level check with a service-line mark. */
  markSrc?: string;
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

type VehicleProps = {
  family: "VEHICLE";
  value: string;
  payloadKind?: "credential" | "share";
  size?: Size;
  mode?: RenderMode;
  className?: string;
  showLegend?: boolean;
};

export type VerificationSymbolProps =
  | EducationProps
  | GovernmentProps
  | VehicleProps;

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
  /** Soft rounded modules (school trademark look). */
  rounded = false,
  /** Prefer vector modules even in print (for rounded trademark style). */
  forceVector = false,
}: {
  value: string;
  color: string;
  light?: string;
  modules?: number;
  mode?: RenderMode;
  quietZone?: number;
  rounded?: boolean;
  forceVector?: boolean;
}) {
  const [realModules, setRealModules] = useState<boolean[][] | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const qz = quietZone ?? QR_QUIET_ZONE_MODULES;
  const useRaster = mode === "print" && !forceVector && !rounded;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QR = (await import("qrcode")).default;
        if (useRaster) {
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
  }, [value, color, light, useRaster, qz]);

  if (useRaster && dataUrl) {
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

  // Print raster path must not fall back to the fake hash matrix.
  if (useRaster && !dataUrl) {
    return (
      <div
        className="h-full w-full flex items-center justify-center"
        style={{ background: light }}
      >
        <span className="text-[10px] text-gray-400">Preparing QR…</span>
      </div>
    );
  }

  if (mode === "print" && !realModules && forceVector) {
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
  const radius = rounded ? cell * 0.28 : 0;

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
              rx={radius}
              ry={radius}
              fill={color}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

/**
 * School trademark: live QR in the shield hole + client mark icon per level.
 * Frame has no baked check — each level uses its own uploaded mark asset.
 */
function EducationShieldSymbol({
  level,
  markSrc,
  value,
  px,
  mode,
  showLegend,
  className,
}: {
  level: EducationLevel;
  markSrc?: string;
  value: string;
  px: number;
  mode: RenderMode;
  showLegend?: boolean;
  className?: string;
}) {
  const meta = EDUCATION_LEVELS[level];
  const height = px * EDUCATION_LAYOUT.aspect;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height }} className="relative">
        {/* Live QR under the transparent plate */}
        <div
          className="absolute overflow-hidden bg-white"
          style={{ ...EDUCATION_LAYOUT.qr, zIndex: 0 }}
        >
          <QrModules
            value={value}
            color={EDUCATION_NAVY}
            mode={mode}
            quietZone={1}
            rounded
            forceVector
          />
        </div>

        {/*
          Sample trademark cutout: no QR modules under the mark.
          White disc knocks out the plate before the level mark is drawn.
        */}
        <div
          className="absolute pointer-events-none"
          style={{
            ...EDUCATION_LAYOUT.check,
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "visible",
          }}
          aria-hidden
        >
          <span
            className="block rounded-full bg-white"
            style={{
              width: "92%",
              height: "92%",
              boxShadow: "0 0 0 3px #fff",
            }}
          />
        </div>

        {/* Shield outline only — QR hole + check area are transparent */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={EDUCATION_FRAME_SRC}
          alt=""
          className="absolute inset-0 h-full w-full object-fill select-none pointer-events-none"
          style={{ zIndex: 2 }}
          draggable={false}
        />

        {/* Level mark — sits in the white cutout (no QR lines underneath) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={markSrc || EDUCATION_MARK_SRC[level]}
          alt=""
          className="absolute object-contain select-none pointer-events-none"
          style={{
            ...EDUCATION_LAYOUT.check,
            zIndex: 3,
            overflow: "visible",
          }}
          draggable={false}
        />
      </div>
      {showLegend && (
        <figcaption className="text-center">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            {meta.shortLabel} certificate
          </p>
          <p className="text-[11px] text-gray-500">
            LegitScan trademark ·{" "}
            <span style={{ color: meta.markColor }} className="font-semibold">
              {meta.shortLabel.toLowerCase()} mark
            </span>
          </p>
        </figcaption>
      )}
    </figure>
  );
}

function VehicleMarkSymbol({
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
  const print = mode === "print";
  const height = px * 1.22;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div
        className="relative overflow-hidden rounded-[22px] border-[3px] border-[#0f766e] bg-white"
        style={{
          width: px,
          height,
          filter: print ? undefined : "drop-shadow(0 8px 18px rgba(15,118,110,0.22))",
        }}
      >
        <div className="absolute inset-x-0 top-0 h-[18%] bg-[#0f766e] flex items-center justify-center px-2">
          <p className="text-white text-[10px] sm:text-[11px] font-extrabold tracking-[0.14em] uppercase">
            LegitScan
          </p>
        </div>
        <div
          className="absolute overflow-hidden bg-white"
          style={{
            left: "12%",
            top: "22%",
            width: "76%",
            height: "58%",
          }}
        >
          <QrModules
            value={value}
            color="#0b1c30"
            light="#ffffff"
            modules={21}
            mode={mode}
            quietZone={1}
          />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[16%] bg-[#0b1c30] flex items-center justify-center px-2">
          <p className="text-[#5eead4] text-[9px] sm:text-[10px] font-bold tracking-[0.12em] uppercase">
            Private VIN
          </p>
        </div>
      </div>
      {showLegend && (
        <figcaption className="text-center max-w-[240px]">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            Private VIN registry
          </p>
          <p className="text-[11px] text-gray-500">
            Subscription QR · not a government licence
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

/** Unique verification symbol: education shield, government seal, or private VIN mark. */
export function VerificationSymbol(props: VerificationSymbolProps) {
  const px = SIZE_PX[props.size ?? "md"];
  const mode = props.mode ?? "screen";
  const kind = props.payloadKind ?? "credential";
  const education = props.family === "EDUCATION";
  const vehicle = props.family === "VEHICLE";

  // Compact /v/{code} for education keeps QR density closer to the sample.
  // Vehicle stickers encode the cars lookup URL, not /verify.
  const buildPayload = (value: string) =>
    vehicle
      ? value
      : education
        ? qrPayloadCompact(value, kind)
        : qrPayloadForVerify(value, kind);

  const [payload, setPayload] = useState(() =>
    mode === "print" ? props.value : buildPayload(props.value),
  );
  useEffect(() => {
    setPayload(buildPayload(props.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild when value/kind/family change
  }, [props.value, kind, education, vehicle, props.family]);

  if (props.family === "VEHICLE") {
    return (
      <VehicleMarkSymbol
        value={payload}
        px={px}
        mode={mode}
        showLegend={props.showLegend}
        className={props.className}
      />
    );
  }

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
      markSrc={props.markSrc}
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
