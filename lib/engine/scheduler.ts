/**
 * Discrete event scheduler: a binary min-heap ordered by (time, insertion order).
 * The insertion counter makes ties deterministic, which keeps every run with the
 * same seed identical.
 */
export interface ScheduledEvent<T> {
  time: number;
  seq: number;
  payload: T;
}

export class EventScheduler<T> {
  private heap: ScheduledEvent<T>[] = [];
  private counter = 0;
  now = 0;

  get size() {
    return this.heap.length;
  }

  schedule(time: number, payload: T): ScheduledEvent<T> {
    const ev = { time: Math.max(time, this.now), seq: this.counter++, payload };
    this.heap.push(ev);
    this.up(this.heap.length - 1);
    return ev;
  }

  peek(): ScheduledEvent<T> | undefined {
    return this.heap[0];
  }

  /** Remove and return the earliest event, advancing the clock to its time. */
  pop(): ScheduledEvent<T> | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.down(0);
    }
    this.now = top.time;
    return top;
  }

  /** Remove events matching a predicate (e.g. cancelled timers). */
  removeWhere(pred: (payload: T) => boolean) {
    const kept = this.heap.filter((e) => !pred(e.payload));
    this.heap = [];
    for (const e of kept) {
      this.heap.push(e);
      this.up(this.heap.length - 1);
    }
  }

  clear() {
    this.heap = [];
    this.counter = 0;
    this.now = 0;
  }

  private less(i: number, j: number) {
    const a = this.heap[i];
    const b = this.heap[j];
    return a.time < b.time || (a.time === b.time && a.seq < b.seq);
  }

  private up(i: number) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      [this.heap[i], this.heap[p]] = [this.heap[p], this.heap[i]];
      i = p;
    }
  }

  private down(i: number) {
    const n = this.heap.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      [this.heap[i], this.heap[m]] = [this.heap[m], this.heap[i]];
      i = m;
    }
  }
}
