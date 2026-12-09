"use client";

import { useEffect, useId, useMemo, useState } from "react";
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

/** LegitScan trademark check — open circle broken by the rising check arm. */
function LegitScanTrademarkCheck({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" fill="none" aria-hidden>
      {/* Circle opens at top-right where the check exits */}
      <path
        d="M34.8 11.2
           A16 16 0 1 0 36.2 14.5"
        stroke={color}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M14.5 24.2 L21.2 30.8 L36.5 12.2"
        stroke={color}
        strokeWidth="3.8"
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
  const print = mode === "print";
  // Trademark mark sits on the QR bottom-right (concept). Keep under ECL-H budget.
  const markSize = print
    ? Math.min(px * 0.2, px * QR_MAX_CENTER_OVERLAY_RATIO * 1.45)
    : px * 0.26;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height: px * 1.18 }} className="relative">
        {/* Classic heraldic shield — LegitScan education trademark frame */}
        <svg viewBox="0 0 200 236" className="absolute inset-0 h-full w-full" aria-hidden>
          <path
            d="M100 10
               C 158 10, 182 18, 186 28
               L 186 112
               C 186 168, 148 206, 100 226
               C 52 206, 14 168, 14 112
               L 14 28
               C 18 18, 42 10, 100 10 Z"
            fill="#ffffff"
            stroke={navy}
            strokeWidth="13"
            strokeLinejoin="round"
          />
        </svg>
        <div
          className="absolute overflow-hidden bg-white"
          style={{
            left: "15%",
            right: "15%",
            top: "13%",
            bottom: "22%",
          }}
        >
          <QrModules value={value} color={navy} mode={mode} />
        </div>
        {/* Trademark verified check — bottom-right of QR, as in brand concept */}
        <div
          className="absolute flex items-center justify-center bg-white rounded-full"
          style={{
            width: markSize,
            height: markSize,
            right: "12%",
            bottom: "18%",
            padding: markSize * 0.06,
            boxShadow: print ? "none" : "0 2px 8px rgba(11,28,58,0.16)",
          }}
          aria-hidden
        >
          <LegitScanTrademarkCheck color={meta.markColor} />
        </div>
      </div>
      {showLegend && (
        <figcaption className="text-center">
          <p className="text-[12px] font-bold tracking-wide text-gray-900">
            {meta.shortLabel} certificate
          </p>
          <p className="text-[11px] text-gray-500">
            LegitScan mark ·{" "}
            <span style={{ color: meta.markColor }} className="font-semibold">
              {meta.shortLabel.toLowerCase()}
            </span>
          </p>
        </figcaption>
      )}
    </figure>
  );
}

function arcGlyphs(
  text: string,
  radius: number,
  startDeg: number,
  endDeg: number,
  flip = false,
) {
  const chars = text.split("");
  return chars.map((ch, i) => {
    const t =
      startDeg +
      ((endDeg - startDeg) * i) / Math.max(chars.length - 1, 1);
    const rad = (t * Math.PI) / 180;
    const x = 100 + Math.cos(rad) * radius;
    const y = 100 + Math.sin(rad) * radius;
    const rot = flip ? t - 90 : t + 90;
    return { ch, x, y, rot, key: `${text}-${i}-${ch}` };
  });
}

