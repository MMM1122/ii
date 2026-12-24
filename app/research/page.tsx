import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { ResearchNotebook } from "@/components/research/ResearchNotebook";

export const metadata: Metadata = { title: "Research Notebook" };

export default function ResearchPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ResearchNotebook />
    </Suspense>
  );
}
