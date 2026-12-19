/**
 * Original practice questions (generated pedagogical examples).
 * They are not drawn from any course's exams and do not imply any exam format.
 */
import { l, type L } from "../i18n/plain";
import { EXTRA_QUESTIONS } from "./questionsExtra";

export type Category = "conceptual" | "tracing" | "routing" | "encapsulation" | "numerical" | "diagnosis" | "security";

export const CATEGORY_LABEL: Record<Category, L> = {
  conceptual: l("Conceptual understanding", "概念理解"),
  tracing: l("Protocol tracing", "协议追踪"),
  routing: l("Graph routing", "图路由"),
  encapsulation: l("Packet encapsulation", "数据包封装"),
  numerical: l("Numerical calculation", "数值计算"),
  diagnosis: l("Failure diagnosis", "故障诊断"),
  security: l("Security reasoning", "安全推理"),
};

interface Base {
  id: string;
  category: Category;
  prompt: L;
  explanation: L;
  misconception: L;
  topic: string;
  sim: { href: string; label: L };
  /** Asks the learner to predict a simulation outcome. */
  predict?: boolean;
}
export interface MCQuestion extends Base {
  kind: "mc";
  options: L[];
  answer: number;
}
export interface NumQuestion extends Base {
  kind: "num";
  answer: number;
  tolerance: number;
  unit: L;
}
export type Question = MCQuestion | NumQuestion;

const SIM = {
  queue: { href: "/math-lab?lab=congestion", label: l("Network Congestion Lab", "网络拥塞实验") },
  dijkstra: { href: "/math-lab?lab=routing", label: l("Dijkstra Routing Lab", "Dijkstra 路由实验") },
  loss: { href: "/math-lab?lab=loss", label: l("Packet Loss Lab", "丢包概率实验") },
  tcp: { href: "/math-lab?lab=reliability", label: l("TCP Reliability Lab", "TCP 可靠性实验") },
  play: { href: "/playground", label: l("Network Playground", "网络实验场") },
  journey: { href: "/journey", label: l("Packet Journey", "数据包旅程") },
  anatomy: { href: "/protocols", label: l("Protocol Anatomy", "协议解剖") },
  conf: { href: "/security-lab?exp=confidentiality", label: l("Confidentiality Experiment", "机密性实验") },
  auth: { href: "/security-lab?exp=authentication", label: l("Authentication Experiment", "身份认证实验") },
  fw: { href: "/security-lab?exp=firewall", label: l("Firewall Lab", "防火墙实验") },
  avail: { href: "/security-lab?exp=availability", label: l("Availability Experiment", "可用性实验") },
  anomaly: { href: "/security-lab?exp=anomaly", label: l("Anomaly Detection Lab", "异常检测实验") },
};

