"use client";

import { useEffect, useRef, useState } from "react";

type Stat = {
  end: number;
  suffix: string;
  prefix?: string;
  decimals?: number;
  label: string;
};

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function useCountUp(end: number, active: boolean, decimals = 0, duration = 1600) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const next = end * easeOutCubic(t);
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, end, duration]);

  return decimals > 0 ? value.toFixed(decimals) : Math.round(value).toString();
}

function StatItem({ stat, active }: { stat: Stat; active: boolean }) {
  const display = useCountUp(stat.end, active, stat.decimals ?? 0);

  return (
    <div className="text-center">
      <p className="marketing-display text-5xl md:text-6xl text-white tabular-nums">
        {stat.prefix}
        {display}
        {stat.suffix}
      </p>
      <p className="mt-3 text-[15px] text-teal-100/85 max-w-[240px] mx-auto">
        {stat.label}
      </p>
    </div>
  );
}

function formatCompact(n: number): { end: number; suffix: string; decimals: number } {
  if (n >= 1_000_000) {
    return { end: n / 1_000_000, suffix: "M+", decimals: 1 };
  }
  if (n >= 1_000) {
    return { end: n / 1_000, suffix: "K+", decimals: n >= 10_000 ? 0 : 1 };
  }
  return { end: n, suffix: "", decimals: 0 };
}

export function StatsCounters() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(false);
  const [stats, setStats] = useState<Stat[]>([
    {
      end: 0,
      suffix: "",
      label: "Certificates & official records on the ledger",
    },
    {
      end: 0,
      suffix: "",
      label: "Issuer organisations observed",
    },
    {
      end: 0,
      decimals: 2,
      suffix: "%",
      label: "Revocation share across issued records",
    },
    {
      end: 0,
      suffix: "",
      label: "Public verify events recorded",
    },
  ]);
  const [sourceNote, setSourceNote] = useState("Loading live ledger…");

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setActive(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/credentials?scope=all");
        const data = await res.json();
        if (!res.ok || !data?.ok || cancelled) return;

        const rows = (data.credentials || []) as Record<string, unknown>[];
        const s = data.stats || {};
        const total = Number(s.total) || rows.length;
        const revoked = Number(s.revoked) || 0;
        const verifyEvents = Number(s.verifyEvents) || 0;
        const issuers = new Set(
          rows
            .map((r) => String(r.tenantName || "").trim())
            .filter(Boolean),
        ).size;
        const revokePct =
          total > 0 ? Math.round((revoked / total) * 10000) / 100 : 0;
        const compact = formatCompact(total);

        setStats([
          {
            end: compact.end,
            decimals: compact.decimals,
            suffix: compact.suffix || (total === 0 ? "" : ""),
            label: "Certificates & official records on the ledger",
          },
          {
            end: issuers,
            suffix: issuers > 0 ? "+" : "",
            label: "Issuer organisations observed",
          },
          {
            end: revokePct,
            decimals: 2,
            suffix: "%",
            label: "Revocation share across issued records",
          },
          {
            end: verifyEvents,
            suffix: "",
            label: "Public verify events recorded",
          },
        ]);
        setSourceNote(
          `Live from ${data.persistence || "ledger"} · updated ${new Date().toLocaleTimeString()}`,
        );
      } catch {
        if (!cancelled) setSourceNote("Ledger unreachable — showing zeros");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section ref={ref} className="bg-[#134e4a] text-white relative overflow-hidden">
      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_20%_20%,#5eead4,transparent_40%),radial-gradient(circle_at_80%_80%,#0f766e,transparent_40%)]" />
      <div className="relative mx-auto max-w-[1200px] px-5 md:px-8 py-16 md:py-24">
        <p className="text-center text-[15px] font-medium text-teal-100/90">
          LegitScan authenticity network — live ledger pulse
        </p>
        <p className="mt-2 text-center text-[12px] text-teal-200/70">{sourceNote}</p>
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {stats.map((stat) => (
            <StatItem key={stat.label} stat={stat} active={active} />
          ))}
        </div>
      </div>
    </section>
  );
}
