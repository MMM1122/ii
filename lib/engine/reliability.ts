/**
 * Reliability Model: a simplified sliding-window ARQ protocol in the style of
 * Selective Repeat. It teaches sequence numbers, ACKs, timeouts,
 * retransmission, duplicate detection and out-of-order buffering.
 *
 * It is NOT a production TCP: there is no byte-stream numbering, no
 * three-way handshake, no adaptive RTO, no cumulative-ACK fast retransmit and
 * no congestion control. Window size 1 reduces it to stop-and-wait.
 */
import { EventScheduler } from "./scheduler";
import { createRng, type Rng } from "./random";

export interface ReliabilityConfig {
  totalPackets: number;
  window: number;
  timeout: number;
  latency: number;
  jitter: number;
  dataLoss: number;
  ackLoss: number;
  seed: number;
}

export interface Message {
  id: number;
  kind: "data" | "ack";
  seq: number;
  sendTime: number;
  arriveTime: number;
  lostAt: number | null;
  retransmission: boolean;
  /** Filled in when the message reaches its destination. */
  outcome: null | "delivered" | "buffered" | "duplicate" | "acked" | "stale-ack";
}

export type TimelineKind =
  | "send"
  | "retransmit"
  | "lost"
  | "receive-in-order"
  | "receive-out-of-order"
  | "duplicate"
  | "deliver"
  | "ack-sent"
  | "ack-received"
  | "ack-duplicate"
  | "timeout"
  | "complete";

export interface TimelineEntry {
  time: number;
  kind: TimelineKind;
  seq: number;
}

type REvent =
  | { kind: "arrive"; msgId: number }
  | { kind: "lost"; msgId: number }
  | { kind: "timeout"; seq: number; token: number };

export class ReliabilitySim {
  config: ReliabilityConfig;
  private rng: Rng;
  private scheduler = new EventScheduler<REvent>();
  time = 0;
  messages: Message[] = [];
  timeline: TimelineEntry[] = [];
  // Sender state
  base = 0;
  nextSeq = 0;
  acked = new Set<number>();
  private timerToken = new Map<number, number>();
  private tokenCounter = 0;
  // Receiver state
  expected = 0;
  buffered = new Set<number>();
  deliveredInOrder: number[] = [];
  stats = { sent: 0, retransmissions: 0, dataLost: 0, acksLost: 0, duplicates: 0, outOfOrder: 0, timeouts: 0 };
  done = false;

