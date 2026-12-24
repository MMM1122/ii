"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DEFAULT_ENCAP, encapsulate, headersOnSegment, HOP_PATH, type EncapsulationInput } from "@/lib/engine/protocols";
import { COMPARISONS, LAYERS } from "@/lib/content/comparisons";
import { useT, l, type L } from "@/lib/i18n";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { Button, Note, PageHeader, Panel, Segmented, SourceTag, Tabs } from "@/components/ui/primitives";
import { useVisitLab } from "@/components/simulation/hooks";

type LayerId = "app" | "transport" | "network" | "link";
const LAYER_COLOR: Record<LayerId | "physical", string> = {
  app: "var(--violet)",
  transport: "var(--cyan)",
  network: "var(--amber)",
  link: "var(--teal)",
  physical: "var(--muted)",
};
const LEVEL_NAMES: L[] = [
  l("HTTP message", "HTTP 消息"),
  l("Transport segment", "传输层报文段"),
  l("IP packet", "IP 分组"),
  l("Ethernet frame", "以太网帧"),
  l("Bits on the wire", "线路上的比特"),
];

export function ProtocolAnatomy() {
  const { t } = useT();
  useVisitLab("protocols");
  const [input, setInput] = useState<EncapsulationInput>(DEFAULT_ENCAP);
  const [level, setLevel] = useState(0);
  const [inspect, setInspect] = useState<LayerId | "trailer">("app");
  const [hop, setHop] = useState(0);
  const [view, setView] = useState<"logical" | "physical">("physical");
  const [cmp, setCmp] = useState(COMPARISONS[0].id);

  const enc = useMemo(() => encapsulate(input), [input]);
  const layerById = (id: LayerId) => enc.layers.find((x) => x.id === id)!;
  const shown: LayerId[] = (["link", "network", "transport"] as LayerId[]).filter((_, i) => level >= 3 - i);
  const sizeAt = [enc.payloadBytes, enc.payloadBytes + layerById("transport").headerBytes, enc.payloadBytes + layerById("transport").headerBytes + 20, enc.totalBytes, enc.totalBytes];
  const pduName = [l("message", "消息"), input.transport === "TCP" ? l("segment", "报文段") : l("datagram", "数据报"), l("packet", "分组"), l("frame", "帧"), l("bits", "比特")];

  const inspected = inspect === "trailer" ? layerById("link") : layerById(inspect);
  const fieldsToShow = inspect === "trailer" ? inspected.fields.filter((f) => f.key === "fcs" || f.key === "padding") : inspect === "link" ? inspected.fields.filter((f) => f.key !== "fcs" && f.key !== "padding") : inspected.fields;

  const bits = useMemo(() => {
    const out: number[] = [];
    for (const b of enc.frameBytes.slice(0, 6)) for (let i = 7; i >= 0; i--) out.push((b >> i) & 1);
    return out;
  }, [enc.frameBytes]);

  const seg = headersOnSegment(hop);
  const comparison = COMPARISONS.find((c) => c.id === cmp)!;

  const block = (id: LayerId | "trailer", label: string, bytes: number, grow = false) => {
    const color = LAYER_COLOR[id === "trailer" ? "link" : id];
    const active = inspect === id;
    return (
      <motion.button
        key={id}
        layout
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.92 }}
        transition={{ duration: 0.25 }}
        type="button"
        onClick={() => setInspect(id)}
        className={`flex min-w-[78px] flex-col justify-center rounded-md border px-2.5 py-2 text-left ${grow ? "flex-1" : ""}`}
        style={{ borderColor: active ? color : "var(--line-strong)", background: `color-mix(in srgb, ${color} ${active ? 16 : 7}%, transparent)` }}
      >
        <span className="font-mono text-[11px]" style={{ color }}>{label}</span>
        <span className="font-mono text-[10px] text-muted">{bytes} B</span>
      </motion.button>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow={l("Protocol anatomy", "协议解剖")}
        title={l("Information under the microscope", "显微镜下的信息")}
        lead={l(
          "Wrap a real HTTP message layer by layer. Each header below is built byte by byte; checksums and the Ethernet CRC are computed over those bytes, so editing the message changes them.",
          "逐层包装一条真实的 HTTP 消息。下面的每个首部都是逐字节构造的；校验和与以太网 CRC 都基于这些字节计算，所以编辑消息会改变它们。",
        )}
      />
      <div className="mx-auto max-w-[1440px] space-y-5 px-5 py-6">
        <ActivityNotes activity={LAB_ACTIVITY.protocols} />
        {/* Encapsulation */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <Panel title={l("Encapsulation & decapsulation", "封装与解封装")} subtitle={l("Click any header to inspect its fields", "点击任意首部查看其字段")}>
            <div className="grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-[12px] text-muted">
                {t(l("Application data (HTTP request)", "应用数据（HTTP 请求）"))}
                <textarea
                  value={input.message.replace(/\r\n/g, "\n")}
                  onChange={(e) => setInput({ ...input, message: e.target.value.replace(/\n/g, "\r\n") })}
                  rows={3}
                  className="mt-1 w-full rounded-md border border-line bg-bg px-2.5 py-2 font-mono text-[12px] text-fg"
                />
              </label>
              <div className="flex flex-col gap-2">
                <span className="text-[12px] text-muted">{t(l("Transport", "传输层"))}</span>
                <Segmented value={input.transport} onChange={(v) => setInput({ ...input, transport: v, dstPort: v === "UDP" ? 53 : 80 })} options={[{ value: "TCP", label: "TCP" }, { value: "UDP", label: "UDP" }]} />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => setLevel((v) => Math.max(0, v - 1))} disabled={level === 0}>↑ {t(l("Decapsulate", "解封装"))}</Button>
              <Button variant="primary" onClick={() => setLevel((v) => Math.min(4, v + 1))} disabled={level === 4}>↓ {t(l("Encapsulate", "封装"))}</Button>
              <div className="ml-2 flex items-center gap-1 font-mono text-[11px] text-faint">
                {LEVEL_NAMES.map((n, i) => (
                  <button key={i} type="button" onClick={() => setLevel(i)} className={`rounded px-1.5 py-0.5 ${level === i ? "bg-panel-2 text-fg" : "hover:text-fg"}`}>
                    {t(n)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 min-h-[86px] rounded-lg border border-line bg-bg p-3">
              <div className="flex flex-wrap items-stretch gap-1.5">
                <AnimatePresence mode="popLayout">
                  {shown.map((id) => block(id, layerById(id).name, layerById(id).headerBytes))}
                  {block("app", `HTTP data`, enc.payloadBytes, true)}
                  {level >= 3 && block("trailer", "FCS", 4)}
                </AnimatePresence>
              </div>
              <div className="mt-3 flex flex-wrap justify-between gap-2 font-mono text-[11.5px] text-muted">
                <span>
                  {t(l("Current unit", "当前单元"))}: <span className="text-fg">{t(pduName[level])}</span> · {sizeAt[level]} {t(l("bytes", "字节"))}
                </span>
                <span>
                  {t(l("Header overhead", "首部开销"))}: {sizeAt[level] - enc.payloadBytes} B ({(((sizeAt[level] - enc.payloadBytes) / sizeAt[level]) * 100).toFixed(1)}%)
                </span>
              </div>
            </div>

            {level === 4 && (
              <div className="mt-4">
                <div className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Physical layer: first 6 bytes of the frame as an NRZ signal", "物理层：帧的前 6 个字节以 NRZ 信号表示"))}</div>
                <svg viewBox={`0 0 ${bits.length * 14 + 10} 60`} className="w-full" preserveAspectRatio="none" style={{ height: 70 }}>
                  <path
                    d={bits.reduce((d, b, i) => {
                      const x = 5 + i * 14;
                      const y = b ? 12 : 42;
                      return d + (i === 0 ? `M${x},${y}` : ` L${x},${y}`) + ` L${x + 14},${y}`;
                    }, "")}
                    fill="none"
                    stroke="var(--cyan)"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                  {bits.map((b, i) => (
                    <text key={i} x={5 + i * 14 + 7} y={57} textAnchor="middle" fontSize="8" fill="var(--faint)" fontFamily="var(--font-mono)">{b}</text>
                  ))}
                </svg>
                <p className="text-[11.5px] text-faint">
                  {t(l("Simplified: real Ethernet adds a preamble and uses line codes such as PAM-5 or 64b/66b, not plain NRZ.", "简化：真实以太网会添加前导码，并使用 PAM-5 或 64b/66b 等线路编码，而不是简单的 NRZ。"))}
                </p>
              </div>
            )}

            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-faint">
                <span>{t(l("Frame bytes (hex)", "帧字节（十六进制）"))}</span>
                <span className="normal-case tracking-normal">{enc.totalBytes} B</span>
              </div>
              <div className="scrollbar-thin max-h-[132px] overflow-y-auto rounded-md border border-line bg-bg p-2 font-mono text-[11px] leading-[1.55]">
                {(() => {
                  const th = layerById("transport").headerBytes;
                  const ranges: [number, number, string][] = [
                    [0, 14, LAYER_COLOR.link],
                    [14, 34, LAYER_COLOR.network],
                    [34, 34 + th, LAYER_COLOR.transport],
                    [34 + th, 34 + th + enc.payloadBytes, LAYER_COLOR.app],
                    [enc.totalBytes - 4, enc.totalBytes, LAYER_COLOR.link],
                  ];
                  const color = (i: number) => ranges.find(([a, b]) => i >= a && i < b)?.[2] ?? "var(--faint)";
                  return enc.frameBytes.map((b, i) => (
                    <span key={i} style={{ color: color(i) }} className="mr-[0.45em] inline-block">
                      {b.toString(16).padStart(2, "0")}
                    </span>
                  ));
                })()}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-muted">
                {(["link", "network", "transport", "app"] as LayerId[]).map((id) => (
                  <span key={id} className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: LAYER_COLOR[id] }} />
                    {layerById(id).name}
                  </span>
                ))}
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-faint" />{t(l("padding", "填充"))}</span>
              </div>
            </div>
          </Panel>

          <Panel title={l("Header inspector", "首部检查器")} subtitle={`${inspected.name} · ${t(l("PDU", "协议数据单元"))}: ${inspected.pdu}`} className="self-start xl:sticky xl:top-20">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-left text-[10.5px] uppercase tracking-wider text-faint">
                  <th className="pb-1.5 font-normal">{t(l("Field", "字段"))}</th>
                  <th className="pb-1.5 font-normal">{t(l("Value", "值"))}</th>
                  <th className="pb-1.5 text-right font-normal">{t(l("Bits", "位"))}</th>
                </tr>
              </thead>
              <tbody>
                {fieldsToShow.map((f) => (
                  <tr key={f.key} className="border-t border-line/60">
                    <td className="py-1.5 pr-2 text-muted">
                      {f.label}
                      {f.simplified && <span className="ml-1 text-[10px] text-amber">({t(l("simplified", "简化"))})</span>}
                    </td>
                    <td className="py-1.5 font-mono text-fg">{f.value}</td>
                    <td className="py-1.5 text-right font-mono text-faint">{f.bits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {inspect === "transport" && input.transport === "TCP" && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-[11.5px] text-muted">
                  {t(l("Sequence number", "序号"))}
                  <input type="number" value={input.seq} onChange={(e) => setInput({ ...input, seq: Math.max(0, Math.min(4294967295, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded border border-line bg-bg px-2 py-1 font-mono text-[12px] text-fg" />
                </label>
                <label className="text-[11.5px] text-muted">
                  {t(l("Acknowledgment", "确认号"))}
                  <input type="number" value={input.ack} onChange={(e) => setInput({ ...input, ack: Math.max(0, Math.min(4294967295, Number(e.target.value) || 0)) })} className="mt-0.5 w-full rounded border border-line bg-bg px-2 py-1 font-mono text-[12px] text-fg" />
                </label>
              </div>
            )}
            {inspect === "network" && (
              <label className="mt-3 block text-[11.5px] text-muted">
                TTL
                <input type="number" min={1} max={255} value={input.ttl} onChange={(e) => setInput({ ...input, ttl: Math.max(1, Math.min(255, Number(e.target.value) || 1)) })} className="mt-0.5 w-full rounded border border-line bg-bg px-2 py-1 font-mono text-[12px] text-fg" />
              </label>
            )}
            <div className="mt-3 space-y-2">
              <Note tone="cyan">
                {t(
                  l(
                    "Checksums are the real RFC 1071 Internet checksum (TCP/UDP include the pseudo-header); the FCS is the real IEEE CRC-32. Change one character of the message and watch them change.",
                    "校验和是真实的 RFC 1071 互联网校验和（TCP/UDP 包含伪首部）；FCS 是真实的 IEEE CRC-32。修改消息中的一个字符，观察它们的变化。",
                  ),
                )}
              </Note>
              <div className="flex flex-wrap gap-1.5">
                <SourceTag kind="simplified" />
                <span className="text-[11px] text-faint">{t(l("No IP/TCP options, fixed window, fictional addresses, no preamble.", "无 IP/TCP 选项、固定窗口、虚构地址、无前导码。"))}</span>
              </div>
            </div>
          </Panel>
        </div>

        {/* Layer stack */}
        <Panel title={l("The five layers", "五层模型")} subtitle={l("Each layer serves the one above and relies on the one below", "每一层为上层服务，并依赖下层")} bodyClassName="p-0">
          <div className="grid divide-y divide-line md:grid-cols-5 md:divide-x md:divide-y-0">
            {LAYERS.map((ly, i) => (
              <button
                key={ly.id}
                type="button"
                onClick={() => {
                  if (ly.id !== "physical") {
                    setInspect(ly.id as LayerId);
                    setLevel(Math.max(level, ["app", "transport", "network", "link"].indexOf(ly.id)));
                  } else setLevel(4);
                }}
                className="p-4 text-left transition-colors hover:bg-panel-2/50"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-faint">L{5 - i}</span>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: LAYER_COLOR[ly.id as LayerId] }} />
                  <span className="text-[14px] font-medium">{t(ly.name)}</span>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">{t(ly.role)}</p>
                <dl className="mt-2 space-y-0.5 text-[11.5px]">
                  <div className="flex justify-between gap-2"><dt className="text-faint">PDU</dt><dd className="text-right text-fg">{t(ly.pdu)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-faint">{t(l("Addressing", "寻址"))}</dt><dd className="text-right text-fg">{t(ly.addressing)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-faint">{t(l("Device", "设备"))}</dt><dd className="text-right text-fg">{t(ly.device)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-faint">{t(l("Examples", "示例"))}</dt><dd className="text-right font-mono text-fg">{ly.examples}</dd></div>
                </dl>
              </button>
            ))}
          </div>
        </Panel>

        {/* Hop by hop */}
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title={l("End-to-end addressing vs hop-by-hop delivery", "端到端寻址与逐跳交付")} subtitle={l("Move the frame along the path", "沿路径移动帧")}>
            <svg viewBox="0 0 620 90" className="w-full">
              {HOP_PATH.map((h, i) => {
                const x = 40 + i * 108;
                return (
                  <g key={h.id}>
                    {i < HOP_PATH.length - 1 && (
                      <line x1={x + 14} x2={x + 94} y1={36} y2={36} stroke={i === hop ? "var(--cyan)" : "var(--line-strong)"} strokeWidth={i === hop ? 2.5 : 1.2} />
                    )}
                    <circle cx={x} cy={36} r={12} fill="var(--bg)" stroke={h.kind === "router" ? "var(--teal)" : h.kind === "switch" ? "var(--teal)" : h.id === "A" ? "var(--cyan)" : "var(--violet)"} strokeWidth={1.4} />
                    <text x={x} y={40} textAnchor="middle" fontSize="9" fill="var(--fg)" fontFamily="var(--font-mono)">{h.id}</text>
                    <text x={x} y={68} textAnchor="middle" fontSize="10" fill="var(--muted)">{h.name}</text>
                    {i === hop && <circle cx={x + 54} cy={36} r={5} fill="var(--cyan)" />}
                  </g>
                );
              })}
            </svg>
            <input type="range" min={0} max={HOP_PATH.length - 2} value={hop} onChange={(e) => setHop(Number(e.target.value))} aria-label="Hop" />
            <table className="mt-3 w-full text-[12.5px]">
              <tbody>
                {[
                  [l("Source IP", "源 IP"), seg.srcIp, true],
                  [l("Destination IP", "目的 IP"), seg.dstIp, true],
                  [l("TTL", "TTL"), String(seg.ttl), false],
                  [l("Source MAC", "源 MAC"), seg.srcMac, false],
                  [l("Destination MAC", "目的 MAC"), seg.dstMac, false],
                ].map(([k, v, e2e]) => (
                  <tr key={(k as L).en} className="border-t border-line/60">
                    <td className="py-1.5 text-muted">{t(k as L)}</td>
                    <td className="py-1.5 font-mono text-fg">{v as string}</td>
                    <td className={`py-1.5 text-right text-[11px] ${e2e ? "text-teal" : "text-amber"}`}>{e2e ? t(l("end to end — unchanged", "端到端——不变")) : t(l("hop by hop — changes", "逐跳——会变化"))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[12px] text-muted">
              {t(
                l(
                  "The switch forwards the frame unchanged. Each router removes the old frame, decrements TTL, and builds a new frame addressed to the next hop's MAC (found with ARP).",
                  "交换机原样转发帧。每台路由器移除旧帧、递减 TTL，并构造发往下一跳 MAC（通过 ARP 获得）的新帧。",
                ),
              )}
            </p>
          </Panel>

          <Panel
            title={l("Logical communication vs physical transmission", "逻辑通信与物理传输")}
            actions={<Segmented size="sm" value={view} onChange={setView} options={[{ value: "logical", label: l("Logical", "逻辑") }, { value: "physical", label: l("Physical", "物理") }]} />}
          >
            <svg viewBox="0 0 560 230" className="w-full">
              {[
                { x: 40, label: "Host A", layers: ["Application", "Transport", "Network", "Link", "Physical"] },
                { x: 235, label: "Router", layers: ["", "", "Network", "Link", "Physical"] },
                { x: 430, label: "Host B", layers: ["Application", "Transport", "Network", "Link", "Physical"] },
              ].map((stack) => (
                <g key={stack.label}>
                  <text x={stack.x + 45} y={14} textAnchor="middle" fontSize="11" fill="var(--fg)">{stack.label}</text>
                  {stack.layers.map((ly, i) =>
                    ly ? (
                      <g key={i}>
                        <rect x={stack.x} y={24 + i * 38} width={90} height={30} rx={5} fill="var(--panel-2)" stroke="var(--line-strong)" />
                        <text x={stack.x + 45} y={43 + i * 38} textAnchor="middle" fontSize="10" fill="var(--muted)">{ly}</text>
                      </g>
                    ) : null,
                  )}
                </g>
              ))}
              {view === "logical" ? (
                <g stroke="var(--violet)" strokeDasharray="4 4" fill="none">
                  <line x1={130} x2={430} y1={39} y2={39} />
                  <line x1={130} x2={430} y1={77} y2={77} />
                  <line x1={130} x2={235} y1={115} y2={115} />
                  <line x1={325} x2={430} y1={115} y2={115} />
                  <line x1={130} x2={235} y1={153} y2={153} />
                  <line x1={325} x2={430} y1={153} y2={153} />
                </g>
              ) : (
                <path d="M85,54 L85,206 L280,206 L280,108 L280,206 L475,206 L475,54" fill="none" stroke="var(--cyan)" strokeWidth={1.8} />
              )}
            </svg>
            <p className="text-[12.5px] text-muted">
              {view === "logical"
                ? t(l("Logically, each layer talks to its peer: HTTP to HTTP and TCP to TCP end to end; IP and link layers hop by hop. Routers implement only the lower three layers.", "从逻辑上看，每一层都与其对等层通信：HTTP 与 HTTP、TCP 与 TCP 端到端通信；IP 层和链路层逐跳通信。路由器只实现下面三层。"))
                : t(l("Physically, bits only ever travel down the sender's stack, across wires, up to the router's network layer and back down, then up the receiver's stack.", "从物理上看，比特只会沿发送方协议栈向下、经过线路、向上到路由器的网络层再向下，然后沿接收方协议栈向上。"))}
            </p>
          </Panel>
        </div>

        {/* Comparisons */}
        <Panel title={l("Side-by-side comparisons", "并列对比")} bodyClassName="p-0">
          <div className="px-4">
            <Tabs tabs={COMPARISONS.map((c) => ({ value: c.id, label: c.title }))} value={cmp} onChange={setCmp} />
          </div>
          <div className="overflow-x-auto p-4">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead>
                <tr className="text-left">
                  <th className="w-[22%] pb-2 text-[11px] font-normal uppercase tracking-wider text-faint"><span className="sr-only">Aspect</span></th>
                  {comparison.columns.map((c) => (
                    <th key={c.en} className="pb-2 font-medium text-fg">{t(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((r) => (
                  <tr key={r.aspect.en} className="border-t border-line/70 align-top">
                    <td className="py-2 pr-3 text-muted">{t(r.aspect)}</td>
                    {r.values.map((v, i) => (
                      <td key={i} className="py-2 pr-3 text-fg/90">{t(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 border-l-2 border-cyan/60 pl-3 text-[13px] text-muted">{t(comparison.takeaway)}</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
