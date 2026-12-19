/**
 * A compact, educational Raft simulation (leader election + log replication),
 * driven by the shared discrete event scheduler and seeded RNG.
 *
 * Follows the core rules of the Raft paper (Ongaro & Ousterhout, 2014):
 * terms, randomized election timeouts, RequestVote with the up-to-date log check,
 * AppendEntries with the log-matching consistency check, and commitment only of
 * entries from the leader's current term once a majority stores them.
 *
 * Omitted: persistence across restarts beyond term/vote/log (kept in memory as if
 * on disk), snapshots, membership changes, pre-vote, and client deduplication.
 */
import { EventScheduler } from "@/lib/engine/scheduler";
import { createRng, type Rng } from "@/lib/engine/random";

export type Role = "follower" | "candidate" | "leader";

export interface LogEntry {
  term: number;
  cmd: string;
}

export interface RaftNode {
  id: number;
  alive: boolean;
  role: Role;
  term: number;
  votedFor: number | null;
  log: LogEntry[];
  commitIndex: number; // number of committed entries (entries [0, commitIndex) are committed)
  votes: Set<number>;
  nextIndex: number[];
  matchIndex: number[];
  timerGen: number;
  electionDeadline: number;
  leaderId: number | null;
}

type Msg =
  | { kind: "vote-req"; term: number; from: number; to: number; lastIndex: number; lastTerm: number }
  | { kind: "vote-rep"; term: number; from: number; to: number; granted: boolean }
  | { kind: "append"; term: number; from: number; to: number; prevIndex: number; prevTerm: number; entries: LogEntry[]; leaderCommit: number }
  | { kind: "append-rep"; term: number; from: number; to: number; success: boolean; match: number };

type Ev = { type: "deliver"; msg: Msg; id: number } | { type: "election"; node: number; gen: number } | { type: "heartbeat"; node: number; gen: number };

export interface InFlight {
  id: number;
  msg: Msg;
  sent: number;
  arrive: number;
  dropped: boolean;
}

export interface RaftEvent {
  t: number;
  node: number;
  kind: "election" | "leader" | "vote" | "step-down" | "commit" | "client" | "crash" | "restart" | "partition" | "reject" | "drop";
  text: string;
}

export interface RaftConfig {
  n: number;
  seed: number;
  /** One-way latency range in ms. */
  latency: [number, number];
  loss: number;
  electionTimeout: [number, number];
  heartbeat: number;
}

export const DEFAULT_RAFT: RaftConfig = { n: 5, seed: 7, latency: [15, 35], loss: 0, electionTimeout: [150, 300], heartbeat: 50 };

export class RaftSim {
  config: RaftConfig;
  nodes: RaftNode[] = [];
  inFlight: InFlight[] = [];
  events: RaftEvent[] = [];
  /** partition[i] = group of node i; nodes talk only within a group. */
  partition: number[] | null = null;
  private sched = new EventScheduler<Ev>();
  private rng: Rng;
  private msgId = 0;
  private cmdCounter = 0;

