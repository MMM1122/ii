import type { Metadata } from "next";
import { Playground } from "@/components/simulation/playground/Playground";

export const metadata: Metadata = { title: "Network Playground" };

export default function PlaygroundPage() {
  return <Playground />;
}
