import type { Metadata } from "next";
import { Practice } from "@/components/learning/Practice";

export const metadata: Metadata = { title: "Practice" };

export default function PracticePage() {
  return <Practice />;
}
