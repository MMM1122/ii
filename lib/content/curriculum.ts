/**
 * Provisional CPSC 317-style learning roadmap.
 *
 * Based on general networking foundations and UBC's published course
 * description. It is NOT the official lecture schedule, and it does not state
 * any course requirements or exam formats.
 *
 * Lesson text is a derived explanation written for this site; examples are
 * generated pedagogical examples.
 */
import { l, type L } from "../i18n/plain";

export interface Module {
  id: string;
  index: number;
  title: L;
  color: string;
}

export interface Lesson {
  motivation: L;
  mentalModel: L;
  mechanism: L;
  failure: L;
  tradeoff: L;
  recall: { q: L; a: L };
  observe: L;
  design: L;
  sim: { href: string; label: L };
}

export interface Topic {
  id: string;
  module: string;
  title: L;
  /** English technical term kept visible in both languages. */
  term: string;
  prereqs: string[];
  lesson: Lesson;
}

export const MODULES: Module[] = [
  { id: "m1", index: 1, title: l("Internet Architecture", "互联网体系结构"), color: "var(--cyan)" },
  { id: "m2", index: 2, title: l("Application Layer", "应用层"), color: "var(--violet)" },
  { id: "m3", index: 3, title: l("Transport Layer", "传输层"), color: "var(--teal)" },
  { id: "m4", index: 4, title: l("Network Layer", "网络层"), color: "var(--amber)" },
  { id: "m5", index: 5, title: l("Link Layer", "链路层"), color: "var(--cyan)" },
  { id: "m6", index: 6, title: l("Security Foundations", "安全基础"), color: "var(--red)" },
];

const S = {
  play: { href: "/playground", label: l("Network Playground", "网络实验场") },
  journey: { href: "/journey", label: l("Packet Journey", "数据包旅程") },
  anatomy: { href: "/protocols", label: l("Protocol Anatomy", "协议解剖") },
  dijkstra: { href: "/math-lab?lab=routing", label: l("Dijkstra Routing Lab", "Dijkstra 路由实验") },
  queue: { href: "/math-lab?lab=congestion", label: l("Network Congestion Lab", "网络拥塞实验") },
  loss: { href: "/math-lab?lab=loss", label: l("Packet Loss Lab", "丢包概率实验") },
  tcp: { href: "/math-lab?lab=reliability", label: l("TCP Reliability Lab", "TCP 可靠性实验") },
  conf: { href: "/security-lab?exp=confidentiality", label: l("Confidentiality Experiment", "机密性实验") },
  auth: { href: "/security-lab?exp=authentication", label: l("Authentication Experiment", "身份认证实验") },
  fw: { href: "/security-lab?exp=firewall", label: l("Firewall Lab", "防火墙实验") },
  avail: { href: "/security-lab?exp=availability", label: l("Availability Experiment", "可用性实验") },
  anomaly: { href: "/security-lab?exp=anomaly", label: l("Anomaly Detection Lab", "异常检测实验") },
  home: { href: "/", label: l("Living Internet", "活的互联网") },
  tcpcc: { href: "/math-lab?lab=tcp-cc", label: l("TCP Congestion Control Lab", "TCP 拥塞控制实验") },
};

function t(
  id: string,
  module: string,
  title: L,
  term: string,
  prereqs: string[],
  lesson: Lesson,
): Topic {
  return { id, module, title, term, prereqs, lesson };
}

