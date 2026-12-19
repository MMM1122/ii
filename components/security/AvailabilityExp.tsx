"use client";
import { useState } from "react";
import { QueueModel, type TrafficClass } from "@/lib/engine/queue";
import { RateMeter } from "@/lib/engine/metrics";
import { useT, l, type L } from "@/lib/i18n";
import { Note, Panel, Segmented, Slider, Stat, Toggle, pct } from "@/components/ui/primitives";
import { SimControls } from "@/components/simulation/SimControls";
import { SaveResult } from "@/components/simulation/SaveResult";
import { LineChart } from "@/components/visualization/LineChart";
import { useAnimationFrame } from "@/components/simulation/hooks";
import { ExperimentFrame } from "./ExperimentFrame";

type Scenario = "normal" | "heavy" | "abnormal";
const SEED = 99;

function classesFor(s: Scenario): TrafficClass[] {
  const users: TrafficClass = { id: "users", sources: 60, ratePerSource: 0.5, burst: 1, legitimate: true };
  if (s === "normal") return [users];
  if (s === "heavy")
    return [
      { ...users, sources: 120 },
      // Legitimate power users (e.g. an API integration or a busy office behind one NAT address).
      { id: "power", sources: 3, ratePerSource: 9, burst: 1, legitimate: true },
    ];
  return [users, { id: "flood", sources: 4, ratePerSource: 45, burst: 3, legitimate: false }];
}

const SCEN_LABEL: Record<Scenario, L> = {
  normal: l("Normal traffic", "正常流量"),
  heavy: l("Heavy legitimate traffic", "大量合法流量"),
  abnormal: l("Simulated abnormal traffic", "模拟异常流量"),
};

