import { Suspense } from "react";
import { MarketingNav } from "@/components/marketing/MarketingNav";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { AffiliateCapture } from "@/components/marketing/AffiliateCapture";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="marketing-root min-h-screen flex flex-col">
      <Suspense fallback={null}>
        <AffiliateCapture />
      </Suspense>
      <MarketingNav />
      <main className="flex-1 min-w-0 overflow-x-hidden">{children}</main>
      <MarketingFooter />
    </div>
  );
}
