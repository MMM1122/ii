"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { QueueModel } from "@/lib/engine/queue";
import { useT, l } from "@/lib/i18n";
import { Note, Panel, Slider, Stat, fmt, pct } from "@/components/ui/primitives";
import { SimControls } from "@/components/simulation/SimControls";
import { SaveResult } from "@/components/simulation/SaveResult";
import { LineChart } from "@/components/visualization/LineChart";
import { useAnimationFrame, useElementSize, usePalette } from "@/components/simulation/hooks";
import { setupCanvas, withAlpha } from "@/components/visualization/canvasNet";

const SEED = 42;

export function CongestionLab() {
  const { t } = useT();
  const palette = usePalette();
  const [arrival, setArrival] = useState(12);
  const [service, setService] = useState(10);
  const [capacity, setCapacity] = useState(20);
  const [burst, setBurst] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [running, setRunning] = useState(true);
  const [, setTick] = useState(0);
  const [model] = useState(
    () =>
      new QueueModel({ serviceRate: 10, capacity: 20, rateLimit: null, seed: SEED, classes: [{ id: "in", sources: 1, ratePerSource: 12, burst: 1, legitimate: true }] }),
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [wrapRef, size] = useElementSize<HTMLDivElement>();

  useEffect(() => {
    model.update({ serviceRate: service, capacity, classes: [{ id: "in", sources: 1, ratePerSource: arrival, burst, legitimate: true }] });
  }, [model, arrival, service, capacity, burst]);

  const draw = useCallback(() => {
    const c = canvasRef.current;
    if (!c || size.width === 0) return;
    const W = size.width;
    const H = 200;
    const ctx = setupCanvas(c, W, H);
    const p = palette;
    ctx.clearRect(0, 0, W, H);
    const midY = 95;
    const qx0 = W * 0.28;
    const slot = Math.min(22, (W * 0.45) / Math.max(1, model.config.capacity));
    const qx1 = qx0 + slot * model.config.capacity;
    const sx = Math.min(W - 90, qx1 + 50);
    // input line
    ctx.strokeStyle = p.lineStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, midY);
    ctx.lineTo(qx0 - 6, midY);
    ctx.moveTo(sx + 22, midY);
    ctx.lineTo(W - 20, midY);
    ctx.stroke();
    // queue slots (tail on the left, head on the right near the server)
    for (let i = 0; i < model.config.capacity; i++) {
      const x = qx1 - (i + 1) * slot;
      const filled = i < model.queue.length;
      ctx.strokeStyle = p.line;
      ctx.strokeRect(x + 1.5, midY - 12, slot - 3, 24);
      if (filled) {
        ctx.fillStyle = model.queue.length >= model.config.capacity ? p.red : i > model.config.capacity * 0.7 ? p.amber : p.cyan;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x + 3, midY - 10, slot - 6, 20);
        ctx.globalAlpha = 1;
      }
    }
    // server
    ctx.beginPath();
    ctx.arc(sx, midY, 20, 0, Math.PI * 2);
    ctx.strokeStyle = p.teal;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = "11px var(--font-geist-mono), monospace";
    ctx.textAlign = "center";
    ctx.fillText(`μ=${model.config.serviceRate}/s`, sx, midY + 38);
    ctx.fillText(t(l("queue", "队列")) + ` ${model.queue.length}/${model.config.capacity}`, (qx0 + qx1) / 2, midY + 38);
    ctx.fillText(`λ=${arrival}/s`, (20 + qx0) / 2, midY + 38);
    // particles from recent events (sim-time based)
    const now = model.time;
    for (const ev of model.visual) {
      const age = (now - ev.t) / Math.max(0.25, 1 / speed);
      if (age < 0 || age > 1.2) continue;
      if (ev.kind === "arrive") {
        const k = Math.min(1, age / 0.6);
        const x = 20 + (qx0 - 26) * k;
        ctx.beginPath();
        ctx.arc(x, midY, 3, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(p.cyan, 1 - Math.max(0, k - 0.9) * 10);
        ctx.fill();
      } else if (ev.kind === "drop" || ev.kind === "limit") {
        const k = Math.min(1, age / 1.0);
        const x = qx0 - 10;
        const y = midY + k * 60;
        ctx.beginPath();
        ctx.arc(x - k * 20, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(p.red, 1 - k);
        ctx.fill();
      } else if (ev.kind === "serve") {
        const k = Math.min(1, age / 0.8);
        const x = sx + 22 + (W - 40 - sx) * k;
        ctx.beginPath();
        ctx.arc(x, midY, 3, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(p.teal, 1 - Math.max(0, k - 0.85) * 6);
        ctx.fill();
      }
    }
    ctx.fillStyle = p.red;
    ctx.textAlign = "left";
    ctx.fillText(`✕ ${t(l("dropped", "丢弃"))}`, qx0 - 40, midY + 72);
  }, [model, palette, size.width, arrival, speed, t]);

  useAnimationFrame((dt) => {
    if (running) model.advance(dt * speed);
    draw();
  }, true);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 150);
    return () => window.clearInterval(id);
  }, [running]);

  const totals = model.totals();
  const rho = model.utilization();
  const hist = model.history;
  const throughput = hist.length ? hist[hist.length - 1].throughput : 0;
  const avgDelay = totals.served ? totals.delaySum / totals.served : 0;
  const loss = totals.arrived ? (totals.droppedQueue + totals.droppedLimiter) / totals.arrived : 0;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <Panel title={l("Lab B — Network congestion (single-server queue)", "实验 B —— 网络拥塞（单服务台队列）")} subtitle={l("Packets arrive, wait in a finite buffer, and are served one at a time", "数据包到达，在有限缓冲区中等待，并逐个被服务")}>
          <div ref={wrapRef}>
            <canvas ref={canvasRef} className="block w-full" style={{ height: 200 }} aria-label="Queue animation" role="img" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <SimControls
              running={running}
              onToggle={() => setRunning((r) => !r)}
              onStep={() => { model.advance(0.1); setTick((n) => n + 1); draw(); }}
              stepLabel={t(l("Step 0.1 s", "单步 0.1 秒"))}
              onReset={() => { model.reset(SEED); setTick((n) => n + 1); }}
              speed={speed}
              onSpeed={setSpeed}
            />
            <span className="ml-auto font-mono text-[11.5px] text-muted">t = {model.time.toFixed(1)} s · seed {SEED}</span>
          </div>
        </Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={l("Queue length", "队列长度")}>
            <LineChart series={[{ label: l("packets waiting", "等待中的包"), color: "var(--cyan)", data: hist.map((h) => h.queue) }]} yMax={Math.max(4, capacity)} markers={[{ y: capacity, color: "var(--red)", label: l("capacity", "容量") }]} />
          </Panel>
          <Panel title={l("Packet loss", "丢包")}>
            <LineChart series={[{ label: l("cumulative loss rate (%)", "累计丢包率（%）"), color: "var(--red)", data: hist.map((h) => h.lossRate * 100) }]} yMax={100} formatY={(v) => v.toFixed(0)} />
          </Panel>
          <Panel title={l("Throughput", "吞吐量")}>
            <LineChart
              series={[{ label: l("served per second", "每秒服务数"), color: "var(--teal)", data: hist.map((h) => h.throughput) }]}
              yMax={Math.max(arrival, service) * 1.3}
              markers={[{ y: service, color: "var(--amber)", label: l("service rate μ", "服务率 μ") }]}
            />
          </Panel>
          <Panel title={l("Delay", "时延")}>
            <LineChart series={[{ label: l("mean time in queue (s, last 1 s)", "平均排队时间（秒，最近 1 秒）"), color: "var(--violet)", data: hist.map((h) => h.delay) }]} />
          </Panel>
        </div>
      </div>
      <div className="space-y-4">
        <Panel title={l("Parameters", "参数")}>
          <div className="space-y-3">
            <Slider label={l("Arrival rate λ (packets/s)", "到达率 λ（包/秒）")} value={arrival} min={1} max={40} onChange={setArrival} />
            <Slider label={l("Processing rate μ (packets/s)", "处理速率 μ（包/秒）")} value={service} min={1} max={40} onChange={setService} />
            <Slider label={l("Queue capacity (packets)", "队列容量（包）")} value={capacity} min={1} max={40} onChange={setCapacity} />
            <Slider label={l("Burst size (packets per arrival event)", "突发大小（每次到达事件的包数）")} value={burst} min={1} max={10} onChange={setBurst} />
          </div>
        </Panel>
        <Panel title={l("Measurements", "测量值")} actions={<SaveResult build={() => ({ source: "congestion-lab", label: `λ=${arrival} μ=${service} K=${capacity} B=${burst}`, params: { arrival, service, capacity, burst, seed: SEED, seconds: Number(model.time.toFixed(1)) }, metrics: { utilization: Number(rho.toFixed(3)), arrived: totals.arrived, served: totals.served, dropped: totals.droppedQueue, lossRate: Number(loss.toFixed(4)), meanDelaySeconds: Number(avgDelay.toFixed(3)) } })} />}>
          <div className="grid grid-cols-2 gap-3">
            <Stat label={l("Utilization ρ = λ/μ", "利用率 ρ = λ/μ")} value={fmt(rho, 2)} tone={rho >= 1 ? "red" : rho > 0.8 ? "amber" : "teal"} />
            <Stat label={l("Throughput", "吞吐量")} value={`${throughput}/s`} />
            <Stat label={l("Arrived", "到达")} value={totals.arrived} />
            <Stat label={l("Dropped", "丢弃")} value={totals.droppedQueue} tone={totals.droppedQueue ? "red" : "muted"} />
            <Stat label={l("Loss rate", "丢包率")} value={pct(loss)} tone={loss > 0 ? "red" : "muted"} />
            <Stat label={l("Mean delay", "平均时延")} value={`${fmt(avgDelay, 2)} s`} />
          </div>
          <p className={`mt-3 text-[12.5px] ${rho >= 1 ? "text-red" : rho > 0.8 ? "text-amber" : "text-muted"}`}>
            {rho >= 1
              ? t(l("ρ ≥ 1: arrivals outpace service. The queue grows until the buffer is full, then the excess is dropped. Throughput is capped at μ.", "ρ ≥ 1：到达快于服务。队列会增长直到缓冲区满，然后多余的包被丢弃。吞吐量被限制在 μ。"))
              : rho > 0.8
                ? t(l("High utilization: the server keeps up on average, but random bursts create long waits. Delay rises sharply as ρ → 1.", "高利用率：服务器平均能跟上，但随机突发会造成长时间等待。ρ → 1 时时延急剧上升。"))
                : t(l("Low utilization: most packets find the queue empty and are served almost immediately.", "低利用率：大多数包到达时队列为空，几乎立即被服务。"))}
          </p>
        </Panel>
        <Note title={l("Key ideas", "核心概念")}>
          <ul className="list-disc space-y-1 pl-4">
            <li>{t(l("Arrival rate λ: how fast work shows up. Service rate μ: how fast it can be done.", "到达率 λ：工作出现的速度。服务率 μ：完成工作的速度。"))}</li>
            <li>{t(l("Utilization ρ = λ/μ is the fraction of time the server is busy (when ρ < 1).", "利用率 ρ = λ/μ 是服务器忙碌的时间比例（当 ρ < 1 时）。"))}</li>
            <li>{t(l("Congestion is sustained demand above capacity: queues grow, delay rises, buffers overflow.", "拥塞是持续高于容量的需求：队列增长、时延上升、缓冲区溢出。"))}</li>
            <li>{t(l("Bursts cause loss even when the average rate is fine — try burst size 8 with ρ ≈ 0.7.", "即使平均速率没问题，突发也会造成丢包——试试突发大小 8、ρ ≈ 0.7。"))}</li>
          </ul>
        </Note>
      </div>
    </div>
  );
}
