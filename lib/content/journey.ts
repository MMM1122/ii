/**
 * Packet Journey: a simplified teaching model of opening https://example.test/
 * over HTTPS/TCP (HTTP/1.1 over TLS 1.3). Values are illustrative.
 */
import { l, type L } from "../i18n/plain";

export type Lane = "browser" | "resolver" | "server";

export interface JourneyField {
  k: string;
  v: string;
  note?: L;
}

export interface JourneyMessage {
  id: string;
  from: Lane;
  to: Lane;
  label: string;
  protocol: string;
  encrypted: boolean;
  bytes: number;
  layers: { name: string; fields: JourneyField[] }[];
}

export interface JourneyStage {
  id: string;
  title: L;
  short: L;
  messages: JourneyMessage[];
  /** A local action shown when the stage has no network messages. */
  local?: { lane: Lane; text: L };
  what: L;
  who: L;
  info: L;
  why: L;
  fail: L;
  security: L;
}

export const LANES: { id: Lane; name: L; addr: string }[] = [
  { id: "browser", name: l("Browser", "浏览器"), addr: "192.168.1.23" },
  { id: "resolver", name: l("DNS resolver", "DNS 解析器"), addr: "192.0.2.53" },
  { id: "server", name: l("example.test server", "example.test 服务器"), addr: "198.51.100.10" },
];

const ip = (src: string, dst: string, proto: string, ttl = 64): { name: string; fields: JourneyField[] } => ({
  name: "IPv4",
  fields: [
    { k: "Source address", v: src },
    { k: "Destination address", v: dst },
    { k: "Protocol", v: proto },
    { k: "TTL", v: String(ttl) },
  ],
});

const B = "192.168.1.23";
const R = "192.0.2.53";
const S = "198.51.100.10";
const CP = "51724";

const tcp = (src: string, dst: string, flags: string, seq: number, ack: number | null, len = 0) => ({
  name: "TCP",
  fields: [
    { k: "Source port", v: src },
    { k: "Destination port", v: dst },
    { k: "Flags", v: flags },
    { k: "Sequence number", v: String(seq), note: l("Relative numbers for readability; real ISNs are random 32-bit values.", "为便于阅读使用相对序号；真实的初始序号是随机的 32 位值。") },
    { k: "Acknowledgment number", v: ack === null ? "—" : String(ack) },
    { k: "Payload length", v: `${len} bytes` },
  ],
});

