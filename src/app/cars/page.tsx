import Link from "next/link";

export default function CarsLandingPage() {
  return (
    <main>
      <section className="bg-[#020617] text-white">
        <div className="mx-auto max-w-[1100px] px-5 py-16 md:py-24 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-[13px] font-bold tracking-[0.16em] uppercase text-[#4ade80]">
              Private VIN registry
            </p>
            <h1 className="mt-3 text-[clamp(2rem,4vw,3.2rem)] font-extrabold tracking-tight leading-tight">
              A private stolen-vehicle check — not a government licence QR.
            </h1>
            <p className="mt-5 text-[16px] leading-relaxed text-white/75 max-w-xl">
              Vehicle licences already carry an official QR. This is a separate
              paid subscription for owners, dealers, and insurers: register the
              VIN, download a private sticker, and let buyers look it up before
              they pay. If it is flagged stolen — walk away.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/cars/signup"
                className="inline-flex h-12 items-center rounded-full px-7 text-[15px] font-semibold bg-[#22c55e] text-[#052e16]"
              >
                Create account
              </Link>
              <Link
                href="/cars/lookup"
                className="inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold border border-white/30"
              >
                Look up a VIN
              </Link>
            </div>
            <p className="mt-4 text-[13px] text-white/50">
              Does not replace the QR on a government vehicle licence. Built
              for private and corporate (insurance) use.
            </p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#4ade80]">
              How it works
            </p>
            <ol className="mt-4 space-y-4 text-[15px] text-white/85">
              <li>
                <strong className="text-white">1. Sign up</strong>
                <p className="text-white/60 text-[14px]">
                  Create an owner or dealer account from any country.
                </p>
              </li>
              <li>
                <strong className="text-white">2. File the ownership form</strong>
                <p className="text-white/60 text-[14px]">
                  VIN / chassis is required. Owners and dealers can generate
                  the QR. Pay in naira or US dollars.
                </p>
              </li>
              <li>
                <strong className="text-white">3. Buy and download the QR</strong>
                <p className="text-white/60 text-[14px]">
                  One unique private code per VIN. Print the sticker — it is
                  not the licence plate QR.
                </p>
              </li>
              <li>
                <strong className="text-white">4. Transfer when you sell</strong>
                <p className="text-white/60 text-[14px]">
                  Move the QR to the buyer’s LegitScan email so the registry
                  stays true.
                </p>
              </li>
            </ol>
          </div>
        </div>
      </section>
    </main>
  );
}
