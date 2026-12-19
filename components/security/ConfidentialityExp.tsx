"use client";
import { useState } from "react";
import { observe, secretExposed, siteExposed, type ObservedField } from "@/lib/security/confidentiality";
import { useT, l, type L } from "@/lib/i18n";
import { Note, Panel, Segmented, Toggle } from "@/components/ui/primitives";
import { ExperimentFrame } from "./ExperimentFrame";

const FIELD_LABEL: Record<string, L> = {
  srcIp: l("Source IP", "源 IP"),
  dstIp: l("Destination IP", "目的 IP"),
  dstPort: l("Destination port", "目的端口"),
  size: l("Packet sizes", "数据包大小"),
  timing: l("Timing", "时间"),
  dnsQuery: l("DNS query", "DNS 查询"),
  sni: l("TLS SNI (hostname)", "TLS SNI（主机名）"),
  requestLine: l("HTTP request line", "HTTP 请求行"),
  headers: l("HTTP headers (cookie)", "HTTP 首部（Cookie）"),
  body: l("HTTP body (form data)", "HTTP 主体（表单数据）"),
};

export function ConfidentialityExp() {
  const { t } = useT();
  const [https, setHttps] = useState(false);
  const [encryptedDns, setEncryptedDns] = useState(false);
  const [ech, setEch] = useState(false);
  const [observer, setObserver] = useState(false);
  const [username, setUsername] = useState("ada");
  const [password, setPassword] = useState("correct-horse-42");
  const [path, setPath] = useState("/login");
  const input = { https, encryptedDns, ech, username, password, path };
  const fields = observe(input);
  const pwExposed = secretExposed(input);
  const site = siteExposed(input);

  const badge = (f: ObservedField) =>
    f.visibility === "visible" ? (
      <span className="rounded-full border border-red/50 px-1.5 font-mono text-[10px] text-red">{t(l("readable payload", "可读载荷"))}</span>
    ) : f.visibility === "encrypted" ? (
      <span className="rounded-full border border-violet/50 px-1.5 font-mono text-[10px] text-violet">{t(l("encrypted", "已加密"))}</span>
    ) : (
      <span className="rounded-full border border-amber/50 px-1.5 font-mono text-[10px] text-amber">{t(l("metadata", "元数据"))}</span>
    );

  return (
    <ExperimentFrame
      id="confidentiality"
      title={l("Experiment 1 — Confidentiality", "实验 1 —— 机密性")}
      question={l("What can a passive observer on the network path learn from your traffic?", "网络路径上的被动观察者能从你的流量中得知什么？")}
      phases={[
        { id: "normal", text: l("A browser logs in to example.test. Packets carry a request line, headers with a session cookie, and a form body with the password. The site works fine.", "浏览器登录 example.test。数据包携带请求行、带会话 Cookie 的首部，以及包含密码的表单主体。网站正常工作。"), apply: () => { setObserver(false); setHttps(false); setEncryptedDns(false); setEch(false); } },
        { id: "threat", text: l("Threat model: a passive observer on the same café Wi-Fi (or any on-path router) records every packet. They cannot modify traffic — they only read.", "威胁模型：同一咖啡馆 Wi-Fi 上的被动观察者（或任何路径上的路由器）记录每个数据包。他们不能修改流量——只能读取。"), apply: () => { setObserver(true); setHttps(false); } },
        { id: "failure", text: l("With plain HTTP, the observer reads the password, the cookie and the page path directly. Confidentiality has failed.", "使用明文 HTTP 时，观察者可以直接读到密码、Cookie 和页面路径。机密性失效。"), apply: () => { setObserver(true); setHttps(false); } },
        { id: "defense", text: l("With HTTPS, everything inside TLS — request line, headers, body — becomes ciphertext. The password is no longer recoverable by the observer.", "使用 HTTPS 后，TLS 内部的一切——请求行、首部、主体——都变成密文。观察者无法再恢复密码。"), apply: () => { setObserver(true); setHttps(true); } },
        { id: "tradeoff", text: l("Encryption does not remove every privacy risk: IP addresses, ports, sizes and timing stay visible, and so do the DNS query and SNI unless you also use encrypted DNS and ECH — which shift trust to the resolver and add deployment cost.", "加密并不能消除所有隐私风险：IP 地址、端口、大小和时间仍然可见；除非同时使用加密 DNS 和 ECH，DNS 查询和 SNI 也可见——而这些措施会把信任转移给解析器，并增加部署成本。"), apply: () => { setObserver(true); setHttps(true); } },
      ]}
    >
      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel title={l("Configuration", "配置")}>
          <div className="space-y-3">
            <Segmented value={https ? "https" : "http"} onChange={(v) => setHttps(v === "https")} options={[{ value: "http", label: "HTTP" }, { value: "https", label: "HTTPS" }]} />
            <Toggle checked={observer} onChange={setObserver} label={l("Passive observer on the path", "路径上的被动观察者")} />
            <Toggle checked={encryptedDns} onChange={setEncryptedDns} label={l("Encrypted DNS (DoH/DoT)", "加密 DNS（DoH/DoT）")} />
            <Toggle checked={ech} onChange={(v) => setEch(v)} label={l("Encrypted Client Hello (ECH)", "加密 Client Hello（ECH）")} />
            {ech && !https && <p className="text-[11.5px] text-amber">{t(l("ECH only applies to TLS (HTTPS).", "ECH 仅适用于 TLS（HTTPS）。"))}</p>}
            <div className="border-t border-line pt-3 space-y-2">
              <label className="block text-[12px] text-muted">
                {t(l("Username", "用户名"))}
                <input value={username} onChange={(e) => setUsername(e.target.value)} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 font-mono text-[12.5px] text-fg" />
              </label>
              <label className="block text-[12px] text-muted">
                {t(l("Password (fictional — do not use a real one)", "密码（虚构——请勿使用真实密码）"))}
                <input value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 font-mono text-[12.5px] text-fg" />
              </label>
              <label className="block text-[12px] text-muted">
                {t(l("Path", "路径"))}
                <input value={path} onChange={(e) => setPath(e.target.value)} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 font-mono text-[12.5px] text-fg" />
              </label>
            </div>
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel title={l("The path", "路径")}>
            <svg viewBox="0 0 700 110" className="w-full">
              <rect x={20} y={30} width={130} height={50} rx={8} fill="var(--panel-2)" stroke="var(--cyan)" />
              <text x={85} y={52} textAnchor="middle" fontSize="12" fill="var(--fg)">Browser</text>
              <text x={85} y={68} textAnchor="middle" fontSize="10" fill="var(--faint)" fontFamily="var(--font-mono)">192.168.1.23</text>
              <rect x={550} y={30} width={130} height={50} rx={8} fill="var(--panel-2)" stroke="var(--violet)" />
              <text x={615} y={52} textAnchor="middle" fontSize="12" fill="var(--fg)">example.test</text>
              <text x={615} y={68} textAnchor="middle" fontSize="10" fill="var(--faint)" fontFamily="var(--font-mono)">198.51.100.10</text>
              <line x1={150} x2={550} y1={55} y2={55} stroke={https ? "var(--violet)" : "var(--line-strong)"} strokeWidth={https ? 3 : 1.5} strokeDasharray={https ? undefined : "6 4"} />
              <text x={350} y={45} textAnchor="middle" fontSize="11" fill={https ? "var(--violet)" : "var(--muted)"}>{https ? "TLS tunnel (port 443)" : "plaintext (port 80)"}</text>
              {observer && (
                <g>
                  <line x1={350} x2={350} y1={58} y2={86} stroke="var(--amber)" strokeDasharray="3 3" />
                  <circle cx={350} cy={95} r={9} fill="var(--bg)" stroke="var(--amber)" />
                  <text x={350} y={99} textAnchor="middle" fontSize="10" fill="var(--amber)">👁</text>
                  <text x={368} y={99} fontSize="10.5" fill="var(--amber)">{t(l("passive observer", "被动观察者"))}</text>
                </g>
              )}
            </svg>
          </Panel>
          <Panel title={observer ? l("What the observer records", "观察者记录的内容") : l("What is on the wire", "线路上的内容")} subtitle={l("Payload vs metadata, field by field", "逐字段区分载荷与元数据")} bodyClassName="p-0">
            <table className="w-full text-[12.5px]">
              <tbody>
                {fields.map((f) => (
                  <tr key={f.key} className="border-t border-line/60 align-top first:border-0">
                    <td className="w-[180px] px-4 py-2 text-muted">
                      {t(FIELD_LABEL[f.key])}
                      <div className="text-[10.5px] text-faint">{f.payload ? t(l("payload", "载荷")) : t(l("metadata", "元数据"))} · {f.layer}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <code className={`block whitespace-pre-wrap break-all font-mono text-[11.5px] ${f.visibility === "visible" ? "text-red" : f.visibility === "encrypted" ? "text-violet/80" : "text-amber"}`}>{f.observed}</code>
                    </td>
                    <td className="py-2 pr-4 text-right">{badge(f)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <div className="grid gap-3 md:grid-cols-3">
            <div className={`rounded-xl border p-3 ${pwExposed ? "border-red/50 bg-red/5" : "border-teal/40 bg-teal/5"}`}>
              <div className="text-[11px] uppercase tracking-wider text-faint">{t(l("Password recoverable?", "密码可被恢复？"))}</div>
              <div className={`mt-1 text-[15px] font-medium ${pwExposed ? "text-red" : "text-teal"}`}>{pwExposed ? t(l("Yes — sent in plaintext", "是——以明文发送")) : t(l("No — inside TLS", "否——在 TLS 内部"))}</div>
            </div>
            <div className={`rounded-xl border p-3 ${site ? "border-amber/50 bg-amber/5" : "border-teal/40 bg-teal/5"}`}>
              <div className="text-[11px] uppercase tracking-wider text-faint">{t(l("Site name visible?", "站点名称可见？"))}</div>
              <div className={`mt-1 text-[15px] font-medium ${site ? "text-amber" : "text-teal"}`}>
                {site ? t(l("Yes — via DNS or SNI", "是——通过 DNS 或 SNI")) : t(l("Hidden by encrypted DNS + ECH", "被加密 DNS + ECH 隐藏"))}
              </div>
            </div>
            <div className="rounded-xl border border-amber/50 bg-amber/5 p-3">
              <div className="text-[11px] uppercase tracking-wider text-faint">{t(l("Always visible here", "此处始终可见"))}</div>
              <div className="mt-1 text-[13px] text-amber">{t(l("IP addresses, port, sizes, timing", "IP 地址、端口、大小、时间"))}</div>
            </div>
          </div>
          <Note tone="amber">
            {t(l("The ciphertext shown is an illustrative scramble for teaching — not real encryption. Sizes and timings are fictional.", "这里显示的密文是用于教学的示意性混淆——不是真正的加密。大小和时间均为虚构。"))}
          </Note>
        </div>
      </div>
    </ExperimentFrame>
  );
}
