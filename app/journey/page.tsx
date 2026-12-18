import type { Metadata } from "next";
import { PacketJourney } from "@/components/learning/PacketJourney";

export const metadata: Metadata = { title: "Packet Journey" };

export default function JourneyPage() {
  return <PacketJourney />;
}
