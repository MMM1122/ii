/**
 * Prediction checkpoints for the Packet Journey: before a stage is revealed,
 * the learner predicts what must happen next. Keyed by the id of the stage
 * about to be shown. Generated pedagogical examples.
 */
import { l, type L } from "../i18n/plain";

export interface Checkpoint {
  question: L;
  options: L[];
  answer: number;
  explain: L;
}

export const CHECKPOINTS: Record<string, Checkpoint> = {
  dns: {
    question: l("The browser only knows the name example.test. What does it need before it can contact the server?", "浏览器只知道名称 example.test。在联系服务器之前，它需要什么？"),
    options: [
      l("The server's certificate", "服务器的证书"),
      l("The server's IP address, from its DNS cache or a resolver", "服务器的 IP 地址，来自 DNS 缓存或解析器"),
      l("The server's MAC address", "服务器的 MAC 地址"),
      l("Nothing; routers understand names", "什么都不需要；路由器能理解名称"),
    ],
    answer: 1,
    explain: l("Routers forward by IP address, so the name must be resolved first. A cached answer skips the network entirely; otherwise a resolver is asked over UDP port 53.", "路由器按 IP 地址转发，所以必须先解析名称。若有缓存则完全不需要网络；否则通过 UDP 53 端口询问解析器。"),
  },
  tcp: {
    question: l("The browser now has 198.51.100.10. What has to happen before any HTTPS bytes can flow over TCP?", "浏览器现在拿到了 198.51.100.10。在任何 HTTPS 字节通过 TCP 传输之前，必须先发生什么？"),
    options: [
      l("A three-way handshake (SYN, SYN-ACK, ACK) to agree on sequence numbers", "三次握手（SYN、SYN-ACK、ACK），以协商序列号"),
      l("A second DNS lookup to confirm the address", "第二次 DNS 查询以确认地址"),
      l("The TLS handshake, which runs before TCP", "TLS 握手，它在 TCP 之前进行"),
      l("Nothing; TCP sends data immediately", "什么都不需要；TCP 会立刻发送数据"),
    ],
    answer: 0,
    explain: l("TCP is connection-oriented: both sides pick initial sequence numbers and confirm them, which costs one round trip before data.", "TCP 是面向连接的：双方选择初始序列号并相互确认，在发送数据前要花一个往返。"),
  },
  tls: {
    question: l("TCP is connected. Why can't the browser send GET / yet?", "TCP 已连接。为什么浏览器还不能发送 GET /？"),
    options: [
      l("The server has not opened port 443", "服务器还没有打开 443 端口"),
      l("HTTP must wait for the DNS TTL to expire", "HTTP 必须等待 DNS TTL 过期"),
      l("The router has to approve the request", "路由器必须批准该请求"),
      l("For https, it must first verify the server's identity and agree on encryption keys (TLS)", "对于 https，必须先验证服务器身份并协商加密密钥（TLS）"),
    ],
    answer: 3,
    explain: l("The TLS handshake authenticates the server with its certificate and derives session keys, so the request that follows is private and tamper-evident.", "TLS 握手通过证书认证服务器并派生会话密钥，因此随后的请求是私密的，且篡改可被发现。"),
  },
  "http-req": {
    question: l("The browser sends GET / inside TLS. What can a passive observer on the network see of it?", "浏览器在 TLS 中发送 GET /。网络上的被动观察者能看到它的什么？"),
    options: [
      l("The full request, including the path and cookies", "完整的请求，包括路径和 Cookie"),
      l("Nothing at all, not even that a connection exists", "什么都看不到，连连接是否存在都不知道"),
      l("Only that encrypted application data of some size went to 198.51.100.10:443, and when", "只能看到某个大小的加密应用数据在某个时间发往 198.51.100.10:443"),
      l("The path, but not the cookies", "能看到路径，但看不到 Cookie"),
    ],
    answer: 2,
    explain: l("The HTTP request is encrypted inside TLS records. IP addresses, ports, sizes and timing stay visible because routers need some of them and the rest cannot be hidden by encryption alone.", "HTTP 请求被加密在 TLS 记录中。IP 地址、端口、大小和时间仍可见：路由器需要其中一部分，其余的仅靠加密无法隐藏。"),
  },
  "http-res": {
    question: l("The server's response spans several TCP segments. What makes sure the browser gets the bytes complete and in order?", "服务器的响应跨越多个 TCP 报文段。是什么保证浏览器按顺序完整地收到这些字节？"),
    options: [
      l("IP, which never reorders packets", "IP，它从不重排数据包"),
      l("TCP sequence numbers, acknowledgments and retransmission", "TCP 的序列号、确认和重传"),
      l("TLS, which retransmits lost records", "TLS，它会重传丢失的记录"),
      l("The server sends everything twice", "服务器把所有内容发送两次"),
    ],
    answer: 1,
    explain: l("IP is best effort. TCP numbers every byte, reorders out-of-order segments, and retransmits anything not acknowledged in time.", "IP 是尽力而为的。TCP 为每个字节编号、重排乱序的报文段，并重传未及时确认的数据。"),
  },
  arrive: {
    question: l("The HTML has arrived. It references a stylesheet on the same server. What usually happens next?", "HTML 已经到达，其中引用了同一服务器上的一个样式表。接下来通常会发生什么？"),
    options: [
      l("The browser reuses the open connection and requests the stylesheet right away", "浏览器复用已打开的连接，立即请求样式表"),
      l("A brand-new DNS lookup, TCP handshake and TLS handshake for every file", "为每个文件重新进行 DNS 查询、TCP 握手和 TLS 握手"),
      l("The server pushes the whole website at once", "服务器一次性推送整个网站"),
      l("Nothing; HTML pages cannot load other files", "什么都不会发生；HTML 页面无法加载其他文件"),
    ],
    answer: 0,
    explain: l("Persistent connections let later requests skip DNS, TCP and TLS setup. That is why the first request of a page is the slowest.", "持久连接使后续请求可以跳过 DNS、TCP 和 TLS 的建立过程。这就是页面的第一个请求最慢的原因。"),
  },
};
