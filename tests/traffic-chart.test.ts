import { describe, expect, test } from "vitest";
import { TRAFFIC_HISTORY_CAPACITY, type TrafficSample } from "../src/protocol/types.ts";
import {
  CHART_HEIGHT,
  CHART_PAD_X,
  CHART_PAD_Y,
  CHART_WIDTH,
  MAX_TRAFFIC_POINTS,
  buildChartGeometry,
  niceScaleMax,
  sampleIndexAtX,
  sanitizeSamples,
} from "../src/frontend/traffic-chart.ts";

describe("traffic chart constants", () => {
  test("caps points at the shared history capacity and uses the fixed view box", () => {
    expect(MAX_TRAFFIC_POINTS).toBe(TRAFFIC_HISTORY_CAPACITY);
    expect(MAX_TRAFFIC_POINTS).toBe(120);
    expect({ width: CHART_WIDTH, height: CHART_HEIGHT, padY: CHART_PAD_Y }).toEqual({
      width: 600,
      height: 120,
      padY: 6,
    });
  });
});

describe("sanitizeSamples", () => {
  test("returns an empty list for missing or empty input", () => {
    expect(sanitizeSamples(undefined)).toEqual([]);
    expect(sanitizeSamples([])).toEqual([]);
  });

  test("drops invalid points, clamps negative rates and sorts without mutating the input", () => {
    const input: TrafficSample[] = [
      { time: 4000, up: 300, down: 50 },
      { time: 1000, up: -10, down: -20 },
      { time: 3000, up: Infinity, down: 10 },
      { time: 2000, up: 100, down: NaN },
      { time: -5, up: 1, down: 1 },
      { time: NaN, up: 1, down: 1 },
      { time: 2500, up: 0, down: 0 },
    ];
    const snapshot = JSON.stringify(input);
    const result = sanitizeSamples(input);
    expect(result).toEqual([
      { time: 1000, up: 0, down: 0 },
      { time: 2500, up: 0, down: 0 },
      { time: 4000, up: 300, down: 50 },
    ]);
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(result[0]).not.toBe(input[1]);
    expect(result[2]).not.toBe(input[0]);
  });

  test("keeps equal timestamps in their original order", () => {
    const result = sanitizeSamples([
      { time: 1000, up: 1, down: 0 },
      { time: 1000, up: 2, down: 0 },
    ]);
    expect(result.map((sample) => sample.up)).toEqual([1, 2]);
  });

  test("accepts frozen input without throwing", () => {
    const frozen = Object.freeze([
      Object.freeze({ time: 2000, up: 2, down: 2 }),
      Object.freeze({ time: 1000, up: 1, down: 1 }),
    ]);
    expect(sanitizeSamples(frozen).map((sample) => sample.time)).toEqual([1000, 2000]);
  });

  test("retains only the newest tail and never grows past the capacity", () => {
    const many: TrafficSample[] = Array.from({ length: 130 }, (_, index) => ({
      time: (index + 1) * 2000,
      up: index,
      down: index,
    }));
    const capped = sanitizeSamples(many);
    expect(capped).toHaveLength(MAX_TRAFFIC_POINTS);
    expect(capped[0].time).toBe(11 * 2000);
    expect(capped[capped.length - 1].time).toBe(130 * 2000);
    expect(many).toHaveLength(130);

    expect(sanitizeSamples(many, 3).map((sample) => sample.time)).toEqual([
      128 * 2000,
      129 * 2000,
      130 * 2000,
    ]);
    expect(sanitizeSamples(many, 0)).toEqual([]);
    expect(sanitizeSamples(many, Number.NaN)).toHaveLength(MAX_TRAFFIC_POINTS);
  });

  test("sorts descending input before keeping the newest tail", () => {
    const descending: TrafficSample[] = [5, 4, 3, 2, 1].map((step) => ({
      time: step * 1000,
      up: step,
      down: 0,
    }));
    const result = sanitizeSamples(descending, 3);
    expect(result.map((sample) => sample.time)).toEqual([3000, 4000, 5000]);
    expect(descending.map((sample) => sample.time)).toEqual([5000, 4000, 3000, 2000, 1000]);
  });
});

