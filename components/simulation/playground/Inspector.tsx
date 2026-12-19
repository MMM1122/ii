"use client";
import { usePlayground } from "@/store/playground";
import { useT, l } from "@/lib/i18n";
import { Button, NumberInput, Panel, Slider, Stat, Toggle } from "@/components/ui/primitives";
import { NODE_TYPE_LABEL, NODE_TYPE_ROLE } from "@/lib/content/labels";
import { NodeIcon } from "@/components/visualization/NodeIcon";
import { RuleEditor } from "@/components/simulation/RuleEditor";
import { useSimCtx } from "./context";
import type { Selection } from "./Playground";

export function Inspector({ selection, onClear }: { selection: Selection; onClear: () => void }) {
  const { t } = useT();
  const { sim } = useSimCtx();
  const store = usePlayground();

  if (!selection) {
    return (
      <Panel title={l("Inspector", "检查器")}>
        <p className="text-[12.5px] leading-relaxed text-muted">
          {t(
            l(
              "Click a node or link to inspect and edit it. Drag between the small handles on two nodes to connect them. Press Delete to remove the selection.",
              "点击节点或链路以查看和编辑。在两个节点的小圆点之间拖动即可连接。按 Delete 删除所选对象。",
            ),
          )}
        </p>
      </Panel>
    );
  }

  if (selection.kind === "node") {
    const n = store.topology.nodes.find((x) => x.id === selection.id);
    if (!n) return null;
    const st = sim.nodes.get(n.id);
    const table = n.type === "router" || n.type === "switch" || n.type === "firewall";
    return (
      <Panel
        title={l("Node", "节点")}
        actions={
          <Button size="sm" variant="ghost" onClick={onClear}>
            ✕
          </Button>
        }
      >
        <div className="flex items-center gap-2">
          <NodeIcon type={n.type} size={22} />
          <input
            aria-label="Display name"
            value={n.name}
            onChange={(e) => store.updateNode(n.id, { name: e.target.value })}
            className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[15px] font-medium text-fg hover:border-line focus:border-line-strong"
          />
        </div>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-[11.5px]">
          <dt className="text-faint">{t(l("Node ID", "节点 ID"))}</dt>
          <dd className="truncate text-muted">{n.id}</dd>
          <dt className="text-faint">{t(l("Type", "类型"))}</dt>
          <dd className="text-muted">{t(NODE_TYPE_LABEL[n.type])}</dd>
          <dt className="text-faint">{t(l("Address", "地址"))}</dt>
          <dd>
            <input
              aria-label="Address"
              value={n.address}
              onChange={(e) => store.updateNode(n.id, { address: e.target.value })}
              className="w-full rounded border border-transparent bg-transparent text-muted hover:border-line"
            />
          </dd>
        </dl>
        <p className="mt-2 text-[12px] text-muted">{t(NODE_TYPE_ROLE[n.type])}</p>
        <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3">
          <Stat label={l("Queue", "队列")} value={sim.queueLength(n.id)} tone={sim.queueLength(n.id) > n.queueCapacity * 0.75 ? "red" : "default"} />
          <Stat label={l("In", "入")} value={st ? st.received + st.generated : 0} />
          <Stat label={l("Out", "出")} value={st?.sent ?? 0} />
          <Stat label={l("Dropped", "丢弃")} value={st?.dropped ?? 0} tone={st?.dropped ? "red" : "muted"} />
        </div>
        <div className="mt-3 space-y-2">
          <Slider label={l("Service rate (packets/s)", "处理速率（包/秒）")} value={n.serviceRate} min={1} max={400} onChange={(v) => store.updateNode(n.id, { serviceRate: v })} />
          <Slider label={l("Queue capacity", "队列容量")} value={n.queueCapacity} min={0} max={100} onChange={(v) => store.updateNode(n.id, { queueCapacity: v })} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => store.setEndpoints({ source: n.id })}>{t(l("Set as source", "设为源"))}</Button>
          <Button size="sm" onClick={() => store.setEndpoints({ destination: n.id })}>{t(l("Set as destination", "设为目的地"))}</Button>
          <Button size="sm" variant="danger" onClick={() => { store.removeNodes([n.id]); onClear(); }}>{t(l("Delete", "删除"))}</Button>
        </div>
        {table && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Forwarding table", "转发表"))}</div>
            <table className="w-full font-mono text-[11px]">
              <tbody>
                {store.topology.nodes
                  .filter((d) => d.id !== n.id && (d.type === "client" || d.type === "server" || d.type === "dns"))
                  .map((d) => {
                    const hop = sim.nextHop(n.id, d.id);
                    return (
                      <tr key={d.id}>
                        <td className="py-0.5 text-muted">{d.name}</td>
                        <td className={`py-0.5 text-right ${hop ? "text-fg" : "text-red"}`}>{hop ? `→ ${sim.node(hop)?.name}` : t(l("unreachable", "不可达"))}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        {n.type === "firewall" && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-1.5 text-[11px] uppercase tracking-wider text-faint">{t(l("Firewall rules (first match wins)", "防火墙规则（首条匹配生效）"))}</div>
            <RuleEditor rules={store.rules} onChange={store.setRules} compact />
          </div>
        )}
      </Panel>
    );
  }

  const lk = store.topology.links.find((x) => x.id === selection.id);
  if (!lk) return null;
  const a = store.topology.nodes.find((x) => x.id === lk.source);
  const b = store.topology.nodes.find((x) => x.id === lk.target);
  const txMs = (1500 * 8) / (lk.bandwidth * 1000);
  return (
    <Panel
      title={l("Link", "链路")}
      subtitle={`${a?.name} ↔ ${b?.name}`}
      actions={
        <Button size="sm" variant="ghost" onClick={onClear}>
          ✕
        </Button>
      }
    >
      <div className="space-y-3">
        <Toggle checked={lk.up} onChange={(v) => store.updateLink(lk.id, { up: v })} label={lk.up ? l("Link is up", "链路已连通") : l("Link is down", "链路已断开")} />
        <Slider label={l("Latency (propagation, ms)", "时延（传播，毫秒）")} value={lk.latency} min={0} max={200} onChange={(v) => store.updateLink(lk.id, { latency: v })} />
        <Slider label={l("Bandwidth (Mbit/s)", "带宽（Mbit/s）")} value={lk.bandwidth} min={0.5} max={100} step={0.5} onChange={(v) => store.updateLink(lk.id, { bandwidth: v })} hint={l(`Transmission delay for 1500 B: ${txMs.toFixed(2)} ms`, `1500 字节的传输时延：${txMs.toFixed(2)} 毫秒`)} />
        <Slider label={l("Packet loss probability", "丢包概率")} value={lk.loss} min={0} max={0.9} step={0.01} onChange={(v) => store.updateLink(lk.id, { loss: v })} format={(v) => `${Math.round(v * 100)}%`} />
        <NumberInput label={l("Routing cost", "路由代价")} value={lk.cost} min={0} max={999} onChange={(v) => store.updateLink(lk.id, { cost: v })} />
        <Button size="sm" variant="danger" onClick={() => { store.removeLinks([lk.id]); onClear(); }}>
          {t(l("Disconnect (delete link)", "断开（删除链路）"))}
        </Button>
      </div>
    </Panel>
  );
}
