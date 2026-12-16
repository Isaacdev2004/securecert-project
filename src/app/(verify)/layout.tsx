import type { Metadata } from "next";
import { VerifyShell } from "@/components/authenticity/VerifyShell";

export const metadata: Metadata = {
  title: "Verify · LegitScan",
  description:
    "Confirm a SecureCert credential with LegitScan — scan the QR or enter a reference.",
};

export default function VerifyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <VerifyShell>{children}</VerifyShell>;
}