describe("niceScaleMax", () => {
  test("uses the 1 KB/s baseline for zero, invalid and tiny values", () => {
    for (const value of [0, -1, -1024, Number.NaN, Number.POSITIVE_INFINITY, 1, 512, 1023, 1024]) {
      expect(niceScaleMax(value)).toBe(1024);
    }
  });

  test("rounds positive values up to a 1 / 2 / 5 ladder step", () => {
    const cases: Array<[number, number]> = [
      [1025, 2000],
      [1234, 2000],
      [2000, 2000],
      [2001, 5000],
      [5000, 5000],
      [5001, 10000],
      [15000, 20000],
      [123456, 200000],
      [1_000_000, 1_000_000],
      [1_500_000, 2_000_000],
    ];
    for (const [value, expected] of cases) {
      expect(niceScaleMax(value)).toBe(expected);
    }
  });

  test("is finite, positive, non-decreasing and at least the input for usable values", () => {
    const values = [0, 1, 512, 1024, 1025, 1234, 2000, 5000, 15000, 123456, 1_500_000, 1e12];
    let previous = 0;
    for (const value of values) {
      const scale = niceScaleMax(value);
      expect(Number.isFinite(scale)).toBe(true);
      expect(scale).toBeGreaterThan(0);
      expect(scale).toBeGreaterThanOrEqual(value);
      expect(scale).toBeGreaterThanOrEqual(previous);
      previous = scale;
    }
  });
});

