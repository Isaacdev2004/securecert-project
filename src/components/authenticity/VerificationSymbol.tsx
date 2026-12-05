"use client";

import { useEffect, useMemo, useState } from "react";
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
  modules = 25,
  mode = "screen",
}: {
  value: string;
  color: string;
  modules?: number;
  mode?: RenderMode;
}) {
  const [realModules, setRealModules] = useState<boolean[][] | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const QR = (await import("qrcode")).default;
        if (mode === "print") {
          const url = await QR.toDataURL(value, {
            errorCorrectionLevel: QR_ERROR_CORRECTION,
            margin: QR_QUIET_ZONE_MODULES,
            width: QR_PRINT_RASTER_PX,
            color: { dark: color, light: "#ffffff" },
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
  }, [value, color, mode]);

  if (mode === "print" && dataUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={dataUrl}
        alt=""
        className="h-full w-full object-contain bg-white"
        draggable={false}
      />
    );
  }

  // Print mode must not fall back to the fake hash matrix — wait for real QR.
  if (mode === "print" && !dataUrl) {
    return (
      <div className="h-full w-full bg-white flex items-center justify-center">
        <span className="text-[10px] text-gray-400">Preparing QR…</span>
      </div>
    );
  }

  const grid = realModules ?? hashMatrix(value, modules);
  const n = grid.length;
  const qz = QR_QUIET_ZONE_MODULES;
  const total = n + qz * 2;
  const cell = 100 / total;

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <rect width="100" height="100" fill="#ffffff" />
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
  const print = mode === "print";
  // Screen: small corner accent. Print: mark sits in shield tip, clear of QR modules.
  const markSize = print ? px * 0.18 : px * 0.22;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height: px * 1.15 }} className="relative">
        <svg viewBox="0 0 200 230" className="absolute inset-0 h-full w-full" aria-hidden>
          <path
            d="M100 8 C 168 8, 188 28, 188 28 L 188 118 C 188 178, 140 214, 100 222 C 60 214, 12 178, 12 118 L 12 28 C 12 28, 32 8, 100 8 Z"
            fill="#ffffff"
            stroke={navy}
            strokeWidth="14"
            strokeLinejoin="round"
          />
        </svg>
        <div
          className="absolute overflow-hidden bg-white"
          style={
            print
              ? {
                  left: "16%",
                  right: "16%",
                  top: "14%",
                  bottom: "28%",
                }
              : {
                  left: "18%",
                  right: "18%",
                  top: "16%",
                  bottom: "26%",
                }
          }
        >
          <QrModules value={value} color={navy} mode={mode} />
        </div>
        {/* Level mark — below QR box so modules stay intact for phone scans */}
        <div
          className="absolute flex items-center justify-center rounded-full"
          style={{
            width: markSize,
            height: markSize,
            left: "50%",
            bottom: print ? "6%" : "8%",
            transform: "translateX(-50%)",
            backgroundColor: meta.markColor,
            border: `3px solid #ffffff`,
            boxShadow: print ? "none" : "0 2px 6px rgba(0,0,0,0.18)",
          }}
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="none">
            <path
              d="M5 12.5l4.2 4.2L19 7.5"
              stroke="#ffffff"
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
            {meta.shortLabel} certificate
          </p>
          <p className="text-[11px] text-gray-500">
            Unique QR ·{" "}
            <span style={{ color: meta.markColor }} className="font-semibold">
              {meta.shortLabel.toLowerCase()} mark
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
  const { navy, gold, ringTop, ringBottom, certified, confirmed } = GOVERNMENT_SEAL;
  const print = mode === "print";
  const overlayRatio = print ? QR_MAX_CENTER_OVERLAY_RATIO : 0.18;
  const overlayPx = px * overlayRatio;

  const topArc = useMemo(() => {
    const chars = ringTop.split("");
    return chars.map((ch, i) => {
      const t = (i / (chars.length - 1 || 1)) * Math.PI - Math.PI;
      const x = 100 + Math.cos(t + Math.PI) * 78;
      const y = 100 + Math.sin(t + Math.PI) * 78;
      const rot = ((t + Math.PI) * 180) / Math.PI + 90;
      return { ch, x, y, rot };
    });
  }, [ringTop]);

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height: px }} className="relative">
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full drop-shadow-md">
          <defs>
            <radialGradient id="govGold" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#f0d878" />
              <stop offset="45%" stopColor={gold} />
              <stop offset="100%" stopColor="#8a6b12" />
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="98" fill="url(#govGold)" />
          <circle cx="100" cy="100" r="92" fill="none" stroke={navy} strokeWidth="1.5" opacity="0.35" />
          <circle cx="100" cy="100" r="86" fill={navy} />
          <circle cx="100" cy="100" r="68" fill="url(#govGold)" />
          <path
            d="M42 118 C 48 88, 62 68, 78 58"
            fill="none"
            stroke={navy}
            strokeWidth="2"
            opacity="0.55"
          />
          <path
            d="M158 118 C 152 88, 138 68, 122 58"
            fill="none"
            stroke={navy}
            strokeWidth="2"
            opacity="0.55"
          />
          {topArc.map(({ ch, x, y, rot }) => (
            <text
              key={`${ch}-${x}`}
              x={x}
              y={y}
              fill={gold}
              fontSize="7.5"
              fontWeight="700"
              textAnchor="middle"
              dominantBaseline="middle"
              transform={`rotate(${rot} ${x} ${y})`}
            >
              {ch}
            </text>
          ))}
          <text
            x="100"
            y="178"
            fill={gold}
            fontSize="6.5"
            fontWeight="700"
            textAnchor="middle"
            letterSpacing="0.5"
          >
            {ringBottom}
          </text>
          <text
            x="100"
            y="48"
            fill={navy}
            fontSize="5.5"
            fontWeight="700"
            textAnchor="middle"
            letterSpacing="1"
          >
            {certified}
          </text>
          <text
            x="100"
            y="156"
            fill={navy}
            fontSize="5"
            fontWeight="700"
            textAnchor="middle"
            letterSpacing="0.6"
          >
            {confirmed}
          </text>
          <rect x="58" y="58" width="84" height="84" rx="4" fill="#ffffff" />
        </svg>
        <div
          className="absolute overflow-hidden rounded-sm bg-white"
          style={{
            left: "31%",
            right: "31%",
            top: "31%",
            bottom: "31%",
          }}
        >
          <QrModules value={value} color={navy} modules={21} mode={mode} />
        </div>
        {/* Centre badge kept within ECL-H overlay budget */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ width: overlayPx, height: overlayPx * 1.15 }}
          aria-hidden
        >
          <svg viewBox="0 0 40 48" className="h-full w-full">
            <path
              d="M20 2 L36 10 L36 28 C 36 38, 28 44, 20 46 C 12 44, 4 38, 4 28 L 4 10 Z"
              fill={gold}
              stroke={navy}
              strokeWidth="2"
            />
            <path
              d="M12 24 L18 30 L28 16"
              fill="none"
              stroke={navy}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      {showLegend && (
        <figcaption className="text-center">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            Government document seal
          </p>
          <p className="text-[11px] text-gray-500">Unique QR · official seal design</p>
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