const CORE_QUESTIONS: Question[] = [
  // ---------- Numerical / predict ----------
  {
    id: "q-queue-growth", kind: "mc", category: "numerical", predict: true, topic: "performance", sim: SIM.queue,
    prompt: l("A router receives 15 packets per second but processes only 10 packets per second. What happens to the queue if the rates persist?", "一台路由器每秒接收 15 个数据包，但每秒只能处理 10 个。如果速率保持不变，队列会怎样？"),
    options: [l("It stabilises at about 5 packets", "稳定在约 5 个包"), l("It grows by about 5 packets per second until the buffer is full, then packets are dropped", "每秒增长约 5 个包，直到缓冲区满，然后开始丢包"), l("It stays empty because the router speeds up", "保持为空，因为路由器会加速"), l("It oscillates around 10 packets", "在 10 个包左右振荡")],
    answer: 1,
    explanation: l("Net inflow is 15 − 10 = 5 packets/s. With ρ = 1.5 > 1 there is no steady state: the queue grows linearly until the finite buffer fills, after which about 5 packets/s are dropped.", "净流入为 15 − 10 = 5 包/秒。ρ = 1.5 > 1 时不存在稳态：队列线性增长直到有限缓冲区被填满，此后每秒约有 5 个包被丢弃。"),
    misconception: l("Assuming queues always settle at some equilibrium. They only do when the arrival rate is below the service rate.", "以为队列总会稳定在某个平衡点。只有当到达率低于服务率时才会如此。"),
  },
  {
    id: "q-tx-delay", kind: "num", category: "numerical", topic: "performance", sim: SIM.play,
    prompt: l("How long (in milliseconds) does it take to transmit a 1500-byte packet onto a 10 Mb/s link? (Transmission delay only.)", "把一个 1500 字节的数据包发送到 10 Mb/s 链路上需要多少毫秒？（仅传输时延）"),
    answer: 1.2, tolerance: 0.01, unit: l("ms", "毫秒"),
    explanation: l("L/R = (1500 × 8 bits) / (10 × 10⁶ b/s) = 12,000 / 10,000,000 s = 1.2 ms.", "L/R = (1500 × 8 比特) / (10 × 10⁶ 比特/秒) = 12,000 / 10,000,000 秒 = 1.2 毫秒。"),
    misconception: l("Forgetting to convert bytes to bits (giving 0.15 ms), or confusing transmission delay with propagation delay.", "忘记把字节换算成比特（得到 0.15 毫秒），或混淆传输时延与传播时延。"),
  },
  {
    id: "q-prop-delay", kind: "num", category: "numerical", topic: "performance", sim: SIM.play,
    prompt: l("A fibre link is 2,000 km long and signals travel at 2 × 10⁸ m/s. What is the propagation delay in milliseconds?", "一条光纤长 2,000 公里，信号传播速度为 2 × 10⁸ 米/秒。传播时延是多少毫秒？"),
    answer: 10, tolerance: 0.01, unit: l("ms", "毫秒"),
    explanation: l("d/s = 2 × 10⁶ m / 2 × 10⁸ m/s = 0.01 s = 10 ms. Notice it does not depend on packet size or link rate.", "d/s = 2 × 10⁶ 米 / 2 × 10⁸ 米/秒 = 0.01 秒 = 10 毫秒。注意它与包长和链路速率无关。"),
    misconception: l("Believing a faster (higher-bandwidth) link reduces propagation delay. Bandwidth affects transmission delay only.", "认为更快（更高带宽）的链路能减少传播时延。带宽只影响传输时延。"),
  },
  {
    id: "q-utilization", kind: "num", category: "numerical", topic: "performance", sim: SIM.queue,
    prompt: l("Packets arrive at 8 per second and the router can serve 10 per second. What is the utilization ρ? (Answer as a decimal.)", "数据包以每秒 8 个到达，路由器每秒可处理 10 个。利用率 ρ 是多少？（以小数作答）"),
    answer: 0.8, tolerance: 0.001, unit: l("", ""),
    explanation: l("ρ = λ/μ = 8/10 = 0.8. The server is busy about 80% of the time; queueing delay is noticeable but bounded.", "ρ = λ/μ = 8/10 = 0.8。服务器约 80% 的时间处于忙碌状态；排队时延明显但有界。"),
    misconception: l("Thinking 80% utilization means no queueing at all. Random arrivals still create queues well before ρ reaches 1.", "认为 80% 利用率意味着完全没有排队。随机到达在 ρ 达到 1 之前很久就会产生队列。"),
  },
  {
    id: "q-expected-attempts", kind: "num", category: "numerical", topic: "rdt", sim: SIM.loss,
    prompt: l("Each transmission is lost independently with probability 0.5 and the sender retransmits until success. What is the expected number of transmissions per packet?", "每次传输以 0.5 的概率独立丢失，发送方重传直到成功。每个包的期望传输次数是多少？"),
    answer: 2, tolerance: 0.001, unit: l("transmissions", "次"),
    explanation: l("Attempts are geometric with success probability 1 − p = 0.5, so the mean is 1/(1 − p) = 2.", "尝试次数服从成功概率 1 − p = 0.5 的几何分布，均值为 1/(1 − p) = 2。"),
    misconception: l("Answering 1.5 by adding p to one attempt; retransmissions can themselves be lost.", "用 1 + p 得到 1.5；但重传本身也可能丢失。"),
  },
  {
    id: "q-expected-loss", kind: "num", category: "numerical", predict: true, topic: "rdt", sim: SIM.loss,
    prompt: l("You send 400 packets over a link with loss probability 0.1. How many first-attempt losses do you expect?", "你通过丢包概率为 0.1 的链路发送 400 个包。期望有多少个首次传输丢失？"),
    answer: 40, tolerance: 0.5, unit: l("packets", "个包"),
    explanation: l("Expected value = n·p = 400 × 0.1 = 40. A single run will usually be close to 40 but rarely exactly 40 — try it in the Loss lab with different seeds.", "期望值 = n·p = 400 × 0.1 = 40。单次运行通常接近 40，但很少恰好是 40——在丢包实验中换几个种子试试。"),
    misconception: l("Expecting every experiment to show exactly the expected value. Expectation describes the average over many runs.", "期望每次实验都恰好得到期望值。期望描述的是多次运行的平均。"),
  },
  {
    id: "q-subnet-hosts", kind: "num", category: "numerical", topic: "subnetting", sim: SIM.play,
    prompt: l("How many usable host addresses does an IPv4 /26 subnet have?", "一个 IPv4 /26 子网有多少个可用主机地址？"),
    answer: 62, tolerance: 0, unit: l("hosts", "个主机"),
    explanation: l("32 − 26 = 6 host bits → 2⁶ = 64 addresses, minus the network and broadcast addresses = 62.", "32 − 26 = 6 个主机位 → 2⁶ = 64 个地址，减去网络地址和广播地址 = 62。"),
    misconception: l("Forgetting to subtract the network and broadcast addresses (answering 64).", "忘记减去网络地址和广播地址（答 64）。"),
  },
  {
    id: "q-bdp", kind: "num", category: "numerical", topic: "flow-control", sim: SIM.tcp,
    prompt: l("A path has 100 Mb/s bandwidth and 40 ms round-trip time. How many kilobytes must be in flight to keep it full (bandwidth–delay product)?", "一条路径带宽为 100 Mb/s，往返时间为 40 毫秒。要填满它需要多少 KB 的数据在途（带宽时延积）？"),
    answer: 500, tolerance: 1, unit: l("KB (1 KB = 1000 B)", "KB（1 KB = 1000 字节）"),
    explanation: l("100 × 10⁶ b/s × 0.04 s = 4 × 10⁶ bits = 500,000 bytes = 500 KB. A smaller window leaves the pipe partly empty.", "100 × 10⁶ 比特/秒 × 0.04 秒 = 4 × 10⁶ 比特 = 500,000 字节 = 500 KB。更小的窗口会让管道部分空闲。"),
    misconception: l("Thinking throughput is set by bandwidth alone; with a fixed window, throughput ≤ window / RTT.", "认为吞吐量只由带宽决定；窗口固定时，吞吐量 ≤ 窗口 / RTT。"),
  },
  // ---------- Conceptual ----------
  {
    id: "q-packet-vs-circuit", kind: "mc", category: "conceptual", topic: "packet-switching", sim: SIM.queue,
    prompt: l("Why does packet switching usually support more bursty users than circuit switching on the same link?", "为什么在同一条链路上，分组交换通常能比电路交换支持更多突发型用户？"),
    options: [l("Packets are smaller than circuits", "分组比电路小"), l("Capacity is shared on demand, so idle users consume nothing", "容量按需共享，空闲用户不占用任何资源"), l("Packet switching guarantees bandwidth to each user", "分组交换为每个用户保证带宽"), l("Routers compress the packets", "路由器会压缩分组")],
    answer: 1,
    explanation: l("Statistical multiplexing: because users are rarely all active at once, sharing capacity on demand lets many more users fit, at the cost of occasional queueing.", "统计复用：由于用户很少同时活跃，按需共享容量可以容纳多得多的用户，代价是偶尔的排队。"),
    misconception: l("Believing packet switching is 'faster'. It is more efficient for bursty traffic, but offers no guarantees.", "认为分组交换“更快”。它对突发流量更高效，但不提供保证。"),
  },
  {
    id: "q-forward-vs-route", kind: "mc", category: "conceptual", topic: "forwarding", sim: SIM.play,
    prompt: l("Which statement best distinguishes forwarding from routing?", "哪种说法最能区分转发与路由？"),
    options: [l("Forwarding is done by hosts; routing by routers", "转发由主机完成；路由由路由器完成"), l("Forwarding is a local per-packet table lookup; routing computes the tables network-wide", "转发是本地逐包查表；路由在全网范围内计算这些表"), l("They are two names for the same thing", "它们是同一事物的两个名称"), l("Routing happens at the link layer", "路由发生在链路层")],
    answer: 1,
    explanation: l("Forwarding (data plane) moves each packet from an input to an output using the table; routing (control plane) runs algorithms such as Dijkstra to fill that table.", "转发（数据平面）根据表把每个包从输入移到输出；路由（控制平面）运行 Dijkstra 等算法来填写该表。"),
    misconception: l("Using \"forwarding\" and \"routing\" interchangeably hides the difference in timescale: nanoseconds per packet versus seconds to converge.", "混用“转发”和“路由”这两个词会掩盖时间尺度上的差异：每个包纳秒级 vs 收敛需要秒级。"),
  },
  {
    id: "q-udp-dns", kind: "mc", category: "conceptual", topic: "udp", sim: SIM.anatomy,
    prompt: l("Why is UDP a reasonable choice for a typical DNS query?", "为什么 UDP 是典型 DNS 查询的合理选择？"),
    options: [l("UDP guarantees delivery", "UDP 保证送达"), l("The exchange is one small request and reply; skipping a handshake saves a round trip, and the client can retry", "交换只是一个小请求和一个应答；省去握手节约一个往返，客户端可以重试"), l("UDP encrypts the query", "UDP 会加密查询"), l("TCP cannot carry DNS", "TCP 无法承载 DNS")],
    answer: 1,
    explanation: l("A three-way handshake would add a full RTT to a tiny exchange. If the datagram is lost, the resolver simply asks again. (DNS does use TCP for large responses.)", "三次握手会给很小的交换增加一个完整 RTT。如果数据报丢失，解析器只需再问一次。（DNS 在响应较大时确实会使用 TCP。）"),
    misconception: l("Thinking UDP is unreliable and therefore never appropriate; reliability can be handled by the application.", "认为 UDP 不可靠所以从不适用；可靠性可以由应用处理。"),
  },
  {
    id: "q-layer-router", kind: "mc", category: "conceptual", topic: "layering", sim: SIM.anatomy,
    prompt: l("Up to which layer does a typical IP router process a packet in transit?", "典型的 IP 路由器处理过境数据包时会处理到哪一层？"),
    options: [l("Physical only", "仅物理层"), l("Link only", "仅链路层"), l("Network layer", "网络层"), l("Application layer", "应用层")],
    answer: 2,
    explanation: l("A router receives the frame (link), reads the IP header (network) to choose the next hop, and builds a new frame. It does not need TCP or HTTP.", "路由器接收帧（链路层），读取 IP 首部（网络层）以选择下一跳，然后构造新帧。它不需要 TCP 或 HTTP。"),
    misconception: l("Assuming routers read ports or URLs. Plain routers don't; firewalls and load balancers may look deeper.", "以为路由器会读取端口或 URL。普通路由器不会；防火墙和负载均衡器可能会看得更深。"),
  },
  {
    id: "q-flow-vs-congestion", kind: "mc", category: "conceptual", topic: "congestion-control", sim: SIM.queue,
    prompt: l("Flow control protects ___; congestion control protects ___.", "流量控制保护 ___；拥塞控制保护 ___。"),
    options: [l("the network; the receiver", "网络；接收方"), l("the receiver; the network", "接收方；网络"), l("the sender; the receiver", "发送方；接收方"), l("both protect only the sender", "两者都只保护发送方")],
    answer: 1,
    explanation: l("Flow control (rwnd) stops a sender overrunning the receiver's buffer. Congestion control (cwnd) stops senders collectively overrunning router queues.", "流量控制（rwnd）防止发送方淹没接收方缓冲区。拥塞控制（cwnd）防止所有发送方共同淹没路由器队列。"),
    misconception: l("Treating flow control and congestion control as the same mechanism because both limit how much a sender may transmit.", "因为两者都限制发送量，就把流量控制和拥塞控制当作同一机制。"),
  },
  {
    id: "q-dns-ttl", kind: "mc", category: "conceptual", topic: "dns", sim: SIM.journey,
    prompt: l("A site moves to a new IP address. Some users still reach the old address for a while. What is the most likely reason?", "某网站迁移到新的 IP 地址。一段时间内仍有部分用户访问旧地址。最可能的原因是什么？"),
    options: [l("Routers remember the old address", "路由器记住了旧地址"), l("Cached DNS answers have not yet reached their TTL", "缓存的 DNS 答案尚未到达 TTL"), l("TCP retransmits to the old address", "TCP 向旧地址重传"), l("The MAC address did not change", "MAC 地址没有改变")],
    answer: 1,
    explanation: l("Resolvers and clients may keep using a cached record until its TTL expires. Lowering the TTL before a move shortens this window.", "解析器和客户端会一直使用缓存记录直到其 TTL 过期。迁移前降低 TTL 可缩短这个时间窗口。"),
    misconception: l("Believing DNS changes are instantly global. DNS is a distributed cache, not a single live database.", "认为 DNS 变更会立即全局生效。DNS 是分布式缓存，而不是单一的实时数据库。"),
  },
  // ---------- Protocol tracing ----------
  {
    id: "q-handshake-order", kind: "mc", category: "tracing", topic: "tcp", sim: SIM.journey,
    prompt: l("Opening https://example.test with nothing cached, which order is correct?", "在没有任何缓存的情况下打开 https://example.test，以下哪个顺序正确？"),
    options: [l("TLS → DNS → TCP → HTTP", "TLS → DNS → TCP → HTTP"), l("DNS → TCP → TLS → HTTP", "DNS → TCP → TLS → HTTP"), l("TCP → DNS → HTTP → TLS", "TCP → DNS → HTTP → TLS"), l("DNS → TLS → TCP → HTTP", "DNS → TLS → TCP → HTTP")],
    answer: 1,
    explanation: l("You need an address (DNS) before connecting (TCP); TLS runs over the TCP connection; HTTP requests travel inside TLS.", "连接（TCP）之前需要地址（DNS）；TLS 运行在 TCP 连接之上；HTTP 请求在 TLS 内部传输。"),
    misconception: l("Thinking encryption must start before anything else. DNS and the TCP handshake usually happen in the clear first.", "认为加密必须最先开始。通常 DNS 和 TCP 握手会先以明文进行。"),
  },
  {
    id: "q-synack-ack", kind: "num", category: "tracing", topic: "tcp", sim: SIM.journey,
    prompt: l("A client sends SYN with sequence number 1000. The server replies SYN-ACK with sequence number 5000. What acknowledgment number does the client put in its final ACK?", "客户端发送序号为 1000 的 SYN。服务器回复序号为 5000 的 SYN-ACK。客户端在最后的 ACK 中填写的确认号是多少？"),
    answer: 5001, tolerance: 0, unit: l("", ""),
    explanation: l("A SYN consumes one sequence number, so the client acknowledges 5000 + 1 = 5001 (the next byte it expects). The SYN-ACK itself carried ack = 1001.", "SYN 消耗一个序号，因此客户端确认 5000 + 1 = 5001（它期望的下一个字节）。SYN-ACK 本身携带的确认号为 1001。"),
    misconception: l("Acknowledging the received sequence number itself (5000) instead of the next expected one.", "确认收到的序号本身（5000），而不是期望的下一个序号。"),
  },
  {
    id: "q-dup-ack-loss", kind: "mc", category: "tracing", predict: true, topic: "rdt", sim: SIM.tcp,
    prompt: l("In a reliable-transfer protocol, data packet 3 arrives safely but its ACK is lost. What happens next (with a timeout-based sender)?", "在可靠传输协议中，数据包 3 安全到达但其确认丢失。接下来会发生什么（发送方基于超时）？"),
    options: [l("Nothing — the receiver already has it", "什么也不发生——接收方已经收到了"), l("The sender times out and retransmits 3; the receiver detects a duplicate, discards it, and ACKs again", "发送方超时并重传 3；接收方检测到重复，丢弃它并再次确认"), l("The receiver delivers packet 3 to the application twice", "接收方把包 3 交付给应用两次"), l("The connection is reset", "连接被重置")],
    answer: 1,
    explanation: l("The sender can't distinguish a lost packet from a lost ACK, so it retransmits. Sequence numbers let the receiver recognise the duplicate; re-ACKing lets the sender move on.", "发送方无法区分包丢失和确认丢失，所以会重传。序号让接收方识别出重复；再次确认让发送方继续前进。"),
    misconception: l("Assuming retransmissions always mean the data was lost.", "以为重传总意味着数据丢失。"),
  },
  {
    id: "q-out-of-order", kind: "mc", category: "tracing", topic: "rdt", sim: SIM.tcp,
    prompt: l("A Selective-Repeat receiver expecting packet 4 receives packet 6. What does it do?", "期望收到包 4 的选择重传接收方收到了包 6。它会怎么做？"),
    options: [l("Discards 6 and waits for 4", "丢弃 6 并等待 4"), l("Buffers 6, acknowledges it, and keeps waiting for 4 before delivering", "缓存 6 并确认，继续等待 4 后再交付"), l("Delivers 6 to the application immediately", "立即把 6 交付给应用"), l("Closes the connection", "关闭连接")],
    answer: 1,
    explanation: l("Selective Repeat buffers out-of-order packets and ACKs them individually, but the application still receives data strictly in order once the gap is filled.", "选择重传会缓存乱序包并逐个确认，但应用仍然只会在缺口填补后严格按序收到数据。"),
    misconception: l("Confusing Selective Repeat with Go-Back-N, which discards out-of-order packets.", "把选择重传与回退 N 混淆，后者会丢弃乱序包。"),
  },
  // ---------- Graph routing ----------
  {
    id: "q-dijkstra-cost", kind: "num", category: "routing", topic: "routing-algorithms", sim: SIM.dijkstra,
    prompt: l("Graph: A–B 7, A–C 9, A–F 14, B–C 10, B–D 15, C–D 11, C–F 2, D–E 6, E–F 9. What is the least cost from A to E?", "图：A–B 7、A–C 9、A–F 14、B–C 10、B–D 15、C–D 11、C–F 2、D–E 6、E–F 9。从 A 到 E 的最低代价是多少？"),
    answer: 20, tolerance: 0, unit: l("", ""),
    explanation: l("A → C (9) → F (11) → E (20). The alternative A → C → D → E costs 26, and A → F → E costs 23.", "A → C (9) → F (11) → E (20)。另一条 A → C → D → E 代价为 26，A → F → E 为 23。"),
    misconception: l("Choosing the path with the fewest hops (A → F → E) instead of the least total cost.", "选择跳数最少的路径（A → F → E）而不是总代价最低的路径。"),
  },
  {
    id: "q-dijkstra-remove", kind: "num", category: "routing", predict: true, topic: "routing-algorithms", sim: SIM.dijkstra,
    prompt: l("In the same graph, the C–F link fails. What is the new least cost from A to E?", "在同一个图中，C–F 链路失效。从 A 到 E 的新最低代价是多少？"),
    answer: 23, tolerance: 0, unit: l("", ""),
    explanation: l("Without C–F, the options are A → F → E = 23 and A → C → D → E = 26, so the route changes to A → F → E with cost 23.", "没有 C–F 后，可选路径为 A → F → E = 23 和 A → C → D → E = 26，所以路由变为 A → F → E，代价 23。"),
    misconception: l("Assuming a failure always makes the destination unreachable; usually it just forces a costlier path.", "以为故障总会让目的地不可达；通常它只会迫使选择代价更高的路径。"),
  },
  {
    id: "q-dijkstra-unreachable", kind: "mc", category: "routing", topic: "routing-algorithms", sim: SIM.dijkstra,
    prompt: l("After Dijkstra finishes, node Z still has distance ∞. What does that mean?", "Dijkstra 运行结束后，节点 Z 的距离仍为 ∞。这意味着什么？"),
    options: [l("The algorithm has a bug", "算法有 bug"), l("Z is unreachable from the source with the current edges", "在当前边集合下，从源点无法到达 Z"), l("Z is the farthest node", "Z 是最远的节点"), l("Z has a negative edge", "Z 有负权边")],
    answer: 1,
    explanation: l("Distances start at ∞ and only decrease when an edge relaxes them. If no path exists, nothing ever relaxes Z.", "距离从 ∞ 开始，只有在边松弛时才会减小。如果不存在路径，Z 就永远不会被松弛。"),
    misconception: l("Treating ∞ as a very large but finite distance.", "把 ∞ 当作一个很大但有限的距离。"),
  },
  {
    id: "q-dijkstra-negative", kind: "mc", category: "routing", topic: "routing-algorithms", sim: SIM.dijkstra,
    prompt: l("Why can't Dijkstra's algorithm be used with negative edge weights?", "为什么 Dijkstra 算法不能用于负权边？"),
    options: [l("It runs forever", "它会无限运行"), l("Once a node is settled its distance is assumed final; a later negative edge could make it shorter", "节点一旦被确定，其距离就被视为最终值；之后的负权边可能让它更短"), l("Computers can't store negative numbers", "计算机无法存储负数"), l("Routers forbid negative costs by law", "法律禁止路由器使用负代价")],
    answer: 1,
    explanation: l("The greedy step relies on the fact that adding edges never decreases a path's cost. Negative weights break that, so use Bellman-Ford instead.", "贪心步骤依赖于“添加边永远不会降低路径代价”这一事实。负权会破坏这一点，因此应改用 Bellman-Ford。"),
    misconception: l("Thinking the issue is computational speed rather than correctness.", "认为问题在于计算速度而不是正确性。"),
  },
  {
    id: "q-bgp-policy", kind: "mc", category: "routing", topic: "routing", sim: SIM.dijkstra,
    prompt: l("Your traceroute shows packets taking a longer path than the shortest one on a map. Which explanation is most plausible on the real Internet?", "你的 traceroute 显示数据包走的路径比地图上最短路径更长。在真实互联网上，哪种解释最合理？"),
    options: [l("Dijkstra was computed incorrectly", "Dijkstra 计算错误"), l("Inter-domain routing (BGP) follows business policy, not just path length", "域间路由（BGP）遵循商业策略，而不仅仅是路径长度"), l("Packets choose paths randomly", "数据包随机选择路径"), l("Longer paths are faster", "更长的路径更快")],
    answer: 1,
    explanation: l("Between autonomous systems, BGP prefers routes by local policy (customer > peer > provider, cost, agreements) before considering path length.", "在自治系统之间，BGP 先依据本地策略（客户 > 对等 > 提供商、成本、协议）选择路由，然后才考虑路径长度。"),
    misconception: l("Assuming the Internet as a whole runs one global shortest-path computation.", "以为整个互联网运行一个全局最短路径计算。"),
  },
  // ---------- Encapsulation ----------
  {
    id: "q-encap-order", kind: "mc", category: "encapsulation", topic: "layering", sim: SIM.anatomy,
    prompt: l("Which nesting is correct for a web request on Ethernet?", "以太网上 Web 请求的正确嵌套是哪一个？"),
    options: [l("IP header ⊃ Ethernet header ⊃ TCP ⊃ HTTP", "IP 首部 ⊃ 以太网首部 ⊃ TCP ⊃ HTTP"), l("Ethernet frame ⊃ IP packet ⊃ TCP segment ⊃ HTTP message", "以太网帧 ⊃ IP 分组 ⊃ TCP 报文段 ⊃ HTTP 消息"), l("TCP ⊃ IP ⊃ Ethernet ⊃ HTTP", "TCP ⊃ IP ⊃ 以太网 ⊃ HTTP"), l("HTTP ⊃ TCP ⊃ IP ⊃ Ethernet", "HTTP ⊃ TCP ⊃ IP ⊃ 以太网")],
    answer: 1,
    explanation: l("Each lower layer wraps the one above: the frame carries the packet, which carries the segment, which carries the HTTP bytes.", "每个下层包装其上层：帧承载分组，分组承载报文段，报文段承载 HTTP 字节。"),
    misconception: l("Reversing the nesting: the outermost header on the wire belongs to the lowest layer.", "把嵌套顺序弄反：线路上最外层的首部属于最低层。"),
  },
  {
    id: "q-encap-size", kind: "num", category: "encapsulation", topic: "ethernet", sim: SIM.anatomy,
    prompt: l("A 100-byte HTTP message is sent over TCP/IPv4/Ethernet with no options. How many bytes is the Ethernet frame, including the 4-byte FCS (no preamble)?", "一条 100 字节的 HTTP 消息通过 TCP/IPv4/以太网发送，无任何选项。以太网帧包含 4 字节 FCS（不含前导码）共多少字节？"),
    answer: 158, tolerance: 0, unit: l("bytes", "字节"),
    explanation: l("100 + 20 (TCP) + 20 (IP) + 14 (Ethernet header) + 4 (FCS) = 158 bytes.", "100 + 20（TCP）+ 20（IP）+ 14（以太网首部）+ 4（FCS）= 158 字节。"),
    misconception: l("Thinking an Ethernet frame is just a header plus payload. It also ends with a 4-byte FCS trailer; and a TCP header is 20 bytes, not UDP's 8.", "以为以太网帧只有首部加载荷。它末尾还有 4 字节的 FCS 尾部；另外 TCP 首部是 20 字节，而不是 UDP 的 8 字节。"),
  },
  {
    id: "q-mac-changes", kind: "mc", category: "encapsulation", topic: "mac", sim: SIM.anatomy,
    prompt: l("As a packet crosses three routers, which header fields change at every router?", "数据包经过三台路由器时，哪些首部字段在每台路由器都会改变？"),
    options: [l("Source and destination IP addresses", "源和目的 IP 地址"), l("Source/destination MAC addresses and the IP TTL (and header checksum)", "源/目的 MAC 地址以及 IP TTL（和首部校验和）"), l("TCP ports", "TCP 端口"), l("Nothing changes", "什么都不变")],
    answer: 1,
    explanation: l("IP addresses are end to end. Each router builds a new frame (new MACs), decrements TTL, and therefore recomputes the IP header checksum.", "IP 地址是端到端的。每台路由器构造新帧（新的 MAC），递减 TTL，因此需要重新计算 IP 首部校验和。"),
    misconception: l("Believing the destination IP is rewritten at each hop. That only happens with NAT.", "以为目的 IP 在每一跳都会被改写。只有 NAT 才会这样。"),
  },
  {
    id: "q-crc-adversary", kind: "mc", category: "security", topic: "error-detection", sim: SIM.anatomy,
    prompt: l("An attacker modifies a frame in transit. Will the Ethernet CRC detect it?", "攻击者在传输中修改了一个帧。以太网 CRC 能检测到吗？"),
    options: [l("Always", "总能"), l("Not if the attacker recomputes the CRC — it protects against accidents, not adversaries", "如果攻击者重新计算 CRC 就不能——它防的是意外而不是对手"), l("Only on wireless links", "仅在无线链路上"), l("CRC encrypts the frame", "CRC 会加密帧")],
    answer: 1,
    explanation: l("CRC has no secret key; anyone can compute it. Integrity against attackers needs a keyed MAC or digital signature (as TLS provides).", "CRC 没有密钥；任何人都能计算它。对抗攻击者的完整性需要带密钥的 MAC 或数字签名（如 TLS 所提供的）。"),
    misconception: l("Equating error detection with tamper protection.", "把差错检测等同于防篡改。"),
  },
  // ---------- Diagnosis ----------
  {
    id: "q-diag-noroute", kind: "mc", category: "diagnosis", predict: true, topic: "routing", sim: SIM.play,
    prompt: l("In the playground's Network Failure scenario, you disable the RC–RD link. What happens to the next packet from Client to Server?", "在实验场的“网络故障”场景中，你禁用 RC–RD 链路。从客户端到服务器的下一个包会怎样？"),
    options: [l("It takes the RB path", "它会走 RB 路径"), l("It is dropped with 'no route' because both paths to RD are now down", "它会以“无路由”被丢弃，因为通往 RD 的两条路径都已断开"), l("It waits in a queue until the link returns", "它在队列中等待直到链路恢复"), l("It is delivered faster", "它会更快送达")],
    answer: 1,
    explanation: l("RB–RD was already down; removing RC–RD disconnects the graph. The forwarding table has no next hop, so the first router drops the packet.", "RB–RD 本来就断开；再移除 RC–RD 会让图不连通。转发表没有下一跳，所以第一台路由器丢弃该包。"),
    misconception: l("Expecting routers to hold packets until a path appears. IP routers drop what they cannot forward.", "期望路由器保存数据包直到出现路径。IP 路由器会丢弃无法转发的包。"),
  },
  {
    id: "q-diag-refused", kind: "mc", category: "diagnosis", topic: "tcp", sim: SIM.journey,
    prompt: l("A client's SYN to port 443 is answered immediately with a TCP RST. What is the most likely cause?", "客户端发往 443 端口的 SYN 立即收到 TCP RST 回复。最可能的原因是什么？"),
    options: [l("The DNS name does not exist", "DNS 名字不存在"), l("The host is reachable but nothing is listening on port 443", "主机可达，但 443 端口上没有服务在监听"), l("The certificate expired", "证书过期"), l("The packet was lost", "数据包丢失")],
    answer: 1,
    explanation: l("A reset means the host answered — so routing works — but refused the connection. A lost SYN would cause a timeout instead; certificate problems appear later, during TLS.", "RST 说明主机作出了回应——所以路由正常——但拒绝了连接。SYN 丢失会导致超时；证书问题会在之后的 TLS 阶段出现。"),
    misconception: l("Lumping all 'can't connect' errors together; the error type tells you which layer failed.", "把所有“连不上”的错误混为一谈；错误类型能告诉你哪一层出了问题。"),
  },
  {
    id: "q-diag-bufferbloat", kind: "mc", category: "diagnosis", topic: "performance", sim: SIM.queue,
    prompt: l("Ping times jump from 20 ms to 600 ms whenever a large upload runs, but almost no packets are lost. What is happening?", "每当进行大文件上传时，ping 时间从 20 毫秒跳到 600 毫秒，但几乎没有丢包。发生了什么？"),
    options: [l("The link got physically longer", "链路物理长度变长了"), l("A large buffer at the bottleneck is filling, so packets wait in a long queue (bufferbloat)", "瓶颈处的大缓冲区被填满，数据包在长队列中等待（缓冲膨胀）"), l("DNS is slow", "DNS 很慢"), l("The server is down", "服务器宕机")],
    answer: 1,
    explanation: l("The upload keeps the bottleneck queue full. A large buffer avoids drops but adds queueing delay to every packet behind it, including pings.", "上传让瓶颈队列一直保持满载。大缓冲区避免了丢包，却给其后的每个包（包括 ping）都增加了排队时延。"),
    misconception: l("Assuming bigger buffers are always better because they reduce loss.", "以为缓冲区越大越好，因为能减少丢包。"),
  },
  // ---------- Security ----------
  {
    id: "q-https-metadata", kind: "mc", category: "security", topic: "privacy", sim: SIM.conf,
    prompt: l("You log in to a site over HTTPS on public Wi-Fi. What can a passive observer on that Wi-Fi still learn (without encrypted DNS or ECH)?", "你在公共 Wi-Fi 上通过 HTTPS 登录网站。该 Wi-Fi 上的被动观察者仍能得知什么（没有加密 DNS 或 ECH）？"),
    options: [l("Your password", "你的密码"), l("The site's hostname, server IP, timing and sizes — but not the request contents", "站点主机名、服务器 IP、时间和大小——但不包括请求内容"), l("Nothing at all", "什么都没有"), l("Your cookies", "你的 Cookie")],
    answer: 1,
    explanation: l("TLS encrypts the HTTP request and response. The DNS query, SNI, IP addresses, port, packet sizes and timing remain visible metadata.", "TLS 加密 HTTP 请求和响应。DNS 查询、SNI、IP 地址、端口、数据包大小和时间仍是可见的元数据。"),
    misconception: l("Believing HTTPS makes browsing invisible. It protects content, not metadata.", "认为 HTTPS 让浏览不可见。它保护的是内容，而不是元数据。"),
  },
  {
    id: "q-encrypt-vs-auth", kind: "mc", category: "security", topic: "authentication", sim: SIM.auth,
    prompt: l("A client encrypts traffic but never checks the server's certificate. An active attacker sits on the path. What is the result?", "客户端加密了流量，但从不检查服务器证书。一个主动攻击者位于路径上。结果如何？"),
    options: [l("The attacker sees only ciphertext", "攻击者只能看到密文"), l("The client may establish an encrypted session with the attacker, who then reads everything", "客户端可能与攻击者建立加密会话，攻击者随后能读到一切"), l("The connection always fails", "连接总会失败"), l("The server warns the client", "服务器会警告客户端")],
    answer: 1,
    explanation: l("Without authentication, the client can't tell the attacker's key from the server's. Encryption to the wrong party protects nothing.", "没有认证，客户端无法区分攻击者的密钥和服务器的密钥。与错误一方的加密什么也保护不了。"),
    misconception: l("Assuming encryption implies you are talking to the right party.", "以为加密就意味着你在和正确的一方通信。"),
  },
  {
    id: "q-firewall-order", kind: "mc", category: "security", predict: true, topic: "firewalls", sim: SIM.fw,
    prompt: l("Rules (first match): 1) ALLOW TCP any port, 2) DENY TCP 22, default DENY. Is an incoming SSH connection (TCP/22) allowed?", "规则（首条匹配）：1）允许 TCP 任意端口，2）拒绝 TCP 22，默认拒绝。入站 SSH 连接（TCP/22）是否被允许？"),
    options: [l("Denied by rule 2", "被规则 2 拒绝"), l("Allowed by rule 1", "被规则 1 允许"), l("Denied by default", "被默认规则拒绝"), l("It depends on the source IP", "取决于源 IP")],
    answer: 1,
    explanation: l("Evaluation stops at the first matching rule. Rule 1 matches every TCP connection, so rule 2 is unreachable. Put specific denies above broad allows.", "评估在第一条匹配规则处停止。规则 1 匹配所有 TCP 连接，所以规则 2 永远不会被执行。应把具体的拒绝规则放在宽泛的允许规则之上。"),
    misconception: l("Assuming the most specific rule wins regardless of order.", "以为无论顺序如何，最具体的规则总会生效。"),
  },
  {
    id: "q-rate-limit-tradeoff", kind: "mc", category: "security", topic: "cia", sim: SIM.avail,
    prompt: l("You set a strict per-source rate limit to stop a flood. Which side effect should you expect?", "你设置了严格的按来源限速来阻止洪泛。应预料到哪种副作用？"),
    options: [l("None — rate limits only affect attackers", "没有——限速只影响攻击者"), l("Legitimate heavy users (e.g. many people behind one NAT address) may be blocked", "合法的高频用户（例如共享一个 NAT 地址的许多人）可能被阻止"), l("Confidentiality is lost", "机密性丧失"), l("The server gets faster", "服务器变得更快")],
    answer: 1,
    explanation: l("Rate limits judge volume, not intent. Any legitimate source above the threshold is treated like the attacker — an availability trade-off.", "限速判断的是流量大小而不是意图。任何超过阈值的合法来源都会被当作攻击者——这是可用性上的权衡。"),
    misconception: l("Thinking a defense can be tuned to have zero false positives.", "认为防御可以调到零误报。"),
  },
  {
    id: "q-anomaly-precision", kind: "num", category: "security", topic: "threat-models", sim: SIM.anomaly,
    prompt: l("A detector raises 50 alerts: 20 are real attacks and 30 are harmless. What is its precision (as a decimal)?", "一个检测器发出 50 条告警：20 条是真实攻击，30 条是无害的。其精确率是多少（以小数作答）？"),
    answer: 0.4, tolerance: 0.001, unit: l("", ""),
    explanation: l("Precision = TP / (TP + FP) = 20 / 50 = 0.4. Recall would also need the number of attacks that were missed.", "精确率 = TP / (TP + FP) = 20 / 50 = 0.4。召回率还需要知道漏报的攻击数量。"),
    misconception: l("Confusing precision (how many alerts are real) with recall (how many attacks were caught).", "混淆精确率（告警中有多少是真的）与召回率（攻击中有多少被捕获）。"),
  },
  {
    id: "q-abnormal-malicious", kind: "mc", category: "security", topic: "threat-models", sim: SIM.anomaly,
    prompt: l("A nightly backup job sends 5× the normal request rate and triggers your anomaly detector. Is it malicious?", "一个夜间备份任务发送的请求速率是正常值的 5 倍，并触发了异常检测器。它是恶意的吗？"),
    options: [l("Yes — anything abnormal is an attack", "是——任何异常都是攻击"), l("Not necessarily: abnormal means unusual, and context (a scheduled job) shows it is benign", "不一定：异常意味着不寻常，上下文（定时任务）表明它是良性的"), l("Yes, because backups are a known attack vector", "是，因为备份是已知的攻击途径"), l("It can't be determined from any information", "无论什么信息都无法判断")],
    answer: 1,
    explanation: l("Anomaly detection measures deviation from a baseline. Intent requires context; otherwise benign-but-rare events become false positives.", "异常检测衡量的是与基线的偏离。判断意图需要上下文；否则良性但罕见的事件会变成误报。"),
    misconception: l("Equating 'abnormal' with 'malicious'.", "把“异常”等同于“恶意”。"),
  },
  {
    id: "q-threat-passive", kind: "mc", category: "security", topic: "threat-models", sim: SIM.conf,
    prompt: l("Which capability distinguishes an active on-path attacker from a passive one?", "哪种能力区分了主动路径攻击者与被动攻击者？"),
    options: [l("Reading packets", "读取数据包"), l("Modifying, injecting or impersonating traffic", "修改、注入或冒充流量"), l("Seeing IP addresses", "看到 IP 地址"), l("Measuring timing", "测量时间")],
    answer: 1,
    explanation: l("Both can read and measure. Only an active attacker can change or forge traffic — which is why authentication (not just encryption) matters against them.", "两者都能读取和测量。只有主动攻击者能改变或伪造流量——这就是为什么对付他们需要认证（而不仅仅是加密）。"),
    misconception: l("Assuming all attackers have the same capabilities; threat models must state them explicitly.", "以为所有攻击者能力相同；威胁模型必须明确说明这些能力。"),
  },
];

export const QUESTIONS: Question[] = [...CORE_QUESTIONS, ...EXTRA_QUESTIONS];