describe("buildChartGeometry", () => {
  test("returns empty geometry when there are no valid samples", () => {
    for (const input of [
      undefined,
      [],
      [{ time: Number.NaN, up: 1, down: 1 }],
      [{ time: -1, up: 1, down: 1 }],
      [{ time: 1000, up: Number.POSITIVE_INFINITY, down: 0 }],
    ]) {
      const geometry = buildChartGeometry(input);
      expect(geometry.upPath).toBe("");
      expect(geometry.downPath).toBe("");
      expect(geometry.scaleMax).toBe(1024);
      expect(geometry.peakRate).toBe(0);
      expect(geometry.currentUp).toBe(0);
      expect(geometry.currentDown).toBe(0);
      expect(geometry.lastTime).toBeNull();
      expect(geometry.firstTime).toBeNull();
      expect(geometry.points).toEqual([]);
    }
  });

  test("draws all-zero history on the baseline with fixed-step right alignment", () => {
    const zeros: TrafficSample[] = [
      { time: 0, up: 0, down: 0 },
      { time: 2000, up: 0, down: 0 },
      { time: 4000, up: 0, down: 0 },
    ];
    const geometry = buildChartGeometry(zeros);
    expect(geometry.scaleMax).toBe(1024);
    expect(geometry.peakRate).toBe(0);
    expect(geometry.currentUp).toBe(0);
    expect(geometry.currentDown).toBe(0);
    expect(geometry.firstTime).toBe(0);
    expect(geometry.lastTime).toBe(4000);
    const right = CHART_WIDTH - CHART_PAD_X;
    const step = (CHART_WIDTH - 2 * CHART_PAD_X) / 119;
    const expected = [right - 2 * step, right - step, right];
    expect(geometry.points.map((point) => point.x)).toEqual(expected);
    const r2 = (n: number) => Math.round(n * 100) / 100;
    expect(geometry.upPath).toBe(
      `M ${r2(expected[0]!)} 114 L ${r2(expected[1]!)} 114 L ${r2(expected[2]!)} 114`,
    );
    expect(geometry.downPath).toBe(geometry.upPath);
    expect(geometry.points.every((point) => point.yUp === 114 && point.yDown === 114)).toBe(true);
  });

  test("puts a single sample on the right edge and maps rates into the padded plot", () => {
    const geometry = buildChartGeometry([{ time: 1000, up: 512, down: 1024 }]);
    expect(geometry.scaleMax).toBe(1024);
    expect(geometry.peakRate).toBe(1024);
    expect(geometry.upPath).toBe(`M ${CHART_WIDTH - CHART_PAD_X} 60`);
    expect(geometry.downPath).toBe(`M ${CHART_WIDTH - CHART_PAD_X} 6`);
    expect(geometry.points).toHaveLength(1);
    expect(geometry.points[0]).toMatchObject({
      time: 1000,
      up: 512,
      down: 1024,
      x: CHART_WIDTH - CHART_PAD_X,
      yUp: 60,
      yDown: 6,
    });
    expect(geometry.currentUp).toBe(512);
    expect(geometry.currentDown).toBe(1024);
    expect(geometry.firstTime).toBe(1000);
    expect(geometry.lastTime).toBe(1000);
  });

  test("rounds the scale up to a nice maximum and reports peak and current rates", () => {
    const geometry = buildChartGeometry([
      { time: 0, up: 0, down: 0 },
      { time: 2000, up: 1234, down: 500 },
    ]);
    expect(geometry.peakRate).toBe(1234);
    expect(geometry.scaleMax).toBe(2000);
    expect(geometry.currentUp).toBe(1234);
    expect(geometry.currentDown).toBe(500);
    expect(geometry.firstTime).toBe(0);
    expect(geometry.lastTime).toBe(2000);
    const right = CHART_WIDTH - CHART_PAD_X;
    const step = (CHART_WIDTH - 2 * CHART_PAD_X) / 119;
    const x0 = Math.round((right - step) * 100) / 100;
    expect(geometry.upPath).toBe(`M ${x0} 114 L ${right} 47.36`);
    expect(geometry.downPath).toBe(`M ${x0} 114 L ${right} 87`);
  });

  test("peak covers both directions and scale follows the larger one", () => {
    const geometry = buildChartGeometry([{ time: 0, up: 100, down: 2048 }]);
    expect(geometry.peakRate).toBe(2048);
    expect(geometry.scaleMax).toBe(5000);
    expect(geometry.points[0].yUp).toBeGreaterThan(geometry.points[0].yDown);
  });

  test("120 samples span the inset width from padX to width - padX", () => {
    const full: TrafficSample[] = Array.from({ length: 120 }, (_, index) => ({
      time: index * 2000,
      up: 0,
      down: 0,
    }));
    const geometry = buildChartGeometry(full);
    expect(geometry.points).toHaveLength(120);
    const right = CHART_WIDTH - CHART_PAD_X;
    const step = (CHART_WIDTH - 2 * CHART_PAD_X) / 119;
    expect(geometry.points[0].x).toBeCloseTo(CHART_PAD_X, 10);
    expect(geometry.points[119].x).toBeCloseTo(right, 10);
    for (let index = 0; index < 120; index += 1) {
      expect(geometry.points[index].x).toBeCloseTo(right - (119 - index) * step, 8);
      expect(geometry.points[index].x).toBeGreaterThanOrEqual(3); // 3px dot radius never clips
      expect(geometry.points[index].x).toBeLessThanOrEqual(CHART_WIDTH - 3);
    }
    expect(geometry.upPath.startsWith(`M ${CHART_PAD_X} 114 `)).toBe(true);
    expect(geometry.upPath.endsWith(` ${right} 114`)).toBe(true);
  });

  test("more than 120 input samples are truncated to the newest 120", () => {
    const many: TrafficSample[] = Array.from({ length: 150 }, (_, index) => ({
      time: (index + 1) * 2000,
      up: 0,
      down: 0,
    }));
    const geometry = buildChartGeometry(many);
    expect(geometry.points).toHaveLength(MAX_TRAFFIC_POINTS);
    expect(geometry.firstTime).toBe(31 * 2000);
    expect(geometry.lastTime).toBe(150 * 2000);
    expect(geometry.currentUp).toBe(0);
  });

  test("supports custom width, height and padding", () => {
    const geometry = buildChartGeometry([{ time: 0, up: 1024, down: 0 }], 300, 60, 4);
    expect(geometry.width).toBe(300);
    expect(geometry.height).toBe(60);
    expect(geometry.padY).toBe(4);
    expect(geometry.upPath).toBe("M 296 4");
    expect(geometry.downPath).toBe("M 296 56");
  });

  test("sanitizes invalid points and sorts input without mutating it", () => {
    const raw: TrafficSample[] = [
      { time: 3000, up: 10, down: 20 },
      { time: -1, up: 999, down: 999 },
      { time: 1000, up: -3, down: 40 },
      { time: Number.NaN, up: 0, down: 0 },
    ];
    const snapshot = JSON.stringify(raw);
    const geometry = buildChartGeometry(raw);
    expect(geometry.firstTime).toBe(1000);
    expect(geometry.lastTime).toBe(3000);
    expect(geometry.currentUp).toBe(10);
    expect(geometry.currentDown).toBe(20);
    expect(geometry.peakRate).toBe(40);
    expect(geometry.scaleMax).toBe(1024);
    expect(geometry.points).toHaveLength(2);
    expect(geometry.points[0]).toMatchObject({
      time: 1000,
      up: 0,
      down: 40,
      x: CHART_WIDTH - CHART_PAD_X - (CHART_WIDTH - 2 * CHART_PAD_X) / 119,
    });
    expect(geometry.points[1].time).toBe(3000);
    expect(JSON.stringify(raw)).toBe(snapshot);
  });

  test("keeps every plotted y inside the padded plot area", () => {
    const samples: TrafficSample[] = [
      { time: 0, up: 0, down: 0 },
      { time: 2000, up: 1024, down: 512 },
      { time: 4000, up: 1234, down: 2048 },
    ];
    const geometry = buildChartGeometry(samples);
    for (const point of geometry.points) {
      for (const y of [point.yUp, point.yDown]) {
        expect(y).toBeGreaterThanOrEqual(CHART_PAD_Y);
        expect(y).toBeLessThanOrEqual(CHART_HEIGHT - CHART_PAD_Y);
      }
    }
  });
});

