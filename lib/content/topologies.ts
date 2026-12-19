/**
 * Ready-made topologies: the homepage "Living Internet" and the playground scenarios.
 * All addresses are fictional (RFC 1918 private ranges and RFC 5737 documentation ranges).
 */
import { defaultLink, NODE_DEFAULTS, type NetLink, type NetNode, type NodeType, type Topology } from "../engine/graph";
import type { FirewallRule } from "../security/firewall";
import { l, type L } from "../i18n/plain";

function n(id: string, name: string, type: NodeType, address: string, x: number, y: number, extra: Partial<NetNode> = {}): NetNode {
  return { id, name, type, address, x, y, ...NODE_DEFAULTS[type], ...extra };
}

let li = 0;
function link(a: string, b: string, latency: number, extra: Partial<NetLink> = {}): NetLink {
  li++;
  return defaultLink(`l${li}-${a}-${b}`, a, b, { latency, cost: Math.max(1, Math.round(latency / 10)), ...extra });
}

/* ---------------- Living Internet (normalized coordinates 0..1) ---------------- */

export function livingTopology(): Topology {
  li = 0;
  const nodes: NetNode[] = [
    n("c1", "Laptop", "client", "192.168.1.23", 0.06, 0.22),
    n("c2", "Phone", "client", "192.168.1.40", 0.03, 0.5),
    n("c3", "Desktop", "client", "192.168.7.12", 0.08, 0.8),
    n("c4", "Tablet", "client", "192.168.4.9", 0.18, 0.08),
    n("a1", "Access router A", "router", "10.0.1.1", 0.2, 0.32),
    n("a2", "Access router B", "router", "10.0.2.1", 0.2, 0.7),
    n("r1", "Core router 1", "router", "10.0.10.1", 0.38, 0.2),
    n("r2", "Core router 2", "router", "10.0.20.1", 0.42, 0.5),
    n("r3", "Core router 3", "router", "10.0.30.1", 0.36, 0.84),
    n("r4", "Core router 4", "router", "10.0.40.1", 0.6, 0.28),
    n("r5", "Core router 5", "router", "10.0.50.1", 0.6, 0.68),
    n("r6", "Exchange router", "router", "10.0.60.1", 0.76, 0.47),
    n("e1", "Edge router 1", "router", "10.0.70.1", 0.82, 0.2),
    n("e2", "Edge router 2", "router", "10.0.80.1", 0.84, 0.78),
    n("s1", "Web server", "server", "198.51.100.10", 0.97, 0.12),
    n("s2", "Video server", "server", "198.51.100.20", 0.98, 0.46),
    n("s3", "API server", "server", "198.51.100.30", 0.95, 0.88),
    n("d1", "DNS resolver", "dns", "192.0.2.53", 0.52, 0.05),
  ];
  const links: NetLink[] = [
    link("c1", "a1", 4), link("c2", "a1", 6), link("c4", "a1", 5), link("c2", "a2", 6), link("c3", "a2", 4),
    link("a1", "r1", 12), link("a1", "r2", 14), link("a2", "r2", 13), link("a2", "r3", 11),
    link("r1", "r2", 10), link("r2", "r3", 12), link("r1", "r4", 18), link("r2", "r4", 16), link("r2", "r5", 15), link("r3", "r5", 20),
    link("r4", "r5", 14), link("r4", "r6", 12), link("r5", "r6", 11), link("r4", "e1", 10), link("r6", "e1", 12), link("r6", "e2", 12), link("r5", "e2", 14),
    link("e1", "s1", 4), link("r6", "s2", 6), link("e2", "s3", 4), link("e1", "s2", 8),
    link("d1", "r1", 8), link("d1", "r4", 9),
  ];
  return { nodes, links };
}

export type LivingPreset = "normal" | "congestion" | "failure";

export function applyLivingPreset(base: Topology, preset: LivingPreset): Topology {
  const t: Topology = { nodes: base.nodes.map((x) => ({ ...x })), links: base.links.map((x) => ({ ...x })) };
  if (preset === "congestion") {
    // The exchange router becomes a bottleneck with a small buffer.
    const r = t.nodes.find((x) => x.id === "r6")!;
    r.serviceRate = 18;
    r.queueCapacity = 8;
    const r4 = t.nodes.find((x) => x.id === "r4")!;
    r4.serviceRate = 30;
  }
  if (preset === "failure") {
    // Core router 2 fails: every link touching it goes down.
    for (const lk of t.links) if (lk.source === "r2" || lk.target === "r2") lk.up = false;
  }
  return t;
}