  constructor(config: RaftConfig = DEFAULT_RAFT) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.reset(config);
  }

  get time() {
    return this.sched.now;
  }

  get majority() {
    return Math.floor(this.config.n / 2) + 1;
  }

  reset(config: RaftConfig = this.config) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.sched.clear();
    this.inFlight = [];
    this.events = [];
    this.partition = null;
    this.msgId = 0;
    this.cmdCounter = 0;
    this.nodes = Array.from({ length: config.n }, (_, id) => ({
      id, alive: true, role: "follower" as Role, term: 0, votedFor: null, log: [], commitIndex: 0, votes: new Set<number>(),
      nextIndex: [], matchIndex: [], timerGen: 0, electionDeadline: 0, leaderId: null,
    }));
    this.nodes.forEach((nd) => this.resetElectionTimer(nd));
  }

  private log(node: number, kind: RaftEvent["kind"], text: string) {
    this.events.push({ t: this.time, node, kind, text });
    if (this.events.length > 400) this.events.splice(0, this.events.length - 400);
  }

  private resetElectionTimer(nd: RaftNode) {
    nd.timerGen++;
    const [lo, hi] = this.config.electionTimeout;
    nd.electionDeadline = this.time + lo + this.rng.next() * (hi - lo);
    this.sched.schedule(nd.electionDeadline, { type: "election", node: nd.id, gen: nd.timerGen });
  }

  private canTalk(a: number, b: number) {
    return !this.partition || this.partition[a] === this.partition[b];
  }

  private send(msg: Msg) {
    const [lo, hi] = this.config.latency;
    const arrive = this.time + lo + this.rng.next() * (hi - lo);
    const dropped = this.rng.next() < this.config.loss;
    const id = ++this.msgId;
    this.inFlight.push({ id, msg, sent: this.time, arrive, dropped });
    this.sched.schedule(arrive, { type: "deliver", msg, id });
  }

  private lastTerm(nd: RaftNode) {
    return nd.log.length ? nd.log[nd.log.length - 1].term : 0;
  }

  private becomeFollower(nd: RaftNode, term: number) {
    if (nd.role !== "follower") this.log(nd.id, "step-down", `S${nd.id + 1} sees term ${term} > ${nd.term} and steps down to follower`);
    nd.role = "follower";
    nd.term = term;
    nd.votedFor = null;
    nd.votes.clear();
  }

  private startElection(nd: RaftNode) {
    nd.role = "candidate";
    nd.term++;
    nd.votedFor = nd.id;
    nd.votes = new Set([nd.id]);
    nd.leaderId = null;
    this.log(nd.id, "election", `S${nd.id + 1} timed out → candidate for term ${nd.term}`);
    this.resetElectionTimer(nd);
    for (const peer of this.nodes) {
      if (peer.id !== nd.id) this.send({ kind: "vote-req", term: nd.term, from: nd.id, to: peer.id, lastIndex: nd.log.length, lastTerm: this.lastTerm(nd) });
    }
    if (nd.votes.size >= this.majority) this.becomeLeader(nd);
  }

  private becomeLeader(nd: RaftNode) {
    nd.role = "leader";
    nd.leaderId = nd.id;
    nd.nextIndex = this.nodes.map(() => nd.log.length);
    nd.matchIndex = this.nodes.map((p) => (p.id === nd.id ? nd.log.length : 0));
    nd.timerGen++;
    this.log(nd.id, "leader", `S${nd.id + 1} won ${nd.votes.size}/${this.config.n} votes → leader of term ${nd.term}`);
    this.broadcastAppend(nd);
  }

  private broadcastAppend(nd: RaftNode) {
    for (const peer of this.nodes) {
      if (peer.id === nd.id) continue;
      const prevIndex = nd.nextIndex[peer.id];
      const prevTerm = prevIndex > 0 ? nd.log[prevIndex - 1]?.term ?? 0 : 0;
      this.send({ kind: "append", term: nd.term, from: nd.id, to: peer.id, prevIndex, prevTerm, entries: nd.log.slice(prevIndex, prevIndex + 8), leaderCommit: nd.commitIndex });
    }
    this.sched.schedule(this.time + this.config.heartbeat, { type: "heartbeat", node: nd.id, gen: nd.timerGen });
  }

  private advanceCommit(nd: RaftNode) {
    for (let idx = nd.log.length; idx > nd.commitIndex; idx--) {
      // Raft only counts replicas for entries from the current term.
      if (nd.log[idx - 1].term !== nd.term) break;
      const replicas = nd.matchIndex.filter((m) => m >= idx).length;
      if (replicas >= this.majority) {
        const from = nd.commitIndex;
        nd.commitIndex = idx;
        this.log(nd.id, "commit", `S${nd.id + 1} commits entries ${from + 1}–${idx} (stored on ${replicas}/${this.config.n})`);
        break;
      }
    }
  }

  private handle(msg: Msg) {
    const nd = this.nodes[msg.to];
    if (msg.term > nd.term) this.becomeFollower(nd, msg.term);
    switch (msg.kind) {
      case "vote-req": {
        const upToDate = msg.lastTerm > this.lastTerm(nd) || (msg.lastTerm === this.lastTerm(nd) && msg.lastIndex >= nd.log.length);
        const granted = msg.term === nd.term && (nd.votedFor === null || nd.votedFor === msg.from) && upToDate;
        if (granted) {
          nd.votedFor = msg.from;
          this.resetElectionTimer(nd);
          this.log(nd.id, "vote", `S${nd.id + 1} votes for S${msg.from + 1} in term ${msg.term}`);
        }
        this.send({ kind: "vote-rep", term: nd.term, from: nd.id, to: msg.from, granted });
        break;
      }
      case "vote-rep": {
        if (nd.role === "candidate" && msg.term === nd.term && msg.granted) {
          nd.votes.add(msg.from);
          if (nd.votes.size >= this.majority) this.becomeLeader(nd);
        }
        break;
      }
      case "append": {
        if (msg.term < nd.term) {
          this.send({ kind: "append-rep", term: nd.term, from: nd.id, to: msg.from, success: false, match: 0 });
          break;
        }
        if (nd.role !== "follower") this.becomeFollower(nd, msg.term);
        nd.leaderId = msg.from;
        this.resetElectionTimer(nd);
        const ok = msg.prevIndex === 0 || (nd.log.length >= msg.prevIndex && nd.log[msg.prevIndex - 1].term === msg.prevTerm);
        if (!ok) {
          this.send({ kind: "append-rep", term: nd.term, from: nd.id, to: msg.from, success: false, match: 0 });
          break;
        }
        let i = msg.prevIndex;
        for (const e of msg.entries) {
          if (nd.log.length > i && nd.log[i].term !== e.term) {
            this.log(nd.id, "reject", `S${nd.id + 1} discards conflicting uncommitted entries from index ${i + 1}`);
            nd.log.length = i;
          }
          if (nd.log.length === i) nd.log.push(e);
          i++;
        }
        const newCommit = Math.min(msg.leaderCommit, i);
        if (newCommit > nd.commitIndex) nd.commitIndex = newCommit;
        this.send({ kind: "append-rep", term: nd.term, from: nd.id, to: msg.from, success: true, match: i });
        break;
      }
      case "append-rep": {
        if (nd.role !== "leader" || msg.term !== nd.term) break;
        if (msg.success) {
          nd.matchIndex[msg.from] = Math.max(nd.matchIndex[msg.from], msg.match);
          nd.nextIndex[msg.from] = nd.matchIndex[msg.from];
          this.advanceCommit(nd);
        } else {
          nd.nextIndex[msg.from] = Math.max(0, nd.nextIndex[msg.from] - 1);
        }
        break;
      }
    }
  }

  /** Processes the next event. Returns false when nothing is scheduled. */
  step(): boolean {
    const ev = this.sched.pop();
    if (!ev) return false;
    const p = ev.payload;
    if (p.type === "deliver") {
      const f = this.inFlight.findIndex((x) => x.id === p.id);
      const rec = f >= 0 ? this.inFlight[f] : null;
      if (f >= 0) this.inFlight.splice(f, 1);
      const { msg } = p;
      if (rec?.dropped || !this.nodes[msg.to].alive || !this.nodes[msg.from].alive || !this.canTalk(msg.from, msg.to)) return true;
      this.handle(msg);
    } else if (p.type === "election") {
      const nd = this.nodes[p.node];
      if (nd.alive && p.gen === nd.timerGen && nd.role !== "leader") this.startElection(nd);
    } else if (p.type === "heartbeat") {
      const nd = this.nodes[p.node];
      if (nd.alive && nd.role === "leader" && p.gen === nd.timerGen) this.broadcastAppend(nd);
    }
    return true;
  }

  advanceTo(t: number) {
    while (this.sched.size && this.sched.peek()!.time <= t) this.step();
    this.sched.now = Math.max(this.sched.now, t);
  }

  leader(): RaftNode | null {
    // The live leader with the highest term (stale leaders may exist in a minority partition).
    const leaders = this.nodes.filter((n) => n.alive && n.role === "leader").sort((a, b) => b.term - a.term);
    return leaders[0] ?? null;
  }

  leaders(): RaftNode[] {
    return this.nodes.filter((n) => n.alive && n.role === "leader");
  }

  /** A client sends a command to node `via` (or to the current leader). */
  clientRequest(via?: number): { ok: boolean; leader: number | null; cmd?: string } {
    const target = via !== undefined ? this.nodes[via] : this.leader();
    if (!target || !target.alive || target.role !== "leader") {
      this.log(target?.id ?? -1, "reject", target ? `S${target.id + 1} is not the leader; request rejected` : "No leader available; request rejected");
      return { ok: false, leader: target?.leaderId ?? null };
    }
    const cmd = `x=${++this.cmdCounter}`;
    target.log.push({ term: target.term, cmd });
    target.matchIndex[target.id] = target.log.length;
    this.log(target.id, "client", `Client → S${target.id + 1}: append "${cmd}" at index ${target.log.length} (term ${target.term})`);
    return { ok: true, leader: target.id, cmd };
  }

  crash(id: number) {
    const nd = this.nodes[id];
    if (!nd.alive) return;
    nd.alive = false;
    nd.timerGen++;
    this.log(id, "crash", `S${id + 1} crashed`);
  }

  restart(id: number) {
    const nd = this.nodes[id];
    if (nd.alive) return;
    nd.alive = true;
    nd.role = "follower";
    nd.votes.clear();
    nd.leaderId = null;
    // Term, vote and log survive (persistent state); commitIndex is volatile.
    nd.commitIndex = 0;
    this.log(id, "restart", `S${id + 1} restarted as follower (term ${nd.term}, ${nd.log.length} log entries kept)`);
    this.resetElectionTimer(nd);
  }

  setPartition(groups: number[] | null) {
    this.partition = groups;
    this.log(-1, "partition", groups ? `Network partitioned: {${this.groupText(groups, 0)}} | {${this.groupText(groups, 1)}}` : "Partition healed");
  }

  private groupText(groups: number[], g: number) {
    return groups.map((x, i) => (x === g ? `S${i + 1}` : null)).filter(Boolean).join(", ");
  }

  /** Safety check used by tests: no two nodes have different committed entries at the same index. */
  committedLogsConsistent(): boolean {
    const maxCommit = Math.max(...this.nodes.map((n) => n.commitIndex));
    for (let i = 0; i < maxCommit; i++) {
      let seen: LogEntry | null = null;
      for (const n of this.nodes) {
        if (n.commitIndex > i) {
          const e = n.log[i];
          if (seen && (seen.term !== e.term || seen.cmd !== e.cmd)) return false;
          seen = e;
        }
      }
    }
    return true;
  }

  /** At most one leader per term (Election Safety). */
  electionSafe(): boolean {
    const byTerm = new Map<number, number>();
    for (const e of this.events) {
      if (e.kind !== "leader") continue;
      const term = Number(/term (\d+)/.exec(e.text)?.[1]);
      if (byTerm.has(term) && byTerm.get(term) !== e.node) return false;
      byTerm.set(term, e.node);
    }
    return true;
  }
}
