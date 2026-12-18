import { l, type L } from "../i18n/plain";

export interface Comparison {
  id: string;
  title: L;
  columns: L[];
  rows: { aspect: L; values: L[] }[];
  takeaway: L;
}

export const COMPARISONS: Comparison[] = [
  {
    id: "tcp-udp",
    title: l("TCP vs UDP", "TCP 与 UDP"),
    columns: [l("TCP", "TCP"), l("UDP", "UDP")],
    rows: [
      { aspect: l("Connection", "连接"), values: [l("Connection-oriented (3-way handshake)", "面向连接（三次握手）"), l("Connectionless", "无连接")] },
      { aspect: l("Reliability", "可靠性"), values: [l("ACKs + retransmission; in-order byte stream", "确认 + 重传；有序字节流"), l("Best effort; may lose, duplicate, reorder", "尽力而为；可能丢失、重复、乱序")] },
      { aspect: l("Header size", "首部大小"), values: [l("20 bytes minimum", "至少 20 字节"), l("8 bytes", "8 字节")] },
      { aspect: l("Congestion control", "拥塞控制"), values: [l("Yes", "有"), l("No (application's job)", "无（由应用负责）")] },
      { aspect: l("Message boundaries", "消息边界"), values: [l("None — a byte stream", "无——字节流"), l("Preserved — each datagram stands alone", "保留——每个数据报独立")] },
      { aspect: l("Typical uses", "典型用途"), values: [l("Web (HTTP/1.1, HTTP/2), email, file transfer", "Web（HTTP/1.1、HTTP/2）、邮件、文件传输"), l("DNS, voice/video, games, QUIC (HTTP/3)", "DNS、音视频、游戏、QUIC（HTTP/3）")] },
    ],
    takeaway: l("UDP is not 'worse TCP': it lets the application decide which reliability it needs.", "UDP 不是“更差的 TCP”：它让应用自己决定需要哪种可靠性。"),
  },
  {
    id: "ip-mac",
    title: l("IP vs MAC address", "IP 地址与 MAC 地址"),
    columns: [l("IP address", "IP 地址"), l("MAC address", "MAC 地址")],
    rows: [
      { aspect: l("Layer", "层"), values: [l("Network (L3)", "网络层（L3）"), l("Link (L2)", "链路层（L2）")] },
      { aspect: l("Scope", "范围"), values: [l("End to end across networks", "跨网络端到端"), l("One link / local network only", "仅限一条链路/局域网")] },
      { aspect: l("Structure", "结构"), values: [l("Hierarchical (prefix + host)", "分层（前缀 + 主机）"), l("Flat 48-bit identifier", "扁平的 48 位标识符")] },
      { aspect: l("Changes per hop?", "每跳是否改变？"), values: [l("No (except through NAT)", "否（NAT 除外）"), l("Yes — rewritten by every router", "是——每台路由器都会改写")] },
      { aspect: l("Assigned by", "分配者"), values: [l("Network configuration (DHCP, static)", "网络配置（DHCP、静态）"), l("Manufacturer (can be changed or randomised)", "制造商（可修改或随机化）")] },
    ],
    takeaway: l("IP answers 'where is the destination?'; MAC answers 'which device on this wire gets the frame next?'", "IP 回答“目的地在哪里？”；MAC 回答“这条线路上下一个接收帧的设备是哪个？”"),
  },
  {
    id: "router-switch",
    title: l("Router vs Switch", "路由器与交换机"),
    columns: [l("Router", "路由器"), l("Switch", "交换机")],
    rows: [
      { aspect: l("Layer", "层"), values: [l("Network (L3)", "网络层（L3）"), l("Link (L2)", "链路层（L2）")] },
      { aspect: l("Forwards by", "转发依据"), values: [l("Destination IP, longest-prefix match", "目的 IP，最长前缀匹配"), l("Destination MAC, learned table", "目的 MAC，学习得到的表")] },
      { aspect: l("Table built by", "表的构建方式"), values: [l("Routing protocols / configuration", "路由协议/配置"), l("Self-learning from source MACs", "从源 MAC 自学习")] },
      { aspect: l("Modifies frame?", "是否修改帧？"), values: [l("Yes: new MAC header, TTL − 1, new checksum", "是：新 MAC 首部、TTL − 1、新校验和"), l("No: forwards frames unchanged", "否：原样转发帧")] },
      { aspect: l("Connects", "连接对象"), values: [l("Different networks", "不同网络"), l("Hosts within one network", "同一网络内的主机")] },
    ],
    takeaway: l("Switches build a local network; routers connect networks into an internet.", "交换机构建局域网；路由器把网络连接成互联网。"),
  },
  {
    id: "http-https",
    title: l("HTTP vs HTTPS", "HTTP 与 HTTPS"),
    columns: [l("HTTP", "HTTP"), l("HTTPS", "HTTPS")],
    rows: [
      { aspect: l("Default port", "默认端口"), values: [l("80", "80"), l("443", "443")] },
      { aspect: l("Message format", "消息格式"), values: [l("HTTP", "HTTP"), l("Identical HTTP, inside TLS records", "完全相同的 HTTP，封装在 TLS 记录中")] },
      { aspect: l("Confidentiality", "机密性"), values: [l("None — readable on path", "无——路径上可读"), l("Content encrypted", "内容已加密")] },
      { aspect: l("Integrity", "完整性"), values: [l("None — modifiable on path", "无——路径上可篡改"), l("Tampering detected", "篡改可被检测")] },
      { aspect: l("Server authentication", "服务器认证"), values: [l("None", "无"), l("Certificate verified against trusted CAs", "依据受信任 CA 验证证书")] },
      { aspect: l("Still visible", "仍然可见"), values: [l("Everything", "一切"), l("IPs, ports, sizes, timing, usually SNI and DNS", "IP、端口、大小、时间，通常还有 SNI 和 DNS")] },
    ],
    takeaway: l("HTTPS protects the conversation, not the fact that the conversation happened.", "HTTPS 保护的是对话内容，而不是对话发生这一事实。"),
  },
  {
    id: "pdus",
    title: l("Packet vs Segment vs Frame", "分组、报文段与帧"),
    columns: [l("Segment / datagram", "报文段 / 数据报"), l("Packet", "分组"), l("Frame", "帧")],
    rows: [
      { aspect: l("Layer", "层"), values: [l("Transport (TCP segment, UDP datagram)", "传输层（TCP 报文段、UDP 数据报）"), l("Network (IP packet / datagram)", "网络层（IP 分组/数据报）"), l("Link (Ethernet frame)", "链路层（以太网帧）")] },
      { aspect: l("Header adds", "首部增加"), values: [l("Ports, sequence/ACK numbers, checksum", "端口、序号/确认号、校验和"), l("IP addresses, TTL, protocol", "IP 地址、TTL、协议"), l("MAC addresses, EtherType, + CRC trailer", "MAC 地址、EtherType，+ CRC 尾部")] },
      { aspect: l("Survives across", "存活范围"), values: [l("End to end", "端到端"), l("End to end (TTL decremented)", "端到端（TTL 递减）"), l("One hop only", "仅一跳")] },
      { aspect: l("Contains", "包含"), values: [l("Application data", "应用数据"), l("A segment", "一个报文段"), l("A packet", "一个分组")] },
    ],
    takeaway: l("Same bits, different names: each name says which layer's header you are looking at.", "相同的比特，不同的名字：每个名字说明你在看哪一层的首部。"),
  },
];