export const STAGES: JourneyStage[] = [
  {
    id: "initiate",
    title: l("Browser initiates a request", "浏览器发起请求"),
    short: l("Initiate", "发起"),
    messages: [],
    local: { lane: "browser", text: l("Parse https://example.test/ → scheme https, host example.test, port 443, path /", "解析 https://example.test/ → 协议 https、主机 example.test、端口 443、路径 /") },
    what: l("You press Enter. The browser parses the URL and decides it needs an IP address for example.test and a secure connection on port 443.", "你按下回车。浏览器解析 URL，确定需要 example.test 的 IP 地址以及 443 端口上的安全连接。"),
    who: l("Only the browser and the operating system — nothing has been sent yet.", "只有浏览器和操作系统——还没有发送任何东西。"),
    info: l("The URL's parts: scheme, hostname, port and path.", "URL 的各部分：协议、主机名、端口和路径。"),
    why: l("Names are for humans; the network needs addresses and a protocol choice before anything can be sent.", "名字是给人看的；在发送任何内容之前，网络需要地址和协议选择。"),
    fail: l("A typo produces a valid-looking but wrong hostname — possibly a look-alike site.", "拼写错误会产生一个看似有效但错误的主机名——可能是仿冒网站。"),
    security: l("Choosing https:// is what later demands authentication and encryption.", "选择 https:// 决定了之后需要认证和加密。"),
  },
  {
    id: "dns",
    title: l("DNS resolution (when not cached)", "DNS 解析（未缓存时）"),
    short: l("DNS", "DNS"),
    messages: [
      {
        id: "dns-q",
        from: "browser",
        to: "resolver",
        label: "DNS query: A? example.test",
        protocol: "DNS / UDP",
        encrypted: false,
        bytes: 72,
        layers: [
          { name: "DNS", fields: [{ k: "ID", v: "0x3c2a" }, { k: "Question", v: "example.test IN A" }, { k: "Recursion desired", v: "yes" }] },
          { name: "UDP", fields: [{ k: "Source port", v: "53411" }, { k: "Destination port", v: "53" }] },
          ip(B, R, "17 (UDP)"),
        ],
      },
      {
        id: "dns-r",
        from: "resolver",
        to: "browser",
        label: "DNS answer: 198.51.100.10 (TTL 300)",
        protocol: "DNS / UDP",
        encrypted: false,
        bytes: 88,
        layers: [
          { name: "DNS", fields: [{ k: "ID", v: "0x3c2a" }, { k: "Answer", v: "example.test A 198.51.100.10" }, { k: "TTL", v: "300 s", note: l("The browser and OS may reuse this answer for 5 minutes.", "浏览器和操作系统可以在 5 分钟内重用此答案。") }] },
          { name: "UDP", fields: [{ k: "Source port", v: "53" }, { k: "Destination port", v: "53411" }] },
          ip(R, B, "17 (UDP)"),
        ],
      },
    ],
    what: l("The stub resolver asks a recursive resolver for example.test's A record and gets back an address.", "存根解析器向递归解析器查询 example.test 的 A 记录并得到一个地址。"),
    who: l("Browser/OS ↔ recursive resolver (which may itself query root, TLD and authoritative servers — omitted here).", "浏览器/操作系统 ↔ 递归解析器（它可能还会查询根、顶级域和权威服务器——此处省略）。"),
    info: l("A question (name, type) and an answer (address, TTL), usually in single UDP datagrams.", "一个问题（名称、类型）和一个答案（地址、TTL），通常各在一个 UDP 数据报中。"),
    why: l("Routers forward by IP address, so the name must be translated first.", "路由器按 IP 地址转发，所以必须先翻译名字。"),
    fail: l("No answer (resolver down), NXDOMAIN (name doesn't exist), or a slow lookup that delays everything after it.", "无应答（解析器宕机）、NXDOMAIN（名字不存在），或一次缓慢的查询拖慢之后的一切。"),
    security: l("Classic DNS is unauthenticated and unencrypted: on-path observers see the name, and forged answers can redirect you (DNSSEC and encrypted DNS address parts of this).", "传统 DNS 既不认证也不加密：路径上的观察者能看到名字，伪造的应答可以重定向你（DNSSEC 和加密 DNS 解决了其中一部分问题）。"),
  },
  {
    id: "tcp",
    title: l("TCP connection establishment", "TCP 连接建立"),
    short: l("TCP", "TCP"),
    messages: [
      { id: "syn", from: "browser", to: "server", label: "SYN  seq=0", protocol: "TCP", encrypted: false, bytes: 60, layers: [tcp(CP, "443", "SYN", 0, null), ip(B, S, "6 (TCP)")] },
      { id: "synack", from: "server", to: "browser", label: "SYN-ACK  seq=0 ack=1", protocol: "TCP", encrypted: false, bytes: 60, layers: [tcp("443", CP, "SYN, ACK", 0, 1), ip(S, B, "6 (TCP)", 52)] },
      { id: "ack", from: "browser", to: "server", label: "ACK  seq=1 ack=1", protocol: "TCP", encrypted: false, bytes: 52, layers: [tcp(CP, "443", "ACK", 1, 1), ip(B, S, "6 (TCP)")] },
    ],
    what: l("A three-way handshake: both sides pick initial sequence numbers and confirm the other's.", "三次握手：双方各自选择初始序号并确认对方的序号。"),
    who: l("Browser (ephemeral port 51724) ↔ server (port 443).", "浏览器（临时端口 51724）↔ 服务器（端口 443）。"),
    info: l("Flags (SYN, ACK), sequence and acknowledgment numbers, window size and options. No application data yet.", "标志（SYN、ACK）、序号和确认号、窗口大小和选项。还没有应用数据。"),
    why: l("Both ends must agree on starting sequence numbers so that loss, duplication and reordering can later be detected.", "两端必须就起始序号达成一致，之后才能检测丢失、重复和乱序。"),
    fail: l("SYN gets no reply (server down or filtered) → timeout; RST → connection refused (nothing listening on 443).", "SYN 没有回复（服务器宕机或被过滤）→ 超时；收到 RST → 连接被拒绝（443 端口无人监听）。"),
    security: l("TCP alone provides no confidentiality or authentication; sequence numbers are randomised to make blind injection hard.", "TCP 本身不提供机密性或认证；序号被随机化以增加盲注入的难度。"),
  },
  {
    id: "tls",
    title: l("TLS handshake", "TLS 握手"),
    short: l("TLS", "TLS"),
    messages: [
      {
        id: "ch",
        from: "browser",
        to: "server",
        label: "ClientHello (SNI, key share)",
        protocol: "TLS 1.3",
        encrypted: false,
        bytes: 517,
        layers: [
          { name: "TLS", fields: [{ k: "Handshake type", v: "ClientHello" }, { k: "Server name (SNI)", v: "example.test", note: l("Visible to observers unless Encrypted Client Hello (ECH) is used.", "除非使用加密 Client Hello（ECH），否则观察者可见。") }, { k: "Cipher suites", v: "TLS_AES_128_GCM_SHA256, …" }, { k: "Key share", v: "x25519 public value" }, { k: "ALPN", v: "http/1.1" }] },
          tcp(CP, "443", "PSH, ACK", 1, 1, 517),
          ip(B, S, "6 (TCP)"),
        ],
      },
      {
        id: "sh",
        from: "server",
        to: "browser",
        label: "ServerHello, Certificate, Finished",
        protocol: "TLS 1.3",
        encrypted: false,
        bytes: 2860,
        layers: [
          { name: "TLS", fields: [{ k: "ServerHello", v: "chosen suite + server key share (plaintext)" }, { k: "Certificate", v: "CN=example.test, issued by Example Test Root CA", note: l("Sent encrypted in TLS 1.3, after the key exchange.", "在 TLS 1.3 中，证书在密钥交换后加密发送。") }, { k: "CertificateVerify", v: "signature proving possession of the private key" }, { k: "Finished", v: "MAC over the whole handshake" }] },
          tcp("443", CP, "PSH, ACK", 1, 518, 2808),
          ip(S, B, "6 (TCP)", 52),
        ],
      },
      {
        id: "cf",
        from: "browser",
        to: "server",
        label: "Finished (encrypted)",
        protocol: "TLS 1.3",
        encrypted: true,
        bytes: 126,
        layers: [
          { name: "TLS", fields: [{ k: "Record type", v: "application_data (wraps Finished)" }, { k: "Content", v: "encrypted" }] },
          tcp(CP, "443", "PSH, ACK", 518, 2809, 74),
          ip(B, S, "6 (TCP)"),
        ],
      },
    ],
    what: l("The browser and server agree on fresh keys, and the server proves it is example.test with a certificate and signature.", "浏览器和服务器协商新的密钥，服务器用证书和签名证明自己是 example.test。"),
    who: l("Browser ↔ server, over the TCP connection just opened.", "浏览器 ↔ 服务器，通过刚建立的 TCP 连接。"),
    info: l("Supported algorithms, key-exchange values, the certificate chain, a signature, and MACs over the transcript.", "支持的算法、密钥交换值、证书链、签名以及对握手记录的 MAC。"),
    why: l("Encryption without authentication could be with an impostor; authentication without fresh keys could be replayed.", "没有认证的加密可能是在和冒充者通信；没有新鲜密钥的认证可能被重放。"),
    fail: l("Certificate expired, wrong name or untrusted issuer → the browser aborts with a warning. No common cipher → handshake failure.", "证书过期、名称不符或签发者不受信 → 浏览器中止并显示警告。没有共同的加密套件 → 握手失败。"),
    security: l("Confidentiality, integrity and server authentication. Still visible: IPs, ports, timing, sizes and (without ECH) the SNI hostname.", "机密性、完整性和服务器认证。仍然可见：IP、端口、时间、大小以及（没有 ECH 时）SNI 主机名。"),
  },
  {
    id: "http-req",
    title: l("HTTP request", "HTTP 请求"),
    short: l("Request", "请求"),
    messages: [
      {
        id: "get",
        from: "browser",
        to: "server",
        label: "GET / (inside TLS)",
        protocol: "HTTP/1.1 over TLS",
        encrypted: true,
        bytes: 421,
        layers: [
          { name: "HTTP (decrypted view)", fields: [{ k: "Request line", v: "GET / HTTP/1.1" }, { k: "Host", v: "example.test" }, { k: "Accept", v: "text/html" }, { k: "Cookie", v: "session=… (if any)" }] },
          { name: "TLS", fields: [{ k: "Record type", v: "application_data" }, { k: "On the wire", v: "ciphertext + authentication tag" }] },
          tcp(CP, "443", "PSH, ACK", 592, 2809, 369),
          ip(B, S, "6 (TCP)"),
        ],
      },
    ],
    what: l("The browser sends an HTTP GET for '/' as encrypted TLS application data.", "浏览器以加密的 TLS 应用数据发送对“/”的 HTTP GET 请求。"),
    who: l("Browser → server application (the web server process).", "浏览器 → 服务器应用（Web 服务器进程）。"),
    info: l("Method, path, headers (Host, Accept, cookies) — all encrypted on the wire.", "方法、路径、首部（Host、Accept、Cookie）——在线路上全部加密。"),
    why: l("This is the actual question the user asked; everything before it was setup.", "这才是用户真正提出的问题；之前的一切都是准备工作。"),
    fail: l("The connection resets, or the request times out because the server is overloaded.", "连接被重置，或者因服务器过载而请求超时。"),
    security: l("Cookies and paths are protected by TLS; an observer sees only an encrypted record of about this size.", "Cookie 和路径受 TLS 保护；观察者只能看到一个大小相近的加密记录。"),
  },
  {
    id: "http-res",
    title: l("Server response", "服务器响应"),
    short: l("Response", "响应"),
    messages: [
      {
        id: "200",
        from: "server",
        to: "browser",
        label: "200 OK + HTML (inside TLS)",
        protocol: "HTTP/1.1 over TLS",
        encrypted: true,
        bytes: 5120,
        layers: [
          { name: "HTTP (decrypted view)", fields: [{ k: "Status line", v: "HTTP/1.1 200 OK" }, { k: "Content-Type", v: "text/html; charset=utf-8" }, { k: "Content-Length", v: "4980" }, { k: "Body", v: "<!doctype html>…" }] },
          { name: "TLS", fields: [{ k: "Record type", v: "application_data" }] },
          tcp("443", CP, "PSH, ACK", 2809, 961, 5068),
          ip(S, B, "6 (TCP)", 52),
        ],
      },
    ],
    local: { lane: "server", text: l("Server reads / generates the page", "服务器读取 / 生成页面") },
    what: l("The server processes the request and returns a status code, headers and the HTML body.", "服务器处理请求，返回状态码、首部和 HTML 主体。"),
    who: l("Server application → browser.", "服务器应用 → 浏览器。"),
    info: l("Status (200 OK), content type and length, caching headers, and the body — possibly split over many TCP segments.", "状态（200 OK）、内容类型和长度、缓存首部以及主体——可能被分成多个 TCP 报文段。"),
    why: l("HTTP is request/response: the server only speaks when asked.", "HTTP 是请求/响应模式：服务器只在被询问时才回应。"),
    fail: l("404 (no such resource), 500 (server error), 503 (overloaded) — or lost segments that TCP must retransmit.", "404（无此资源）、500（服务器错误）、503（过载）——或需要 TCP 重传的丢失报文段。"),
    security: l("Integrity: TLS ensures the page was not modified in transit. It says nothing about whether the server itself is trustworthy.", "完整性：TLS 确保页面在传输中未被修改，但不能说明服务器本身是否可信。"),
  },
  {
    id: "arrive",
    title: l("Response reaches the browser", "响应到达浏览器"),
    short: l("Render", "渲染"),
    messages: [
      { id: "fin-ack", from: "browser", to: "server", label: "ACK (received)", protocol: "TCP", encrypted: false, bytes: 52, layers: [tcp(CP, "443", "ACK", 961, 7877), ip(B, S, "6 (TCP)")] },
    ],
    local: { lane: "browser", text: l("Decrypt, verify, parse HTML, render — then fetch more resources", "解密、验证、解析 HTML、渲染——然后获取更多资源") },
    what: l("The browser acknowledges the data, decrypts and verifies it, parses the HTML and starts rendering.", "浏览器确认收到数据，解密并验证，解析 HTML 并开始渲染。"),
    who: l("Browser (TCP ACK back to server; rendering is local).", "浏览器（向服务器回送 TCP ACK；渲染在本地进行）。"),
    info: l("ACKs confirm receipt; the HTML references more resources, which often reuse the same connection.", "ACK 确认收到；HTML 引用了更多资源，这些资源通常复用同一连接。"),
    why: l("TCP must know what arrived to free its buffers and detect loss.", "TCP 必须知道哪些已到达，才能释放缓冲区并检测丢失。"),
    fail: l("Mixed content (http:// resources on an https:// page) or a resource server that fails.", "混合内容（https:// 页面上的 http:// 资源）或某个资源服务器失败。"),
    security: l("The padlock means the channel to example.test is authenticated and encrypted — not that the site's content is safe.", "锁形图标表示到 example.test 的通道经过认证和加密——并不表示网站内容是安全的。"),
  },
];
