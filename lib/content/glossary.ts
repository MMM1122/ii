/**
 * Bilingual glossary. Every roadmap topic contributes its own entry (term,
 * titles and mental model); the extra entries below cover vocabulary used
 * across the labs. Derived explanations written for this site.
 */
import { l, type L } from "../i18n/plain";
import { TOPICS } from "./curriculum";

export interface GlossaryEntry {
  id: string;
  term: string;
  en: string;
  zh: string;
  definition: L;
  /** Roadmap topic for a "learn more" link. */
  topic?: string;
  href?: string;
}

const EXTRA: GlossaryEntry[] = [
  { id: "rtt", term: "RTT", en: "Round-trip time", zh: "往返时间", topic: "performance", definition: l("Time for a message to reach the other end and for the reply to come back. Handshakes cost whole RTTs.", "消息到达对端再收到回复所需的时间。握手的代价以整数个 RTT 计。") },
  { id: "bandwidth", term: "Bandwidth", en: "Bandwidth (link rate)", zh: "带宽（链路速率）", topic: "performance", definition: l("How many bits per second a link can put on the wire. It sets transmission delay (L/R), not propagation delay.", "链路每秒能发送的比特数。它决定传输时延（L/R），而不是传播时延。") },
  { id: "throughput", term: "Throughput", en: "Throughput", zh: "吞吐量", topic: "performance", definition: l("The rate at which data actually arrives end to end, limited by the bottleneck link and by protocol windows.", "端到端实际到达数据的速率，受瓶颈链路和协议窗口的限制。") },
  { id: "latency", term: "Latency", en: "Latency (delay)", zh: "时延", topic: "performance", definition: l("Time from sending to arrival: processing + queueing + transmission + propagation at every hop.", "从发送到到达的时间：每一跳的处理 + 排队 + 传输 + 传播时延。") },
  { id: "bdp", term: "BDP", en: "Bandwidth–delay product", zh: "带宽时延积", topic: "flow-control", href: "/math-lab?lab=tcp-cc", definition: l("Bandwidth × RTT: how much data must be in flight to keep a path full.", "带宽 × RTT：要填满一条路径需要在途的数据量。") },
  { id: "utilization", term: "Utilization (ρ)", en: "Utilization", zh: "利用率", topic: "performance", href: "/math-lab?lab=congestion", definition: l("Arrival rate ÷ service rate. Queues grow without bound when ρ > 1 and delay climbs steeply as ρ approaches 1.", "到达率 ÷ 服务率。ρ > 1 时队列无限增长；ρ 接近 1 时时延急剧上升。") },
  { id: "bufferbloat", term: "Bufferbloat", en: "Bufferbloat", zh: "缓冲膨胀", topic: "performance", definition: l("Excessive delay caused by oversized buffers that stay full instead of dropping packets early.", "过大的缓冲区一直保持满载、不及早丢包而导致的过高时延。") },
  { id: "mtu", term: "MTU", en: "Maximum transmission unit", zh: "最大传输单元", topic: "ethernet", definition: l("The largest packet a link can carry in one frame; 1500 bytes of payload on classic Ethernet.", "一条链路在一帧中能承载的最大数据包；传统以太网的载荷为 1500 字节。") },
  { id: "mss", term: "MSS", en: "Maximum segment size", zh: "最大报文段长度", topic: "tcp", definition: l("The largest TCP payload in one segment, usually the MTU minus IP and TCP headers. Windows are often counted in MSS.", "单个 TCP 报文段的最大载荷，通常为 MTU 减去 IP 和 TCP 首部。窗口常以 MSS 为单位计数。") },
  { id: "syn", term: "SYN / ACK", en: "Synchronize / acknowledge flags", zh: "同步 / 确认标志", topic: "tcp", href: "/journey", definition: l("TCP flags used to open a connection (SYN) and to confirm the next byte expected (ACK).", "TCP 中用于建立连接（SYN）和确认期望的下一个字节（ACK）的标志位。") },
  { id: "seq", term: "Sequence number", en: "Sequence number", zh: "序列号", topic: "rdt", href: "/math-lab?lab=reliability", definition: l("Numbers each byte (TCP) or packet so the receiver can reorder, detect gaps and discard duplicates.", "为每个字节（TCP）或数据包编号，使接收方能重排、发现缺口并丢弃重复。") },
  { id: "timeout", term: "RTO", en: "Retransmission timeout", zh: "重传超时", topic: "rdt", definition: l("How long a sender waits for an ACK before resending. It is estimated from measured RTTs.", "发送方在重传前等待 ACK 的时长，根据测得的 RTT 估算。") },
  { id: "cwnd", term: "cwnd", en: "Congestion window", zh: "拥塞窗口", topic: "congestion-control", href: "/math-lab?lab=tcp-cc", definition: l("The sender's own limit on data in flight, grown while the network seems fine and cut after loss.", "发送方对在途数据的自我限制：网络正常时增长，丢包后减小。") },
  { id: "rwnd", term: "rwnd", en: "Receive window", zh: "接收窗口", topic: "flow-control", definition: l("Free buffer space the receiver advertises. The sender may have at most min(cwnd, rwnd) in flight.", "接收方通告的空闲缓冲区。发送方在途数据不得超过 min(cwnd, rwnd)。") },
  { id: "ssthresh", term: "ssthresh", en: "Slow-start threshold", zh: "慢启动阈值", topic: "congestion-control", definition: l("Below it cwnd doubles each RTT (slow start); above it cwnd grows by about one MSS per RTT.", "低于它时 cwnd 每个 RTT 翻倍（慢启动）；高于它时每个 RTT 约增加一个 MSS。") },
  { id: "aimd", term: "AIMD", en: "Additive increase, multiplicative decrease", zh: "加性增、乘性减", topic: "congestion-control", definition: l("Grow the window slowly, halve it on loss. Competing AIMD flows converge towards a fair share.", "缓慢增大窗口，丢包时减半。相互竞争的 AIMD 流会趋向公平份额。") },
  { id: "ttl", term: "TTL", en: "Time to live (hop limit)", zh: "生存时间（跳数限制）", topic: "forwarding", definition: l("A counter in the IP header decremented by each router; at zero the packet is discarded, which ends routing loops.", "IP 首部中的计数器，每个路由器减 1；为 0 时丢弃数据包，从而终止路由环路。") },
  { id: "lpm", term: "Longest-prefix match", en: "Longest-prefix match", zh: "最长前缀匹配", topic: "forwarding", definition: l("Routers forward using the most specific table entry that matches the destination address.", "路由器使用与目的地址匹配的最具体表项进行转发。") },
  { id: "cidr", term: "CIDR", en: "Classless inter-domain routing", zh: "无类别域间路由", topic: "subnetting", definition: l("Writing networks as address/prefix-length, such as 192.168.10.64/26.", "把网络写成 地址/前缀长度 的形式，例如 192.168.10.64/26。") },
  { id: "gateway", term: "Default gateway", en: "Default gateway", zh: "默认网关", topic: "subnetting", definition: l("The router a host sends to when the destination is outside its own subnet.", "目的地不在本子网时，主机把数据发给的那个路由器。") },
  { id: "nat", term: "NAT", en: "Network address translation", zh: "网络地址转换", topic: "ip-addressing", definition: l("A router rewrites private source addresses and ports to its public one, so many devices share one address.", "路由器把私有源地址和端口改写为自己的公网地址，让多台设备共享一个地址。") },
  { id: "bgp", term: "BGP", en: "Border Gateway Protocol", zh: "边界网关协议", topic: "routing", definition: l("Routing between independent networks, chosen by policy as much as by path length.", "独立网络之间的路由，选路既看路径长度也看策略。") },
  { id: "ospf", term: "OSPF", en: "Open Shortest Path First", zh: "开放最短路径优先", topic: "routing-algorithms", href: "/math-lab?lab=routing", definition: l("A link-state protocol that floods the topology and runs Dijkstra inside one network.", "一种链路状态协议：在单个网络内泛洪拓扑信息并运行 Dijkstra。") },
  { id: "fcs", term: "FCS / CRC", en: "Frame check sequence", zh: "帧校验序列", topic: "error-detection", href: "/protocols", definition: l("A CRC-32 at the end of each Ethernet frame. Corrupted frames are detected and dropped, not repaired.", "每个以太网帧末尾的 CRC-32。损坏的帧会被检测并丢弃，而不是修复。") },
  { id: "broadcast", term: "Broadcast", en: "Broadcast address", zh: "广播地址", topic: "arp", definition: l("ff:ff:ff:ff:ff:ff at the link layer: every host on the link receives the frame. ARP requests use it.", "链路层的 ff:ff:ff:ff:ff:ff：链路上的每台主机都会收到该帧。ARP 请求使用它。") },
  { id: "sni", term: "SNI", en: "Server Name Indication", zh: "服务器名称指示", topic: "tls", href: "/security-lab?exp=confidentiality", definition: l("The hostname a client sends in the TLS ClientHello, normally visible to on-path observers.", "客户端在 TLS ClientHello 中发送的主机名，通常对路径上的观察者可见。") },
  { id: "ech", term: "ECH", en: "Encrypted Client Hello", zh: "加密 ClientHello", topic: "privacy", definition: l("A TLS extension that encrypts the ClientHello, hiding the SNI from observers.", "一种 TLS 扩展，对 ClientHello 加密，向观察者隐藏 SNI。") },
  { id: "certificate", term: "Certificate", en: "X.509 certificate", zh: "X.509 证书", topic: "authentication", href: "/security-lab?exp=authentication", definition: l("A signed statement binding a public key to names; trusted when its chain ends at a trusted authority.", "把公钥绑定到名称的签名声明；当证书链终止于受信任的机构时才被信任。") },
  { id: "dh", term: "Diffie–Hellman", en: "Diffie–Hellman key exchange", zh: "Diffie–Hellman 密钥交换", topic: "tls", href: "/advanced?lab=crypto", definition: l("Two parties agree a shared secret over a public channel. Without authentication it is open to a man-in-the-middle.", "双方通过公开信道协商出共享密钥。没有认证时容易遭受中间人攻击。") },
  { id: "hash", term: "Hash function", en: "Cryptographic hash", zh: "密码学哈希", topic: "cia", href: "/advanced?lab=crypto", definition: l("Maps any input to a fixed-size digest; a one-bit change flips about half the output bits.", "把任意输入映射为固定长度的摘要；改变一个比特会使约一半输出比特翻转。") },
  { id: "nonce", term: "Nonce", en: "Number used once", zh: "一次性随机数", topic: "encryption", href: "/advanced?lab=crypto", definition: l("A value that must never repeat under the same key; reusing it can expose plaintext.", "在同一密钥下绝不能重复的值；重复使用可能暴露明文。") },
  { id: "mitm", term: "MITM", en: "Man-in-the-middle (on-path attacker)", zh: "中间人（路径上攻击者）", topic: "threat-models", definition: l("An attacker who can read, change and inject traffic between two parties.", "能够在双方之间读取、修改和注入流量的攻击者。") },
  { id: "least-privilege", term: "Least privilege", en: "Principle of least privilege", zh: "最小权限原则", topic: "authorization", href: "/advanced?lab=agent", definition: l("Give each user, program or agent only the permissions its task needs.", "只给每个用户、程序或智能体完成任务所需的权限。") },
  { id: "default-deny", term: "Default deny", en: "Default deny", zh: "默认拒绝", topic: "firewalls", href: "/security-lab?exp=firewall", definition: l("Anything not explicitly allowed is blocked.", "凡未被明确允许的，一律阻止。") },
  { id: "precision-recall", term: "Precision / recall", en: "Precision and recall", zh: "精确率与召回率", topic: "threat-models", href: "/security-lab?exp=anomaly", definition: l("Precision: share of alerts that are real. Recall: share of real attacks that raise an alert.", "精确率：告警中真实攻击的比例。召回率：真实攻击中触发告警的比例。") },
  { id: "quorum", term: "Quorum", en: "Quorum (majority)", zh: "法定多数", topic: "distributed-systems", href: "/advanced?lab=distributed", definition: l("A majority of servers. Raft needs one to elect a leader or commit, so two partitions can never both decide.", "多数派服务器。Raft 选举领导者或提交都需要多数派，因此两个分区不可能同时做出决定。") },
  { id: "fingerprinting", term: "Traffic fingerprinting", en: "Website fingerprinting", zh: "流量指纹识别", topic: "privacy", href: "/advanced?lab=privacy", definition: l("Guessing which page was loaded from encrypted traffic's sizes and timing.", "根据加密流量的大小和时间推测加载的是哪个页面。") },
];

export const GLOSSARY: GlossaryEntry[] = [
  ...TOPICS.map((tp) => ({ id: `topic-${tp.id}`, term: tp.term, en: tp.title.en, zh: tp.title.zh, definition: tp.lesson.mentalModel, topic: tp.id })),
  ...EXTRA,
].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));

/** Case-insensitive search across the term, both names and both definitions. */
export function searchGlossary(query: string, entries: GlossaryEntry[] = GLOSSARY): GlossaryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) => [e.term, e.en, e.zh, e.definition.en, e.definition.zh].some((s) => s.toLowerCase().includes(q)));
}
