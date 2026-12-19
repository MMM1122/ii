import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { SecurityLab } from "@/components/security/SecurityLab";

export const metadata: Metadata = { title: "Security Lab" };

export default function SecurityLabPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SecurityLab />
    </Suspense>
  );
}
