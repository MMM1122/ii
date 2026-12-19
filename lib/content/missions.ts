/**
 * Guided Playground missions. Each goal is checked against the live
 * simulation state, so a mission completes only when the learner actually
 * produces the behaviour. Generated pedagogical examples.
 */
import { l, type L } from "../i18n/plain";
import type { Topology } from "../engine/graph";
import { deliveryKey, type NodeStats, type SimTotals } from "../engine/packetSim";

export interface MissionContext {
  totals: SimTotals;
  topology: Topology;
  route: { reachable: boolean; path: string[]; cost: number } | null;
  source: string | null;
  destination: string | null;
  port: number;
  nodeStats: (id: string) => NodeStats | undefined;
}

export interface Mission {
  id: string;
  scenario: string;
  title: L;
  goal: L;
  hints: L[];
  /** What the learner just observed, shown on completion. */
  explain: L;
  topic: string;
  check: (c: MissionContext) => boolean;
  /** Optional numeric progress towards the goal. */
  progress?: (c: MissionContext) => { value: number; target: number };
}

const hasNode = (c: MissionContext, id: string) => c.topology.nodes.some((n) => n.id === id);

export const MISSIONS: Mission[] = [
  {
    id: "first-delivery",
    scenario: "client-server",
    title: l("First delivery", "第一次送达"),
    goal: l("Deliver 5 packets from the client to the server.", "把 5 个数据包从客户端送到服务器。"),
    hints: [
      l("Source and destination are already set. Press Send, then Run or Step.", "源和目的地已经设置好。点击发送，然后运行或单步执行。"),
      l("Watch the event log: generated → enqueued → forwarded → delivered.", "观察事件日志：生成 → 入队 → 转发 → 送达。"),
    ],
    explain: l("Each packet was queued and forwarded hop by hop. Its delay is the sum of processing, queueing, transmission and propagation at every hop.", "每个数据包都被逐跳排队和转发。它的时延是每一跳处理、排队、传输与传播时延之和。"),
    topic: "packet-switching",
    check: (c) => c.totals.delivered >= 5,
    progress: (c) => ({ value: Math.min(5, c.totals.delivered), target: 5 }),
  },
  {
    id: "detour",
    scenario: "multi-router",
    title: l("Force a detour", "强制绕行"),
    goal: l("Make traffic from Host A to Server B pass through R5, without deleting any link, and deliver a packet on that path.", "在不删除任何链路的前提下，让 Host A 到 Server B 的流量经过 R5，并沿该路径送达一个数据包。"),
    hints: [
      l("The cheapest path is A → R1 → R2 → R4 → R6 → B. Click a link on it to edit it.", "当前最低代价路径是 A → R1 → R2 → R4 → R6 → B。点击其中一条链路进行编辑。"),
      l("Raise a link's routing cost, or switch it off, until the current-route line shows R5.", "提高某条链路的路由代价或将其关闭，直到“当前路由”显示经过 R5。"),
    ],
    explain: l("Routers recomputed least-cost paths from link costs, not hop counts. Operators steer traffic exactly this way, by adjusting link metrics.", "路由器根据链路代价（而不是跳数）重新计算了最低代价路径。运营者正是通过调整链路度量来引导流量的。"),
    topic: "routing-algorithms",
    check: (c) => hasNode(c, "r5") && c.topology.links.length >= 10 && !!c.route?.reachable && c.route.path.includes("r5") && (c.nodeStats("r5")?.sent ?? 0) >= 1 && c.totals.delivered >= 1,
  },
  {
    id: "no-route",
    scenario: "failure",
    title: l("Cut the network", "切断网络"),
    goal: l("Make the server unreachable, then send a packet and watch it be dropped with 'no route'.", "让服务器不可达，然后发送一个数据包，观察它因“无路由”被丢弃。"),
    hints: [
      l("The RB–RD link is already down. Find the remaining path to the server.", "RB–RD 链路已经断开。找出通往服务器的剩余路径。"),
      l("Select the RC–RD link and switch it off, then send.", "选择 RC–RD 链路并将其关闭，然后发送。"),
    ],
    explain: l("With no path left, the first router had no forwarding entry and discarded the packet. IP does not hold packets until a path appears; recovery is up to the endpoints.", "没有剩余路径时，第一个路由器没有转发表项，于是丢弃了数据包。IP 不会把数据包保存到路径出现为止；恢复由端点负责。"),
    topic: "forwarding",
    check: (c) => !!c.source && !!c.destination && c.route?.reachable === false && c.totals.dropsByReason["no-route"] >= 1,
  },
  {
    id: "overflow",
    scenario: "congested",
    title: l("Overflow a queue", "让队列溢出"),
    goal: l("Get at least 5 packets dropped because a router's queue was full.", "让至少 5 个数据包因为路由器队列已满而被丢弃。"),
    hints: [
      l("The bottleneck serves 20 packets/s with a 6-packet buffer.", "瓶颈路由器每秒处理 20 个包，缓冲区只有 6 个包。"),
      l("Send a burst of 40 packets and run the simulation.", "发送 40 个数据包的突发流量并运行模拟。"),
    ],
    explain: l("Arrivals briefly exceeded the service rate, the finite buffer filled, and the router tail-dropped the excess. This is congestion loss, not a faulty link.", "到达速率短时间内超过了服务速率，有限的缓冲区被填满，路由器丢弃了多出的数据包。这是拥塞丢包，而不是链路故障。"),
    topic: "performance",
    check: (c) => c.totals.dropsByReason["queue-full"] >= 5,
    progress: (c) => ({ value: Math.min(5, c.totals.dropsByReason["queue-full"]), target: 5 }),
  },
  {
    id: "absorb",
    scenario: "congested",
    title: l("Absorb the burst", "吸收突发流量"),
    goal: l("Deliver a burst of 40 packets with zero queue drops. Press Reset first so the counters start at zero.", "在零队列丢包的情况下送达 40 个数据包的突发流量。先点击重置，让计数器从零开始。"),
    hints: [
      l("Select the Bottleneck router and look at its service rate and queue capacity.", "选择瓶颈路由器，查看它的处理速率和队列容量。"),
      l("A bigger buffer absorbs the burst but adds delay; a faster router drains it. Either works here.", "更大的缓冲区能吸收突发但会增加时延；更快的路由器能把它排空。在这里两种方法都可行。"),
    ],
    explain: l("You traded one resource for another. A larger buffer avoids loss at the cost of queueing delay (too much of it is 'bufferbloat'); a faster server costs capacity.", "你用一种资源换取了另一种。更大的缓冲区以排队时延为代价避免丢包（过多就是“缓冲膨胀”）；更快的服务器则需要更多容量。"),
    topic: "performance",
    check: (c) => c.totals.generated >= 40 && c.totals.delivered >= 40 && c.totals.dropsByReason["queue-full"] === 0,
    progress: (c) => ({ value: c.totals.dropsByReason["queue-full"] === 0 ? Math.min(40, c.totals.delivered) : 0, target: 40 }),
  },
  {
    id: "lossy",
    scenario: "client-server",
    title: l("Lose a packet on the wire", "在线路上丢包"),
    goal: l("Make one link lossy and get at least one packet lost in transit.", "让一条链路变得有损，并使至少一个数据包在传输中丢失。"),
    hints: [
      l("Click the Router–Server link and raise its packet loss probability.", "点击路由器–服务器链路，提高它的丢包概率。"),
      l("Send 20 packets. Reset with the same seed and send again: the same packets are lost, which is what makes experiments reproducible.", "发送 20 个数据包。用同一个种子重置后再发送：丢失的是同样的包，这正是实验可复现的原因。"),
    ],
    explain: l("Loss on a link is random but seeded, so a run can be replayed exactly. Delivery stays 'best effort': nothing below the transport layer retransmits.", "链路丢包是随机的，但使用了种子，因此一次运行可以被精确重放。交付仍是“尽力而为”：传输层以下没有任何重传。"),
    topic: "rdt",
    check: (c) => c.totals.dropsByReason["link-loss"] >= 1,
  },
  {
    id: "firewall",
    scenario: "protected",
    title: l("Allowed and blocked", "允许与阻止"),
    goal: l("Get one packet blocked by the firewall and one packet delivered to the web server.", "让一个数据包被防火墙阻止，并让一个数据包送达 Web 服务器。"),
    hints: [
      l("TCP/443 to the web server is allowed. Send it first.", "发往 Web 服务器的 TCP/443 是允许的，先发送它。"),
      l("Change the port to 5432, or the destination to the database, and send again.", "把端口改为 5432，或把目的地改为数据库，然后再次发送。"),
    ],
    explain: l("The firewall checked each packet against its rules from the top and applied the first match; anything unmatched hit the default deny.", "防火墙从上到下依次用规则检查每个数据包，并应用第一条匹配的规则；任何未匹配的流量都会命中默认拒绝。"),
    topic: "firewalls",
    check: (c) => c.totals.dropsByReason.firewall >= 1 && (c.nodeStats("web")?.delivered ?? 0) >= 1,
  },
  {
    id: "open-db",
    scenario: "protected",
    title: l("Open a hole, carefully", "谨慎地开一个口"),
    goal: l("Let a TCP/5432 packet from the outside host reach the database by changing the firewall rules.", "通过修改防火墙规则，让来自外部主机的 TCP/5432 数据包到达数据库。"),
    hints: [
      l("Select the firewall node to edit its rules.", "选择防火墙节点以编辑其规则。"),
      l("Rules are first-match: an allow for TCP/5432 must sit above the deny, or replace it.", "规则按首条匹配：TCP/5432 的允许规则必须位于拒绝规则之上，或者替换它。"),
    ],
    explain: l("It worked, and that is the trade-off: every allow rule widens the attack surface. In practice you would restrict the source as well as the port.", "这样做成功了，而这正是权衡所在：每条允许规则都会扩大攻击面。实际中你还应限制来源，而不仅是端口。"),
    topic: "firewalls",
    check: (c) => (c.totals.deliveredBy[deliveryKey("db", "TCP", 5432)] ?? 0) >= 1,
  },
];

export const MISSION_BY_ID: Record<string, Mission> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const missionKey = (id: string) => `mission:${id}`;
