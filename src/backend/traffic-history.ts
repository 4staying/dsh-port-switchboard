/** Fixed-capacity ring buffer for byte-rate history backed by preallocated TypedArrays. */

import {
  TRAFFIC_HISTORY_CAPACITY,
  TRAFFIC_SAMPLE_INTERVAL_MS,
  type TrafficSample,
} from "../protocol/types.ts";

export { TRAFFIC_HISTORY_CAPACITY, TRAFFIC_SAMPLE_INTERVAL_MS };

export class TrafficHistory {
  readonly capacity: number;
  readonly intervalMs: number;
  private readonly times: Float64Array;
  private readonly upRates: Float64Array;
  private readonly downRates: Float64Array;
  private start = 0;
  private count = 0;
  private lastTime = 0;
  private lastBytesUp = 0;
  private lastBytesDown = 0;
  private initialized = false;

  constructor(
    capacity: number = TRAFFIC_HISTORY_CAPACITY,
    intervalMs: number = TRAFFIC_SAMPLE_INTERVAL_MS,
  ) {
    const cap = Number.isFinite(capacity) ? Math.floor(capacity) : TRAFFIC_HISTORY_CAPACITY;
    this.capacity = Math.min(600, Math.max(4, cap));
    this.intervalMs =
      Number.isFinite(intervalMs) && intervalMs >= 250 ? intervalMs : TRAFFIC_SAMPLE_INTERVAL_MS;
    this.times = new Float64Array(this.capacity);
    this.upRates = new Float64Array(this.capacity);
    this.downRates = new Float64Array(this.capacity);
  }

  /** Record the starting counters without emitting a sample. */
  seed(now: number, bytesUp: number, bytesDown: number): void {
    if (this.initialized) return;
    this.lastTime = now;
    this.lastBytesUp = Math.max(0, bytesUp);
    this.lastBytesDown = Math.max(0, bytesDown);
    this.initialized = true;
  }

  private expire(now: number): void {
    const cutoff = now - this.capacity * this.intervalMs;
    while (this.count && this.times[this.start] <= cutoff) {
      this.start = (this.start + 1) % this.capacity;
      this.count--;
    }
  }

  /** Push one sample computed from actual elapsed time so timer jitter never skews B/s. */
  sample(now: number, bytesUp: number, bytesDown: number): void {
    if (!this.initialized) {
      this.seed(now, bytesUp, bytesDown);
      return;
    }
    const dtMs = now - this.lastTime;
    if (dtMs <= 0) return;

    this.expire(now);
    // A counter delta spanning the whole window cannot describe recent throughput.
    if (dtMs >= this.capacity * this.intervalMs) {
      this.initialized = false;
      this.seed(now, bytesUp, bytesDown);
      return;
    }

    const up = Math.max(0, bytesUp);
    const down = Math.max(0, bytesDown);
    const deltaUp = Math.max(0, up - this.lastBytesUp);
    const deltaDown = Math.max(0, down - this.lastBytesDown);

    // When full, (start + count) % capacity points at the oldest slot; overwrite it and advance start.
    const writeIdx = (this.start + this.count) % this.capacity;
    this.times[writeIdx] = now;
    this.upRates[writeIdx] = Math.round((deltaUp * 1000) / dtMs);
    this.downRates[writeIdx] = Math.round((deltaDown * 1000) / dtMs);
    if (this.count < this.capacity) {
      this.count += 1;
    } else {
      this.start = (this.start + 1) % this.capacity;
    }

    this.lastTime = now;
    this.lastBytesUp = up;
    this.lastBytesDown = down;
  }

  /** Oldest-to-newest snapshot of at most capacity points. */
  snapshot(now = this.lastTime): TrafficSample[] {
    // The first status poll after wake can precede the next sampling tick.
    this.expire(now);
    const out = new Array<TrafficSample>(this.count);
    for (let i = 0; i < this.count; i++) {
      const idx = (this.start + i) % this.capacity;
      out[i] = {
        time: this.times[idx]!,
        up: this.upRates[idx]!,
        down: this.downRates[idx]!,
      };
    }
    return out;
  }
}
