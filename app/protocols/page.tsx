import type { Metadata } from "next";
import { ProtocolAnatomy } from "@/components/learning/ProtocolAnatomy";

export const metadata: Metadata = { title: "Protocol Anatomy" };

export default function ProtocolsPage() {
  return <ProtocolAnatomy />;
}
