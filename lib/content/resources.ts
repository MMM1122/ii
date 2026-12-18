import { l, type L } from "@/lib/i18n/plain";

export interface Resource {
  id: string;
  title: string;
  org: string;
  url: string;
  kind: "course" | "book" | "lab" | "tool" | "practice";
  focus: L;
  use: L;
}

/** Curated external links. We link to official sources and do not reproduce their material. */
export const RESOURCES: Resource[] = [
  {
    id: "ubc-317",
    title: "CPSC 317 — Introduction to Computer Networking",
    org: "University of British Columbia (course calendar)",
    url: "https://vancouver.calendar.ubc.ca/course-descriptions/courses/cpscv-317",
    kind: "course",
    focus: l("Official course description, credits and prerequisites.", "官方课程描述、学分与先修要求。"),
    use: l("Check what the course officially covers; this site's roadmap is provisional and unofficial.", "核对课程的官方内容；本站路线图是暂定的、非官方的。"),
  },
  {
    id: "kurose-ross",
    title: "Computer Networking: A Top-Down Approach",
    org: "J. Kurose & K. Ross",
    url: "https://gaia.cs.umass.edu/kurose_ross/index.php",
    kind: "book",
    focus: l("Textbook companion site: interactive problems, lecture videos, applets.", "教材配套网站：交互习题、讲座视频、小程序。"),
    use: l("Deepen any lesson here; the layer order on this site follows the same top-down idea.", "深入学习本站任一课程；本站同样采用自顶向下的分层顺序。"),
  },
  {
    id: "wireshark",
    title: "Wireshark Labs",
    org: "Kurose & Ross companion site",
    url: "https://gaia.cs.umass.edu/kurose_ross/wireshark.php",
    kind: "lab",
    focus: l("Guided packet-capture labs for HTTP, DNS, TCP, IP, Ethernet/ARP and TLS.", "HTTP、DNS、TCP、IP、以太网/ARP 与 TLS 的抓包实验指南。"),
    use: l("After Packet Journey and Protocol Anatomy, look at the same headers in real captures on your own machine.", "学完数据包旅程与协议解剖后，在自己的电脑上用真实抓包查看同样的首部。"),
  },
  {
    id: "cs144",
    title: "CS144 — Introduction to Computer Networking",
    org: "Stanford University",
    url: "https://cs144.github.io/",
    kind: "course",
    focus: l("Public course page with lab assignments that build a TCP implementation.", "公开课程页面，实验作业会逐步实现 TCP。"),
    use: l("Go beyond the Reliability Lab's simplified model and implement the real mechanisms.", "超越可靠性实验的简化模型，亲手实现真实机制。"),
  },
  {
    id: "packet-tracer",
    title: "Cisco Packet Tracer",
    org: "Cisco Networking Academy",
    url: "https://www.netacad.com/cisco-packet-tracer",
    kind: "tool",
    focus: l("Network simulation tool for configuring routers, switches and hosts.", "用于配置路由器、交换机和主机的网络仿真工具。"),
    use: l("Practise device configuration once the Playground's abstract model feels familiar.", "熟悉游乐场的抽象模型后，练习真实设备配置。"),
  },
  {
    id: "thm-netfund",
    title: "Network Fundamentals",
    org: "TryHackMe",
    url: "https://tryhackme.com/module/network-fundamentals",
    kind: "practice",
    focus: l("Guided rooms on networking basics inside sandboxed lab machines.", "在沙箱实验机中学习网络基础的引导式房间。"),
    use: l("Hands-on practice in an environment built and authorised for it.", "在专门搭建并获授权的环境中动手练习。"),
  },
  {
    id: "portswigger",
    title: "Web Security Academy",
    org: "PortSwigger",
    url: "https://portswigger.net/web-security",
    kind: "practice",
    focus: l("Free web-security learning paths with deliberately vulnerable labs.", "免费的 Web 安全学习路径，配有故意设计的漏洞实验。"),
    use: l("Continue from the Security Lab's HTTP/HTTPS and trust experiments to application-layer security.", "从安全实验室的 HTTP/HTTPS 与信任实验继续深入应用层安全。"),
  },
  {
    id: "cryptohack",
    title: "CryptoHack",
    org: "CryptoHack",
    url: "https://cryptohack.org/",
    kind: "practice",
    focus: l("Puzzle-based introduction to modern cryptography.", "以解谜方式学习现代密码学。"),
    use: l("Learn the mathematics behind the encryption that the Confidentiality experiment treats as a black box.", "学习机密性实验中被视为黑盒的加密背后的数学。"),
  },
];

export const RESOURCE_BY_ID: Record<string, Resource> = Object.fromEntries(RESOURCES.map((r) => [r.id, r]));