describe("sampleIndexAtX", () => {
  const chart = (count: number) =>
    buildChartGeometry(
      Array.from({ length: count }, (_, i) => ({ time: i * 2000, up: 0, down: 0 })),
    );

  test("returns null when there is nothing to hover", () => {
    expect(sampleIndexAtX(100, chart(0))).toBeNull();
    expect(sampleIndexAtX(Number.NaN, chart(5))).toBeNull();
  });

  test("excludes expired peaks, leaves gaps in both paths and aligns hover to real time", () => {
    const geometry = buildChartGeometry([
      { time: 0, up: 999999, down: 0 },
      { time: 180000, up: 20, down: 0 },
      { time: 182000, up: 10, down: 0 },
      { time: 238000, up: 0, down: 10 },
      { time: 240000, up: 0, down: 5 },
    ]);
    expect(geometry.peakRate).toBe(20);
    expect(geometry.points).toHaveLength(4);
    expect(geometry.upPath.match(/M/g)).toHaveLength(2);
    expect(geometry.downPath.match(/M/g)).toHaveLength(2);
    const [a, b, c, d] = geometry.points;
    expect(d.x - a.x).toBeCloseTo(30 * (b.x - a.x));
    expect(sampleIndexAtX((b.x + c.x) / 2, geometry)).toBeNull();
    expect(sampleIndexAtX(b.x, geometry)).toBe(1);
    expect(sampleIndexAtX(c.x, geometry)).toBe(2);
  });

  test("maps drawn points exactly and ignores undrawn empty space on the left", () => {
    const right = CHART_WIDTH - CHART_PAD_X;
    const step = (CHART_WIDTH - 2 * CHART_PAD_X) / 119;
    expect(sampleIndexAtX(right, chart(1))).toBe(0);
    expect(sampleIndexAtX(0, chart(1))).toBeNull(); // empty left of the lone right-aligned dot
    expect(sampleIndexAtX(right, chart(2))).toBe(1);
    expect(sampleIndexAtX(right - step, chart(2))).toBe(0);
    expect(sampleIndexAtX(right, chart(120))).toBe(119);
    expect(sampleIndexAtX(CHART_PAD_X, chart(120))).toBe(0);
    expect(sampleIndexAtX(-50, chart(120))).toBe(0); // full window clamps at left boundary
    expect(sampleIndexAtX(5000, chart(10))).toBe(9);
    expect(sampleIndexAtX(right, chart(3))).toBe(2);
    expect(sampleIndexAtX(right - step, chart(3))).toBe(1);
    expect(sampleIndexAtX(right - 2 * step, chart(3))).toBe(0);
  });

  test("round-trips the fixed-step point positions for every sample count", () => {
    for (const count of [1, 2, 3, 7, 60, 120]) {
      const samples: TrafficSample[] = Array.from({ length: count }, (_, index) => ({
        time: index * 2000,
        up: 0,
        down: 0,
      }));
      const geometry = buildChartGeometry(samples);
      for (let index = 0; index < geometry.points.length; index += 1) {
        expect(sampleIndexAtX(geometry.points[index].x, geometry)).toBe(index);
      }
    }
  });

  test("picks the nearest point rather than a fixed bucket", () => {
    const step = (CHART_WIDTH - 2 * CHART_PAD_X) / 119;
    const geometry = chart(10);
    const middleX = geometry.points[5].x;
    expect(sampleIndexAtX(middleX + 0.6 * step, geometry)).toBe(6);
    expect(sampleIndexAtX(middleX - 0.6 * step, geometry)).toBe(4);
  });
});