export const LIVING_FAILED_NODE = "r2";

/* ---------------- Playground scenarios (pixel coordinates) ---------------- */

export interface Scenario {
  id: string;
  name: L;
  description: L;
  topology: Topology;
  source: string;
  destination: string;
  rules?: FirewallRule[];
  hint: L;
}

function scenarioClientServer(): Scenario {
  li = 0;
  return {
    id: "client-server",
    name: l("Client–Server Communication", "客户端–服务器通信"),
    description: l("One client, one router, one server. The smallest useful network.", "一个客户端、一个路由器、一个服务器：最小可用网络。"),
    topology: {
      nodes: [n("client", "Client", "client", "192.168.1.10", 60, 200), n("router", "Router", "router", "10.0.0.1", 320, 200), n("server", "Server", "server", "198.51.100.10", 580, 200)],
      links: [link("client", "router", 20), link("router", "server", 30)],
    },
    source: "client",
    destination: "server",
    hint: l("Send 5 packets and step through the event log. Each hop adds processing, transmission and propagation delay.", "发送 5 个数据包并逐步查看事件日志。每一跳都会增加处理、传输和传播时延。"),
  };
}

function scenarioHome(): Scenario {
  li = 0;
  return {
    id: "home",
    name: l("Home Network", "家庭网络"),
    description: l("Devices share a switch behind a home router; a DNS resolver sits upstream.", "多台设备通过交换机连接家庭路由器，上游有 DNS 解析器。"),
    topology: {
      nodes: [
        n("laptop", "Laptop", "client", "192.168.1.23", 40, 80),
        n("phone", "Phone", "client", "192.168.1.40", 40, 220),
        n("tv", "Smart TV", "client", "192.168.1.55", 40, 360),
        n("sw", "Home switch", "switch", "L2 (no IP)", 230, 220),
        n("home", "Home router", "router", "192.168.1.1", 420, 220),
        n("isp", "ISP router", "router", "10.20.0.1", 610, 220),
        n("dns", "DNS resolver", "dns", "192.0.2.53", 800, 90),
        n("web", "Web server", "server", "198.51.100.10", 800, 350),
      ],
      links: [
        link("laptop", "sw", 1, { bandwidth: 100 }), link("phone", "sw", 2, { bandwidth: 50 }), link("tv", "sw", 1, { bandwidth: 100 }),
        link("sw", "home", 1, { bandwidth: 100 }), link("home", "isp", 15, { bandwidth: 20 }), link("isp", "dns", 10), link("isp", "web", 25),
      ],
    },
    source: "laptop",
    destination: "web",
    hint: l("Notice that the switch forwards inside the home, while the home router connects you to the wider Internet.", "注意：交换机在家庭内部转发，而家庭路由器把你连接到更大的互联网。"),
  };
}

function scenarioMultiRouter(): Scenario {
  li = 0;
  return {
    id: "multi-router",
    name: l("Multi-Router Internet", "多路由器互联网"),
    description: l("Several paths with different costs. Routing picks the cheapest path, not the shortest-looking one.", "多条代价不同的路径。路由选择的是代价最低的路径，而不是看起来最短的路径。"),
    topology: {
      nodes: [
        n("a", "Host A", "client", "192.168.1.10", 30, 220),
        n("r1", "R1", "router", "10.0.1.1", 200, 220),
        n("r2", "R2", "router", "10.0.2.1", 380, 80),
        n("r3", "R3", "router", "10.0.3.1", 380, 360),
        n("r4", "R4", "router", "10.0.4.1", 560, 80),
        n("r5", "R5", "router", "10.0.5.1", 560, 360),
        n("r6", "R6", "router", "10.0.6.1", 730, 220),
        n("b", "Server B", "server", "198.51.100.20", 900, 220),
      ],
      links: [
        link("a", "r1", 5),
        link("r1", "r2", 20, { cost: 2 }), link("r1", "r3", 10, { cost: 1 }),
        link("r2", "r4", 20, { cost: 2 }), link("r3", "r5", 40, { cost: 5 }),
        link("r2", "r3", 15, { cost: 2 }), link("r4", "r5", 15, { cost: 2 }),
        link("r4", "r6", 15, { cost: 1 }), link("r5", "r6", 10, { cost: 1 }),
        link("r6", "b", 5),
      ],
    },
    source: "a",
    destination: "b",
    hint: l("Click a link, raise its cost, or take it down, and watch the route change for the next packet.", "点击一条链路，提高其代价或将其断开，观察下一个数据包的路由如何变化。"),
  };
}

