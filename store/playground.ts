"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addressFor, defaultLink, NODE_DEFAULTS, uid, type NetLink, type NetNode, type NodeType, type Topology } from "@/lib/engine/graph";
import { playgroundScenarios } from "@/lib/content/topologies";
import { DEFAULT_RULES, type FirewallRule, type Protocol } from "@/lib/security/firewall";

const NAMES: Record<NodeType, string> = { client: "Client", server: "Server", router: "Router", switch: "Switch", firewall: "Firewall", dns: "DNS" };

interface PlaygroundState {
  scenarioId: string;
  topology: Topology;
  rules: FirewallRule[];
  seed: number;
  source: string | null;
  destination: string | null;
  protocol: Protocol;
  port: number;
  count: number;
  /** Bumped on every topology edit so the engine can resync. */
  version: number;
  loadScenario: (id: string) => void;
  addNode: (type: NodeType, x: number, y: number) => string;
  updateNode: (id: string, patch: Partial<NetNode>) => void;
  moveNodes: (moves: { id: string; x: number; y: number }[]) => void;
  removeNodes: (ids: string[]) => void;
  connect: (a: string, b: string) => void;
  updateLink: (id: string, patch: Partial<NetLink>) => void;
  removeLinks: (ids: string[]) => void;
  setRules: (rules: FirewallRule[]) => void;
  setSeed: (seed: number) => void;
  setEndpoints: (patch: Partial<Pick<PlaygroundState, "source" | "destination">>) => void;
  setTraffic: (patch: Partial<Pick<PlaygroundState, "protocol" | "port" | "count">>) => void;
}

function fromScenario(id: string) {
  const sc = playgroundScenarios().find((s) => s.id === id) ?? playgroundScenarios()[0];
  return {
    scenarioId: sc.id,
    topology: sc.topology,
    rules: sc.rules ?? DEFAULT_RULES,
    source: sc.source,
    destination: sc.destination,
  };
}

export const usePlayground = create<PlaygroundState>()(
  persist(
    (set, get) => ({
      ...fromScenario("client-server"),
      seed: 317,
      protocol: "TCP",
      port: 443,
      count: 5,
      version: 0,
      loadScenario: (id) => set((s) => ({ ...fromScenario(id), version: s.version + 1 })),
      addNode: (type, x, y) => {
        const id = uid(type);
        const count = get().topology.nodes.filter((n) => n.type === type).length;
        const node: NetNode = { id, name: `${NAMES[type]} ${count + 1}`, type, address: addressFor(type, count + 7), x, y, ...NODE_DEFAULTS[type] };
        set((s) => ({ topology: { ...s.topology, nodes: [...s.topology.nodes, node] }, version: s.version + 1, scenarioId: "custom" }));
        return id;
      },
      updateNode: (id, patch) =>
        set((s) => ({ topology: { ...s.topology, nodes: s.topology.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }, version: s.version + 1 })),
      moveNodes: (moves) =>
        set((s) => {
          const m = new Map(moves.map((x) => [x.id, x]));
          return { topology: { ...s.topology, nodes: s.topology.nodes.map((n) => (m.has(n.id) ? { ...n, x: m.get(n.id)!.x, y: m.get(n.id)!.y } : n)) } };
        }),
      removeNodes: (ids) =>
        set((s) => {
          const del = new Set(ids);
          return {
            topology: { nodes: s.topology.nodes.filter((n) => !del.has(n.id)), links: s.topology.links.filter((l) => !del.has(l.source) && !del.has(l.target)) },
            source: s.source && del.has(s.source) ? null : s.source,
            destination: s.destination && del.has(s.destination) ? null : s.destination,
            version: s.version + 1,
            scenarioId: "custom",
          };
        }),
      connect: (a, b) =>
        set((s) => {
          if (a === b) return s;
          if (s.topology.links.some((l) => (l.source === a && l.target === b) || (l.source === b && l.target === a))) return s;
          return { topology: { ...s.topology, links: [...s.topology.links, defaultLink(uid("link"), a, b)] }, version: s.version + 1, scenarioId: "custom" };
        }),
      updateLink: (id, patch) =>
        set((s) => ({ topology: { ...s.topology, links: s.topology.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) }, version: s.version + 1 })),
      removeLinks: (ids) =>
        set((s) => {
          const del = new Set(ids);
          return { topology: { ...s.topology, links: s.topology.links.filter((l) => !del.has(l.id)) }, version: s.version + 1, scenarioId: "custom" };
        }),
      setRules: (rules) => set({ rules }),
      setSeed: (seed) => set({ seed }),
      setEndpoints: (patch) => set(patch),
      setTraffic: (patch) => set(patch),
    }),
    {
      name: "ii-playground",
      skipHydration: true,
      version: 1,
      partialize: (s) => ({
        scenarioId: s.scenarioId,
        topology: s.topology,
        rules: s.rules,
        seed: s.seed,
        source: s.source,
        destination: s.destination,
        protocol: s.protocol,
        port: s.port,
        count: s.count,
      }),
    },
  ),
);
