"use client";
import { useState } from "react";
import { certificateFor, connect, TRUSTED_CA, type Responder, type VerifyMode } from "@/lib/security/authentication";
import { useT, l, type L } from "@/lib/i18n";
import { Note, Panel, Segmented, Toggle } from "@/components/ui/primitives";
import { ExperimentFrame } from "./ExperimentFrame";

const CHECK_LABEL: Record<string, L> = {
  "trusted-issuer": l("Issuer is in the trust store", "签发者在信任库中"),
  signature: l("Issuer's signature verifies", "签发者的签名验证通过"),
  name: l("Certificate name matches example.test", "证书名称与 example.test 匹配"),
  validity: l("Within validity period", "在有效期内"),
};

export function AuthenticationExp() {
  const { t } = useT();
  const [mode, setMode] = useState<VerifyMode>("verify");
  const [attacker, setAttacker] = useState(false);
  const [impostor, setImpostor] = useState<Exclude<Responder, "genuine">>("impostor-self-signed");
  const responder: Responder = attacker ? impostor : "genuine";
  const outcome = connect({ mode, responder, expectedHost: "example.test", trustStore: [TRUSTED_CA] });
  const cert = certificateFor(responder, "example.test");

  const verdict: Record<typeof outcome.verdict, { text: L; cls: string }> = {
    "accepted-genuine": { text: l("Connected to the real example.test — encrypted and authenticated.", "已连接到真正的 example.test——加密且经过认证。"), cls: "text-teal border-teal/40 bg-teal/5" },
    "accepted-impostor": { text: l("Connected — but to the impostor. The channel is encrypted, yet the attacker holds the keys and reads everything.", "已连接——但连接的是冒充者。通道是加密的，但密钥在攻击者手中，他能读到一切。"), cls: "text-red border-red/50 bg-red/5" },
    "rejected-impostor": { text: l("Connection refused: the identity could not be verified. The impostor learns nothing.", "连接被拒绝：身份无法验证。冒充者一无所获。"), cls: "text-cyan border-cyan/40 bg-cyan/5" },
    "rejected-genuine": { text: l("Rejected the genuine server (a false alarm).", "拒绝了真正的服务器（误报）。"), cls: "text-amber border-amber/40 bg-amber/5" },
  };

  return (
    <ExperimentFrame
      id="authentication"
      title={l("Experiment 2 — Authentication and trust", "实验 2 —— 身份认证与信任")}
      question={l("Encryption hides what you say. How do you know who you are saying it to?", "加密隐藏了你说的内容。你怎么知道你在对谁说？")}
      phases={[
        { id: "normal", text: l("The browser connects to example.test, which presents a certificate issued by a CA in the browser's trust store. All checks pass.", "浏览器连接 example.test，后者出示由浏览器信任库中的 CA 签发的证书。所有检查都通过。"), apply: () => { setMode("verify"); setAttacker(false); } },
        { id: "threat", text: l("Threat model: an active attacker on the path intercepts the connection and answers in the server's place, offering its own keys.", "威胁模型：路径上的主动攻击者拦截连接，冒充服务器回应，并提供自己的密钥。"), apply: () => { setAttacker(true); } },
        { id: "failure", text: l("If the client does not verify identity, it happily completes an encrypted handshake with the attacker. Encryption worked; authentication was missing.", "如果客户端不验证身份，它会顺利地与攻击者完成加密握手。加密生效了，但缺少认证。"), apply: () => { setAttacker(true); setMode("none"); } },
        { id: "defense", text: l("With verification, the attacker's certificate fails: either its issuer is untrusted, or a trusted certificate names a different host. The client refuses.", "启用验证后，攻击者的证书无法通过：要么签发者不受信任，要么受信任的证书写的是另一个主机名。客户端拒绝连接。"), apply: () => { setAttacker(true); setMode("verify"); } },
        { id: "tradeoff", text: l("Trust is delegated to certificate authorities: any trusted CA that is compromised or careless can vouch for anyone. And users who click through warnings undo the defense. Encryption and authentication solve different problems — you need both.", "信任被委托给证书颁发机构：任何被攻破或不谨慎的受信 CA 都能为任何人担保。用户若无视警告继续访问，也会让防御失效。加密和认证解决的是不同问题——两者都需要。"), apply: () => { setMode("verify"); } },
      ]}
    >
      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel title={l("Configuration", "配置")}>
          <div className="space-y-3">
            <div>
              <div className="mb-1 text-[12px] text-muted">{t(l("Client behaviour", "客户端行为"))}</div>
              <Segmented value={mode} onChange={setMode} options={[{ value: "none", label: l("No verification", "不验证") }, { value: "verify", label: l("Verify identity", "验证身份") }]} />
            </div>
            <Toggle checked={attacker} onChange={setAttacker} label={l("Active attacker on the path", "路径上的主动攻击者")} />
            {attacker && (
              <div>
                <div className="mb-1 text-[12px] text-muted">{t(l("Attacker's certificate", "攻击者的证书"))}</div>
                <Segmented size="sm" value={impostor} onChange={setImpostor} options={[{ value: "impostor-self-signed", label: l("Self-signed for example.test", "为 example.test 自签名") }, { value: "impostor-wrong-name", label: l("Trusted CA, but for mallory.test", "受信 CA，但为 mallory.test") }]} />
              </div>
            )}
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel title={l("Handshake", "握手")}>
            <svg viewBox="0 0 700 120" className="w-full">
              <rect x={20} y={35} width={120} height={50} rx={8} fill="var(--panel-2)" stroke="var(--cyan)" />
              <text x={80} y={64} textAnchor="middle" fontSize="12" fill="var(--fg)">Client</text>
              <rect x={560} y={35} width={120} height={50} rx={8} fill="var(--panel-2)" stroke="var(--violet)" opacity={attacker ? 0.4 : 1} />
              <text x={620} y={58} textAnchor="middle" fontSize="12" fill="var(--fg)" opacity={attacker ? 0.5 : 1}>example.test</text>
              <text x={620} y={74} textAnchor="middle" fontSize="10" fill="var(--faint)">{t(l("genuine server", "真正的服务器"))}</text>
              {attacker && (
                <g>
                  <rect x={290} y={35} width={120} height={50} rx={8} fill="var(--panel-2)" stroke="var(--red)" />
                  <text x={350} y={58} textAnchor="middle" fontSize="12" fill="var(--red)">Mallory</text>
                  <text x={350} y={74} textAnchor="middle" fontSize="10" fill="var(--faint)">{t(l("on-path attacker", "路径攻击者"))}</text>
                </g>
              )}
              <line x1={140} x2={attacker ? 290 : 560} y1={60} y2={60} stroke={outcome.connected ? (outcome.peer === "impostor" ? "var(--red)" : "var(--teal)") : "var(--line-strong)"} strokeWidth={2} strokeDasharray={outcome.connected ? undefined : "4 4"} />
              {!outcome.connected && <text x={attacker ? 215 : 350} y={52} textAnchor="middle" fontSize="16" fill="var(--cyan)">✕</text>}
              {attacker && <line x1={410} x2={560} y1={60} y2={60} stroke="var(--line-strong)" strokeDasharray="4 4" />}
              <text x={attacker ? 215 : 350} y={100} textAnchor="middle" fontSize="11" fill="var(--muted)">
                {outcome.connected ? (outcome.encrypted ? "🔒 encrypted channel" : "") : t(l("handshake aborted", "握手中止"))}
              </text>
            </svg>
          </Panel>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title={l("Certificate presented", "出示的证书")}>
              <dl className="space-y-1 font-mono text-[12px]">
                <div className="flex justify-between gap-2"><dt className="text-faint">Subject</dt><dd className={cert.subject === "example.test" ? "text-fg" : "text-red"}>{cert.subject}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-faint">Issuer</dt><dd className={cert.issuer === TRUSTED_CA ? "text-fg" : "text-red"}>{cert.issuer}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-faint">Valid</dt><dd className="text-fg">2026-01-01 → 2027-01-01</dd></div>
              </dl>
              <div className="mt-3 border-t border-line pt-2 text-[11.5px] text-muted">{t(l("Trust store", "信任库"))}: <span className="font-mono text-fg">{TRUSTED_CA}</span></div>
            </Panel>
            <Panel title={l("Verification checks", "验证检查")}>
              {mode === "none" ? (
                <p className="text-[12.5px] text-amber">{t(l("Skipped — the client accepts any certificate.", "已跳过——客户端接受任何证书。"))}</p>
              ) : (
                <ul className="space-y-1.5 text-[12.5px]">
                  {outcome.checks.map((c) => (
                    <li key={c.id} className="flex items-center gap-2">
                      <span className={c.pass ? "text-teal" : "text-red"}>{c.pass ? "✓" : "✕"}</span>
                      <span className={c.pass ? "text-fg/90" : "text-red"}>{t(CHECK_LABEL[c.id])}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <div className={`rounded-xl border p-4 text-[14px] ${verdict[outcome.verdict].cls}`}>{t(verdict[outcome.verdict].text)}</div>
          <Note>{t(l("Encryption answers 'who can read this?'. Authentication answers 'who am I talking to?'. An encrypted channel to the wrong party protects nothing.", "加密回答“谁能读到它？”。认证回答“我在和谁通信？”。与错误一方建立的加密通道什么也保护不了。"))}</Note>
        </div>
      </div>
    </ExperimentFrame>
  );
}
