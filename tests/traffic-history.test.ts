import { describe, expect, test } from "vitest";
import assert from "node:assert/strict";
import { TrafficHistory } from "../src/backend/traffic-history.ts";

describe("TrafficHistory fixed ring buffer", () => {
  test("computes B/s from actual elapsed time and clamps negative deltas", () => {
    const h = new TrafficHistory(4, 2000);
    h.seed(1000, 100, 500);
    h.sample(3000, 2100, 500); // 2000 B over 2s = 1000 B/s up, 0 down
    h.sample(4500, 2600, 100); // +500 B over 1.5s = 333 B/s up; reset clamps down to 0
    const s = h.snapshot();
    assert.deepEqual(s, [
      { time: 3000, up: 1000, down: 0 },
      { time: 4500, up: 333, down: 0 },
    ]);
    // Non-monotonic wall clock ticks are ignored rather than producing NaN/Infinity.
    h.sample(4000, 999999, 999999);
    assert.equal(h.snapshot().length, 2);
  });

  test("wraps without growing TypedArrays and keeps chronological order after eviction", () => {
    const h = new TrafficHistory(4, 1000);
    const timesRef = (h as unknown as { times: Float64Array }).times;
    h.seed(0, 0, 0);
    for (let i = 1; i <= 10; i++) {
      h.sample(i * 1000, i * 1024, i * 2048);
    }
    assert.equal((h as unknown as { times: Float64Array }).times, timesRef);
    assert.equal(timesRef.length, 4);
    const s = h.snapshot();
    assert.equal(s.length, 4);
    assert.deepEqual(
      s.map((p) => p.time),
      [7000, 8000, 9000, 10000],
    );
    assert.deepEqual(
      s.map((p) => p.up),
      [1024, 1024, 1024, 1024],
    );
    assert.deepEqual(
      s.map((p) => p.down),
      [2048, 2048, 2048, 2048],
    );
    assert.ok(s.every((p) => Number.isFinite(p.up) && Number.isFinite(p.down)));
  });

  test("seeds lazily on first sample when seed() was not called", () => {
    const h = new TrafficHistory(8, 2000);
    h.sample(1000, 5000, 5000);
    assert.equal(h.snapshot().length, 0);
    h.sample(3000, 9000, 5000);
    assert.deepEqual(h.snapshot(), [{ time: 3000, up: 2000, down: 0 }]);
  });
});
