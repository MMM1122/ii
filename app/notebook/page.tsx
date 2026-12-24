import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/ui/PageFallback";
import { NotebookPage } from "@/components/notebook/NotebookPage";

export const metadata: Metadata = { title: "My Notebook" };

export default function MyNotebookPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <NotebookPage />
    </Suspense>
  );
}