/** Laurel branch for the government medallion side wreaths. */
function LaurelBranch({
  side,
  gold,
}: {
  side: "left" | "right";
  gold: string;
}) {
  const mirror = side === "right" ? "scale(-1,1) translate(-200,0)" : undefined;
  const leaves = [
    [28, 118, -28],
    [32, 108, -18],
    [36, 98, -8],
    [38, 88, 4],
    [40, 78, 14],
    [42, 68, 22],
  ] as const;
  return (
    <g transform={mirror}>
      <path
        d="M34 124 C 36 100, 40 78, 48 58"
        fill="none"
        stroke={gold}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {leaves.map(([cx, cy, rot], i) => (
        <ellipse
          key={`${side}-${i}`}
          cx={cx}
          cy={cy}
          rx="5.2"
          ry="2.4"
          fill={gold}
          transform={`rotate(${rot} ${cx} ${cy})`}
          opacity={0.92}
        />
      ))}
    </g>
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
  const overlayRatio = print ? QR_MAX_CENTER_OVERLAY_RATIO : 0.2;
  const overlayPx = px * overlayRatio;
  const gid = useId().replace(/:/g, "");

  const topArc = useMemo(
    () => arcGlyphs(ringTop, 78, -145, -35),
    [ringTop],
  );
  const bottomArc = useMemo(
    () => arcGlyphs(ringBottom, 78, 35, 145, true),
    [ringBottom],
  );

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className ?? ""}`}>
      <div style={{ width: px, height: px }} className="relative">
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 h-full w-full"
          style={print ? undefined : { filter: "drop-shadow(0 6px 14px rgba(11,28,58,0.28))" }}
          aria-hidden
        >
          <defs>
            <radialGradient id={`${gid}-gold`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#f4e19a" />
              <stop offset="42%" stopColor={gold} />
              <stop offset="100%" stopColor="#7a5f10" />
            </radialGradient>
            <radialGradient id={`${gid}-goldInner`} cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#f7e9b0" />
              <stop offset="55%" stopColor="#d4b03a" />
              <stop offset="100%" stopColor="#9a7818" />
            </radialGradient>
            <pattern
              id={`${gid}-rope`}
              patternUnits="userSpaceOnUse"
              width="6"
              height="6"
            >
              <rect width="6" height="6" fill={gold} />
              <path
                d="M0 3 Q 1.5 0, 3 3 Q 4.5 6, 6 3"
                fill="none"
                stroke="#8a6b12"
                strokeWidth="1.1"
              />
            </pattern>
          </defs>

          {/* Outer rope / braided gold rim */}
          <circle cx="100" cy="100" r="99" fill={`url(#${gid}-gold)`} />
          <circle
            cx="100"
            cy="100"
            r="96.5"
            fill="none"
            stroke={`url(#${gid}-rope)`}
            strokeWidth="4"
          />
          <circle cx="100" cy="100" r="93.5" fill="none" stroke="#8a6b12" strokeWidth="0.8" opacity="0.55" />

          {/* Navy legend ring */}
          <circle cx="100" cy="100" r="91" fill={navy} />

          {/* Side laurel wreaths */}
          <LaurelBranch side="left" gold={gold} />
          <LaurelBranch side="right" gold={gold} />

          {/* Arched LEGITSCAN + stars */}
          {topArc.map(({ ch, x, y, rot, key }) => (
            <text
              key={key}
              x={x}
              y={y}
              fill={gold}
              fontSize="8"
              fontWeight="800"
              fontFamily="system-ui,Segoe UI,sans-serif"
              textAnchor="middle"
              dominantBaseline="middle"
              transform={`rotate(${rot} ${x} ${y})`}
            >
              {ch}
            </text>
          ))}
          <text x="38" y="72" fill={gold} fontSize="7" textAnchor="middle">
            ★
          </text>
          <text x="162" y="72" fill={gold} fontSize="7" textAnchor="middle">
            ★
          </text>

          {/* Arched GOVERNMENT APPROVED */}
          {bottomArc.map(({ ch, x, y, rot, key }) => (
            <text
              key={key}
              x={x}
              y={y}
              fill={gold}
              fontSize="5.8"
              fontWeight="800"
              fontFamily="system-ui,Segoe UI,sans-serif"
              textAnchor="middle"
              dominantBaseline="middle"
              letterSpacing="0.4"
              transform={`rotate(${rot} ${x} ${y})`}
            >
              {ch}
            </text>
          ))}

          {/* Inner gold medallion */}
          <circle cx="100" cy="100" r="62" fill={`url(#${gid}-goldInner)`} />
          <circle
            cx="100"
            cy="100"
            r="59.5"
            fill="none"
            stroke={navy}
            strokeWidth="1.2"
            opacity="0.25"
          />
          {/* Ridged inner ring */}
          <circle
            cx="100"
            cy="100"
            r="57"
            fill="none"
            stroke="#8a6b12"
            strokeWidth="2.2"
            strokeDasharray="1.2 1.6"
            opacity="0.7"
          />

          <text
            x="100"
            y="48"
            fill={navy}
            fontSize="5.2"
            fontWeight="800"
            textAnchor="middle"
            letterSpacing="1.1"
            fontFamily="system-ui,Segoe UI,sans-serif"
          >
            {certified}
          </text>
          <text
            x="100"
            y="158"
            fill={navy}
            fontSize="4.6"
            fontWeight="800"
            textAnchor="middle"
            letterSpacing="0.7"
            fontFamily="system-ui,Segoe UI,sans-serif"
          >
            {confirmed}
          </text>

          {/* QR plate */}
          <rect
            x="56"
            y="56"
            width="88"
            height="88"
            rx="5"
            fill="#fff8e1"
            stroke={navy}
            strokeWidth="1.2"
          />
        </svg>

        <div
          className="absolute overflow-hidden rounded-[3px]"
          style={{
            left: "29.5%",
            right: "29.5%",
            top: "29.5%",
            bottom: "29.5%",
            background: "#fff8e1",
          }}
        >
          <QrModules value={value} color={navy} modules={21} mode={mode} />
        </div>

        {/* Centre navy shield + gold check — concept trademark for government */}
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