  constructor(config: ReliabilityConfig) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.fillWindow();
  }

  reset(config: ReliabilityConfig = this.config) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.scheduler.clear();
    this.time = 0;
    this.messages = [];
    this.timeline = [];
    this.base = 0;
    this.nextSeq = 0;
    this.acked.clear();
    this.timerToken.clear();
    this.tokenCounter = 0;
    this.expected = 0;
    this.buffered.clear();
    this.deliveredInOrder = [];
    this.stats = { sent: 0, retransmissions: 0, dataLost: 0, acksLost: 0, duplicates: 0, outOfOrder: 0, timeouts: 0 };
    this.done = false;
    this.fillWindow();
  }

  get nextEventTime(): number | null {
    return this.scheduler.peek()?.time ?? null;
  }

  private delay() {
    return this.config.latency + this.rng.next() * this.config.jitter;
  }

  private transmit(kind: "data" | "ack", seq: number, retransmission: boolean) {
    const lossP = kind === "data" ? this.config.dataLoss : this.config.ackLoss;
    const travel = this.delay();
    const lost = this.rng.chance(lossP);
    const msg: Message = {
      id: this.messages.length,
      kind,
      seq,
      sendTime: this.time,
      arriveTime: this.time + travel,
      lostAt: lost ? this.time + travel * (0.35 + this.rng.next() * 0.3) : null,
      retransmission,
      outcome: null,
    };
    this.messages.push(msg);
    if (lost) this.scheduler.schedule(msg.lostAt!, { kind: "lost", msgId: msg.id });
    else this.scheduler.schedule(msg.arriveTime, { kind: "arrive", msgId: msg.id });
    return msg;
  }

  private sendData(seq: number, retransmission: boolean) {
    this.transmit("data", seq, retransmission);
    this.stats.sent++;
    if (retransmission) this.stats.retransmissions++;
    this.timeline.push({ time: this.time, kind: retransmission ? "retransmit" : "send", seq });
    const token = ++this.tokenCounter;
    this.timerToken.set(seq, token);
    this.scheduler.schedule(this.time + this.config.timeout, { kind: "timeout", seq, token });
  }

  private fillWindow() {
    while (this.nextSeq < this.config.totalPackets && this.nextSeq < this.base + this.config.window) {
      this.sendData(this.nextSeq, false);
      this.nextSeq++;
    }
  }

  step(): boolean {
    if (this.done) return false;
    const ev = this.scheduler.pop();
    if (!ev) return false;
    this.time = ev.time;
    this.handle(ev.payload);
    return true;
  }

  advanceTo(t: number) {
    while (!this.done) {
      const top = this.scheduler.peek();
      if (!top || top.time > t) break;
      this.step();
    }
    if (!this.done) this.time = Math.max(this.time, t);
  }

  runToCompletion(maxEvents = 100000) {
    let n = 0;
    while (!this.done && n++ < maxEvents && this.step());
  }

  private handle(ev: REvent) {
    if (ev.kind === "timeout") {
      if (this.timerToken.get(ev.seq) !== ev.token || this.acked.has(ev.seq)) return;
      this.stats.timeouts++;
      this.timeline.push({ time: this.time, kind: "timeout", seq: ev.seq });
      this.sendData(ev.seq, true);
      return;
    }
    const msg = this.messages[ev.msgId];
    if (ev.kind === "lost") {
      if (msg.kind === "data") this.stats.dataLost++;
      else this.stats.acksLost++;
      this.timeline.push({ time: this.time, kind: "lost", seq: msg.seq });
      return;
    }
    if (msg.kind === "data") this.receiverGot(msg);
    else this.senderGotAck(msg);
  }

  private receiverGot(msg: Message) {
    const seq = msg.seq;
    if (seq < this.expected || this.buffered.has(seq)) {
      msg.outcome = "duplicate";
      this.stats.duplicates++;
      this.timeline.push({ time: this.time, kind: "duplicate", seq });
    } else if (seq === this.expected) {
      msg.outcome = "delivered";
      this.timeline.push({ time: this.time, kind: "receive-in-order", seq });
      this.deliveredInOrder.push(seq);
      this.timeline.push({ time: this.time, kind: "deliver", seq });
      this.expected++;
      while (this.buffered.has(this.expected)) {
        this.buffered.delete(this.expected);
        this.deliveredInOrder.push(this.expected);
        this.timeline.push({ time: this.time, kind: "deliver", seq: this.expected });
        this.expected++;
      }
    } else {
      msg.outcome = "buffered";
      this.stats.outOfOrder++;
      this.buffered.add(seq);
      this.timeline.push({ time: this.time, kind: "receive-out-of-order", seq });
    }
    // Selective Repeat: acknowledge every received packet individually, including duplicates
    // (the earlier ACK may have been lost).
    this.transmit("ack", seq, false);
    this.timeline.push({ time: this.time, kind: "ack-sent", seq });
  }

  private senderGotAck(msg: Message) {
    const seq = msg.seq;
    if (this.acked.has(seq)) {
      msg.outcome = "stale-ack";
      this.timeline.push({ time: this.time, kind: "ack-duplicate", seq });
      return;
    }
    msg.outcome = "acked";
    this.acked.add(seq);
    this.timerToken.delete(seq);
    this.timeline.push({ time: this.time, kind: "ack-received", seq });
    while (this.acked.has(this.base)) this.base++;
    this.fillWindow();
    if (this.base >= this.config.totalPackets) {
      this.done = true;
      this.timeline.push({ time: this.time, kind: "complete", seq: -1 });
      this.scheduler.clear();
    }
  }
}

/**
 * Packet-loss experiment: n packets, each independently lost with probability p.
 * Under a "retransmit until delivered" model, packet i needs a geometric number of attempts.
 */
export interface LossExperiment {
  p: number;
  n: number;
  /** attempts[i] = transmissions needed for packet i (capped). */
  attempts: number[];
  /** firstLost[i] = whether the first transmission of packet i was lost. */
  firstLost: boolean[];
}

export function runLossExperiment(p: number, n: number, seed: number, maxAttempts = 64): LossExperiment {
  const rng = createRng(seed);
  const attempts: number[] = [];
  const firstLost: boolean[] = [];
  for (let i = 0; i < n; i++) {
    let a = 0;
    let lost = true;
    let first = false;
    while (lost && a < maxAttempts) {
      a++;
      lost = rng.chance(p);
      if (a === 1) first = lost;
    }
    attempts.push(a);
    firstLost.push(first);
  }
  return { p, n, attempts, firstLost };
}

export function summarizeLoss(exp: LossExperiment, upTo = exp.n) {
  const k = Math.min(upTo, exp.n);
  let lost = 0;
  let transmissions = 0;
  for (let i = 0; i < k; i++) {
    if (exp.firstLost[i]) lost++;
    transmissions += exp.attempts[i];
  }
  const p = exp.p;
  return {
    packets: k,
    observedLoss: lost,
    observedLossRate: k ? lost / k : 0,
    expectedLoss: p * k,
    successesFirstTry: k - lost,
    retransmissions: transmissions - k,
    expectedRetransmissions: p < 1 ? (k * p) / (1 - p) : Infinity,
    meanAttempts: k ? transmissions / k : 0,
    expectedAttempts: p < 1 ? 1 / (1 - p) : Infinity,
  };
}

/** Geometric probability that a packet needs exactly k attempts. */
export function geometricPmf(p: number, k: number) {
  return Math.pow(p, k - 1) * (1 - p);
}
