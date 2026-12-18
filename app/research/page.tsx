import type { Metadata } from "next";
import { ResearchNotebook } from "@/components/research/ResearchNotebook";

export const metadata: Metadata = { title: "Research Notebook" };

export default function ResearchPage() {
  return <ResearchNotebook />;
}
