import type { Metadata } from "next";
import { Suspense } from "react";
import { Practice } from "@/components/learning/Practice";
import { PageFallback } from "@/components/ui/PageFallback";

export const metadata: Metadata = { title: "Practice" };

export default function PracticePage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Practice />
    </Suspense>
  );
}
