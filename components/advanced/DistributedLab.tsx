"use client";
import { useRef, useState } from "react";
import { DEFAULT_RAFT, RaftSim, type RaftNode } from "@/lib/distributed/raft";
import { useT, l, type L } from "@/lib/i18n";
import { Button, Note, NumberInput, Panel, Slider, Stat, pct } from "@/components/ui/primitives";
import { SimControls } from "@/components/simulation/SimControls";
import { useAnimationFrame } from "@/components/simulation/hooks";
import { useProvideRun } from "@/store/runSource";

const BASE = 250; // simulated ms per real second at 1×
const W = 520, H = 400, CX = 260, CY = 200, R = 140;
const ROLE_COLOR: Record<RaftNode["role"], string> = { follower: "var(--muted)", candidate: "var(--amber)", leader: "var(--teal)" };
const ROLE_TEXT: Record<RaftNode["role"], L> = { follower: l("follower", "跟随者"), candidate: l("candidate", "候选者"), leader: l("leader", "领导者") };
const TERM_COLORS = ["var(--cyan)", "var(--violet)", "var(--amber)", "var(--teal)", "var(--red)"];
const termColor = (t: number) => TERM_COLORS[(t - 1 + TERM_COLORS.length) % TERM_COLORS.length];

function pos(i: number, n: number, partition: number[] | null) {
  if (partition) {
    // Lay each side of the partition out in its own column.
    const group = partition[i];
    const members = partition.map((g, k) => (g === group ? k : -1)).filter((k) => k >= 0);
    const j = members.indexOf(i);
    const x = group === 0 ? CX - 130 : CX + 130;
    const span = Math.min(260, (members.length - 1) * 110);
    const y = members.length === 1 ? CY : CY - span / 2 + (j * span) / (members.length - 1);
    const bulge = members.length > 2 ? Math.sin((j / (members.length - 1)) * Math.PI) * 40 * (group === 0 ? -1 : 1) : 0;
    return { x: Math.round((x + bulge) * 10) / 10, y: Math.round(y * 10) / 10 };
  }
  const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
  return { x: Math.round((CX + R * Math.cos(a)) * 10) / 10, y: Math.round((CY + R * Math.sin(a)) * 10) / 10 };
}