export const TOPICS: Topic[] = [
  /* ---------------- Module 1 ---------------- */
  t("distributed-systems", "m1", l("Distributed Systems", "分布式系统"), "Distributed system", [], {
    motivation: l("No single computer could serve billions of users, and no single owner runs the Internet. Work must be spread across independent machines.", "没有任何一台计算机能服务数十亿用户，也没有任何单一所有者运营互联网，工作必须分散到相互独立的机器上。"),
    mentalModel: l("Many machines, each following local rules, exchanging messages over unreliable links. There is no global clock and no global view.", "许多机器各自遵循本地规则，通过不可靠的链路交换消息。没有全局时钟，也没有全局视图。"),
    mechanism: l("Components cooperate only through messages defined by shared protocols. Each node decides based on what it has received so far.", "各组件只通过共享协议定义的消息协作。每个节点只能根据目前收到的信息做决定。"),
    failure: l("Messages can be lost, delayed or reordered, and nodes can crash. A remote node that is silent might be slow, dead, or cut off — you cannot always tell which.", "消息可能丢失、延迟或乱序，节点可能崩溃。远端节点沉默时，可能是慢、宕机或被隔断——你往往无法分辨。"),
    tradeoff: l("Distribution buys scale and resilience at the cost of coordination complexity and partial failure.", "分布式换来了规模和韧性，代价是协调复杂度和部分失效。"),
    recall: { q: l("Why can't a node always distinguish a crashed peer from a slow network?", "为什么节点无法总是区分对端崩溃和网络缓慢？"), a: l("Both look identical from the outside: no reply arrives. Without a bound on delay, silence is ambiguous.", "从外部看两者完全相同：都收不到回复。如果时延没有上界，沉默就是有歧义的。") },
    observe: l("On the homepage, switch to 'Node failure' and watch neighbours route around the failed router using only local tables.", "在首页切换到“节点故障”，观察邻居如何只凭本地转发表绕过故障路由器。"),
    design: l("Design a rule a node could follow to decide a neighbour is down. What happens if your timeout is too short?", "设计一条规则，让节点判断邻居已宕机。如果超时设得太短会怎样？"),
    sim: S.home,
  }),
  t("client-server", "m1", l("Client and Server", "客户端与服务器"), "Client / server", ["distributed-systems"], {
    motivation: l("Most interactions are asymmetric: one side has a resource, the other wants it.", "大多数交互是不对称的：一方拥有资源，另一方想要获取。"),
    mentalModel: l("A server waits at a well-known address and port; a client starts the conversation and sends requests.", "服务器在众所周知的地址和端口上等待；客户端发起对话并发送请求。"),
    mechanism: l("The client learns the server's address (often via DNS), opens a connection, sends a request and waits for a response.", "客户端获得服务器地址（通常通过 DNS），建立连接，发送请求并等待响应。"),
    failure: l("If the server is overloaded or unreachable, every client depending on it fails together.", "如果服务器过载或不可达，所有依赖它的客户端会一起失败。"),
    tradeoff: l("Centralised servers are simple to manage and secure, but they concentrate load and failure.", "集中式服务器易于管理和保护，但会集中负载与故障风险。"),
    recall: { q: l("Which side initiates communication in the client–server model?", "在客户端–服务器模型中，哪一方发起通信？"), a: l("The client. The server passively waits for requests.", "客户端。服务器被动等待请求。") },
    observe: l("In the playground's Client–Server scenario, send one packet and follow it in the event log.", "在实验场的“客户端–服务器”场景中发送一个数据包，并在事件日志中跟踪它。"),
    design: l("Where would you add a second server, and how would clients choose between them?", "你会在哪里添加第二台服务器？客户端如何在两者之间选择？"),
    sim: S.play,
  }),
  t("packet-switching", "m1", l("Packet Switching", "分组交换"), "Packet switching", ["distributed-systems"], {
    motivation: l("Data traffic is bursty. Reserving a fixed path per conversation wastes capacity when it is idle.", "数据流量是突发的。为每个会话预留固定路径会在空闲时浪费容量。"),
    mentalModel: l("Messages are chopped into packets that each carry a destination address and are forwarded independently, sharing links on demand.", "消息被切分成数据包，每个包携带目的地址并被独立转发，按需共享链路。"),
    mechanism: l("Routers store a packet, look up the next hop, and forward it when the outgoing link is free. Waiting packets sit in a queue.", "路由器先存储数据包，查找下一跳，在出链路空闲时转发。等待中的包排在队列中。"),
    failure: l("When packets arrive faster than a link can send them, queues grow, delay rises, and full buffers drop packets.", "当数据包到达速度超过链路发送能力时，队列增长、时延上升，缓冲区满后丢包。"),
    tradeoff: l("Statistical multiplexing uses capacity efficiently but gives no guaranteed delay or bandwidth.", "统计复用高效利用容量，但不保证时延或带宽。"),
    recall: { q: l("What resource do packet-switched flows share, and what happens when demand exceeds it?", "分组交换的流共享什么资源？需求超过它时会怎样？"), a: l("Link capacity and router buffers. Excess demand causes queueing delay and eventually loss.", "链路容量与路由器缓冲区。需求过量会导致排队时延，最终导致丢包。") },
    observe: l("Watch packets queue at routers on the homepage under the 'Congestion' preset.", "在首页的“拥塞”预设下观察数据包在路由器处排队。"),
    design: l("Should a router drop the newest or the oldest packet when its buffer is full? Argue both sides.", "缓冲区满时，路由器应丢弃最新的包还是最旧的包？请论证两种观点。"),
    sim: S.home,
  }),
  t("circuit-switching", "m1", l("Circuit Switching", "电路交换"), "Circuit switching", ["packet-switching"], {
    motivation: l("Telephone calls need steady, predictable capacity for their whole duration.", "电话通话在整个过程中需要稳定、可预测的容量。"),
    mentalModel: l("Before talking, the network reserves a dedicated path (a fixed share of every link) end to end.", "通话前，网络端到端预留一条专用路径（每条链路的固定份额）。"),
    mechanism: l("Capacity is divided by time slots (TDM) or frequency bands (FDM); a call holds its slot until it hangs up.", "容量按时隙（TDM）或频带（FDM）划分；通话占用其时隙直到挂断。"),
    failure: l("When all circuits are taken, new calls are blocked entirely, even if existing calls are silent.", "当所有电路都被占用时，新呼叫会被完全拒绝，即使现有通话处于静默。"),
    tradeoff: l("Guaranteed performance versus wasted idle capacity and setup delay.", "性能保证，与之对应的是空闲容量浪费和建立时延。"),
    recall: { q: l("A 1 Mb/s link is shared by users who each need 100 kb/s but are active 10% of the time. How many users can circuit switching support?", "一条 1 Mb/s 链路由多个用户共享，每人需要 100 kb/s，但只有 10% 时间活跃。电路交换能支持多少用户？"), a: l("10 — each circuit reserves 100 kb/s whether or not the user is active.", "10 个——无论用户是否活跃，每条电路都预留 100 kb/s。") },
    observe: l("Compare with the queueing lab: packet switching would let far more than 10 such users share the link.", "与排队实验对比：分组交换允许远多于 10 个这样的用户共享链路。"),
    design: l("For which modern application would you still want reserved capacity? Why?", "哪种现代应用仍然需要预留容量？为什么？"),
    sim: S.queue,
  }),
  t("performance", "m1", l("Network Performance", "网络性能"), "Delay, throughput, loss", ["packet-switching"], {
    motivation: l("'The network is slow' could mean several different physical causes. We need precise measures.", "“网络很慢”可能对应几种不同的物理原因，我们需要精确的度量。"),
    mentalModel: l("Per-hop delay = processing + queueing + transmission (L/R) + propagation (d/s). Throughput is limited by the bottleneck link.", "每跳时延 = 处理 + 排队 + 传输（L/R）+ 传播（d/s）。吞吐量受瓶颈链路限制。"),
    mechanism: l("Transmission delay depends on packet size and link rate; propagation depends on distance; queueing depends on load.", "传输时延取决于包长和链路速率；传播时延取决于距离；排队时延取决于负载。"),
    failure: l("As utilisation approaches 1, average queueing delay grows sharply, and beyond 1 the queue grows without bound.", "利用率接近 1 时平均排队时延急剧增加，超过 1 时队列会无限增长。"),
    tradeoff: l("Larger buffers absorb bursts but add delay (bufferbloat); smaller buffers cut delay but drop more.", "大缓冲区能吸收突发但增加时延（缓冲膨胀）；小缓冲区减少时延但丢包更多。"),
    recall: { q: l("Transmission delay of a 1500-byte packet on a 10 Mb/s link?", "1500 字节的数据包在 10 Mb/s 链路上的传输时延是多少？"), a: l("12,000 bits ÷ 10,000,000 b/s = 1.2 ms.", "12,000 比特 ÷ 10,000,000 比特/秒 = 1.2 毫秒。") },
    observe: l("In the congestion lab, push arrival rate above service rate and watch delay rise with the queue.", "在拥塞实验中把到达率调到服务率之上，观察时延随队列上升。"),
    design: l("A link is 'fast' (1 Gb/s) but 'slow' to respond. Which delay component is probably responsible?", "一条链路“很快”（1 Gb/s）但响应“很慢”，最可能是哪一种时延造成的？"),
    sim: S.queue,
  }),
  t("layering", "m1", l("Layering and Abstraction", "分层与抽象"), "Layering", ["distributed-systems"], {
    motivation: l("Networking spans applications, operating systems, routers and physical signals. No one can reason about all of it at once.", "网络涉及应用、操作系统、路由器和物理信号，没有人能同时思考所有这些。"),
    mentalModel: l("Each layer offers a service to the layer above and uses the layer below: application, transport, network, link, physical.", "每一层为上层提供服务并使用下层服务：应用层、传输层、网络层、链路层、物理层。"),
    mechanism: l("Sending encapsulates: each layer adds its own header. Receiving decapsulates in reverse order.", "发送时封装：每层加上自己的首部。接收时按相反顺序解封装。"),
    failure: l("Layers leak: a lossy wireless link makes TCP think the network is congested, because TCP cannot see the link.", "层会“泄漏”：有损的无线链路会让 TCP 误以为网络拥塞，因为 TCP 看不到链路层。"),
    tradeoff: l("Modularity and independent evolution versus header overhead and hidden cross-layer effects.", "模块化与独立演进，与之对应的是首部开销和隐藏的跨层效应。"),
    recall: { q: l("Which layer's header does a router read to decide where to forward a packet?", "路由器读取哪一层的首部来决定转发方向？"), a: l("The network layer (IP) header — specifically the destination IP address.", "网络层（IP）首部——具体是目的 IP 地址。") },
    observe: l("Encapsulate an HTTP message step by step in Protocol Anatomy and watch the size grow.", "在协议解剖页面逐步封装一条 HTTP 消息，观察大小如何增长。"),
    design: l("If you designed a new transport protocol, which layers would need to change?", "如果你设计一个新的传输层协议，哪些层需要改变？"),
    sim: S.anatomy,
  }),

  /* ---------------- Module 2 ---------------- */
  t("http", "m2", l("HTTP", "HTTP"), "Hypertext Transfer Protocol", ["client-server", "layering"], {
    motivation: l("Browsers and servers need a shared, simple language for requesting and returning documents.", "浏览器和服务器需要一种共享、简单的语言来请求和返回文档。"),
    mentalModel: l("Text-like requests (method, path, headers, optional body) and responses (status code, headers, body) over a transport connection.", "在传输连接上发送类文本的请求（方法、路径、首部、可选主体）和响应（状态码、首部、主体）。"),
    mechanism: l("The client sends e.g. 'GET /index.html' with a Host header; the server replies '200 OK' with content. HTTP itself is stateless; cookies add state.", "客户端发送例如“GET /index.html”及 Host 首部；服务器回复“200 OK”及内容。HTTP 本身无状态，Cookie 为其增加状态。"),
    failure: l("Plain HTTP is readable and modifiable by anyone on the path.", "明文 HTTP 可被路径上的任何人读取和篡改。"),
    tradeoff: l("Human-readable and simple to debug, but verbose and insecure without TLS.", "人类可读、易于调试，但冗长，且没有 TLS 时不安全。"),
    recall: { q: l("What does status code 404 mean?", "状态码 404 表示什么？"), a: l("Not Found — the server is reachable but has no resource at that path.", "未找到——服务器可达，但该路径上没有资源。") },
    observe: l("Step through stages 5–7 of the Packet Journey and open the HTTP request in the inspector.", "逐步查看数据包旅程的第 5–7 阶段，并在检查器中打开 HTTP 请求。"),
    design: l("HTTP is stateless. How would you remember that a user is logged in?", "HTTP 是无状态的。你如何记住用户已登录？"),
    sim: S.journey,
  }),
  t("https", "m2", l("HTTPS", "HTTPS"), "HTTP over TLS", ["http", "tls"], {
    motivation: l("Logins, payments and private pages must not be readable or alterable in transit.", "登录、支付和私密页面在传输中不能被读取或篡改。"),
    mentalModel: l("Exactly the same HTTP messages, carried inside an encrypted, authenticated TLS channel.", "完全相同的 HTTP 消息，承载在加密且经过认证的 TLS 通道中。"),
    mechanism: l("After TCP connects, a TLS handshake verifies the server's certificate and agrees on keys; HTTP records are then encrypted.", "TCP 连接后，TLS 握手验证服务器证书并协商密钥；之后 HTTP 记录被加密。"),
    failure: l("Metadata still leaks: IP addresses, timing, sizes, and often the hostname (SNI) and DNS query.", "元数据依然泄露：IP 地址、时间、大小，通常还有主机名（SNI）和 DNS 查询。"),
    tradeoff: l("Strong confidentiality and integrity for a handshake round trip and certificate management.", "以一次握手往返和证书管理为代价，换取强机密性和完整性。"),
    recall: { q: l("Does HTTPS hide which IP address you are talking to?", "HTTPS 会隐藏你正在通信的 IP 地址吗？"), a: l("No. IP headers must stay readable so routers can forward packets.", "不会。IP 首部必须可读，路由器才能转发数据包。") },
    observe: l("Toggle HTTP/HTTPS in the confidentiality experiment and compare the observer's view.", "在机密性实验中切换 HTTP/HTTPS，比较观察者看到的内容。"),
    design: l("What extra mechanisms would you need to hide the hostname as well?", "要同时隐藏主机名，还需要哪些额外机制？"),
    sim: S.conf,
  }),
  t("dns", "m2", l("DNS", "DNS"), "Domain Name System", ["client-server"], {
    motivation: l("People remember names; routers need numeric addresses. Something must translate, at global scale.", "人记得住名字，路由器需要数字地址。必须有某种机制在全球范围内完成转换。"),
    mentalModel: l("A distributed, hierarchical, cached database: root → top-level domain → authoritative servers.", "一个分布式、分层、带缓存的数据库：根 → 顶级域 → 权威服务器。"),
    mechanism: l("A stub resolver asks a recursive resolver, which queries the hierarchy (or answers from cache) and returns e.g. an A record with a TTL.", "存根解析器询问递归解析器，后者查询层级结构（或从缓存回答），返回例如带 TTL 的 A 记录。"),
    failure: l("If DNS fails, names stop resolving even though the servers are fine. Forged answers can redirect users.", "DNS 失败时，即使服务器正常，名字也无法解析。伪造的应答可以把用户重定向。"),
    tradeoff: l("Caching makes lookups fast and reduces load but delays updates until TTLs expire.", "缓存让查询更快、负载更低，但更新要等 TTL 过期后才生效。"),
    recall: { q: l("Why does the Packet Journey sometimes skip the DNS stage?", "为什么数据包旅程有时会跳过 DNS 阶段？"), a: l("The answer is cached from an earlier lookup and its TTL has not expired.", "之前查询的结果已被缓存，且其 TTL 尚未过期。") },
    observe: l("Toggle 'DNS cached' in the Packet Journey and compare the number of stages.", "在数据包旅程中切换“DNS 已缓存”，比较阶段数量。"),
    design: l("Choose a TTL for a site that is about to move servers. Short or long, and why?", "为即将迁移服务器的网站选择 TTL：短还是长？为什么？"),
    sim: S.journey,
  }),
  t("sockets", "m2", l("Socket Communication", "套接字通信"), "Socket API", ["client-server", "layering"], {
    motivation: l("Applications need a uniform way to ask the operating system to send and receive network data.", "应用程序需要一种统一的方式，请求操作系统收发网络数据。"),
    mentalModel: l("A socket is an endpoint identified by (IP address, port, protocol). The OS handles everything below.", "套接字是由（IP 地址、端口、协议）标识的端点，其下的一切由操作系统处理。"),
    mechanism: l("Servers: socket → bind → listen → accept. Clients: socket → connect. Both then send/recv bytes (TCP) or datagrams (UDP).", "服务器：socket → bind → listen → accept。客户端：socket → connect。然后双方 send/recv 字节流（TCP）或数据报（UDP）。"),
    failure: l("A TCP recv may return fewer bytes than were sent in one send: the stream has no message boundaries.", "TCP 的一次 recv 可能返回少于一次 send 发送的字节：字节流没有消息边界。"),
    tradeoff: l("A simple, portable abstraction that hides details the application sometimes needs (like loss or latency).", "简单、可移植的抽象，但隐藏了应用有时需要的细节（如丢包或时延）。"),
    recall: { q: l("Which four values identify a TCP connection?", "哪四个值标识一条 TCP 连接？"), a: l("Source IP, source port, destination IP, destination port (plus the protocol).", "源 IP、源端口、目的 IP、目的端口（再加上协议）。") },
    observe: l("In Protocol Anatomy, inspect the source and destination ports in the TCP header.", "在协议解剖中检查 TCP 首部的源端口和目的端口。"),
    design: l("Design a framing rule so a receiver knows where each message in a TCP stream ends.", "设计一种分帧规则，让接收方知道 TCP 字节流中每条消息在哪里结束。"),
    sim: S.anatomy,
  }),
  t("cs-architecture", "m2", l("Client–Server Architecture", "客户端–服务器架构"), "Client–server vs P2P", ["client-server", "http"], {
    motivation: l("Applications must decide where data and logic live: on central servers or spread across peers.", "应用必须决定数据和逻辑放在哪里：中心服务器上，还是分散在对等节点之间。"),
    mentalModel: l("Client–server centralises state in always-on hosts; peer-to-peer lets every participant serve others.", "客户端–服务器把状态集中在常在线主机上；对等网络让每个参与者都为他人服务。"),
    mechanism: l("Large services add load balancers, replicas and caches (CDNs) in front of servers to scale.", "大型服务在服务器前加入负载均衡器、副本和缓存（CDN）来扩展规模。"),
    failure: l("A popular server becomes a bottleneck and a single point of failure without replication.", "热门服务器若没有复制，会成为瓶颈和单点故障。"),
    tradeoff: l("Central control and simpler security versus scalability and resilience of P2P.", "中心化控制与更简单的安全，对比对等网络的可扩展性与韧性。"),
    recall: { q: l("Name one advantage of P2P distribution for a very popular file.", "对于一个非常热门的文件，P2P 分发的一个优势是什么？"), a: l("Capacity grows with demand: each downloader also uploads to others.", "容量随需求增长：每个下载者同时向他人上传。") },
    observe: l("Run the congested scenario: many senders, one server, one bottleneck.", "运行拥塞场景：多个发送方、一个服务器、一个瓶颈。"),
    design: l("Sketch how you would serve the same video to a million viewers.", "勾画你如何把同一个视频提供给一百万观众。"),
    sim: S.play,
  }),

  /* ---------------- Module 3 ---------------- */
  t("udp", "m3", l("UDP", "UDP"), "User Datagram Protocol", ["sockets"], {
    motivation: l("Some applications (DNS, games, voice) prefer speed and control over guaranteed delivery.", "有些应用（DNS、游戏、语音）更看重速度和控制，而不是保证送达。"),
    mentalModel: l("A thin wrapper over IP: ports for multiplexing plus a checksum. Each datagram stands alone.", "IP 之上的薄封装：用于复用的端口加上校验和。每个数据报相互独立。"),
    mechanism: l("8-byte header: source port, destination port, length, checksum. No connection, no ACKs, no retransmission.", "8 字节首部：源端口、目的端口、长度、校验和。无连接、无确认、无重传。"),
    failure: l("Lost, duplicated or reordered datagrams are not repaired by UDP — the application must cope.", "丢失、重复或乱序的数据报不会被 UDP 修复——应用必须自行处理。"),
    tradeoff: l("Minimal latency and overhead versus no reliability or congestion control.", "最小的时延和开销，对比没有可靠性和拥塞控制。"),
    recall: { q: l("Why does DNS commonly use UDP?", "为什么 DNS 通常使用 UDP？"), a: l("Queries are tiny single exchanges; avoiding a handshake saves a round trip, and the client can simply retry.", "查询是很小的一次性交换；省去握手节约一个往返，客户端可以直接重试。") },
    observe: l("Switch the encapsulation in Protocol Anatomy to UDP and compare the header size with TCP.", "在协议解剖中把封装切换为 UDP，与 TCP 比较首部大小。"),
    design: l("Add just enough reliability on top of UDP for a multiplayer game. What would you leave out?", "在 UDP 之上为多人游戏加入恰好够用的可靠性。你会省略什么？"),
    sim: S.anatomy,
  }),
  t("tcp", "m3", l("TCP", "TCP"), "Transmission Control Protocol", ["udp", "rdt"], {
    motivation: l("Most applications want a reliable, ordered byte stream without writing retransmission logic themselves.", "大多数应用希望得到可靠、有序的字节流，而不必自己编写重传逻辑。"),
    mentalModel: l("A connection between two sockets, with sequence numbers for every byte, acknowledgments, and adaptive sending rates.", "两个套接字之间的连接，每个字节都有序号，并有确认和自适应发送速率。"),
    mechanism: l("Three-way handshake (SYN, SYN-ACK, ACK), cumulative ACKs, retransmission on timeout or duplicate ACKs, flow and congestion control.", "三次握手（SYN、SYN-ACK、ACK）、累积确认、超时或重复确认时重传、流量控制与拥塞控制。"),
    failure: l("One lost segment stalls delivery of everything after it (head-of-line blocking).", "一个丢失的报文段会阻塞其后所有数据的交付（队头阻塞）。"),
    tradeoff: l("Reliability and fairness at the cost of handshake latency and head-of-line blocking.", "以握手时延和队头阻塞为代价，换取可靠性和公平性。"),
    recall: { q: l("What are the three messages of the TCP handshake?", "TCP 握手的三条消息是什么？"), a: l("SYN (client), SYN-ACK (server), ACK (client).", "SYN（客户端）、SYN-ACK（服务器）、ACK（客户端）。") },
    observe: l("Watch stage 3 of the Packet Journey and inspect the sequence and acknowledgment numbers.", "观看数据包旅程第 3 阶段，检查序号和确认号。"),
    design: l("Why does the handshake need three messages rather than two?", "为什么握手需要三条消息而不是两条？"),
    sim: S.journey,
  }),
  t("rdt", "m3", l("Reliable Data Transfer", "可靠数据传输"), "Reliable data transfer (ARQ)", ["packet-switching"], {
    motivation: l("The network below can lose and reorder packets, yet applications want every byte exactly once, in order.", "下层网络会丢包和乱序，但应用希望每个字节恰好一次、按序到达。"),
    mentalModel: l("Number every packet; the receiver acknowledges what arrives; the sender retransmits what isn't acknowledged in time.", "给每个包编号；接收方确认收到的包；发送方重传未及时确认的包。"),
    mechanism: l("Sequence numbers detect duplicates and gaps, ACKs confirm receipt, timers trigger retransmission, windows allow pipelining.", "序号用于检测重复和缺失，确认用于证实接收，定时器触发重传，窗口允许流水线发送。"),
    failure: l("A lost ACK causes a needless retransmission; the receiver must recognise the duplicate and re-ACK it.", "丢失的确认会引起不必要的重传；接收方必须识别重复并再次确认。"),
    tradeoff: l("Larger windows raise throughput but need more buffering; shorter timeouts recover faster but cause spurious retransmissions.", "更大的窗口提高吞吐量但需要更多缓冲；更短的超时恢复更快但会造成虚假重传。"),
    recall: { q: l("With window size 1, what protocol do you get?", "窗口大小为 1 时得到的是什么协议？"), a: l("Stop-and-wait: one packet in flight at a time.", "停止等待协议：一次只有一个包在传输中。") },
    observe: l("In the TCP Reliability lab, set ACK loss to 30% and look for 'duplicate' events at the receiver.", "在 TCP 可靠性实验中把确认丢失率设为 30%，观察接收方的“重复”事件。"),
    design: l("Pick a timeout for a link with 100 ms RTT and 50 ms jitter. Justify your choice.", "为 RTT 100 毫秒、抖动 50 毫秒的链路选择超时值，并说明理由。"),
    sim: S.tcp,
  }),
  t("flow-control", "m3", l("Flow Control", "流量控制"), "Flow control (rwnd)", ["tcp"], {
    motivation: l("A fast sender can overwhelm a slow receiver's buffer, wasting the packets it must discard.", "快速的发送方会淹没慢速接收方的缓冲区，被丢弃的包都是浪费。"),
    mentalModel: l("The receiver advertises how much free buffer space it has; the sender never has more unacknowledged data than that.", "接收方通告自己有多少空闲缓冲；发送方未确认的数据永远不超过该值。"),
    mechanism: l("TCP's receive window (rwnd) field in every segment tells the sender the current limit.", "每个 TCP 报文段中的接收窗口（rwnd）字段告诉发送方当前限制。"),
    failure: l("If rwnd reaches zero the sender pauses and must probe periodically to learn when space reopens.", "rwnd 降到零时发送方暂停，必须定期探测以得知何时重新有空间。"),
    tradeoff: l("Protects the receiver, but a small window limits throughput on long, fast paths.", "保护接收方，但小窗口会限制长距离高速路径上的吞吐量。"),
    recall: { q: l("Flow control protects whom: the receiver or the network?", "流量控制保护的是谁：接收方还是网络？"), a: l("The receiver. Congestion control protects the network.", "接收方。拥塞控制保护的是网络。") },
    observe: l("In the reliability lab, notice how the window caps the number of packets in flight.", "在可靠性实验中，注意窗口如何限制传输中的包数量。"),
    design: l("Compute the window needed to fill a 100 Mb/s path with 50 ms RTT.", "计算填满 RTT 为 50 毫秒的 100 Mb/s 路径所需的窗口大小。"),
    sim: S.tcp,
  }),
  t("congestion-control", "m3", l("Congestion Control", "拥塞控制"), "Congestion control (cwnd)", ["flow-control", "performance"], {
    motivation: l("If every sender transmits as fast as it can, shared queues overflow and the network collapses.", "如果每个发送方都尽可能快地发送，共享队列会溢出，网络会崩溃。"),
    mentalModel: l("Senders infer congestion from loss or delay and slow down; when things look fine they speed up gradually.", "发送方根据丢包或时延推断拥塞并减速；情况良好时逐渐加速。"),
    mechanism: l("Classic TCP: slow start, then additive increase / multiplicative decrease (AIMD) of a congestion window.", "经典 TCP：慢启动，然后对拥塞窗口进行加性增、乘性减（AIMD）。"),
    failure: l("Without it, retransmissions add load to already-full queues — congestion collapse.", "没有它，重传会给已满的队列增加负载——即拥塞崩溃。"),
    tradeoff: l("Fair sharing and stability versus never using all capacity instantly; loss is an imperfect signal on wireless links.", "公平共享和稳定性，对比无法瞬间用满全部容量；在无线链路上丢包是不完美的信号。"),
    recall: { q: l("What does a sender do in AIMD when it detects loss?", "在 AIMD 中，发送方检测到丢包时会怎么做？"), a: l("Cuts its congestion window multiplicatively (e.g. in half).", "将拥塞窗口按乘性减少（例如减半）。") },
    observe: l("In the TCP congestion control lab, compare Tahoe, Reno and CUBIC: watch the window collapse after each loss, then add a second flow and see whether the two converge to a fair share.", "在 TCP 拥塞控制实验中比较 Tahoe、Reno 和 CUBIC：观察每次丢包后窗口如何骤降，然后加入第二条流，看两者是否收敛到公平份额。"),
    design: l("Why decrease multiplicatively but increase additively? What if both were additive?", "为什么乘性减、加性增？如果两者都是加性的会怎样？"),
    sim: S.tcpcc,
  }),

  /* ---------------- Module 4 ---------------- */
  t("ip-addressing", "m4", l("IP Addressing", "IP 编址"), "IPv4 / IPv6 address", ["layering"], {
    motivation: l("Packets must name their destination in a way routers anywhere can act on.", "数据包必须以任何路由器都能处理的方式标明目的地。"),
    mentalModel: l("An IP address identifies an interface and is hierarchical: a network prefix plus a host part.", "IP 地址标识一个接口，并且是分层的：网络前缀加主机部分。"),
    mechanism: l("IPv4 uses 32 bits (dotted decimal), IPv6 uses 128 bits. Private ranges and NAT let many hosts share one public address.", "IPv4 使用 32 位（点分十进制），IPv6 使用 128 位。私有地址段和 NAT 让多个主机共享一个公网地址。"),
    failure: l("IPv4 exhaustion pushed NAT everywhere, which breaks the end-to-end model for incoming connections.", "IPv4 枯竭使 NAT 无处不在，这破坏了入站连接的端到端模型。"),
    tradeoff: l("Hierarchical addresses make routing tables small but tie addresses to network location.", "分层地址让路由表变小，但把地址与网络位置绑定在一起。"),
    recall: { q: l("Does a packet's destination IP address change as it crosses routers?", "数据包穿过路由器时，目的 IP 地址会改变吗？"), a: l("No (ignoring NAT). It is end-to-end; MAC addresses change hop by hop.", "不会（不考虑 NAT）。它是端到端的；MAC 地址才逐跳改变。") },
    observe: l("Use the hop slider in Protocol Anatomy: IP addresses stay fixed while MACs change.", "使用协议解剖中的跳数滑块：IP 地址保持不变，MAC 地址在变。"),
    design: l("Why not give every device a globally unique flat ID instead of hierarchical addresses?", "为什么不给每台设备一个全局唯一的扁平 ID，而用分层地址？"),
    sim: S.anatomy,
  }),
  t("subnetting", "m4", l("Subnetting", "子网划分"), "Subnet / CIDR", ["ip-addressing"], {
    motivation: l("Organisations need to split address space into networks of the right size.", "组织需要把地址空间划分成大小合适的网络。"),
    mentalModel: l("A prefix length (/24) says how many leading bits name the network; the rest name hosts on it.", "前缀长度（/24）表示前多少位标识网络；其余位标识网络中的主机。"),
    mechanism: l("Host on the same subnet → deliver directly (ARP for its MAC). Different subnet → send to the default gateway.", "同一子网的主机 → 直接交付（用 ARP 获取其 MAC）。不同子网 → 发送到默认网关。"),
    failure: l("A wrong subnet mask makes a host think a remote machine is local (or vice versa), so packets go nowhere.", "错误的子网掩码会让主机把远程机器当作本地（或反之），导致数据包无处可去。"),
    tradeoff: l("Smaller subnets waste fewer addresses but need more routing entries.", "更小的子网浪费更少地址，但需要更多路由表项。"),
    recall: { q: l("How many usable host addresses are in a /26?", "一个 /26 网络有多少个可用主机地址？"), a: l("2^(32−26) − 2 = 62 (network and broadcast addresses excluded).", "2^(32−26) − 2 = 62（不含网络地址和广播地址）。") },
    observe: l("In the Home Network scenario, devices share 192.168.1.0/24 behind the home router.", "在家庭网络场景中，设备共享家庭路由器后面的 192.168.1.0/24。"),
    design: l("Split 10.0.0.0/24 into four equal subnets. Write their prefixes.", "把 10.0.0.0/24 划分为四个相等的子网，写出它们的前缀。"),
    sim: S.play,
  }),
  t("forwarding", "m4", l("Forwarding", "转发"), "Forwarding (data plane)", ["ip-addressing", "packet-switching"], {
    motivation: l("Each router must decide, in nanoseconds, which output link a packet leaves on.", "每台路由器必须在纳秒级时间内决定数据包从哪个输出链路离开。"),
    mentalModel: l("A local table lookup: destination address → next hop. Forwarding is per-packet and local; routing builds the table.", "本地查表：目的地址 → 下一跳。转发是逐包的、本地的；路由负责构建这张表。"),
    mechanism: l("Longest-prefix match picks the most specific entry; the router decrements TTL, updates the checksum and queues the packet.", "最长前缀匹配选出最具体的表项；路由器递减 TTL、更新校验和并将包排队。"),
    failure: l("Inconsistent tables can create loops; TTL guarantees looping packets eventually die.", "不一致的转发表会造成环路；TTL 保证环路中的包最终会被丢弃。"),
    tradeoff: l("Simple, fast, stateless forwarding versus no per-flow guarantees.", "简单、快速、无状态的转发，对比没有逐流保证。"),
    recall: { q: l("What is the difference between forwarding and routing?", "转发和路由有什么区别？"), a: l("Forwarding moves a packet to an output using the table (local, fast); routing computes the tables (network-wide, slower).", "转发根据表把包移到输出端口（本地、快速）；路由计算这些表（全网范围、较慢）。") },
    observe: l("Click a router on the homepage to see its forwarding table excerpt.", "点击首页上的路由器查看其转发表节选。"),
    design: l("Which entry wins for 10.1.2.3: 10.0.0.0/8 or 10.1.0.0/16? Why?", "对于 10.1.2.3，10.0.0.0/8 和 10.1.0.0/16 哪个表项胜出？为什么？"),
    sim: S.home,
  }),
  t("routing", "m4", l("Routing", "路由"), "Routing (control plane)", ["forwarding"], {
    motivation: l("Tables must be filled in automatically and kept correct as links fail and recover.", "转发表必须被自动填写，并在链路故障和恢复时保持正确。"),
    mentalModel: l("Routers exchange information about links or distances and each computes good paths.", "路由器交换关于链路或距离的信息，各自计算出好的路径。"),
    mechanism: l("Inside a network: link-state (OSPF, Dijkstra) or distance-vector (RIP, Bellman-Ford). Between networks: BGP, driven by policy.", "网络内部：链路状态（OSPF，Dijkstra）或距离向量（RIP，Bellman-Ford）。网络之间：由策略驱动的 BGP。"),
    failure: l("After a failure, routers briefly disagree, causing loss or loops until they converge.", "故障后路由器会短暂不一致，导致丢包或环路，直到收敛。"),
    tradeoff: l("Shortest paths are not the whole story: real Internet routing weighs business relationships and policy.", "最短路径并不是全部：真实互联网路由还要权衡商业关系与策略。"),
    recall: { q: l("Does BGP always choose the shortest path?", "BGP 总是选择最短路径吗？"), a: l("No. It applies policy first (e.g. prefer customers over providers), then tie-breakers like path length.", "不是。它先应用策略（例如偏好客户路由而非提供商路由），再用路径长度等规则打破平局。") },
    observe: l("In the Multi-Router scenario, take a link down and watch the next packet take a new path.", "在多路由器场景中断开一条链路，观察下一个数据包走新的路径。"),
    design: l("Why might an ISP deliberately choose a longer path?", "为什么 ISP 可能故意选择更长的路径？"),
    sim: S.play,
  }),
  t("routing-algorithms", "m4", l("Routing Algorithms", "路由算法"), "Dijkstra / Bellman-Ford", ["routing"], {
    motivation: l("Given a weighted graph of the network, find least-cost paths efficiently and correctly.", "给定网络的加权图，高效且正确地找到最低代价路径。"),
    mentalModel: l("Dijkstra grows a set of settled nodes outward from the source, always settling the closest unsettled node next.", "Dijkstra 从源点向外扩展已确定节点集合，每次确定距离最近的未确定节点。"),
    mechanism: l("Initialise distances to ∞ (source 0), pick the minimum frontier node, relax its edges, repeat. Predecessors give the path.", "将距离初始化为 ∞（源点为 0），选出边界上的最小节点，松弛其边，重复。前驱表给出路径。"),
    failure: l("Negative edge weights break Dijkstra's greedy assumption; unreachable nodes keep distance ∞.", "负权边会破坏 Dijkstra 的贪心假设；不可达节点的距离保持 ∞。"),
    tradeoff: l("Link-state needs a full map at every router; distance-vector needs only neighbours' views but converges slower.", "链路状态需要每台路由器拥有完整拓扑；距离向量只需邻居的视图，但收敛更慢。"),
    recall: { q: l("When is a node's distance final in Dijkstra's algorithm?", "在 Dijkstra 算法中，节点的距离何时最终确定？"), a: l("When it is removed from the frontier as the minimum-distance node.", "当它作为距离最小的节点从边界中被取出时。") },
    observe: l("Step through Dijkstra in the Math Lab and watch the frontier and distance table update.", "在数学实验室中逐步执行 Dijkstra，观察边界和距离表的更新。"),
    design: l("Construct a graph where the path with fewest hops is not the least-cost path.", "构造一个图，使跳数最少的路径不是代价最低的路径。"),
    sim: S.dijkstra,
  }),

  /* ---------------- Module 5 ---------------- */
  t("ethernet", "m5", l("Ethernet", "以太网"), "Ethernet (IEEE 802.3)", ["layering"], {
    motivation: l("Hosts on the same local network need a way to share a medium and address each other directly.", "同一局域网中的主机需要一种共享介质并直接互相寻址的方式。"),
    mentalModel: l("Frames with destination MAC, source MAC, type, payload and a CRC, delivered within one link-layer network.", "帧包含目的 MAC、源 MAC、类型、载荷和 CRC，在一个链路层网络内交付。"),
    mechanism: l("Modern Ethernet is switched and full-duplex: each host has a dedicated link to a switch, so collisions no longer occur.", "现代以太网是交换式、全双工的：每台主机都有到交换机的专用链路，因此不再发生冲突。"),
    failure: l("Corrupted frames are detected by the CRC and silently discarded — recovery is left to higher layers.", "损坏的帧会被 CRC 检测到并静默丢弃——恢复交给上层处理。"),
    tradeoff: l("Cheap, fast and simple, but limited to local scope; it does not route between networks.", "便宜、快速、简单，但仅限本地范围；它不在网络之间路由。"),
    recall: { q: l("What is the minimum Ethernet payload size, and what happens to shorter payloads?", "以太网的最小载荷是多少？更短的载荷会怎样？"), a: l("46 bytes; shorter payloads are padded.", "46 字节；更短的载荷会被填充。") },
    observe: l("Encapsulate a very short message in Protocol Anatomy and look at the padding field.", "在协议解剖中封装一条很短的消息，查看填充字段。"),
    design: l("Why does Ethernet detect errors but not correct them?", "为什么以太网只检测错误而不纠正错误？"),
    sim: S.anatomy,
  }),
  t("mac", "m5", l("MAC Addresses", "MAC 地址"), "MAC address", ["ethernet"], {
    motivation: l("Within a local network, frames need a hardware-level destination independent of IP.", "在局域网内，帧需要一个独立于 IP 的硬件级目的地址。"),
    mentalModel: l("A 48-bit flat identifier for a network interface, meaningful only on the local link.", "网络接口的 48 位扁平标识符，只在本地链路上有意义。"),
    mechanism: l("Each router strips the incoming frame and builds a new one with its own MAC as source and the next hop's MAC as destination.", "每台路由器去掉进入的帧，构造新帧：源 MAC 为自己，目的 MAC 为下一跳。"),
    failure: l("MAC addresses can be spoofed; they are not a reliable identity for security decisions.", "MAC 地址可以被伪造；不能作为安全决策的可靠身份。"),
    tradeoff: l("Flat addresses are simple for local delivery but cannot scale to global routing.", "扁平地址便于本地交付，但无法扩展到全球路由。"),
    recall: { q: l("Across five routers, how many different source MAC addresses does a packet's frame carry?", "经过五台路由器时，数据包所在的帧会携带多少个不同的源 MAC 地址？"), a: l("Six — one per link: the sender's, then each router's outgoing interface.", "六个——每条链路一个：发送方的，然后是每台路由器出接口的。") },
    observe: l("Move the hop slider in Protocol Anatomy and watch the MAC addresses rewrite.", "移动协议解剖中的跳数滑块，观察 MAC 地址被改写。"),
    design: l("Why do we need both IP and MAC addresses instead of only one?", "为什么我们同时需要 IP 和 MAC 地址，而不是只用一种？"),
    sim: S.anatomy,
  }),
  t("arp", "m5", l("ARP", "ARP"), "Address Resolution Protocol", ["mac", "subnetting"], {
    motivation: l("A host knows the next hop's IP address but needs its MAC address to build a frame.", "主机知道下一跳的 IP 地址，但需要其 MAC 地址才能构造帧。"),
    mentalModel: l("Broadcast 'who has 192.168.1.1?'; the owner replies with its MAC; everyone caches the answer.", "广播“谁拥有 192.168.1.1？”；拥有者回复其 MAC；大家缓存该答案。"),
    mechanism: l("ARP requests go to ff:ff:ff:ff:ff:ff; replies are unicast; entries expire after a timeout.", "ARP 请求发往 ff:ff:ff:ff:ff:ff；应答为单播；表项在超时后过期。"),
    failure: l("ARP has no authentication: a forged reply can redirect local traffic (ARP spoofing).", "ARP 没有认证：伪造的应答可以重定向本地流量（ARP 欺骗）。"),
    tradeoff: l("Zero configuration and simplicity versus trusting every device on the LAN.", "零配置和简单性，对比信任局域网中的每台设备。"),
    recall: { q: l("Does a host ARP for a remote server's IP on another network?", "主机会为另一个网络上的远程服务器 IP 发 ARP 吗？"), a: l("No — it ARPs for its default gateway's IP, then sends the frame to the gateway.", "不会——它为默认网关的 IP 发 ARP，然后把帧发给网关。") },
    observe: l("In the hop-by-hop demo, the first frame's destination MAC is the home router, not the server.", "在逐跳演示中，第一个帧的目的 MAC 是家庭路由器，而不是服务器。"),
    design: l("Propose one defence against ARP spoofing and name its cost.", "提出一种防御 ARP 欺骗的方法，并指出其代价。"),
    sim: S.anatomy,
  }),
  t("switches", "m5", l("Switches", "交换机"), "Ethernet switch", ["mac"], {
    motivation: l("Connecting many hosts on one shared wire wastes capacity; we want to deliver frames only where needed.", "在一根共享线路上连接多台主机会浪费容量；我们希望只把帧送到需要的地方。"),
    mentalModel: l("A switch learns which MAC lives behind which port and forwards frames only to that port.", "交换机学习哪个 MAC 位于哪个端口之后，只把帧转发到该端口。"),
    mechanism: l("Self-learning: record source MAC → port; unknown destinations are flooded; entries age out.", "自学习：记录源 MAC → 端口；未知目的地被泛洪；表项会老化。"),
    failure: l("Loops in switched networks cause broadcast storms; spanning tree protocols disable redundant links.", "交换网络中的环路会造成广播风暴；生成树协议会禁用冗余链路。"),
    tradeoff: l("Plug-and-play local forwarding versus no notion of networks beyond the LAN (that is the router's job).", "即插即用的本地转发，对比没有局域网之外的网络概念（那是路由器的工作）。"),
    recall: { q: l("Does a switch change the MAC addresses in a frame it forwards?", "交换机转发帧时会修改其中的 MAC 地址吗？"), a: l("No. Switches forward frames unchanged; routers rewrite MAC headers.", "不会。交换机原样转发帧；路由器会改写 MAC 首部。") },
    observe: l("In the hop-by-hop demo, compare the frame before and after the switch.", "在逐跳演示中，比较经过交换机前后的帧。"),
    design: l("When should a network use a router instead of another switch?", "网络什么时候应使用路由器，而不是再加一台交换机？"),
    sim: S.anatomy,
  }),
  t("error-detection", "m5", l("Error Detection", "差错检测"), "Checksum / CRC", ["ethernet"], {
    motivation: l("Bits flip on real wires and radio links; corrupted data must not be silently accepted.", "真实的线路和无线链路上会发生比特翻转；损坏的数据不能被默默接受。"),
    mentalModel: l("The sender computes a short summary of the data; the receiver recomputes it and compares.", "发送方计算数据的简短摘要；接收方重新计算并比较。"),
    mechanism: l("IP and TCP use a 16-bit ones'-complement checksum; Ethernet uses CRC-32, which catches all burst errors up to 32 bits.", "IP 和 TCP 使用 16 位反码和校验和；以太网使用 CRC-32，可检测所有长度不超过 32 位的突发错误。"),
    failure: l("Simple checksums miss some errors (e.g. swapped 16-bit words). And they detect accidents, not deliberate tampering.", "简单校验和会漏掉某些错误（例如交换两个 16 位字）。而且它们只检测意外错误，不能检测蓄意篡改。"),
    tradeoff: l("Stronger codes catch more errors but cost more computation; detection is cheaper than correction.", "更强的编码能捕获更多错误但计算更多；检测比纠错更便宜。"),
    recall: { q: l("Can a CRC protect against an attacker modifying a frame?", "CRC 能防止攻击者修改帧吗？"), a: l("No. An attacker simply recomputes the CRC. Integrity against adversaries needs a keyed MAC or signature.", "不能。攻击者只需重新计算 CRC。对抗攻击者的完整性需要带密钥的 MAC 或签名。") },
    observe: l("Edit the message in Protocol Anatomy and watch every checksum and the CRC change.", "在协议解剖中编辑消息，观察每个校验和与 CRC 如何变化。"),
    design: l("Why does IPv4 recompute its header checksum at every router?", "为什么 IPv4 在每台路由器都要重新计算首部校验和？"),
    sim: S.anatomy,
  }),

  /* ---------------- Module 6 ---------------- */
  t("threat-models", "m6", l("Threat Models", "威胁模型"), "Threat model", ["distributed-systems"], {
    motivation: l("'Secure' means nothing until you say against whom, protecting what, and under which assumptions.", "在说明针对谁、保护什么、在什么假设下之前，“安全”没有意义。"),
    mentalModel: l("Name the assets, the adversary's capabilities (passive observer? active on-path? insider?), and the trust boundaries.", "明确资产、对手能力（被动观察者？主动路径攻击者？内部人员？）和信任边界。"),
    mechanism: l("For each boundary ask: what can cross it, who controls it, and what happens if that party lies?", "对每条边界提问：什么可以穿越它、谁控制它、如果那一方说谎会怎样？"),
    failure: l("Defenses built for the wrong adversary give false confidence — encryption does not stop a malicious server.", "针对错误对手构建的防御会带来虚假的信心——加密无法阻止恶意服务器。"),
    tradeoff: l("Stronger adversary assumptions mean stronger but costlier defenses.", "更强的对手假设意味着更强但更昂贵的防御。"),
    recall: { q: l("What can a passive on-path observer do that an active one cannot? And the reverse?", "被动路径观察者能做什么而主动者不能？反过来呢？"), a: l("Passive: only read and record. Active: also modify, inject, drop or impersonate.", "被动者：只能读取和记录。主动者：还可以修改、注入、丢弃或冒充。") },
    observe: l("Every Security Lab experiment opens with its threat model. Compare them.", "安全实验室的每个实验都以威胁模型开始，比较它们。"),
    design: l("Write a three-line threat model for a home Wi-Fi network.", "为家庭 Wi-Fi 网络写一个三行的威胁模型。"),
    sim: S.conf,
  }),
  t("cia", "m6", l("CIA Triad", "CIA 三元组"), "Confidentiality, Integrity, Availability", ["threat-models"], {
    motivation: l("Security goals conflict and need names so we can discuss which one a mechanism provides.", "安全目标之间存在冲突，需要命名以便讨论某种机制提供了哪一个。"),
    mentalModel: l("Confidentiality: only intended parties read. Integrity: changes are detected. Availability: the service works when needed.", "机密性：只有预期方能读取。完整性：修改能被检测。可用性：需要时服务可用。"),
    mechanism: l("Encryption → confidentiality; MACs/signatures → integrity; redundancy and rate limiting → availability.", "加密 → 机密性；消息认证码/签名 → 完整性；冗余与限速 → 可用性。"),
    failure: l("Over-protecting one property can damage another — aggressive blocking hurts availability for legitimate users.", "过度保护某一属性可能损害另一属性——激进的拦截会损害合法用户的可用性。"),
    tradeoff: l("Every defense spends something: latency, cost, usability, or another property.", "每种防御都要付出代价：时延、成本、可用性，或另一种安全属性。"),
    recall: { q: l("A flood of requests takes a site offline. Which CIA property is violated?", "大量请求使网站下线，违反了 CIA 的哪一项？"), a: l("Availability.", "可用性。") },
    observe: l("The Availability experiment shows rate limiting protecting A while risking blocking legitimate users.", "可用性实验展示了限速在保护可用性的同时可能误伤合法用户。"),
    design: l("Rank C, I and A for a hospital records system and for a public news site.", "分别为医院病历系统和公共新闻网站对 C、I、A 排序。"),
    sim: S.avail,
  }),
  t("authentication", "m6", l("Authentication", "身份认证"), "Authentication", ["cia"], {
    motivation: l("Encryption with an impostor is still a conversation with the impostor. You must know who is on the other end.", "与冒充者加密通信，仍然是在与冒充者对话。你必须知道另一端是谁。"),
    mentalModel: l("Prove identity with something only the real party has: a private key, a password, a token.", "用只有真实一方才拥有的东西证明身份：私钥、密码、令牌。"),
    mechanism: l("On the web, the server presents a certificate binding its name to a public key, signed by a CA your device trusts.", "在 Web 上，服务器出示证书，证书把它的名字与公钥绑定，并由你的设备信任的 CA 签名。"),
    failure: l("Skipping verification (or clicking through warnings) lets an on-path attacker impersonate the server.", "跳过验证（或无视警告）会让路径上的攻击者冒充服务器。"),
    tradeoff: l("Trusting CAs scales globally, but any trusted CA that misbehaves can vouch for anyone.", "信任 CA 可以在全球扩展，但任何行为不端的受信 CA 都能为任何人担保。"),
    recall: { q: l("Encryption and authentication solve different problems. Which problem does each solve?", "加密和认证解决不同的问题。各自解决什么问题？"), a: l("Encryption: who can read. Authentication: who you are talking to.", "加密：谁能读取。认证：你在和谁通信。") },
    observe: l("In the Authentication experiment, turn verification off and connect to the impostor.", "在身份认证实验中关闭验证，连接到冒充者。"),
    design: l("How would you authenticate a client device to a server, not just the server to the client?", "你如何让服务器认证客户端设备，而不只是客户端认证服务器？"),
    sim: S.auth,
  }),
  t("authorization", "m6", l("Authorization", "授权"), "Authorization / access control", ["authentication"], {
    motivation: l("Knowing who someone is does not say what they may do.", "知道某人是谁，并不等于知道他们可以做什么。"),
    mentalModel: l("A policy maps (subject, action, resource) to allow or deny, checked on every request.", "策略把（主体、操作、资源）映射为允许或拒绝，每次请求都要检查。"),
    mechanism: l("Access-control lists, roles, capabilities; firewalls apply the same idea to network traffic.", "访问控制列表、角色、能力；防火墙把同样的思想用于网络流量。"),
    failure: l("Missing checks on one path (an API endpoint, an internal port) bypass the whole policy.", "某一路径（某个 API 端点、某个内部端口）缺少检查，就会绕过整个策略。"),
    tradeoff: l("Least privilege limits damage but adds friction and administration.", "最小权限限制损害，但增加摩擦和管理成本。"),
    recall: { q: l("Authentication or authorization: 'Is Ada allowed to delete this file?'", "认证还是授权：“Ada 能删除这个文件吗？”"), a: l("Authorization (authentication established that it is Ada).", "授权（认证已经确认了这是 Ada）。") },
    observe: l("The Firewall Lab is an authorization policy over network flows.", "防火墙实验就是作用于网络流量的授权策略。"),
    design: l("Write a default-deny policy for a server that only offers HTTPS.", "为只提供 HTTPS 的服务器写一个默认拒绝策略。"),
    sim: S.fw,
  }),
  t("encryption", "m6", l("Encryption", "加密"), "Symmetric / public-key encryption", ["cia"], {
    motivation: l("Data crosses networks owned by strangers; we need it unreadable to them.", "数据穿越陌生人拥有的网络；我们需要让他们无法读取。"),
    mentalModel: l("Symmetric: one shared key, fast. Public-key: a public key to encrypt or verify, a private key to decrypt or sign.", "对称加密：一个共享密钥，速度快。公钥加密：公钥用于加密或验证，私钥用于解密或签名。"),
    mechanism: l("Protocols use public-key cryptography to agree on a fresh symmetric session key, then encrypt bulk data symmetrically.", "协议用公钥密码学协商一个新的对称会话密钥，然后用对称加密传输大量数据。"),
    failure: l("Encryption hides content, not the fact of communication, sizes or timing.", "加密隐藏内容，但不隐藏通信这一事实、大小或时间。"),
    tradeoff: l("Strong confidentiality versus key management and computation cost.", "强机密性，对比密钥管理与计算成本。"),
    recall: { q: l("Why not use public-key encryption for all the data?", "为什么不用公钥加密所有数据？"), a: l("It is much slower; it is used to establish a symmetric key instead.", "它慢得多；因此用它来建立对称密钥。") },
    observe: l("Type a password in the Confidentiality experiment and compare HTTP and HTTPS observer views.", "在机密性实验中输入密码，比较 HTTP 和 HTTPS 下观察者看到的内容。"),
    design: l("What metadata would still let an observer guess which page you visited?", "哪些元数据仍能让观察者猜出你访问了哪个页面？"),
    sim: S.conf,
  }),
  t("tls", "m6", l("TLS", "TLS"), "Transport Layer Security", ["encryption", "authentication", "tcp"], {
    motivation: l("Applications need confidentiality, integrity and server authentication without designing cryptography themselves.", "应用需要机密性、完整性和服务器认证，而不必自己设计密码学。"),
    mentalModel: l("A handshake authenticates the server and agrees on keys; afterwards, records are encrypted and integrity-protected.", "握手认证服务器并协商密钥；之后的记录被加密并受完整性保护。"),
    mechanism: l("TLS 1.3: ClientHello (with key share) → ServerHello, certificate, signature, Finished → client Finished. Typically one round trip.", "TLS 1.3：ClientHello（带密钥共享）→ ServerHello、证书、签名、Finished → 客户端 Finished。通常一个往返。"),
    failure: l("Accepting an invalid certificate defeats authentication; the hostname (SNI) is visible unless ECH is used.", "接受无效证书会使认证失效；除非使用 ECH，主机名（SNI）是可见的。"),
    tradeoff: l("Security for an extra round trip and CPU; session resumption reduces the cost.", "以额外的往返和 CPU 为代价换取安全；会话恢复可降低代价。"),
    recall: { q: l("Which TLS message carries the server's identity proof?", "哪条 TLS 消息携带服务器的身份证明？"), a: l("The Certificate (plus CertificateVerify signature) sent with the ServerHello flight.", "随 ServerHello 一组消息发送的 Certificate（加上 CertificateVerify 签名）。") },
    observe: l("Inspect the TLS stage of the Packet Journey.", "查看数据包旅程的 TLS 阶段。"),
    design: l("What would break if a client skipped the Finished message check?", "如果客户端跳过 Finished 消息的检查，会出现什么问题？"),
    sim: S.journey,
  }),
  t("firewalls", "m6", l("Firewalls", "防火墙"), "Packet filter / firewall", ["authorization", "forwarding"], {
    motivation: l("Not every service on an internal network should be reachable from the outside.", "并非内部网络上的每个服务都应该能从外部访问。"),
    mentalModel: l("A checkpoint on a trust boundary that matches each connection against an ordered rule list.", "位于信任边界上的检查点，把每个连接与有序规则列表进行匹配。"),
    mechanism: l("First matching rule wins; if none matches, default deny. Stateful firewalls also track connections so replies get through.", "第一条匹配的规则生效；如果没有匹配，默认拒绝。有状态防火墙还会跟踪连接，使应答能够通过。"),
    failure: l("Rule order mistakes (a broad allow above a specific deny) silently open holes.", "规则顺序错误（宽泛的允许规则在具体的拒绝规则之上）会悄悄打开漏洞。"),
    tradeoff: l("Tight rules reduce attack surface but break legitimate uses nobody documented.", "严格的规则减少攻击面，但会破坏无人记录的合法用途。"),
    recall: { q: l("Rules: 1) allow TCP any, 2) deny TCP 22. Is SSH (TCP/22) allowed?", "规则：1）允许 TCP 任意端口，2）拒绝 TCP 22。SSH（TCP/22）是否允许？"), a: l("Yes — rule 1 matches first, so rule 2 is never reached.", "允许——规则 1 先匹配，所以永远到不了规则 2。") },
    observe: l("Reorder rules in the Firewall Lab and watch decisions flip.", "在防火墙实验中调整规则顺序，观察判决如何翻转。"),
    design: l("Write the smallest rule set for a server offering HTTPS and DNS only.", "为仅提供 HTTPS 和 DNS 的服务器写出最小规则集。"),
    sim: S.fw,
  }),
  t("privacy", "m6", l("Privacy", "隐私"), "Privacy & metadata", ["encryption", "dns"], {
    motivation: l("Even with encrypted content, who talks to whom, when and how much can reveal a great deal.", "即使内容被加密，谁与谁通信、何时、多少，仍可能暴露大量信息。"),
    mentalModel: l("Separate content from metadata. Ask what each observer (ISP, Wi-Fi owner, server) can infer.", "区分内容与元数据。思考每个观察者（ISP、Wi-Fi 所有者、服务器）能推断出什么。"),
    mechanism: l("Encrypted DNS, ECH, VPNs and onion routing each hide different metadata from different observers.", "加密 DNS、ECH、VPN 和洋葱路由各自对不同观察者隐藏不同的元数据。"),
    failure: l("Traffic analysis can infer pages or activities from sizes and timing alone.", "流量分析仅凭大小和时间就能推断出页面或活动。"),
    tradeoff: l("Privacy tools often add latency, cost or move trust to another party (e.g. the VPN provider).", "隐私工具通常会增加时延、成本，或把信任转移给另一方（例如 VPN 提供商）。"),
    recall: { q: l("Does a VPN remove the need to trust anyone with your browsing metadata?", "VPN 是否让你无需向任何人托付浏览元数据？"), a: l("No — it shifts that trust from your local network/ISP to the VPN provider.", "不是——它把信任从本地网络/ISP 转移到了 VPN 提供商。") },
    observe: l("Turn on encrypted DNS and ECH in the Confidentiality experiment: which fields remain?", "在机密性实验中开启加密 DNS 和 ECH：还剩哪些字段可见？"),
    design: l("Propose a measurement to test whether page sizes leak which article someone read.", "设计一个测量方法，检验页面大小是否会泄露某人读了哪篇文章。"),
    sim: S.conf,
  }),
];

export const TOPIC_BY_ID: Record<string, Topic> = Object.fromEntries(TOPICS.map((x) => [x.id, x]));
