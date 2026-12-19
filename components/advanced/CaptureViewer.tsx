"use client";
import { useMemo, useState } from "react";
import { CaptureParseError, matchesFilter, parseCapture, summarize, type CaptureFile, type CapturedPacket } from "@/lib/capture/pcap";
import { sampleFrames, writePcap } from "@/lib/capture/sample";
import { download } from "@/lib/research/export";
import { useT, l } from "@/lib/i18n";
import { Button, Note, Panel, Stat, fmt } from "@/components/ui/primitives";

const MAX_ROWS = 2000;
const PROTO_COLOR: Record<string, string> = {
  ARP: "var(--amber)",
  DNS: "var(--violet)",
  mDNS: "var(--violet)",
  TCP: "var(--cyan)",
  TLS: "var(--teal)",
  HTTP: "var(--red)",
  UDP: "var(--violet)",
  ICMP: "var(--amber)",
  ICMPv6: "var(--amber)",
};
const colorFor = (p: string) => PROTO_COLOR[p] ?? "var(--muted)";
const QUICK = ["dns", "tcp", "tls", "http", "arp", "icmp", "!tcp"];

function loadSample(): { name: string; file: CaptureFile } {
  const bytes = writePcap(sampleFrames());
  return { name: "example-test-visit.pcap", file: parseCapture(bytes.buffer.slice(0) as ArrayBuffer) };
}