function scenarioCongested(): Scenario {
  li = 0;
  return {
    id: "congested",
    name: l("Congested Network", "拥塞网络"),
    description: l("Three senders share one slow bottleneck router with a small buffer.", "三个发送方共享一个缓冲区很小的慢速瓶颈路由器。"),
    topology: {
      nodes: [
        n("h1", "Sender 1", "client", "192.168.1.11", 40, 70),
        n("h2", "Sender 2", "client", "192.168.1.12", 40, 220),
        n("h3", "Sender 3", "client", "192.168.1.13", 40, 370),
        n("edge", "Edge router", "router", "10.0.0.1", 260, 220, { serviceRate: 200, queueCapacity: 30 }),
        n("bottle", "Bottleneck", "router", "10.0.9.1", 500, 220, { serviceRate: 20, queueCapacity: 6 }),
        n("srv", "Server", "server", "198.51.100.30", 760, 220),
      ],
      links: [
        link("h1", "edge", 5, { bandwidth: 100 }), link("h2", "edge", 5, { bandwidth: 100 }), link("h3", "edge", 5, { bandwidth: 100 }),
        link("edge", "bottle", 10, { bandwidth: 100 }), link("bottle", "srv", 20, { bandwidth: 2 }),
      ],
    },
    source: "h1",
    destination: "srv",
    hint: l("Send a burst of 40 packets. The bottleneck queue fills, and packets beyond its capacity are dropped.", "发送 40 个数据包的突发流量。瓶颈队列会被填满，超出容量的数据包将被丢弃。"),
  };
}

function scenarioFailure(): Scenario {
  li = 0;
  return {
    id: "failure",
    name: l("Network Failure", "网络故障"),
    description: l("A ring of routers. One link is already down; take down a second and the server becomes unreachable.", "路由器组成一个环。一条链路已经断开；再断开一条，服务器将不可达。"),
    topology: {
      nodes: [
        n("pc", "Client", "client", "192.168.1.10", 40, 220),
        n("ra", "RA", "router", "10.0.1.1", 230, 220),
        n("rb", "RB", "router", "10.0.2.1", 440, 70),
        n("rc", "RC", "router", "10.0.3.1", 440, 370),
        n("rd", "RD", "router", "10.0.4.1", 650, 220),
        n("srv", "Server", "server", "198.51.100.40", 850, 220),
      ],
      links: [link("pc", "ra", 5), link("ra", "rb", 15), link("ra", "rc", 25, { cost: 3 }), link("rb", "rd", 15, { up: false }), link("rc", "rd", 25, { cost: 3 }), link("rd", "srv", 5)],
    },
    source: "pc",
    destination: "srv",
    hint: l("The direct path through RB is down, so traffic detours through RC. Disable the RC–RD link to see 'no route' drops.", "经过 RB 的直接路径已断开，流量绕行 RC。禁用 RC–RD 链路，观察“无路由”丢包。"),
  };
}

function scenarioProtected(): Scenario {
  li = 0;
  return {
    id: "protected",
    name: l("Protected Network", "受保护网络"),
    description: l("A firewall separates the outside from an internal web server and database.", "防火墙将外部网络与内部 Web 服务器和数据库隔开。"),
    topology: {
      nodes: [
        n("out", "Outside host", "client", "203.0.113.50", 40, 220),
        n("isp", "ISP router", "router", "10.99.0.1", 230, 220),
        n("fw", "Firewall", "firewall", "10.255.0.2", 430, 220),
        n("core", "Internal router", "router", "10.0.0.1", 620, 220),
        n("web", "Web server", "server", "10.0.0.10", 820, 100),
        n("db", "Database", "server", "10.0.0.20", 820, 340),
      ],
      links: [link("out", "isp", 15), link("isp", "fw", 5), link("fw", "core", 2), link("core", "web", 2), link("core", "db", 2)],
    },
    source: "out",
    destination: "web",
    rules: [
      { id: "p1", action: "allow", protocol: "TCP", port: 443, note: "HTTPS to web" },
      { id: "p2", action: "deny", protocol: "TCP", port: 5432, note: "No database from outside" },
    ],
    hint: l("Send TCP/443 (allowed) and TCP/5432 (denied). Anything without a matching rule is denied by default.", "发送 TCP/443（允许）和 TCP/5432（拒绝）。没有匹配规则的流量默认拒绝。"),
  };
}

export function playgroundScenarios(): Scenario[] {
  return [scenarioClientServer(), scenarioHome(), scenarioMultiRouter(), scenarioCongested(), scenarioFailure(), scenarioProtected()];
}
