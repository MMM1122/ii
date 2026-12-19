/**
 * Primary standards for each roadmap topic (verified source material).
 * Links point to the official RFC Editor or NIST pages; the site does not
 * reproduce their text. Topics without a single defining standard (for
 * example, client–server or packet switching) have no entry.
 */
import { l, type L } from "../i18n/plain";

export interface Reference {
  label: string;
  href: string;
  note: L;
}

const rfc = (n: number, title: string, note: L): Reference => ({
  label: `RFC ${n} · ${title}`,
  href: `https://www.rfc-editor.org/rfc/rfc${n}`,
  note,
});

export const TOPIC_REFERENCES: Record<string, Reference[]> = {
  layering: [rfc(1122, "Requirements for Internet Hosts: Communication Layers", l("How the link, IP and transport layers fit together on a host.", "主机上链路层、IP 层与传输层如何配合。"))],
  http: [
    rfc(9110, "HTTP Semantics", l("Methods, status codes and headers, shared by every HTTP version.", "各 HTTP 版本共享的方法、状态码与头部。")),
    rfc(9112, "HTTP/1.1", l("The text message format used in the Packet Journey.", "数据包旅程中使用的文本消息格式。")),
  ],
  https: [rfc(2818, "HTTP Over TLS", l("Running HTTP inside TLS and checking the server's name against its certificate.", "在 TLS 之上运行 HTTP，并将服务器名称与证书比对。"))],
  dns: [
    rfc(1034, "Domain Names: Concepts and Facilities", l("The namespace, zones and how resolvers find answers.", "命名空间、区域以及解析器如何查找答案。")),
    rfc(1035, "Domain Names: Implementation and Specification", l("Message format, record types and the use of UDP and TCP.", "消息格式、记录类型以及 UDP 与 TCP 的使用。")),
  ],
  udp: [rfc(768, "User Datagram Protocol", l("The whole protocol fits on three pages.", "整个协议只有三页。"))],
  tcp: [rfc(9293, "Transmission Control Protocol", l("The current consolidated TCP specification.", "当前整合版的 TCP 规范。"))],
  rdt: [rfc(6298, "Computing TCP's Retransmission Timer", l("How TCP estimates RTT and sets its timeout.", "TCP 如何估计 RTT 并设置超时。"))],
  "flow-control": [
    rfc(9293, "Transmission Control Protocol", l("The receive window and how it is advertised.", "接收窗口及其通告方式。")),
    rfc(7323, "TCP Extensions for High Performance", l("Window scaling for paths with a large bandwidth–delay product.", "针对大带宽时延积路径的窗口缩放。")),
  ],
  "congestion-control": [
    rfc(5681, "TCP Congestion Control", l("Slow start, congestion avoidance, fast retransmit and fast recovery.", "慢启动、拥塞避免、快速重传与快速恢复。")),
    rfc(9438, "CUBIC for Fast and Long-Distance Networks", l("The cubic window growth function used in the Math Lab.", "数学实验中使用的立方窗口增长函数。")),
  ],
  "ip-addressing": [
    rfc(791, "Internet Protocol", l("The IPv4 header and addressing.", "IPv4 头部与寻址。")),
    rfc(1918, "Address Allocation for Private Internets", l("The private ranges 10/8, 172.16/12 and 192.168/16.", "私有地址范围 10/8、172.16/12 与 192.168/16。")),
    rfc(8200, "Internet Protocol, Version 6 (IPv6)", l("The 128-bit successor to IPv4.", "IPv4 的 128 位后继者。")),
  ],
  subnetting: [rfc(4632, "Classless Inter-domain Routing (CIDR)", l("Prefix notation such as /26 and route aggregation.", "/26 这样的前缀表示法与路由聚合。"))],
  forwarding: [rfc(1812, "Requirements for IP Version 4 Routers", l("Longest-prefix match, TTL handling and what routers must do.", "最长前缀匹配、TTL 处理以及路由器必须做的事。"))],
  routing: [rfc(4271, "A Border Gateway Protocol 4 (BGP-4)", l("Policy-based routing between networks, which shortest paths alone do not describe.", "网络之间基于策略的路由，这不是单靠最短路径能描述的。"))],
  "routing-algorithms": [rfc(2328, "OSPF Version 2", l("A link-state protocol that runs Dijkstra's algorithm inside one network.", "在单个网络内运行 Dijkstra 算法的链路状态协议。"))],
  ethernet: [rfc(894, "Transmission of IP Datagrams over Ethernet Networks", l("How IP packets are carried inside Ethernet frames.", "IP 数据包如何封装在以太网帧中。"))],
  mac: [rfc(7042, "IANA Considerations and IETF Protocol Usage for IEEE 802 Parameters", l("MAC address structure, EtherTypes and broadcast addresses.", "MAC 地址结构、EtherType 与广播地址。"))],
  arp: [rfc(826, "An Ethernet Address Resolution Protocol", l("The original ARP design, still in use.", "最初的 ARP 设计，至今仍在使用。"))],
  "error-detection": [rfc(1071, "Computing the Internet Checksum", l("The one's-complement checksum used by IPv4, TCP and UDP.", "IPv4、TCP 和 UDP 使用的反码校验和。"))],
  "threat-models": [rfc(3552, "Guidelines for Writing RFC Text on Security Considerations", l("Section 3 describes the Internet threat model: passive and active attackers on the path.", "第 3 节描述了互联网威胁模型：路径上的被动与主动攻击者。"))],
  authentication: [rfc(5280, "Internet X.509 PKI Certificate and CRL Profile", l("What a certificate contains and how a chain is validated.", "证书包含什么内容，以及证书链如何验证。"))],
  authorization: [rfc(6749, "The OAuth 2.0 Authorization Framework", l("Delegating limited access without sharing passwords.", "在不共享密码的情况下委托有限访问权限。"))],
  encryption: [
    { label: "NIST FIPS 197 · Advanced Encryption Standard (AES)", href: "https://csrc.nist.gov/pubs/fips/197/final", note: l("The block cipher used by most TLS connections.", "大多数 TLS 连接使用的分组密码。") },
    rfc(8439, "ChaCha20 and Poly1305 for IETF Protocols", l("A stream cipher with an authenticator; shows why a nonce must never repeat.", "带认证的流密码；说明了随机数为何绝不能重复。")),
  ],
  tls: [rfc(8446, "The Transport Layer Security (TLS) Protocol Version 1.3", l("The handshake shown in the Packet Journey.", "数据包旅程中展示的握手。"))],
  firewalls: [rfc(2979, "Behavior of and Requirements for Internet Firewalls", l("What firewalls should and should not break.", "防火墙应该和不应该破坏什么。"))],
  privacy: [rfc(6973, "Privacy Considerations for Internet Protocols", l("Surveillance, correlation and identification as protocol design concerns.", "把监视、关联与识别作为协议设计中的问题。"))],
};