function HexDump({ data, highlight }: { data: Uint8Array; highlight: [number, number] | null }) {
  const rows: number[] = [];
  for (let i = 0; i < data.length; i += 16) rows.push(i);
  const inHl = (i: number) => highlight !== null && i >= highlight[0] && i < highlight[1];
  return (
    <div tabIndex={0} aria-label="Hex dump" className="scrollbar-thin max-h-[260px] overflow-auto font-mono text-[11.5px] leading-[1.55]">
      {rows.map((r) => (
        <div key={r} className="flex gap-3 whitespace-pre">
          <span className="text-faint">{r.toString(16).padStart(4, "0")}</span>
          <span>
            {Array.from(data.subarray(r, r + 16)).map((b, k) => (
              <span key={k} className={inHl(r + k) ? "rounded-sm bg-cyan/25 text-fg" : "text-muted"}>
                {b.toString(16).padStart(2, "0")}
                {k === 7 ? "  " : " "}
              </span>
            ))}
          </span>
          <span className="text-faint">
            {Array.from(data.subarray(r, r + 16)).map((b, k) => (
              <span key={k} className={inHl(r + k) ? "text-fg" : ""}>{b >= 32 && b < 127 ? String.fromCharCode(b) : "·"}</span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CaptureViewer() {
  const { t } = useT();
  const [loaded, setLoaded] = useState<{ name: string; file: CaptureFile }>(loadSample);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<number>(1);
  const [highlight, setHighlight] = useState<[number, number] | null>(null);
  const [dragging, setDragging] = useState(false);

  const packets = loaded.file.packets;
  const filtered = useMemo(() => (filter.trim() ? packets.filter((p) => matchesFilter(p, filter)) : packets), [packets, filter]);
  const summary = useMemo(() => summarize(packets), [packets]);
  const current: CapturedPacket | undefined = packets.find((p) => p.index === selected) ?? filtered[0];
  const hasPlainHttp = packets.some((p) => p.protocol === "HTTP");

  const openFile = async (file: File) => {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseCapture(buf);
      setLoaded({ name: file.name, file: parsed });
      setSelected(1);
      setHighlight(null);
      setFilter("");
    } catch (e) {
      setError(e instanceof CaptureParseError ? e.message : t(l("Could not read this file.", "无法读取此文件。")));
    }
  };

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) void openFile(f);
        }}
        className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors ${dragging ? "border-cyan bg-cyan/5" : "border-line-strong bg-panel"}`}
      >
        <label className="inline-flex h-8 cursor-pointer items-center rounded-md bg-cyan px-3 text-[13px] font-medium text-bg hover:opacity-90">
          {t(l("Open .pcap / .pcapng", "打开 .pcap / .pcapng"))}
          <input type="file" accept=".pcap,.pcapng,.cap,application/vnd.tcpdump.pcap" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void openFile(f); e.target.value = ""; }} />
        </label>
        <Button onClick={() => { setLoaded(loadSample()); setSelected(1); setHighlight(null); setError(null); }}>{t(l("Load sample capture", "加载示例抓包"))}</Button>
        <Button
          onClick={() => download("example-test-visit.pcap", writePcap(sampleFrames()), "application/vnd.tcpdump.pcap")}
        >
          {t(l("Download sample for Wireshark", "下载示例（可用 Wireshark 打开）"))}
        </Button>
        <span className="text-[12px] text-muted">{t(l("or drop a capture file here. It is parsed in this tab and never uploaded.", "或把抓包文件拖到这里。文件只在本页面中解析，绝不会上传。"))}</span>
        <span className="ml-auto font-mono text-[12px] text-faint">{loaded.name} · {loaded.file.format}</span>
      </div>
      {error && <Note tone="red" title={l("Not a capture file", "不是抓包文件")}>{error}</Note>}
      {loaded.file.warnings.map((w) => (
        <Note key={w} tone="amber">{w}</Note>
      ))}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label={l("Packets", "数据包")} value={packets.length} />
        <Stat label={l("Bytes on the wire", "线路字节数")} value={summary.bytes.toLocaleString()} />
        <Stat label={l("Duration", "时长")} value={`${fmt(summary.duration * 1000, 1)} ms`} />
        <Stat label={l("Conversations", "会话")} value={summary.conversations.length} />
        <Stat label={l("Protocols", "协议")} value={summary.protocols.length} tone="teal" />
      </div>

      <Panel
        title={l("Packet list", "数据包列表")}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => setFilter(filter === q ? "" : q)} className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${filter === q ? "border-cyan text-cyan" : "border-line text-muted hover:text-fg"}`}>{q}</button>
            ))}
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t(l("filter: tls && 443", "过滤：tls && 443"))}
              className="h-7 w-44 rounded-md border border-line bg-bg px-2 font-mono text-[12px] text-fg outline-none placeholder:text-faint focus:border-cyan/60"
            />
          </div>
        }
        bodyClassName="p-0"
      >
        <div tabIndex={0} aria-label="Packet list" className="scrollbar-thin max-h-[320px] overflow-auto">
          <table className="w-full font-mono text-[12px]">
            <thead className="sticky top-0 bg-panel text-left text-faint">
              <tr>
                <th className="px-3 py-1.5 font-normal">No.</th>
                <th className="px-2 font-normal">{t(l("Time (s)", "时间（秒）"))}</th>
                <th className="px-2 font-normal">{t(l("Source", "源"))}</th>
                <th className="px-2 font-normal">{t(l("Destination", "目的"))}</th>
                <th className="px-2 font-normal">{t(l("Protocol", "协议"))}</th>
                <th className="px-2 font-normal">{t(l("Length", "长度"))}</th>
                <th className="px-2 font-normal">{t(l("Info", "信息"))}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, MAX_ROWS).map((p) => (
                <tr
                  key={p.index}
                  onClick={() => { setSelected(p.index); setHighlight(null); }}
                  className={`cursor-pointer border-t border-line ${current?.index === p.index ? "bg-cyan/10" : "hover:bg-panel-2"}`}
                >
                  <td className="px-3 py-1 text-faint">{p.index}</td>
                  <td className="px-2 text-muted">{p.time.toFixed(6)}</td>
                  <td className="px-2 text-fg">{p.src}</td>
                  <td className="px-2 text-fg">{p.dst}</td>
                  <td className="px-2" style={{ color: colorFor(p.protocol) }}>{p.protocol}</td>
                  <td className="px-2 text-muted">{p.originalLength}</td>
                  <td className="max-w-[420px] truncate px-2 text-muted" title={p.info}>{p.info}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="px-4 py-6 text-center text-[12.5px] text-faint">{t(l("No packets match this filter.", "没有符合此过滤条件的数据包。"))}</p>}
          {filtered.length > MAX_ROWS && <p className="px-4 py-2 text-[12px] text-faint">{t(l(`Showing the first ${MAX_ROWS} of ${filtered.length} matching packets. Narrow the filter to see more.`, `显示 ${filtered.length} 个匹配包中的前 ${MAX_ROWS} 个，请缩小过滤范围。`))}</p>}
        </div>
      </Panel>

      {current && (
        <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <Panel title={l(`Packet ${current.index} — decoded layers`, `数据包 ${current.index}——逐层解码`)} subtitle={l("Click a field to highlight its bytes.", "点击字段以高亮对应字节。")}>
            <div className="space-y-3">
              {current.layers.length === 0 && <p className="text-[12.5px] text-faint">{current.info || t(l("Nothing decodable.", "没有可解码的内容。"))}</p>}
              {current.layers.map((layer) => (
                <div key={layer.id + layer.range[0]}>
                  <button type="button" onClick={() => setHighlight(layer.range)} className="break-words text-left text-[13px] font-medium text-fg hover:text-cyan">{layer.name}</button>
                  <ul className="mt-1 space-y-0.5 border-l border-line pl-3">
                    {layer.fields.map((f, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          disabled={!f.range}
                          onClick={() => f.range && setHighlight(f.range)}
                          className={`w-full break-all text-left font-mono text-[11.5px] ${f.range && highlight && highlight[0] === f.range[0] && highlight[1] === f.range[1] ? "text-cyan" : "text-muted hover:text-fg"} disabled:cursor-default disabled:hover:text-muted`}
                        >
                          <span className="text-faint">{f.name}:</span> {f.value}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={l("Bytes", "字节")} subtitle={l(`${current.capturedLength} bytes captured of ${current.originalLength} on the wire`, `线路上 ${current.originalLength} 字节，捕获 ${current.capturedLength} 字节`)}>
            <HexDump data={current.data} highlight={highlight} />
          </Panel>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title={l("Protocol mix", "协议构成")}>
          <ul className="space-y-1.5">
            {summary.protocols.map((p) => (
              <li key={p.name}>
                <div className="flex justify-between font-mono text-[12px]"><span style={{ color: colorFor(p.name) }}>{p.name}</span><span className="text-muted">{p.packets} · {p.bytes.toLocaleString()} B</span></div>
                <div className="mt-0.5 h-1.5 rounded-full bg-panel-2"><div className="h-1.5 rounded-full" style={{ width: `${(p.bytes / Math.max(1, summary.bytes)) * 100}%`, background: colorFor(p.name) }} /></div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={l("Conversations", "会话")}>
          <ul className="scrollbar-thin max-h-[220px] space-y-1 overflow-auto font-mono text-[11.5px]">
            {summary.conversations.slice(0, 50).map((c) => (
              <li key={c.key} className="flex justify-between gap-2">
                <button type="button" className="truncate text-left text-muted hover:text-fg" title={c.key} onClick={() => setFilter(c.key.split(" ")[1].split(":")[0])}>{c.key}</button>
                <span className="shrink-0 text-faint">{c.packets}p</span>
              </li>
            ))}
            {summary.conversations.length === 0 && <li className="text-faint">—</li>}
          </ul>
        </Panel>
        <Panel title={l("What a passive observer learns", "被动观察者能得知什么")}>
          <div className="space-y-2 text-[12.5px] leading-relaxed text-muted">
            <p><span className="text-faint">{t(l("Names looked up in DNS:", "DNS 查询的名称："))}</span> <span className="font-mono text-fg">{summary.dnsNames.join(", ") || "—"}</span></p>
            <p><span className="text-faint">{t(l("Names sent in TLS SNI:", "TLS SNI 中发送的名称："))}</span> <span className="font-mono text-fg">{summary.sniNames.join(", ") || "—"}</span></p>
            <p><span className="text-faint">{t(l("Plaintext HTTP present:", "存在明文 HTTP："))}</span> <span className={hasPlainHttp ? "text-red" : "text-teal"}>{hasPlainHttp ? t(l("yes — paths, headers and cookies are readable", "是——路径、首部与 Cookie 均可读")) : t(l("no", "否"))}</span></p>
            <p>{t(l("Even when TLS hides the content, addresses, ports, timing, packet sizes and (without Encrypted Client Hello) the server name stay visible.", "即使 TLS 隐藏了内容，地址、端口、时序、包大小以及（未启用加密 Client Hello 时的）服务器名称仍然可见。"))}</p>
          </div>
        </Panel>
      </div>

      <Note tone="amber" title={l("Capture responsibly", "负责任地抓包")}>
        {t(
          l(
            "Only capture traffic on networks and devices you own or are explicitly authorised to monitor. Captures can contain passwords, cookies and other people's data. This viewer reads files locally and sends nothing anywhere; the built-in sample is fictional (example.test, documentation address ranges, random filler instead of real ciphertext).",
            "只在你拥有或明确获授权监控的网络和设备上抓包。抓包文件可能包含密码、Cookie 以及他人的数据。本查看器在本地读取文件，不会发送任何内容；内置示例是虚构的（example.test、文档专用地址段、用随机字节代替真实密文）。",
          ),
        )}
      </Note>
    </div>
  );
}
