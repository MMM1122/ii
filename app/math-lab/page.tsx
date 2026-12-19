import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { MathLab } from "@/components/math/MathLab";

export const metadata: Metadata = { title: "Mathematics of Networks" };

export default function MathLabPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <MathLab />
    </Suspense>
  );
}
