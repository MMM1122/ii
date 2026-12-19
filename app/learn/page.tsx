import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { Roadmap } from "@/components/learning/Roadmap";

export const metadata: Metadata = { title: "Learning Roadmap" };

export default function LearnPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Roadmap />
    </Suspense>
  );
}