export const LAYERS: { id: string; name: L; pdu: L; addressing: L; device: L; examples: string; role: L }[] = [
  { id: "app", name: l("Application", "应用层"), pdu: l("Message", "消息"), addressing: l("Names, URLs", "名字、URL"), device: l("Hosts", "主机"), examples: "HTTP, DNS, SMTP", role: l("What the program wants to say.", "程序想要表达的内容。") },
  { id: "transport", name: l("Transport", "传输层"), pdu: l("Segment / datagram", "报文段 / 数据报"), addressing: l("Ports", "端口"), device: l("Hosts", "主机"), examples: "TCP, UDP, QUIC", role: l("Process-to-process delivery; optional reliability.", "进程到进程的交付；可选的可靠性。") },
  { id: "network", name: l("Network", "网络层"), pdu: l("Packet", "分组"), addressing: l("IP addresses", "IP 地址"), device: l("Routers", "路由器"), examples: "IPv4, IPv6, ICMP", role: l("Host-to-host delivery across many networks.", "跨越多个网络的主机到主机交付。") },
  { id: "link", name: l("Link", "链路层"), pdu: l("Frame", "帧"), addressing: l("MAC addresses", "MAC 地址"), device: l("Switches", "交换机"), examples: "Ethernet, Wi-Fi", role: l("Delivery across one link / local network.", "在一条链路/局域网内交付。") },
  { id: "physical", name: l("Physical", "物理层"), pdu: l("Bits / symbols", "比特 / 符号"), addressing: l("—", "—"), device: l("Cables, radios, repeaters", "线缆、无线电、中继器"), examples: "1000BASE-T, fibre, 802.11 PHY", role: l("Turning bits into signals and back.", "把比特转换为信号，再还原为比特。") },
];