export function DistributedLab() {
  const { t } = useT();
  const [seed, setSeed] = useState(7);
  const [loss, setLoss] = useState(0);
  const [sim] = useState(() => new RaftSim({ ...DEFAULT_RAFT, seed: 7 }));
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [, setTick] = useState(0);
  const [stats, setStats] = useState({ ok: 0, rejected: 0 });
  const tickAcc = useRef(0);
  const bump = () => setTick((k) => k + 1);

  const [applied, setApplied] = useState(`${seed}|${loss}`);
  if (applied !== `${seed}|${loss}`) {
    setApplied(`${seed}|${loss}`);
    sim.reset({ ...DEFAULT_RAFT, seed, loss });
    setStats({ ok: 0, rejected: 0 });
  }

  useAnimationFrame((dt) => {
    sim.advanceTo(sim.time + dt * BASE * speed);
    tickAcc.current += dt;
    if (tickAcc.current > 1 / 30) {
      tickAcc.current = 0;
      bump();
    }
  }, running);

  useProvideRun(() => {
    const now = sim.leader();
    return {
      source: "raft-lab",
      label: `${sim.config.n} servers, loss ${pct(loss, 0)}, seed ${seed}`,
      params: { servers: sim.config.n, loss, seed, partitioned: !!sim.partition, crashed: sim.nodes.filter((x) => !x.alive).length },
      metrics: { timeMs: Math.round(sim.time), term: Math.max(...sim.nodes.map((x) => x.term)), leader: now ? `S${now.id + 1}` : "none", committed: Math.max(...sim.nodes.map((x) => x.commitIndex)), accepted: stats.ok, rejected: stats.rejected },
    };
  });

  const n = sim.config.n;
  const leader = sim.leader();
  const leaders = sim.leaders();
  const sel = selected !== null ? sim.nodes[selected] : null;
  const maxLog = Math.max(8, ...sim.nodes.map((x) => x.log.length));
  const client = (via?: number) => {
    const r = sim.clientRequest(via);
    setStats((s) => (r.ok ? { ...s, ok: s.ok + 1 } : { ...s, rejected: s.rejected + 1 }));
    bump();
  };
  const isolateLeader = () => {
    const ld = sim.leader();
    if (!ld) return;
    sim.setPartition(sim.nodes.map((x) => (x.id === ld.id || x.id === (ld.id + 1) % n ? 0 : 1)));
    bump();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel>
          <SimControls running={running} onToggle={() => setRunning((r) => !r)} onStep={() => { sim.step(); bump(); }} onReset={() => { sim.reset({ ...DEFAULT_RAFT, seed, loss }); setStats({ ok: 0, rejected: 0 }); setSelected(null); bump(); }} speed={speed} onSpeed={setSpeed} stepLabel={t(l("Next event", "下一个事件"))} />
          <p className="mt-2 font-mono text-[11px] text-faint">t = {Math.round(sim.time)} ms · {t(l("1× = 250 ms simulated per second", "1× = 每秒 250 毫秒模拟时间"))}</p>
        </Panel>
        <Panel title={l("Client", "客户端")}>
          <Button variant="primary" onClick={() => client()} className="w-full">{t(l("Write x=… via the leader", "通过领导者写入 x=…"))}</Button>
          <p className="mt-2 font-mono text-[11.5px] text-muted">{t(l("accepted", "已接受"))} {stats.ok} · {t(l("rejected", "被拒绝"))} {stats.rejected}</p>
        </Panel>
        <Panel title={l("Failures", "故障")}>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { if (leader) { sim.crash(leader.id); bump(); } }} disabled={!leader}>{t(l("Crash the leader", "让领导者崩溃"))}</Button>
            <Button size="sm" onClick={isolateLeader} disabled={!leader || !!sim.partition}>{t(l("Isolate leader + 1 node", "隔离领导者和另一个节点"))}</Button>
            <Button size="sm" onClick={() => { sim.setPartition(null); bump(); }} disabled={!sim.partition}>{t(l("Heal partition", "修复分区"))}</Button>
          </div>
          <div className="mt-3 space-y-3">
            <Slider label={l("Message loss", "消息丢失率")} value={loss} min={0} max={0.4} step={0.01} onChange={setLoss} format={(v) => pct(v, 0)} />
            <NumberInput label={l("Seed", "种子")} value={seed} onChange={setSeed} min={0} />
          </div>
        </Panel>
        {sel && (
          <Panel title={l(`Server S${sel.id + 1}`, `服务器 S${sel.id + 1}`)}>
            <dl className="space-y-1 font-mono text-[12px]">
              <div className="flex justify-between"><dt className="text-faint">{t(l("state", "状态"))}</dt><dd style={{ color: sel.alive ? ROLE_COLOR[sel.role] : "var(--red)" }}>{sel.alive ? t(ROLE_TEXT[sel.role]) : t(l("crashed", "已崩溃"))}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">term</dt><dd className="text-fg">{sel.term}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">votedFor</dt><dd className="text-fg">{sel.votedFor === null ? "—" : `S${sel.votedFor + 1}`}</dd></div>
              <div className="flex justify-between"><dt className="text-faint">log / commit</dt><dd className="text-fg">{sel.log.length} / {sel.commitIndex}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {sel.alive ? <Button size="sm" variant="danger" onClick={() => { sim.crash(sel.id); bump(); }}>{t(l("Crash", "崩溃"))}</Button> : <Button size="sm" onClick={() => { sim.restart(sel.id); bump(); }}>{t(l("Restart", "重启"))}</Button>}
              <Button size="sm" onClick={() => client(sel.id)} disabled={!sel.alive}>{t(l("Send write to this server", "向此服务器发送写请求"))}</Button>
            </div>
          </Panel>
        )}
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={l("Leader", "领导者")} value={leader ? `S${leader.id + 1}` : "—"} tone={leader ? "teal" : "amber"} />
          <Stat label={l("Term", "任期")} value={Math.max(...sim.nodes.map((x) => x.term))} />
          <Stat label={l("Committed entries", "已提交条目")} value={leader ? leader.commitIndex : Math.max(...sim.nodes.map((x) => x.commitIndex))} tone="teal" />
          <Stat label={l("Majority needed", "所需多数")} value={`${sim.majority} / ${n}`} />
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Panel title={l("Cluster", "集群")} subtitle={l("Click a server. Dots are messages: violet = votes, cyan = heartbeats, teal = log entries.", "点击服务器。圆点是消息：紫色 = 投票，青色 = 心跳，蓝绿色 = 日志条目。")}>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={t(l("Raft cluster", "Raft 集群"))}>
              {sim.partition && <line x1={CX} x2={CX} y1={20} y2={H - 20} stroke="var(--red)" strokeDasharray="6 6" strokeWidth={1.2} />}
              {sim.nodes.map((a) => sim.nodes.map((b) => (a.id < b.id ? (() => { const p = pos(a.id, n, sim.partition), q = pos(b.id, n, sim.partition); const cut = sim.partition && sim.partition[a.id] !== sim.partition[b.id]; return <line key={`${a.id}-${b.id}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={cut ? "transparent" : "var(--line)"} strokeWidth={1} />; })() : null)))}
              {sim.inFlight.map((f) => {
                const p = pos(f.msg.from, n, sim.partition), q = pos(f.msg.to, n, sim.partition);
                const k = Math.min(1, Math.max(0, (sim.time - f.sent) / (f.arrive - f.sent)));
                const blocked = !!sim.partition && sim.partition[f.msg.from] !== sim.partition[f.msg.to];
                const shown = f.dropped || blocked ? Math.min(k, 0.45) : k;
                const color = f.dropped || blocked ? "var(--red)" : f.msg.kind === "vote-req" || f.msg.kind === "vote-rep" ? "var(--violet)" : f.msg.kind === "append" && f.msg.entries.length ? "var(--teal)" : "var(--cyan)";
                const reply = f.msg.kind === "vote-rep" || f.msg.kind === "append-rep";
                return <circle key={f.id} cx={Math.round((p.x + (q.x - p.x) * shown) * 10) / 10} cy={Math.round((p.y + (q.y - p.y) * shown) * 10) / 10} r={reply ? 2.4 : 3.4} fill={color} opacity={(f.dropped || blocked) && k > 0.45 ? 0.25 : reply ? 0.6 : 0.95} />;
              })}
              {sim.nodes.map((nd) => {
                const p = pos(nd.id, n, sim.partition);
                const c = nd.alive ? ROLE_COLOR[nd.role] : "var(--red)";
                const remaining = nd.alive && nd.role !== "leader" ? Math.max(0, Math.min(1, (nd.electionDeadline - sim.time) / DEFAULT_RAFT.electionTimeout[1])) : 0;
                return (
                  <g key={nd.id} onClick={() => setSelected(nd.id)} className="cursor-pointer">
                    <circle cx={p.x} cy={p.y} r={30} fill="var(--panel-2)" stroke={selected === nd.id ? "var(--fg)" : c} strokeWidth={nd.role === "leader" ? 2.6 : 1.4} strokeDasharray={nd.alive ? undefined : "4 3"} />
                    {remaining > 0 && <circle cx={p.x} cy={p.y} r={35} fill="none" stroke="var(--line-strong)" strokeWidth={2} strokeDasharray={`${Math.round(remaining * 220)} 400`} transform={`rotate(-90 ${p.x} ${p.y})`} />}
                    <text x={p.x} y={p.y + 4.5} textAnchor="middle" fontSize={14} className="fill-[var(--fg)] font-mono">S{nd.id + 1}</text>
                    <text x={p.x} y={p.y + 50} textAnchor="middle" fontSize={10} className="font-mono" fill={c}>{nd.alive ? `${t(ROLE_TEXT[nd.role])} · T${nd.term}` : t(l("down", "宕机"))}</text>
                  </g>
                );
              })}
            </svg>
            {leaders.length > 1 && (
              <p className="text-[12.5px] text-amber">{t(l(`Two servers think they lead (terms ${leaders.map((x) => x.term).join(" and ")}), but only the one with a majority can commit.`, `有两个服务器认为自己是领导者（任期 ${leaders.map((x) => x.term).join(" 与 ")}），但只有拥有多数的那个能提交。`))}</p>
            )}
            <p className="text-[11.5px] text-faint">{t(l("Grey arc = time left before the server's election timeout fires.", "灰色弧线 = 距离该服务器选举超时触发的剩余时间。"))}</p>
          </Panel>

          <Panel title={l("Replicated logs", "复制日志")} subtitle={l("Filled = committed, outlined = stored but not yet committed. Colour = term.", "实心 = 已提交，空心 = 已存储但尚未提交。颜色 = 任期。")}>
            <div className="space-y-2">
              {sim.nodes.map((nd) => (
                <div key={nd.id} className="flex items-center gap-2">
                  <span className={`w-7 shrink-0 font-mono text-[11.5px] ${nd.alive ? "text-muted" : "text-red line-through"}`}>S{nd.id + 1}</span>
                  <div className="flex flex-wrap gap-[3px]">
                    {Array.from({ length: maxLog }, (_, i) => {
                      const e = nd.log[i];
                      if (!e) return <span key={i} className="h-5 w-5 rounded-[3px] border border-dashed border-line" />;
                      const committed = i < nd.commitIndex;
                      return (
                        <span key={i} title={`${e.cmd} (term ${e.term})`} className="flex h-5 w-5 items-center justify-center rounded-[3px] font-mono text-[9px]" style={{ background: committed ? termColor(e.term) : "transparent", border: `1.4px solid ${termColor(e.term)}`, color: committed ? "var(--bg)" : termColor(e.term) }}>
                          {e.term}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <p className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Events", "事件"))}</p>
              <ul className="scrollbar-thin max-h-[180px] space-y-0.5 overflow-auto font-mono text-[11px]">
                {sim.events.slice(-40).reverse().map((e, i) => (
                  <li key={`${e.t}-${i}`} className={e.kind === "leader" || e.kind === "commit" ? "text-teal" : e.kind === "crash" || e.kind === "partition" || e.kind === "reject" ? "text-amber" : "text-muted"}>
                    <span className="text-faint">{Math.round(e.t).toString().padStart(5, " ")}ms </span>{e.text}
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Note tone="cyan" title={l("Why a majority?", "为什么需要多数？")}>
            {t(l(
              "Any two majorities of 5 servers overlap in at least one server. So a new leader always hears about every committed entry, and two leaders can never both commit in the same term. Try it: isolate the leader with one other server, send it writes, and watch them stay uncommitted.",
              "5 台服务器中任意两个多数派至少有一台重叠。因此新领导者总能得知所有已提交的条目，两个领导者也不可能在同一任期内都提交。试试看：把领导者与另一台服务器隔离，向它发送写请求，观察这些条目始终无法提交。",
            ))}
          </Note>
          <Note tone="amber" title={l("Consistency over availability", "一致性优先于可用性")}>
            {t(l(
              "During a partition the minority side cannot accept committed writes. Raft chooses consistency over availability for that side (the CAP trade-off). After healing, the stale leader steps down and its uncommitted entries are overwritten.",
              "分区期间，少数派一侧无法接受可提交的写入。Raft 在这一侧选择一致性而非可用性（CAP 权衡）。分区修复后，过时的领导者让位，其未提交的条目被覆盖。",
            ))}
          </Note>
        </div>
        <Note tone="amber" title={l("Simplified model", "简化模型")}>
          {t(l(
            "Core Raft rules (terms, randomized timeouts, up-to-date vote check, log matching, current-term commit rule) on 5 in-memory servers. No snapshots, membership changes, pre-vote, read leases or client retries. Timings are scaled for viewing.",
            "在 5 台内存服务器上实现 Raft 核心规则（任期、随机超时、日志新旧投票检查、日志匹配、当前任期提交规则）。未实现快照、成员变更、预投票、读租约与客户端重试。时间已缩放以便观察。",
          ))}
        </Note>
      </div>
    </div>
  );
}
