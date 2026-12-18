import type { Metadata } from "next";
import { Suspense } from "react";
import { Roadmap } from "@/components/learning/Roadmap";

export const metadata: Metadata = { title: "Learning Roadmap" };

export default function LearnPage() {
  return (
    <Suspense>
      <Roadmap />
    </Suspense>
  );
}
