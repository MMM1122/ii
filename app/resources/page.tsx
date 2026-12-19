import type { Metadata } from "next";
import { ResourcesPage } from "@/components/learning/ResourcesPage";

export const metadata: Metadata = { title: "Learning Resources" };

export default function Resources() {
  return <ResourcesPage />;
}
