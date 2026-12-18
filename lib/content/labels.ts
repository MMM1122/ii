import type { NodeType } from "../engine/graph";
import type { DropReason, LogEntry } from "../engine/packetSim";
import { l, type L } from "../i18n/plain";

export const NODE_TYPE_LABEL: Record<NodeType, L> = {
  client: l("Client", "客户端"),
  server: l("Server", "服务器"),
  router: l("Router", "路由器"),
  switch: l("Switch", "交换机"),
  firewall: l("Firewall", "防火墙"),
  dns: l("DNS Server", "DNS 服务器"),
};

export const NODE_TYPE_ROLE: Record<NodeType, L> = {
  client: l("An end host that starts conversations. It does not forward other hosts' traffic.", "发起通信的终端主机，不转发其他主机的流量。"),
  server: l("An end host that waits for requests and responds.", "等待请求并作出响应的终端主机。"),
  router: l("Forwards packets between networks using a forwarding table built from routing.", "根据路由计算出的转发表，在网络之间转发数据包。"),
  switch: l("Forwards frames inside one local network. (Simplified here as a forwarding node.)", "在同一局域网内转发帧。（此处简化为一个转发节点。）"),
  firewall: l("Forwards traffic only if its first-match rule list allows it; otherwise denies by default.", "只有当首条匹配规则允许时才转发流量，否则默认拒绝。"),
  dns: l("Answers name lookups such as example.test → 198.51.100.10.", "响应域名查询，例如 example.test → 198.51.100.10。"),
};

export const DROP_REASON_LABEL: Record<DropReason, L> = {
  "queue-full": l("queue full", "队列已满"),
  "no-route": l("no route to destination", "没有到达目的地的路由"),
  "link-loss": l("lost on link", "链路丢失"),
  firewall: l("blocked by firewall", "被防火墙阻止"),
  "link-down": l("link went down", "链路中断"),
  ttl: l("hop limit exceeded", "超出跳数限制"),
};

export function describeLog(e: LogEntry, name: (id: string) => string, lang: "en" | "zh"): string {
  const p = `#${e.packetId}`;
  const at = name(e.node);
  const zh = lang === "zh";
  switch (e.kind) {
    case "generated":
      return zh ? `数据包 ${p} 在 ${at} 生成，目的地 ${name(e.to!)}` : `Packet ${p} generated at ${at} for ${name(e.to!)}`;
    case "route":
      return zh
        ? `为 ${p} 选择路由：${e.path!.map(name).join(" → ")}（代价 ${e.cost}）`
        : `Route selected for ${p}: ${e.path!.map(name).join(" → ")} (cost ${e.cost})`;
    case "enqueued":
      return zh ? `${p} 进入 ${at} 的队列（长度 ${e.queue}）` : `${p} enters queue at ${at} (length ${e.queue})`;
    case "forwarded":
      return zh ? `${at} 将 ${p} 转发到 ${name(e.to!)}` : `${at} forwards ${p} to ${name(e.to!)}`;
    case "allowed":
      return zh ? `防火墙 ${at} 允许 ${p}` : `Firewall ${at} allows ${p}`;
    case "dropped": {
      const r = DROP_REASON_LABEL[e.reason!];
      return zh ? `${p} 在 ${at} 被丢弃：${r.zh}` : `${p} dropped at ${at}: ${r.en}`;
    }
    case "delivered":
      return zh ? `${p} 到达目的地 ${at}` : `${p} reached destination ${at}`;
  }
}
