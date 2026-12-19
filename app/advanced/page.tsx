import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { AdvancedLabs } from "@/components/advanced/AdvancedLabs";

export const metadata: Metadata = { title: "Advanced Labs" };

export default function AdvancedPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <AdvancedLabs />
    </Suspense>
  );
}
