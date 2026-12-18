"use client";
import { createContext, useContext } from "react";
import type { PacketSimulation } from "@/lib/engine/packetSim";

export interface SimCtx {
  sim: PacketSimulation;
  tick: number;
  source: string | null;
  destination: string | null;
}

export const SimContext = createContext<SimCtx | null>(null);

export function useSimCtx() {
  const c = useContext(SimContext);
  if (!c) throw new Error("SimContext missing");
  return c;
}

export const NODE_W = 140;
export const NODE_H = 56;
