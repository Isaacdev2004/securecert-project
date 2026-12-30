import { SERVICE_LINE_MARK_SRC } from "@/lib/authenticity/symbols";

type Sector = {
  name: string;
  markSrc: string;
  accent: string;
};

const SECTORS: Sector[] = [
  {
    name: "Education",
    markSrc: SERVICE_LINE_MARK_SRC.EDUCATION,
    accent: "#167636",
  },
  {
    name: "Business",
    markSrc: SERVICE_LINE_MARK_SRC.BUSINESS,
    accent: "#f59e0b",
  },
  {
    name: "Medical",
    markSrc: SERVICE_LINE_MARK_SRC.MEDICAL,
    accent: "#2563eb",
  },
  {
    name: "Manufacturing",
    markSrc: SERVICE_LINE_MARK_SRC.MANUFACTURING,
    accent: "#ec4899",
  },
  {
    name: "Government",
    markSrc: "/brand/government-trademark.png",
    accent: "#c9a227",
  },
];

function SectorItem({ sector }: { sector: Sector }) {
  return (
    <div className="flex items-center gap-3 shrink-0 px-8 md:px-12">
      <span
        className="relative h-11 w-11 rounded-xl bg-white border border-gray-200 shadow-sm flex items-center justify-center overflow-hidden"
        style={{ boxShadow: `0 0 0 1px ${sector.accent}22` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sector.markSrc}
          alt=""
          width={36}
          height={36}
          className="h-8 w-8 object-contain"
        />
      </span>
      <span
        className="text-[15px] font-extrabold tracking-tight whitespace-nowrap"
        style={{ color: sector.accent }}
      >
        {sector.name}
      </span>
    </div>
  );
}

/** Generic sector strip — no named institutions until real partners exist. */
export function LogoMarquee() {
  const track = [...SECTORS, ...SECTORS, ...SECTORS];

  return (
    <section className="border-y border-gray-100 bg-gray-50 overflow-hidden">
      <div className="mx-auto max-w-[1200px] px-5 md:px-8 pt-10 pb-4">
        <p className="text-center text-[15px] font-medium text-gray-600">
          Built for Education, Business, Medical, Manufacturing, and government
        </p>
      </div>

      <div className="relative py-8 overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-16 md:w-28 z-10 bg-gradient-to-r from-gray-50 to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-16 md:w-28 z-10 bg-gradient-to-l from-gray-50 to-transparent" />

        <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
          {track.map((sector, i) => (
            <SectorItem key={`${sector.name}-${i}`} sector={sector} />
          ))}
        </div>
      </div>
    </section>
  );
}