export function AvailabilityExp() {
  const { t } = useT();
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [limitOn, setLimitOn] = useState(false);
  const [limit, setLimit] = useState(5);
  const [capacity, setCapacity] = useState(80);
  const [running, setRunning] = useState(true);
  const [, setTick] = useState(0);
  const [model] = useState(() => new QueueModel({ serviceRate: 80, capacity: 40, rateLimit: null, seed: SEED, classes: classesFor("normal") }));
  const [meter] = useState(() => new RateMeter(0.25, 240));

  // Reconfigure the shared queue model whenever the experiment settings change.
  const settingsKey = `${scenario}|${limitOn}|${limit}|${capacity}`;
  const [appliedKey, setAppliedKey] = useState("");
  if (appliedKey !== settingsKey) {
    setAppliedKey(settingsKey);
    model.update({ serviceRate: capacity, rateLimit: limitOn ? limit : null, classes: classesFor(scenario) });
    model.reset(SEED);
    meter.reset();
  }

  useAnimationFrame((dt) => {
    model.advance(dt);
    if (meter.add(dt, model.totals((c) => c.legitimate).served)) setTick((n) => n + 1);
  }, running);

  const legit = model.totals((c) => c.legitimate);
  const bad = model.totals((c) => !c.legitimate);
  const legitSuccess = legit.arrived ? legit.served / Math.max(1, legit.arrived - model.queue.filter((w) => model.config.classes[w.cls]?.legitimate).length) : 1;
  const legitLimited = legit.arrived ? legit.droppedLimiter / legit.arrived : 0;
  const legitQueueDrop = legit.arrived ? legit.droppedQueue / legit.arrived : 0;
  const badBlocked = bad.arrived ? (bad.droppedLimiter + bad.droppedQueue) / bad.arrived : 0;
  const offered = model.config.classes.reduce((s, c) => s + c.sources * c.ratePerSource, 0);

  return (
    <ExperimentFrame
      id="availability"
      title={l("Experiment 4 — Availability and resource exhaustion", "实验 4 —— 可用性与资源耗尽")}
      question={l("What happens when demand for a finite resource exceeds its capacity — and how do you protect it without hurting legitimate users?", "当对有限资源的需求超过其容量时会发生什么？如何在不伤害合法用户的情况下保护它？")}
      phases={[
        { id: "normal", text: l("60 users each send about one request every two seconds. The server (capacity μ) easily keeps up; nearly every request is served.", "60 个用户每人大约每两秒发送一个请求。服务器（容量 μ）轻松应对；几乎每个请求都被处理。"), apply: () => { setScenario("normal"); setLimitOn(false); } },
        { id: "threat", text: l("Threat model: a few sources send far more requests than any human would, in bursts, aiming to exhaust the server's queue (a simulated, local, fictional flood).", "威胁模型：少数来源以突发方式发送远超正常人类的请求，企图耗尽服务器队列（这是一个模拟的、本地的、虚构的洪泛）。"), apply: () => { setScenario("abnormal"); setLimitOn(false); } },
        { id: "failure", text: l("Offered load exceeds μ, the queue fills, and legitimate requests are dropped along with abnormal ones: availability fails for everyone.", "提供的负载超过 μ，队列被填满，合法请求与异常请求一起被丢弃：所有人的可用性都失效了。"), apply: () => { setScenario("abnormal"); setLimitOn(false); } },
        { id: "defense", text: l("Per-source rate limiting (a token bucket) drops traffic from any single source above the limit before it reaches the queue. Ordinary users are untouched.", "按来源限速（令牌桶）会在流量进入队列之前，丢弃任何单一来源超出限制的部分。普通用户不受影响。"), apply: () => { setScenario("abnormal"); setLimitOn(true); } },
        { id: "tradeoff", text: l("Switch to heavy legitimate traffic with the limiter on: legitimate power users (an API client, many people behind one shared address) now get blocked too. Tighter limits protect availability but raise the false-block rate.", "在开启限速的情况下切换到大量合法流量：合法的高频用户（API 客户端、共享同一地址的许多人）现在也会被阻止。更严格的限制保护了可用性，但提高了误拦截率。"), apply: () => { setScenario("heavy"); setLimitOn(true); } },
      ]}
    >
      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel title={l("Configuration", "配置")}>
          <div className="space-y-3">
            <div>
              <div className="mb-1 text-[12px] text-muted">{t(l("Traffic scenario", "流量场景"))}</div>
              <Segmented size="sm" value={scenario} onChange={setScenario} options={(Object.keys(SCEN_LABEL) as Scenario[]).map((s) => ({ value: s, label: SCEN_LABEL[s] }))} />
            </div>
            <Slider label={l("Server capacity μ (requests/s)", "服务器容量 μ（请求/秒）")} value={capacity} min={20} max={200} step={5} onChange={setCapacity} />
            <Toggle checked={limitOn} onChange={setLimitOn} label={l("Per-source rate limiting", "按来源限速")} />
            <Slider label={l("Limit per source (requests/s)", "每个来源的限制（请求/秒）")} value={limit} min={1} max={30} onChange={setLimit} disabled={!limitOn} />
            <div className="rounded-md border border-line bg-bg p-2 text-[11.5px] text-muted">
              {model.config.classes.map((c) => (
                <div key={c.id} className="flex justify-between font-mono">
                  <span className={c.legitimate ? "text-teal" : "text-red"}>{c.id}</span>
                  <span>{c.sources} × {c.ratePerSource}/s{c.burst > 1 ? ` (bursts of ${c.burst})` : ""}</span>
                </div>
              ))}
              <div className="mt-1 flex justify-between border-t border-line pt-1 font-mono"><span>{t(l("offered load", "提供负载"))}</span><span className={offered > capacity ? "text-red" : "text-fg"}>{offered.toFixed(0)}/s</span></div>
            </div>
            <SimControls running={running} onToggle={() => setRunning((r) => !r)} onReset={() => { model.reset(SEED); meter.reset(); setTick((n) => n + 1); }} />
          </div>
        </Panel>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Panel bodyClassName="p-3"><Stat label={l("Legit served", "合法请求被处理")} value={pct(Math.min(1, legitSuccess), 1)} tone={legitSuccess > 0.97 ? "teal" : "red"} /></Panel>
            <Panel bodyClassName="p-3"><Stat label={l("Legit dropped (queue full)", "合法请求被丢弃（队列满）")} value={pct(legitQueueDrop, 1)} tone={legitQueueDrop > 0.01 ? "red" : "muted"} /></Panel>
            <Panel bodyClassName="p-3"><Stat label={l("Legit blocked by limiter", "合法请求被限速拦截")} value={pct(legitLimited, 1)} tone={legitLimited > 0.001 ? "amber" : "muted"} hint={l("false blocks", "误拦截")} /></Panel>
            <Panel bodyClassName="p-3"><Stat label={l("Abnormal blocked", "异常流量被拦截")} value={bad.arrived ? pct(badBlocked, 1) : "—"} tone="cyan" /></Panel>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title={l("Queue length", "队列长度")}>
              <LineChart series={[{ label: l("requests waiting", "等待中的请求"), color: "var(--cyan)", data: model.history.map((h) => h.queue) }]} yMax={model.config.capacity} markers={[{ y: model.config.capacity, color: "var(--red)", label: l("buffer limit", "缓冲区上限") }]} />
            </Panel>
            <Panel title={l("Legitimate goodput", "合法有效吞吐")}>
              <LineChart
                series={[{ label: l("legit requests served/s", "每秒处理的合法请求"), color: "var(--teal)", data: meter.values }]}
                yMax={Math.max(10, model.config.classes.filter((c) => c.legitimate).reduce((s, c) => s + c.sources * c.ratePerSource, 0) * 1.5)}
                markers={[{ y: model.config.classes.filter((c) => c.legitimate).reduce((s, c) => s + c.sources * c.ratePerSource, 0), color: "var(--amber)", label: l("legit demand", "合法需求") }]}
              />
            </Panel>
          </div>
          <div className="flex justify-end">
            <SaveResult build={() => ({ source: "availability-lab", label: `${scenario}${limitOn ? ` limit=${limit}` : ""}`, params: { scenario, capacity, rateLimit: limitOn ? limit : "off", seconds: Number(model.time.toFixed(1)) }, metrics: { legitServed: Number(legitSuccess.toFixed(4)), legitQueueDropped: Number(legitQueueDrop.toFixed(4)), legitFalseBlocked: Number(legitLimited.toFixed(4)), abnormalBlocked: Number(badBlocked.toFixed(4)) } })} />
          </div>
          <Note>{t(l("Reuses the same queue model as the Congestion lab. Everything here is local and fictional: no traffic leaves your browser.", "复用与拥塞实验相同的队列模型。这里的一切都是本地和虚构的：没有任何流量离开你的浏览器。"))}</Note>
        </div>
      </div>
    </ExperimentFrame>
  );
}
